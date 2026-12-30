#!/usr/bin/env python3
"""พอร์ตหุ้นปันผล 20 ตัว กติกาล็อกตั้งแต่ 30 ธันวาคม 2569 ห้ามแก้ย้อนหลัง ถ้าอยากเปลี่ยนกติกาให้เริ่มพอร์ตใหม่อีกชื่อ

ใช้:  python scripts/dividend_basket.py          งานรายวัน เลือกหุ้นรอบใหม่เมื่อถึงเวลา และจดมูลค่าพอร์ตเทียบกับ TDEX ลง public/data/basket.json
      python scripts/dividend_basket.py --test   ทดสอบย้อนหลังตั้งแต่ปี 2551 เขียน public/data/basket_test.json (รันด้วยมือ ราว 5 นาที)

กติกา
1. ทุกต้นมกราคมและกรกฎาคม ดูหุ้นใน data/thai_stocks.json ที่มีราคาอย่างน้อย 36 เดือน เอา 100 ตัวที่มูลค่าซื้อขายกลางต่อเดือนใน 12 เดือนก่อนหน้าสูงที่สุด
2. เหลือเฉพาะตัวที่จ่ายปันผลทุกช่วง 12 เดือนในห้าช่วงล่าสุด
3. เรียงตามปันผลที่ยั่งยืนต่อราคา ปันผลที่ยั่งยืนคือค่าต่ำกว่าระหว่าง 12 เดือนล่าสุดกับค่ากลางสามปี
4. ถือ 20 ตัว เงินเท่ากัน ตัวเดิมอยู่ต่อถ้ายังอยู่ใน 30 อันดับแรก ซื้อที่ราคาเปิดวันทำการแรกของรอบ
5. หักค่าซื้อขาย 0.25% ต่อข้าง และภาษีปันผล 10% ปันผลซื้อหุ้นตัวเดิมเพิ่ม
"""
import concurrent.futures, datetime as dt, json, os, sys, time
import numpy as np
import pandas as pd
from weekly_picks import ROOT, read, save

OUT, TEST = (os.path.join(ROOT, "public", "data", f) for f in ("basket.json", "basket_test.json"))
SIZE, KEEP, TOP, FEE, TAX, ROUNDS, LOCKED = 20, 30, 100, 0.0025, 0.10, (1, 7), "2026-12-30"
FIELDS = ["Open", "Close", "Volume", "Dividends"]

# ---------- ข้อมูล ----------

def dedupe(d):
    """Yahoo บางครั้งบันทึกปันผลก้อนเดียวกันสองวัน คือวัน XD และวันปิดสมุด ตัดตัวหลังถ้าจำนวนเท่ากันและห่างไม่เกินห้าวัน ห่างกว่านั้นเป็นปันผลคนละงวดได้ เช่น MRDIYT เดือนพฤษภาคม 2569"""
    d, last = d.fillna(0).copy(), None
    for t, v in d[d > 0].items():
        if last and abs(v - last[1]) < 1e-6 and (t - last[0]).days <= 5:
            d[t] = 0
        else:
            last = (t, v)
    return d

def tidy(h):
    """รวมปันผลซ้ำ และต่อราคาที่กระโดดเกินเพดานของตลาดระหว่างที่ยังซื้อขายอยู่ ซึ่งมาจากการเปลี่ยนพาร์ที่ Yahoo ไม่ได้ปรับ"""
    h = h[~h.index.duplicated()].astype(float)
    h = h[h["Close"] > 0]
    c, o, d = h["Close"], h["Open"].where(h["Open"] > 0, h["Close"]), dedupe(h["Dividends"])
    r, day = c / c.shift(), pd.Series(h.index, h.index)
    idle = (day - day.where(h["Volume"] > 0).ffill().shift()).dt.days
    f = pd.Series(1.0, h.index)
    for t in r.index[((r > 1.45) | (r < 0.62)) & (np.arange(len(r)) > 5)]:
        if idle[t] <= 10 and h.at[t, "Dividends"] < 0.1 * c.shift()[t]:
            f[t] = r[t]
    k = f[::-1].cumprod()[::-1].shift(-1).fillna(1.0)
    return pd.DataFrame({"Open": o * k, "Close": c * k, "Value": h["Close"] * h["Volume"], "Dividends": d * k})

