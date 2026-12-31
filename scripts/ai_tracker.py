#!/usr/bin/env python3
"""ติดตามโมเดล LambdaRank กับข้อมูลใหม่โดยไม่ใช้เงินจริง เทียบกับ TDEX และการถือทั้งกลุ่ม

ใช้:  python scripts/ai_tracker.py      งานรายวัน เขียน public/data/ai.json

โมเดลและกติกาล็อกเมื่อ 31 ธันวาคม 2569 ห้ามแก้ไฟล์ใน scripts/ai และกติกาในไฟล์นี้ ถ้าอยากลองแบบใหม่ให้เริ่มพอร์ตใหม่อีกชื่อ
1. กลุ่มคือหุ้นไทย 100 ตัวที่มูลค่าซื้อขายกลางต่อเดือนใน 12 เดือนก่อนหน้าสูงสุด มีราคาอย่างน้อย 250 วัน คัดใหม่ต้นมกราคมและกรกฎาคม
2. สัญญาณแรกจากราคาปิด 30 ธันวาคม 2569 ครั้งต่อไปทุก 20 วันทำการ ซื้อขายที่ราคาเปิดวันทำการถัดไป
3. ถือ 20 ตัว เงินเท่ากัน ตัวเดิมอยู่ต่อถ้ายังติด 40 อันดับแรก
4. ค่าใช้จ่ายต่อข้าง 0.17% บวกครึ่งช่องราคา ปันผลหักภาษี 10% แล้วลงทุนต่อ
รอบที่งานรายวันไม่ได้รันจะคิดย้อนให้จากข้อมูลถึงวันสัญญาณเท่านั้น ผลที่จดแล้วไม่แก้
"""
import datetime as dt, json, os, sys
import numpy as np
import pandas as pd
from weekly_picks import ROOT, read, save
from dividend_basket import download, tidy
sys.path.insert(0, os.path.join(ROOT, "scripts", "ai"))

OUT, UNIVERSE = os.path.join(ROOT, "public", "data", "ai.json"), os.path.join(ROOT, "scripts", "ai", "universe.json")
START, STEP, HISTORY, TAX, MONEY = "2026-12-30", 20, 1201, 0.10, 100000.0
EXTRA = ["AOT", "ATP30", "BEM", "DMT", "S11", "SAV"]                    # หุ้นสามัญที่ไม่อยู่ใน data/thai_stocks.json

class Prices:
    """ตารางราคาที่ปรับแตกพาร์แล้วแต่ไม่ปรับปันผล วันหยุดถูกตัดออก"""
    def __init__(self, raw):
        since = {c["symbol"]: c["since"] for c in read("data", "set100.json") if c.get("since")}
        T = {}
        for s, h in raw.items():
            h = h[h.index >= since.get(s, "1900")]
            h = h[~h.index.duplicated() & (h["Close"] > 0)]
            if len(h):
                T[s] = tidy(h).assign(P=h["Close"].astype(float), Volume=h["Volume"].astype(float))
                T[s]["Volume"] /= T[s]["Close"] / T[s]["P"]
        get = lambda k: pd.DataFrame({s: h[k] for s, h in T.items()}).sort_index()
        C, V = get("Close"), get("Volume")
        self.days = C.index[(V > 0).sum(axis=1) >= 0.3 * C.notna().sum(axis=1)]
        self.has = C.reindex(self.days).notna()
        self.C, self.V = C.reindex(self.days).ffill(limit=60), V.reindex(self.days).fillna(0)
        self.last, self.P = C.reindex(self.days).ffill(), get("P").reindex(self.days).ffill()
        self.O = get("Open").reindex(self.days)
        self.O = self.O.where(self.has).fillna(self.last.shift())
        paid = get("Dividends").fillna(0).cumsum()                     # ปันผลของวันที่ถูกตัดออกยกไปวันถัดไป
        self.D, self.value = paid.reindex(self.days).diff().fillna(0), get("Value")

    def cost(self, day):
        """ค่าใช้จ่ายต่อข้างของหุ้นแต่ละตัว ณ วันสัญญาณ"""
        p = self.P.loc[day]
        tick = np.select([p < 2, p < 5, p < 10, p < 25, p < 100, p < 200, p < 400], [.01, .02, .05, .1, .25, .5, 1.], 2.)
        return (0.0017 + 0.5 * tick / p).fillna(0.0017)

    def path(self, s, day, known):
        """มูลค่าเงิน 1 บาทที่ซื้อตอนเปิดวัน day หุ้นที่ Yahoo ไม่มีข้อมูลแล้วใช้ค่าสุดท้ายที่จดไว้"""
        ix = self.days[self.days >= day]
        if s not in self.last:
            return pd.Series(1 + known.get(s, 0), ix)
        c = self.last[s]
        g = ((c + self.D[s] * (1 - TAX)) / c.shift()).reindex(ix)
        g.iloc[0] = c[ix[0]] / self.O.at[ix[0], s]
        return g.fillna(1).cumprod()

    def gap(self, s, day):
        """จากราคาปิดวันก่อนหน้าถึงราคาเปิดวัน day รวมปันผลที่ขึ้นเครื่องหมายวันนั้น"""
        if s not in self.last:
            return 1.0
        g = (self.O.at[day, s] + self.D.at[day, s] * (1 - TAX)) / self.last[s].shift()[day]
        return float(g) if g == g else 1.0

