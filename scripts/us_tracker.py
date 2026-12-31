#!/usr/bin/env python3
"""ติดตามสองสูตรกองทุนสหรัฐกับข้อมูลใหม่โดยไม่ใช้เงินจริง เทียบกับการถือ S&P 500 (SPY) เฉย ๆ

ใช้:  python scripts/us_tracker.py      งานรายวัน เขียน public/data/us.json

โมเดลและกติกาล็อกเมื่อ 31 ธันวาคม 2569 ห้ามแก้ไฟล์ใน scripts/ai_us และกติกาในไฟล์นี้ ถ้าอยากลองแบบใหม่ให้เริ่มพอร์ตใหม่อีกชื่อ
1. AI เลือก 5 กองจาก ETF 33 กอง เงินเท่ากัน ตัวเดิมอยู่ต่อถ้ายังติด 10 อันดับแรก
2. สูตรผสม S&P 500 ครึ่งหนึ่ง อีกครึ่งเป็น Nasdaq 100 พันธบัตรยาว และทอง แบ่งความเสี่ยงเท่ากัน ตัวคูณไม่เกิน 2
3. สัญญาณจากราคาปิดวันทำการสุดท้ายของเดือนในตลาดสหรัฐ ซื้อขายที่ราคาเปิดวันทำการแรกของเดือนถัดไป ครั้งแรก 31 ธันวาคม 2569
4. ค่าใช้จ่าย 0.2% ของมูลค่าที่ซื้อและขาย ปันผลลงทุนต่อทั้งหมดผ่านราคาปรับปันผล เงินสดได้ดอกเบี้ยตั๋วเงินคลังเหมือนตอนทดสอบ
เดือนที่งานรายวันไม่ได้รันจะคิดย้อนให้จากข้อมูลถึงวันสัญญาณเท่านั้น ผลที่จดแล้วไม่แก้ เกณฑ์ว่าสำเร็จหรือไม่อยู่ในฟังก์ชัน verdict และห้ามแก้เช่นกัน
"""
import concurrent.futures, datetime as dt, json, os, sys, time
from zoneinfo import ZoneInfo
import numpy as np
import pandas as pd
from weekly_picks import ROOT, save
sys.path.insert(0, os.path.join(ROOT, "scripts", "ai_us"))
from us_live import ETF, KEEP, MARKET, MIX, features, load_models, mix, pick, score

OUT, START, MONEY, COST, HISTORY = os.path.join(ROOT, "public", "data", "us.json"), "2026-12-31", 100000.0, 0.002, 1100
FUNDS, FX = sorted({*ETF, *MIX}), "THB=X"

def download(names, start):
    import logging
    import yfinance as yf
    logging.getLogger("yfinance").setLevel(logging.CRITICAL)
    def one(s):
        for wait in (0, 5, 20):
            time.sleep(wait)
            try:
                h = yf.Ticker(s).history(start=start, interval="1d", auto_adjust=False)
                if len(h):
                    h.index = h.index.tz_localize(None).normalize()
                    return s, h[~h.index.duplicated(keep="last")]
            except Exception:
                pass
        return s, None
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        return {s: h for s, h in pool.map(one, names) if h is not None}

class Prices:
    """ตารางราคาตามวันที่ SPY ซื้อขาย ราคาปรับปันผลและแตกพาร์แล้ว"""
    def __init__(self, raw):
        get = lambda k, names: pd.DataFrame({s: raw[s][k] for s in names if s in raw}).reindex(columns=names).sort_index().astype(float)
        A = get("Adj Close", sorted({*FUNDS, *MARKET}))
        A = A[A["SPY"].notna()]
        live = [s for s in FUNDS if A[s].iloc[-10:].notna().any()]        # วันล่าสุดที่ราคายังมาไม่ครบทุกกองรอวันถัดไป
        full = A[live].notna().all(axis=1).iloc[-5:]
        if full.any():
            A = A[:full[full].index[-1]]
        self.days = A.index
        self.mk, self.P, self.last = A[MARKET].ffill(), A.ffill(limit=5), A[FUNDS].ffill()
        O, C = (get(k, FUNDS).reindex(self.days) for k in ("Open", "Close"))
        self.O, self.open, self.close = (O.where(O > 0) / C * A[FUNDS]).fillna(self.last.shift()), O, C.ffill()
        fx = raw[FX]["Close"].astype(float)
        self.fx = fx.reindex(fx.index.union(self.days)).ffill().reindex(self.days)
        self.cash = (1 + (self.mk["^IRX"].clip(lower=0) / 100 / 252).shift()).fillna(1).cumprod()

    def grow(self, w, d0, day, table):
        """เงินแต่ละกองที่ซื้อตอนเปิดวัน d0 เป็นเท่าไรในวัน day ตามตารางราคาเปิดหรือราคาปิด"""
        return {s: float(v * (self.cash[day] / self.cash[d0] if s == "CASH" else table.at[day, s] / self.O.at[d0, s])) for s, v in w.items()}