def download(names, start):
    """คืน (ตารางของแต่ละหุ้น, รายชื่อที่ดึงไม่สำเร็จ) หุ้นที่ Yahoo ไม่มีข้อมูลแล้วไม่นับว่าดึงไม่สำเร็จ"""
    import logging
    import yfinance as yf
    logging.getLogger("yfinance").setLevel(logging.CRITICAL)
    def one(s):
        for wait in (0, 5, 20):
            time.sleep(wait)
            try:
                h = yf.Ticker(s + ".BK").history(start=start, interval="1d", auto_adjust=False, raise_errors=True)[FIELDS]
                h.index = h.index.tz_localize(None)
                time.sleep(0.15)
                return s, h if len(h) else None
            except Exception as e:
                if any(k in str(e) for k in ("delisted", "No data", "No price", "Not Found")):
                    return s, None
        return s, "fail"
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        got = dict(pool.map(one, names))
    return {s: h for s, h in got.items() if isinstance(h, pd.DataFrame)}, [s for s, h in got.items() if isinstance(h, str)]

class Market:
    """ตารางราคาทุกตัว ทุกการเลือกใช้เฉพาะวันก่อนวันซื้อ"""
    def __init__(self, raw, past=False):
        # หุ้นที่จดทะเบียนใหม่หลังควบรวม ราคาก่อนหน้านั้นเป็นของหุ้นเดิมอีกตัว การเลือกจริงใช้ช่วงหลัง ส่วนการทดสอบย้อนหลังใช้ช่วงของหุ้นเดิม
        since = {c["symbol"]: c["since"] for c in read("data", "set100.json") if c.get("since")}
        t = {s: tidy(h if s not in since else h[h.index < since[s]] if past else h[h.index >= since[s]]) for s, h in raw.items()}
        t = {s: h for s, h in t.items() if len(h)}
        self.O, self.C, self.V, self.D = (pd.DataFrame({s: h[k] for s, h in t.items()}).sort_index() for k in ("Open", "Close", "Value", "Dividends"))
        busy = self.C.index[self.C.notna().sum(axis=1) > min(50, len(t) / 2)]
        self.O, self.C, self.V, self.D = (x.reindex(busy) for x in (self.O, self.C, self.V, self.D.fillna(0)))
        self.days, self.D, self.F = busy, self.D.fillna(0), self.C.ffill()
        self.R = (self.F + self.D * (1 - TAX)) / self.F.shift() - 1
        self.month, self.traded, self.first = self.F.resample("ME").last(), self.V.fillna(0).resample("ME").sum(), self.C.apply(pd.Series.first_valid_index)

    def table(self, d):
        """หุ้นที่ผ่านกติกาข้อ 1 และ 2 ในวัน d"""
        d = pd.Timestamp(d)
        px = self.C[self.C.index < d].iloc[-5:].ffill().iloc[-1].dropna()
        ok = [s for s in px.index if s not in ("TDEX", "1DIV") and self.first[s] <= d - pd.DateOffset(months=36)]
        top = self.traded[self.traded.index < d].iloc[-12:].median()[ok].nlargest(TOP)
        top = top[top > 0].index
        W = pd.concat([self.D.loc[(self.D.index >= d - pd.DateOffset(months=12 * k + 12)) & (self.D.index < d - pd.DateOffset(months=12 * k)), top].sum() for k in range(5)], axis=1)
        W = W[(W > 0).all(axis=1)]
        steady = np.minimum(W[0], W[[0, 1, 2]].median(axis=1))
        m = self.month[self.month.index < d][W.index]
        return pd.DataFrame({"price": px[W.index], "last": W[0], "steady": steady, "yield": steady / px[W.index], "calm": -m.pct_change().iloc[-36:].std(), "push": m.iloc[-2] / m.iloc[-13] - 1 if len(m) > 13 else np.nan})

    def order(self, d, by=("yield",)):
        t = self.table(d)
        return t.loc[t[list(by)].rank(pct=True).mean(axis=1).sort_values(ascending=False, kind="stable").index]

def choose(order, held, n=SIZE, keep=KEEP):
    stay = [s for s in held if s in order[:keep]]
    return (stay + [s for s in order if s not in stay])[:n]

# ---------- ติดตามผลจริง ----------