def half(day):
    return f"{day.year}H{1 if day.month < 7 else 2}"

def universe(period, pull):
    """กติกาข้อ 1 ใช้ข้อมูลก่อนวันแรกของครึ่งปีนั้นเท่านั้น"""
    a, names = pd.Timestamp(int(period[:4]), 1 if period[-1] == "1" else 7, 1), sorted({*read("data", "thai_stocks.json"), *EXTRA} - {"TDEX", "1DIV"})
    raw, lost = pull(names, str((a - pd.DateOffset(months=30)).date()))
    if len(lost) > 0.03 * len(names) or len(raw) < 0.8 * len(names):
        raise RuntimeError(f"ดึงราคาไม่พอสำหรับคัดกลุ่มใหม่ ได้ {len(raw)} พลาด {len(lost)}")
    p = Prices(raw)
    ok = p.has[p.days < a].sum()
    m = p.value[p.value.index < a].fillna(0).resample("ME").sum().iloc[-12:].median()
    return list(m[ok[ok >= 250].index].nlargest(100).index)

def signal(b, p, day):
    from lambdarank_live import choose, rank
    U = [s for s in b["universe"]["stocks"] if s in p.C]
    ix = p.days[p.days <= day][-HISTORY:]
    r = rank(p.C.loc[ix, U], p.V.loc[ix, U])
    held = list(b["rounds"][-1]["weights"]) if b["rounds"] else []
    names, at = choose(r.index, held), {s: i + 1 for i, s in enumerate(r.index)}
    L = read("data", "thai_stocks.json")
    who = lambda s: {"symbol": s, "name": L.get(s, [s, ""])[0], "sector": L.get(s, [s, ""])[1]}
    return {"signal": str(day.date()), "ranked": len(r), "group": U, "order": list(r.index[:40]), "late": bool((p.days > day).any()),
            "picks": [{**who(s), "rank": at[s], "price": float(p.P.at[day, s]), "stay": s in held} for s in sorted(names, key=at.get)]}

def rebalance(old, names, total, cost):
    """ปรับเป็นเงินเท่ากันทุกตัว คืน (เงินต่อหุ้นหลังหักค่าใช้จ่าย, ค่าใช้จ่าย)"""
    to = total / len(names)
    fee = sum(abs(to * (s in names) - old.get(s, 0)) * float(cost.get(s, 0.0017)) for s in {*names, *old})
    return {s: (total - fee) / len(names) for s in names}, fee

def begin(b, p, day):
    nx, old, sig = b.pop("next"), b["rounds"][-1] if b["rounds"] else None, None
    sig = pd.Timestamp(nx["signal"])
    cost, names, had, grp, tdex = p.cost(sig), [x["symbol"] for x in nx["picks"]], {}, {}, MONEY
    if old:
        d0, prev = pd.Timestamp(old["date"]), p.days[p.days < day][-1]
        now = lambda w, k: {s: float(v * p.path(s, d0, k)[prev] * p.gap(s, day)) for s, v in w.items()}
        had, grp, tdex = now(old["weights"], old["now"]), now(old["groupWeights"], old["groupNow"]), now({"TDEX": old["tdex"]}, {})["TDEX"]
        old["end"] = {"date": str(day.date()), "value": sum(had.values()), "group": sum(grp.values()), "tdex": tdex}
        for k in ("group", "groupWeights", "groupNow"):                  # เก็บรายละเอียดของทั้งกลุ่มไว้แค่รอบล่าสุด
            old.pop(k, None)
    w, fee = rebalance(had, names, sum(had.values()) or MONEY, cost)
    gw, _ = rebalance(grp, nx["group"], sum(grp.values()) or MONEY, cost)
    for x in nx["picks"]:
        x["open"] = float(p.O.at[day, x["symbol"]] * p.P.at[day, x["symbol"]] / p.last.at[day, x["symbol"]])
    b["rounds"].append({**nx, "date": str(day.date()), "out": [s for s in had if s not in names], "fee": fee, "weights": w, "groupWeights": gw, "tdex": tdex, "now": {}, "groupNow": {}})

def mark(b, p):
    """จดมูลค่าทุกวันถึงวันล่าสุดหรือวันสัญญาณถัดไป วันที่จดแล้วไม่แก้"""
    r = b["rounds"][-1]
    d0 = pd.Timestamp(r["date"])
    ix = p.days[p.days >= d0][:STEP]
    walk = lambda w, k: pd.DataFrame({s: p.path(s, d0, k) for s in w}).loc[ix]
    A, G, T = walk(r["weights"], r["now"]), walk(r["groupWeights"], r["groupNow"]), p.path("TDEX", d0, {}).loc[ix] * r["tdex"]
    a, g, done = (A * pd.Series(r["weights"])).sum(axis=1), (G * pd.Series(r["groupWeights"])).sum(axis=1), b["curve"][-1][0] if b["curve"] else ""
    b["curve"] += [[str(d.date()), float(a[d]), float(T[d]), float(g[d])] for d in ix if str(d.date()) > done]
    r["now"], r["groupNow"] = ((x.iloc[-1] - 1).to_dict() for x in (A, G))