def signal(p, day, held, models):
    ix = p.days[p.days <= day][-HISTORY:]
    P = p.P.loc[ix]
    ready = (P[ETF].notna() & P[ETF].shift(252).notna()).values[-1]
    s = score(features(P[ETF], p.mk.loc[ix])[-1], ready, models)
    at = {ETF[i]: n + 1 for n, i in enumerate(np.argsort(-np.nan_to_num(s, nan=-1e9), kind="stable"))}
    row = lambda f, w: {"symbol": f, "weight": float(w), "price": None if f == "CASH" else float(p.close.at[day, f])}
    names = sorted(pick(s, ETF, held), key=at.get)
    return {"date": str(day.date()), "ranked": int(ready.sum()), "ai": [{**row(f, 1 / len(names)), "rank": at[f], "stay": f in held} for f in names],
            "mix": [row(f, w) for f, w in sorted(mix(P).items(), key=lambda x: -x[1]) if w > 1e-6]}

def begin(b, p, sig, day, models):
    """เริ่มเดือนใหม่ที่ราคาเปิดวัน day จากสัญญาณวัน sig"""
    old = b["rounds"][-1] if b["rounds"] else None
    usd = MONEY / float(p.fx[day])
    s = signal(p, sig, [x["symbol"] for x in old["ai"]["picks"]] if old else [], models)
    r = {"signal": s["date"], "date": str(day.date()), "ranked": s["ranked"], "rf": max(float(p.mk.at[sig, "^IRX"]), 0) / 1200}
    if not old:
        b.update(usd=usd, spy=usd * (1 - COST) / float(p.O.at[day, "SPY"]) * float(p.last.at[day, "SPY"]))
    for k in ("ai", "mix"):
        had = p.grow(old[k]["weights"], pd.Timestamp(old["date"]), day, p.O) if old else {}
        total, to = sum(had.values()) or usd, {x["symbol"]: x["weight"] for x in s[k]}
        all_ = sum(to.values())
        fee = COST * sum(abs(total * to.get(f, 0) / all_ - had.get(f, 0)) for f in {*to, *had} - {"CASH"})
        for x in s[k]:
            x["open"] = None if x["symbol"] == "CASH" else float(p.open.at[day, x["symbol"]] if p.open.at[day, x["symbol"]] > 0 else p.close.at[sig, x["symbol"]])
        if old:
            old[k]["end"] = total
        r[k] = {"picks": s[k], "out": [f for f in had if f not in to], "fee": fee, "weights": {f: (total - fee) * w / all_ for f, w in to.items()}, "now": {}}
    b["rounds"].append(r)

def mark(b, p):
    """จดมูลค่าเป็นดอลลาร์ทุกวันถึงสิ้นเดือน พร้อมค่าเงินของวันนั้น วันที่จดแล้วไม่แก้"""
    r = b["rounds"][-1]
    d0 = pd.Timestamp(r["date"])
    for d in p.days[(p.days >= d0) & (p.days.to_period("M") == d0.to_period("M"))]:
        v = {k: p.grow(r[k]["weights"], d0, d, p.last) for k in ("ai", "mix")}
        if not b["curve"] or str(d.date()) > b["curve"][-1][0]:
            if b["curve"]:
                b["spy"] *= float(p.last.at[d, "SPY"] / p.last["SPY"].shift()[d])
            b["curve"].append([str(d.date()), sum(v["ai"].values()), sum(v["mix"].values()), b["spy"], float(p.fx[d])])
    for k in v:
        r[k]["now"] = {f: x / r[k]["weights"][f] - 1 for f, x in v[k].items()}

def alpha_t(r, x, rf, L=6):
    """ค่า t ของกำไรรายเดือนที่เหลือหลังหักดอกเบี้ยและ beta ต่อ SPY (Newey-West)"""
    y, z = np.asarray(r) - rf, np.asarray(x) - rf
    e = y - np.cov(y, z)[0, 1] / np.var(z, ddof=1) * z
    a, u, n = e.mean(), e - e.mean(), len(e)
    v = (u @ u + 2 * sum((1 - k / (L + 1)) * (u[k:] @ u[:-k]) for k in range(1, L + 1))) / n
    return float(a / (v / n) ** .5) if v > 0 else 0.0