def value(raw, names, start, base):
    """มูลค่าพอร์ตและตลาดทุกวันตั้งแต่ราคาเปิดวัน start คิดจากราคาชุดเดียวกันทั้งหมด การแตกพาร์จึงไม่ทำให้เพี้ยน"""
    t = {s: tidy(raw[s][raw[s].index >= start]) for s in {*names, "TDEX"} if s in raw}
    days = t["TDEX"].index
    def path(s):
        h = t.get(s)
        if h is None or h.empty or h.index[0] != days[0]:          # Yahoo ไม่มีข้อมูลหุ้นนี้แล้ว ใช้มูลค่าสุดท้ายที่จดไว้
            return pd.Series(1 + base["now"][s], days)
        g = h["Close"] / h["Close"].shift() + h["Dividends"] * (1 - TAX) / h["Close"].shift()
        g.iloc[0] = h["Close"].iloc[0] / h["Open"].iloc[0]          # ซื้อตอนเปิดของวันแรก ถ้าขึ้น XD วันนั้นจะไม่ได้ปันผล
        return g.cumprod().reindex(days).ffill()
    P = pd.DataFrame({s: path(s) * base["weights"][s] for s in names})
    return P, path("TDEX") * base["tdex"]

def start_round(b, raw, day):
    """เริ่มรอบใหม่ ขายและซื้อที่ราคาเปิดวัน day ให้ทุกตัวเท่ากัน หักค่าซื้อขายตามส่วนที่เปลี่ยน"""
    nx, old = b.pop("next"), b["rounds"][-1] if b["rounds"] else None
    nx["picks"] = [p for p in nx["picks"] if p["symbol"] in raw and day in raw[p["symbol"]].index and raw[p["symbol"]].at[day, "Open"] > 0]      # ตัวที่วันนั้นไม่เปิดซื้อขายซื้อไม่ได้
    names, worth, market, had = [p["symbol"] for p in nx["picks"]], 100000.0, 100000.0, {}
    if old:
        P, T = value(raw, list(old["weights"]), pd.Timestamp(old["date"]), old)
        gap = lambda s: (lambda h: (h["Open"].loc[day] + h["Dividends"].loc[day] * (1 - TAX)) / h["Close"][h.index < day].iloc[-1] if day in h.index else 1.0)(tidy(raw[s][raw[s].index >= pd.Timestamp(old["date"])])) if s in raw else 1.0
        had = {s: float(P[s][P.index < day].iloc[-1] * gap(s)) for s in P}
        worth, market = sum(had.values()), float(T[T.index < day].iloc[-1] * gap("TDEX"))
        old["end"] = {"date": str(day.date()), "value": worth, "tdex": market}
    target = worth / len(names)
    fee = FEE * sum(abs(target * (s in names) - had.get(s, 0)) for s in {*names, *had})
    b["rounds"].append({"date": str(day.date()), "decided": nx["asOf"], "late": nx["asOf"] >= str(day.date()), "picks": nx["picks"], "out": [s for s in had if s not in names], "fee": fee, "weights": {s: (worth - fee) / len(names) for s in names}, "tdex": market})
    for p in b["rounds"][-1]["picks"]:
        p["open"] = float(tidy(raw[p["symbol"]][raw[p["symbol"]].index >= day])["Open"].iloc[0])

def opening(today):
    """วันแรกของเดือนที่เริ่มรอบถัดไป"""
    return min(d for y in (today.year, today.year + 1) for m in ROUNDS if (d := dt.date(y, m, 1)) > today)