def newey(x, L=6):
    e, n = np.asarray(x) - np.mean(x), len(x)
    v = (e @ e + 2 * sum((1 - k / (L + 1)) * (e[k:] @ e[:-k]) for k in range(1, L + 1))) / n
    return float(np.mean(x) / (v / n) ** .5) if v > 0 else 0.0

def verdict(curve, today):
    """เกณฑ์ที่เขียนไว้ก่อนมีข้อมูลใหม่ ตรวจครั้งแรกเมื่อครบ 36 เดือน แล้วทุก 12 เดือนจนครบ 10 ปี"""
    c = pd.DataFrame(curve, columns=["d", "ai", "tdex", "group"]).assign(d=lambda z: pd.to_datetime(z.d)).set_index("d")
    far = c.index[(c.ai - c.tdex) / MONEY <= -0.30]
    m = c.resample("ME").last()
    m = m[m.index <= pd.Timestamp(today) + pd.offsets.MonthEnd(0) if pd.Timestamp(today).is_month_end else m.index <= pd.Timestamp(today)]
    out = {"months": len(m), "result": "wait"}
    r = pd.concat([pd.DataFrame(MONEY, [m.index[0] - pd.offsets.MonthEnd(1)], m.columns), m]).pct_change().iloc[1:] if len(m) else m
    for n in range(36, min(len(m), 120) + 1, 12):
        z, t = m.iloc[n - 1], newey((r.ai - r.group).iloc[:n])
        out.update(checked=str(m.index[n - 1].date()), t=t, result="pass" if z.ai > z.group and z.ai > z.tdex and t >= 2 else "fail" if z.ai < z.group else "unsure")
        if out["result"] != "unsure":
            break
    if len(far) and out["result"] != "pass":
        out.update(result="fail", checked=str(far[0].date()), why="tdex")
    return out

def live(today=None, fetch=download, out=OUT, start=START, group=None):
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=7)))
    today = today or (now if now.hour >= 17 else now - dt.timedelta(days=1)).date()      # ก่อนตลาดปิด ราคาของวันนี้ยังไม่ใช่ราคาปิด
    def pull(names, since):
        got, lost = fetch(names, since)
        got = {s: h[h.index <= str(today)] for s, h in got.items()}
        return {s: h for s, h in got.items() if len(h)}, lost
    if os.path.exists(out):
        with open(out, encoding="utf-8") as f:
            b = json.load(f)
    else:
        with open(UNIVERSE, encoding="utf-8") as f:
            u = json.load(f)
        b = {"locked": "2026-12-31", "start": start, "step": STEP, "universe": group or {k: u[k] for k in ("period", "stocks")}, "rounds": [], "curve": []}
    def load():
        r = b["rounds"][-1] if b["rounds"] else {"weights": {}, "groupWeights": {}}
        need = {*b["universe"]["stocks"], *r["weights"], *r["groupWeights"], "TDEX"}
        raw, lost = pull(sorted(need), str((pd.Timestamp(b["start"] if not b["rounds"] else r["signal"]) - pd.DateOffset(days=int(HISTORY * 1.6))).date()))
        if lost or "TDEX" not in raw:
            raise RuntimeError("ดึงราคาไม่ครบ เก็บของเดิมไว้ " + " ".join(lost))
        return Prices(raw)
    p = load()
    if not b["rounds"] and "next" not in b:
        b["next"] = signal(b, p, pd.Timestamp(b["start"]))
        b["next"]["late"] = False
    while True:
        if "next" in b:
            after = p.days[p.days > b["next"]["signal"]]
            if not len(after):
                break
            begin(b, p, after[0])
        mark(b, p)
        later = p.days[p.days > b["rounds"][-1]["signal"]]
        if len(later) < STEP:
            b["left"] = STEP - len(later)
            break
        sig = later[STEP - 1]
        if half(sig) != b["universe"]["period"]:
            b["universe"] = {"period": half(sig), "stocks": universe(half(sig), pull)}
            p = load()
        b["next"] = signal(b, p, sig)
    b["asOf"] = str(p.days[-1].date())
    b["verdict"] = verdict(b["curve"], today) if b["curve"] else {"months": 0, "result": "wait"}
    save(json.loads(json.dumps(b), parse_float=lambda v: round(float(v), 6)), out)
    print("รอบ", len(b["rounds"]), "จุด", len(b["curve"]), "ถึง", b["asOf"], "รอบหน้า", [x["symbol"] for x in b.get("next", {}).get("picks", [])])
    return b

if __name__ == "__main__":
    live()