def verdict(b):
    """เกณฑ์ที่เขียนไว้ก่อนมีข้อมูลใหม่ คิดเป็นดอลลาร์ ตัดสินเมื่อครบ 36 เดือน ถ้ายังไม่ชัดตัดสินอีกครั้งเมื่อครบ 60 เดือน
    สำเร็จเมื่อกำไรรวมมากกว่า SPY ลงหนักสุดไม่เกิน 35% และไม่แย่กว่า SPY เกิน 5 จุด และค่า t ของ alpha ตั้งแต่ 2.3
    ล้มเหลวก่อนกำหนดเมื่อตามหลัง SPY เกิน 25 จุดของเงินต้นในวันใดก็ได้"""
    c = pd.DataFrame(b["curve"], columns=["d", "ai", "mix", "spy", "fx"])
    n = len(b["rounds"]) - 1                                             # เดือนที่จบแล้ว
    end = c.groupby(c.d.str[:7]).last().iloc[:max(n, 0)]
    gain = pd.concat([pd.DataFrame(b["usd"], ["0"], ["ai", "mix", "spy"]), end[["ai", "mix", "spy"]]]).pct_change().iloc[1:] if n > 0 else end
    rf, drop, out = np.array([x["rf"] for x in b["rounds"]]), lambda s: float((s / s.cummax() - 1).min()), {"months": n}
    for k in ("ai", "mix"):
        far, v = c.d[(c[k] - c.spy) / b["usd"] < -0.25], {"result": "wait"}
        for m in (36, 60):
            if n < m or len(far) and far.iloc[0] <= end.d.iloc[m - 1]:
                break
            z = c[c.d <= end.d.iloc[m - 1]]
            t, a, s = alpha_t(gain[k].iloc[:m], gain.spy.iloc[:m], rf[:m]), drop(z[k]), drop(z.spy)
            good = z[k].iloc[-1] > z.spy.iloc[-1] and a >= -0.35 and a >= s - 0.05
            v = {"result": "pass" if good and t >= 2.3 else "unsure" if good and m == 36 else "miss", "on": end.d.iloc[m - 1], "t": t, "drop": a, "dropSpy": s}
            if v["result"] != "unsure":
                break
        if len(far) and v["result"] in ("wait", "unsure"):
            v = {"result": "fail", "on": far.iloc[0]}
        out[k] = v
    return out

def live(today=None, fetch=download, out=OUT, start=START, models=None):
    now = dt.datetime.now(ZoneInfo("America/New_York"))
    today = str(today or (now if now.hour >= 17 else now - dt.timedelta(days=1)).date())     # ก่อนตลาดสหรัฐปิด ราคาของวันนี้ยังไม่ใช่ราคาปิด
    b = {"locked": "2026-12-31", "start": start, "rounds": [], "curve": []}
    if os.path.exists(out):
        with open(out, encoding="utf-8") as f:
            b = json.load(f)
    since = pd.Timestamp(b["rounds"][-1]["signal"] if b["rounds"] else min(start, today)) - pd.DateOffset(days=int(HISTORY * 1.55))
    raw = {s: h[h.index <= today] for s, h in fetch(sorted({*FUNDS, *MARKET, FX}), str(since.date())).items()}
    lost = [s for s in ("SPY", FX, *MARKET, *FUNDS) if s not in raw or not len(raw[s])]
    if lost:
        raise RuntimeError("ดึงราคาไม่ครบ เก็บของเดิมไว้ " + " ".join(lost))
    p, models = Prices(raw), models or load_models()
    month = p.days.to_period("M")
    while True:
        last = pd.Timestamp(b["rounds"][-1]["date"]).to_period("M") if b["rounds"] else pd.Timestamp(start).to_period("M")
        after = p.days[month > last]
        if not len(after):
            break
        if b["rounds"]:
            mark(b, p)                                                   # วันที่เหลือของเดือนก่อน
        begin(b, p, p.days[p.days < after[0]][-1], after[0], models)
    if b["rounds"]:
        mark(b, p)
    held = [x["symbol"] for x in b["rounds"][-1]["ai"]["picks"]] if b["rounds"] else []
    b["preview"], b["asOf"], b["verdict"] = signal(p, p.days[-1], held, models), str(p.days[-1].date()), verdict(b) if b["rounds"] else {"months": 0, "ai": {"result": "wait"}, "mix": {"result": "wait"}}
    save(json.loads(json.dumps(b), parse_float=lambda v: round(float(v), 6)), out)
    print("เดือน", len(b["rounds"]), "จุด", len(b["curve"]), "ถึง", b["asOf"], "ล่าสุด", [x["symbol"] for x in b["preview"]["ai"]], {x["symbol"]: round(x["weight"], 3) for x in b["preview"]["mix"]})
    return b

if __name__ == "__main__":
    live()