def live(today=None, fetch=download):
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=7)))
    today = today or (now if now.hour >= 17 else now - dt.timedelta(days=1)).date()      # ก่อนตลาดปิด ราคาของวันนี้ยังไม่ใช่ราคาปิด
    pull = lambda names, since: (lambda got: ({s: h[h.index <= str(today)] for s, h in got[0].items() if (h.index <= str(today)).any()}, got[1]))(fetch(names, since))
    L = read("data", "thai_stocks.json")
    b = read("public", "data", "basket.json") if os.path.exists(OUT) else {"locked": LOCKED, "size": SIZE, "rounds": [], "curve": []}
    held = list(b["rounds"][-1]["weights"]) if b["rounds"] else []
    # 1. ถึงวันทำการแรกของรอบที่เลือกไว้แล้วหรือยัง
    need = {*held, *[p["symbol"] for p in b.get("next", {}).get("picks", [])], "TDEX"}
    since = b["rounds"][-1]["date"] if b["rounds"] else str(today - dt.timedelta(days=40))
    raw, lost = pull(sorted(need), since)
    if lost or "TDEX" not in raw:
        raise RuntimeError("ดึงราคาไม่ครบ เก็บของเดิมไว้ " + " ".join(lost))
    if "next" in b:
        open_days = [d for d in raw["TDEX"].index if str(d.date()) >= b["next"]["for"] and raw["TDEX"].at[d, "Open"] > 0]
        if open_days:
            start_round(b, raw, open_days[0])
    # 2. จดมูลค่า วันที่จดแล้วไม่แก้
    if b["rounds"]:
        r = b["rounds"][-1]
        P, T = value(raw, list(r["weights"]), pd.Timestamp(r["date"]), r)
        done = b["curve"][-1][0] if b["curve"] else ""
        b["curve"] += [[str(d.date()), round(float(P.loc[d].sum()), 2), round(float(T[d]), 2)] for d in P.index if str(d.date()) > done]
        r["now"] = {s: round(float(P[s].iloc[-1] / r["weights"][s] - 1), 4) for s in P}
    # 3. สิบวันก่อนเริ่มรอบ เลือกรายชื่อล่วงหน้าทุกวันจนถึงวันก่อนซื้อ รายชื่อสุดท้ายก่อนตลาดเปิดคือของจริง
    first = opening(today)
    half = max(d for y in (today.year - 1, today.year) for m in ROUNDS if (d := dt.date(y, m, 1)) <= today)
    if "next" not in b and b["rounds"] and b["rounds"][-1]["date"] < str(half) and (first - today).days > 10:
        first = today + dt.timedelta(days=1)                       # งานรายวันไม่ได้รันตลอดช่วงเลือก จึงเลือกจากข้อมูลวันนี้แล้วซื้อวันทำการถัดไป ไม่ย้อนไปซื้อราคาเก่า
    if "next" in b and b["next"]["for"] <= str(today):
        pass                                                       # รอวันทำการแรก รายชื่อห้ามเปลี่ยนแล้ว
    elif (first - today).days <= 10:
        raw, lost = pull([*L, "TDEX"], str(first - dt.timedelta(days=365 * 6 + 60)))
        if len(lost) > 0.03 * len(L) or len(raw) < 0.8 * len(L):
            print("ดึงราคาไม่ครบ ยังไม่เลือกรอบใหม่", len(raw), len(lost))
        else:
            t = Market(raw).order(first)
            names = choose(list(t.index), list(b["rounds"][-1]["weights"]) if b["rounds"] else [])
            b["next"] = {"for": str(first), "asOf": str(max(h.index[-1] for h in raw.values()).date()), "passed": len(t),
                         "picks": [{"symbol": s, "name": L[s][0], "sector": L[s][1], "price": round(float(t.at[s, "price"]), 4), "steady": round(float(t.at[s, "steady"]), 4), "last": round(float(t.at[s, "last"]), 4), "yield": round(float(t.at[s, "yield"]), 4), "rank": list(t.index).index(s) + 1} for s in names]}
    save(json.loads(json.dumps(b), parse_float=lambda v: round(float(v), 6)), OUT)
    print("รอบ", len(b["rounds"]), "จุด", len(b["curve"]), "รอบหน้า", [p["symbol"] for p in b.get("next", {}).get("picks", [])])
    return b

# ---------- ทดสอบย้อนหลัง ----------

def backtest(M, by, a, b, n=SIZE, months=ROUNDS, fee=FEE, cut=0.0):
    ix = M.days[(M.days >= a) & (M.days <= b)]
    reb = [ix[0], *[y for x, y in zip(ix, ix[1:]) if x.month != y.month and y.month in months]]
    w, val, out = pd.Series(dtype=float), 1.0, []
    for j, d in enumerate(reb):
        new = [s for s in choose(list(M.order(d, by).index), list(w.index), n, int(n * 1.5)) if M.O.at[d, s] == M.O.at[d, s]]
        if len(w):
            before = M.F[M.F.index < d].iloc[-1][w.index]
            w = w * (M.O.loc[d, w.index].fillna(before) + M.D.loc[d, w.index] * (1 - TAX)) / before
            val = w.sum()
        to = pd.Series(val / len(new), new)
        every = to.index.union(w.index)
        w = to * (1 - (to.reindex(every).fillna(0) - w.reindex(every).fillna(0)).abs().sum() * fee / val)
        g = 1 + M.R.loc[ix[(ix >= d) & (ix < (reb[j + 1] if j + 1 < len(reb) else ix[-1] + pd.Timedelta(days=1)))], new].fillna(0)
        g.iloc[0] = M.F.loc[d, new] / M.O.loc[d, new]
        g = g.cumprod()
        out.append((g * w).sum(axis=1))
        w = w * g.iloc[-1]
        val = w.sum()
    v = pd.concat(out)
    t = 1 + M.R["TDEX"].reindex(v.index).fillna(0) + np.where(v.index < "2013-01-01", 0.04 / 245, 0)      # ก่อนปี 2556 Yahoo ไม่มีปันผลของ TDEX เติมให้ปีละ 4%
    t.iloc[0] = M.F.at[v.index[0], "TDEX"] / M.O.at[v.index[0], "TDEX"]
    return v * np.exp(-cut * np.arange(len(v)) / 245), t.cumprod()

def stat(v, t):
    z = pd.concat([v, t], axis=1, keys=["a", "b"]).resample("ME").last()
    z.loc[z.index[0] - pd.offsets.MonthEnd(1)] = 1.0
    z = z.sort_index()
    r = z.pct_change().dropna()
    m, n = r["a"] - r["b"], len(r)
    yr = lambda s: float(s.iloc[-1] ** (12 / n) - 1)
    won = [(1 + r["a"].iloc[i:i + 36]).prod() > (1 + r["b"].iloc[i:i + 36]).prod() for i in range(n - 35)]
    return {"ret": yr(z["a"]), "tdex": yr(z["b"]), "grow": float(z["a"].iloc[-1]), "growTdex": float(z["b"].iloc[-1]), "t": float(m.mean() / m.std() * n ** .5), "won3": float(np.mean(won)), "drop": float((z["a"] / z["a"].cummax() - 1).min()), "dropTdex": float((z["b"] / z["b"].cummax() - 1).min()),
            "years": {str(y): [float((1 + k["a"]).prod() - 1), float((1 + k["b"]).prod() - 1)] for y, k in r.groupby(r.index.year)}, "curve": [[str(d.date())[:7], float(x), float(y)] for d, x, y in z.itertuples()]}

def test(raw=None):
    from fair_value import clean
    raw = raw or download([*read("data", "thai_stocks.json"), "TDEX", "1DIV"], "2000-01-01")[0]
    M = Market(raw, past=True)
    a, mid, c, end = "2008-01-01", "2016-12-31", "2017-01-01", str(M.days[-1].date())
    RULE = {"steady": ("yield",), "calm": ("calm",), "both": ("yield", "calm"), "push": ("yield", "calm", "push")}
    out = {"to": end, "stocks": len(raw) - 2, "design": {k: stat(*backtest(M, by, a, mid)) for k, by in RULE.items()}, "check": {k: stat(*backtest(M, by, c, end)) for k, by in RULE.items()}, "full": stat(*backtest(M, ("yield",), a, end))}
    out["chosen"] = max(RULE, key=lambda k: out["design"][k]["t"])
    out["stress"] = {k: {q: stat(*backtest(M, ("yield",), c, end, **w))[q] for q in ("ret", "tdex")} for k, w in {"n10": {"n": 10}, "n30": {"n": 30}, "m2": {"months": (2, 8)}, "m3": {"months": (3, 9)}, "m4": {"months": (4, 10)}, "m5": {"months": (5, 11)}, "m6": {"months": (6, 12)}, "fee": {"fee": 2 * FEE}, "cut": {"cut": 0.01}, "all": {"fee": 2 * FEE, "cut": 0.01}}.items()}
    f = (1 + M.R[["1DIV", "TDEX"]][M.R.index >= "2013-02-01"].fillna(0)).cumprod()
    out["fund"] = stat(f["1DIV"], f["TDEX"])
    for k in ("design", "check"):
        for r, s in out[k].items():
            s.pop("curve")
            print(k, r, {q: round(v, 4) for q, v in s.items() if q != "years"})
    out["fund"].pop("curve")
    print("full", {q: round(v, 3) for q, v in out["full"].items() if not isinstance(v, (dict, list))}, "\nfund", {q: round(v, 3) for q, v in out["fund"].items() if not isinstance(v, dict)}, "\nstress", {k: round(v["ret"], 4) for k, v in out["stress"].items()}, "เลือก", out["chosen"])
    save(clean(out), TEST)

if __name__ == "__main__":
    test() if "--test" in sys.argv else live()
