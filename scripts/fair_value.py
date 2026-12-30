#!/usr/bin/env python3
"""ประเมินราคาที่ควรเป็นของหุ้นทุกตัวด้วยสูตรกำไรส่วนเกิน และเลือกหุ้นปันผลหนึ่งตัว เขียน public/data/fair.json

ใช้:  python scripts/fair_value.py           คำนวณใหม่จากไฟล์ใน public/data/fin ไม่ต่อเน็ต
      python scripts/fair_value.py --test    เพิ่มการทดสอบย้อนหลังว่าหุ้นที่ถูกกว่าสูตรให้ผลตอบแทนดีกว่าจริงไหม

สูตรคือ residual income แบบสามช่วงของ Frankel และ Lee (Journal of Accounting and Economics 1998)
ราคาที่ควรเป็น = มูลค่าทางบัญชี + มูลค่าปัจจุบันของกำไรส่วนที่เกินผลตอบแทนที่ผู้ถือหุ้นควรได้
Francis, Olsson และ Oswald (Journal of Accounting Research 2000) พบว่าวิธีนี้ใกล้ราคาตลาดกว่าการคิดลดปันผลและกระแสเงินสดอิสระ

ผลตอบแทนที่ผู้ถือหุ้นควรได้ = พันธบัตรรัฐบาลไทย 10 ปี + ส่วนชดเชยความเสี่ยงหุ้นไทยของ Damodaran ปรับปีละครั้งที่ RF กับ ERP
"""
import datetime as dt, math, os, sys
import numpy as np
import pandas as pd
from weekly_picks import BANKS, ROOT, audit, baht_rate, bars, dividends, get, load, read, save, table, ttm, usdthb

OUT, PLAN = (os.path.join(ROOT, "public", "data", f) for f in ("fair.json", "plan.json"))
# วันหยุดของตลาดปี 2570 จาก media.set.or.th/set/Documents/2026/Sep/SET_Calendar_2027.pdf ต้องเติมของปีถัดไปเมื่อประกาศ
CLOSED = {"2027-" + d for d in ("01-01", "02-22", "04-06", "04-13", "04-14", "04-15", "05-03", "05-04", "05-20", "06-03", "07-19", "07-28", "08-12", "10-13", "10-25", "12-06", "12-10", "12-31")}
RF, ERP, RATE_DATE = 0.0202, 0.0630, "2026-12-30"     # tradingeconomics.com 30 ธ.ค. 2026, Damodaran ม.ค. 2026 (Thailand Baa1)
R, SPAN = RF + ERP, 0.01                              # ช่วงราคาคิดจากผลตอบแทนที่ควรได้บวกลบ 1 จุด
KEEP_TOP = 3                                          # หุ้นปันผลที่เลือกไว้จะไม่เปลี่ยนตราบใดที่ยังอยู่ในสามอันดับแรก

def value(b, e, pay, r=R):
    """b มูลค่าทางบัญชีต่อหุ้น e กำไรต่อหุ้น pay สัดส่วนที่จ่ายปันผล กำไรต่อทุนคงที่สามปี หลังจากนั้นกำไรส่วนเกินไม่โต"""
    if b <= 0 or e <= 0:
        return None
    roe = e / b
    b1 = b * (1 + roe * (1 - pay))
    b2 = b1 * (1 + roe * (1 - pay))
    return b + (roe - r) * (b / (1 + r) + b1 / (1 + r) ** 2 + b2 / ((1 + r) ** 2 * r))

def growth(b, e, pay, cap=0.15):
    """กำไรที่โตได้ด้วยเงินของบริษัทเอง คือกำไรต่อทุนคูณส่วนที่ไม่ได้จ่ายเป็นปันผล ไม่ให้ติดลบและไม่เกิน cap ต่อปี"""
    return min(cap, max(0.0, e / b * (1 - pay))) if b > 0 else 0.0

def graham(b, e, pay, y):
    """สูตรของ Benjamin Graham ฉบับปี 1974 V = EPS x (8.5 + 2g) x 4.4 / Y โดย Y คือดอกเบี้ยหุ้นกู้ AAA และ g เป็นร้อยละต่อปี"""
    return e * (8.5 + 200 * growth(b, e, pay)) * 4.4 / (100 * y) if e > 0 and b > 0 else None

def need(b, e, pay, price):
    """กำไรต่อหุ้นที่ทำให้สูตรได้เท่าราคาวันนี้พอดี ใช้บอกว่ากำไรลดได้อีกเท่าไรก่อนที่ราคานี้จะไม่ถูกแล้ว"""
    lo, hi = 1e-6 * b, e
    for _ in range(60):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if (value(b, m, pay) or 0) < price else (lo, m)
    return hi

def short_life(b, e, pay, years=7):
    """กรณีระวังมาก กำไรส่วนเกินหมดไปหลังครบ years ปี ไม่คิดต่อไปเรื่อย ๆ"""
    roe, v = e / b, b
    for t in range(1, years + 1):
        v += (roe - R) * b / (1 + R) ** t
        b *= 1 + roe * (1 - pay)
    return v

def profit(a):
    k = "Net Income Common Stockholders"
    return k if k in a.index and a.loc[k].notna().sum() >= a.loc["Net Income"].notna().sum() else "Net Income"

def inputs(a, q, shares, rate, dps, pb_book=None):
    """กำไรที่ใช้คือค่ากลางของสามตัว สี่ไตรมาสล่าสุด ปีล่าสุด และค่าเฉลี่ยหลายปี กันกำไรพุ่งหรือทรุดชั่วคราว"""
    if a.empty or "Net Income" not in a.index:
        return None
    k = profit(a)
    ni, eq = a.loc[k].dropna(), get(q, "Stockholders Equity") or get(a, "Stockholders Equity")
    if not len(ni) or not eq or not shares:
        return None
    t = ttm(q, k) if k in q.index else ttm(q, "Net Income")
    three = [v * rate / shares for v in ([t] if t is not None else []) + [ni.iloc[-1], ni.mean()]]
    e, b = float(np.median(three)), eq * rate / shares
    if pb_book and pb_book < 0.85 * b:      # ส่วนของผู้ถือหุ้นรวมหุ้นกู้ด้อยสิทธิอยู่ด้วย ใช้มูลค่าต่อหุ้นที่ตัดออกแล้ว
        b = pb_book
    years = [float(v) * rate / shares for v in ni]
    swing = min(years) <= 0 or max(years) > 3 * min(years) or min(three) <= 0 or max(three) > 2 * min(three)
    return {"b": b, "e": e, "pay": min(1.0, max(0.0, dps / e)) if e > 0 else 0.0, "swing": bool(swing), "eps": three, "years": years}

def appraise(data, today, r=R, worth=value, rates=None):
    fx, rows = usdthb(), {}
    for s, (c, x) in data.items():
        qu, a, q = x["quote"], table(x["annual"]), table(x["quarterly"])
        price = (x.get("technical") or {}).get("close") or qu["price"]
        dps = dividends(x, today)
        shares = qu["marketCap"] / qu["price"] if qu.get("marketCap") and qu.get("price") else None
        i = inputs(a, q, shares, rates[s] if rates else baht_rate(x, a, fx), dps, qu["price"] / qu["pb"] if qu.get("pb") and qu["pb"] > 0 else None)
        v = i and worth(i["b"], i["e"], i["pay"], r)
        rows[s] = {"price": price, "dps": dps, "i": i, "v": v if v and v > 0 else None}
        if rows[s]["v"]:
            rows[s] |= {"lo": worth(i["b"], i["e"], i["pay"], r + SPAN), "hi": worth(i["b"], i["e"], i["pay"], r - SPAN), "gap": v / price - 1}
    return rows

def cash_cover(a, q, bank):
    """เงินสดอิสระเป็นกี่เท่าของปันผลที่จ่าย สี่ไตรมาสล่าสุด และปีล่าสุด ธนาคารไม่ใช้ตัวเลขนี้"""
    r = lambda f, d: f / -d if f is not None and d and d < 0 else None
    return None if bank else {"ttm": r(ttm(q, "Free Cash Flow"), ttm(q, "Cash Dividends Paid")), "year": r(get(a, "Free Cash Flow"), get(a, "Cash Dividends Paid")), "fy": a.columns[-1][:4]}

def by_year(x, today):
    """ปันผลรายปีปฏิทินห้าปีล่าสุดที่จบแล้ว ปีปัจจุบันนับเมื่อเข้าเดือนธันวาคม"""
    last = today.year if today.month == 12 else today.year - 1
    return {y: float(x["dividendsByYear"].get(str(y), 0)) for y in range(last - 4, last + 1)}

def dividend_scores(data, rows, set50, today):
    """คะแนนเต็ม 100 ส่วนลดจากราคาที่ควรเป็น 30 ปันผลที่ยั่งยืน 30 ความมั่นคง 30 อยู่ใน SET50 10
    ผ่านด่านก่อน คือถูกกว่าราคาที่ควรเป็น งบไม่ติดเรื่องร้ายแรงและติดเรื่องเล็กไม่เกินหนึ่ง จ่ายปันผลครบห้าปี และจ่ายไม่เกินกำไร"""
    out = []
    for s, (c, x) in data.items():
        r = rows[s]
        a, q = table(x["annual"]), table(x["quarterly"])
        if not r["v"] or r["gap"] <= 0 or r["i"]["e"] <= 0:
            continue
        flags = audit(a, q, c["sector"] in BANKS, c["sector"])
        d, i = by_year(x, today), r["i"]
        years = list(d.values())
        steady = min(r["dps"], float(np.median(years[-3:])))      # ตัดปันผลพิเศษออก
        pay = r["dps"] / i["e"]
        if any(h for h, _ in flags) or len(flags) > 1 or any("ปันผล" in t or "จุดสูงสุด" in t for _, t in flags) or min(years) <= 0 or pay > 1 or x["quote"]["marketCap"] < 1e10:
            continue
        cuts = sum(b < 0.95 * a_ for a_, b in zip(years, years[1:]))
        low = min(i["years"]) / max(i["years"]) if max(i["years"]) > 0 else 0
        part = {"gap": 30 * min(r["gap"], 0.6) / 0.6, "yield": 30 * float(np.clip((steady / r["price"] - 0.03) / 0.05, 0, 1)),
                "safe": 10 * float(np.clip((1 - pay) / 0.5, 0, 1)) + 10 * (1 - cuts / 4) + 10 * max(0.0, low), "set50": 10 if s in set50 else 0}
        out.append({"symbol": s, "score": sum(part.values()), "part": part, "price": r["price"], "fair": r["v"], "lo": r["lo"], "hi": r["hi"], "gap": r["gap"], "dps": r["dps"], "steady": steady, "yield": r["dps"] / r["price"],
                    "steadyYield": steady / r["price"], "payout": pay, "cuts": cuts, "low": low, "swing": i["swing"], "years": d, "flags": [t for _, t in flags], "set50": s in set50, "cover": cash_cover(a, q, c["sector"] in BANKS)})
    return sorted(out, key=lambda z: -z["score"])

def robust(cands, draws=5000):
    """สุ่มน้ำหนักของสี่ข้อหลายพันแบบ ดูว่าตัวไหนยังได้ที่หนึ่งบ่อยแค่ไหน"""
    full = np.array([30, 30, 30, 10])
    m = np.array([[c["part"][k] for k in ("gap", "yield", "safe", "set50")] for c in cands]) / full
    w = np.random.default_rng(1).dirichlet(np.ones(4) * 3, draws)
    top = (m @ w.T).argmax(axis=0)
    return {c["symbol"]: round(float((top == j).mean()), 3) for j, c in enumerate(cands)}

def history_test(data, worth, rate, start="2024-05-06", years=None):
    """ทุกสิ้นเดือน จัดอันดับส่วนลดจากสูตรด้วยงบปี ดอกเบี้ย ค่าเงิน และรายชื่อ SET100 ที่รู้ในวันนั้น แล้วดูผลตอบแทนรวมปันผลหลังจากนั้น"""
    import then
    P = pd.DataFrame({s: bars(x) for s, (_, x) in data.items()})
    days = P.index[P.index >= start][::4]
    A = {s: table(x["annual"]) for s, (_, x) in data.items()}
    out = {}
    for h in (26, 52):
        ic, spread, cheap, rich = [], [], [], []
        for d in days:
            k = P.index.get_loc(d) + h
            if k >= len(P):
                break
            end, z, inside = P.index[k], {}, then.members(d)
            for s, (_, x) in data.items():
                if s not in inside:
                    continue
                a = A[s][[c for c in A[s].columns if pd.Timestamp(c) + pd.Timedelta(days=120) <= d]] if not A[s].empty else A[s]
                p0, p1 = P.at[d, s], P.at[end, s]
                a = a.iloc[:, -years:] if years else a
                if a.shape[1] < 2 or p0 != p0 or p1 != p1:
                    continue
                i = inputs(a, pd.DataFrame(), get(a, "Ordinary Shares Number"), then.rate(x, d), dividends(x, d))
                v = i and worth(i["b"], i["e"], i["pay"], rate(d))
                if v and v > 0:
                    z[s] = (v / p0, (p1 + sum(y["amount"] for y in x["dividends"] if d < pd.Timestamp(y["date"]) <= end)) / p0 - 1)
            z = pd.DataFrame(z, index=["vp", "ret"]).T
            n = len(z) // 5
            o = z.sort_values("vp")["ret"]
            ic.append(z["vp"].rank().corr(z["ret"].rank())); cheap.append(o.iloc[-n:].mean()); rich.append(o.iloc[:n].mean())
        out[str(h)] = {"starts": len(ic), "ic": round(float(np.mean(ic)), 3), "icUp": round(float(np.mean(np.array(ic) > 0)), 2), "cheap": round(float(np.mean(cheap)), 4), "rich": round(float(np.mean(rich)), 4),
                       "win": round(float(np.mean(np.array(cheap) > np.array(rich))), 2), "separate": round(len(ic) * 4 / h, 1)}
    return out

def clean(v, n=4):
    if isinstance(v, dict):
        return {str(k): clean(x, n) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [clean(x, n) for x in v]
    return round(float(v), n) if isinstance(v, (float, np.floating)) and math.isfinite(v) else None if isinstance(v, (float, np.floating)) else v

def monthly_plan(as_of, cands, data):
    """แผนซื้อต้นเดือนหน้า คือหุ้นปันผลที่ผ่านเกณฑ์ทุกตัว เงินเท่ากัน เขียนทับทุกวันจนถึงวันสุดท้ายของเดือนนี้ พอราคาเข้าเดือนใหม่แล้วแผนของเดือนนั้นไม่ถูกแก้อีก"""
    try:
        months = read("public", "data", "plan.json")["months"]
    except FileNotFoundError:
        months = {}
    first = (pd.Timestamp(as_of) + pd.offsets.MonthBegin(1)).normalize()
    day = first
    while day.weekday() > 4 or str(day.date()) in CLOSED:
        day += pd.Timedelta(days=1)
    months[f"{first:%Y-%m}"] = {"asOf": as_of, "day": str(day.date()), "sure": str(first.year) in {d[:4] for d in CLOSED},
                                "picks": [{**{k: z[k] for k in ("symbol", "score", "price", "fair", "gap", "yield", "steadyYield", "payout", "swing", "flags")}, "sector": data[z["symbol"]][0]["sector"]} for z in cands]}
    return {"months": dict(sorted(months.items()))}

def main():
    import then
    data = load()
    today = pd.Timestamp(dt.datetime.now(dt.timezone(dt.timedelta(hours=7))).date())
    set50 = {c["symbol"] for c, _ in data.values() if c.get("set50")}
    as_of = max(x["technical"]["date"] for _, x in data.values() if x.get("technical"))
    rows = appraise(data, today)
    ok = {s: r for s, r in rows.items() if r["v"]}
    ratio = pd.Series({s: r["v"] / r["price"] for s, r in ok.items()})
    try:
        old = read("public", "data", "fair.json")
    except FileNotFoundError:
        old = {}
    c = dividend_scores(data, rows, set50, today)
    pick = None
    if c:
        before, top = old.get("dividend"), [z["symbol"] for z in c[:KEEP_TOP]]
        keep = before and before["symbol"] in top
        chosen = next(z for z in c if z["symbol"] == (before["symbol"] if keep else c[0]["symbol"]))
        i = rows[chosen["symbol"]]["i"]
        past = (before or {}).get("past", [])
        if before and not keep:
            past = [{**{k: before[k] for k in ("symbol", "since", "entry")}, "to": as_of, "exit": rows[before["symbol"]]["price"]}] + past
        pick = {**chosen, "past": past, "since": before["since"] if keep else as_of, "entry": before["entry"] if keep else chosen["price"], "robust": robust(c)[chosen["symbol"]],
                "eps": i["e"], "book": i["b"], "need": need(i["b"], i["e"], i["pay"], chosen["price"]), "short": short_life(i["b"], i["e"], i["pay"]), "count": len(c),
                "next": [{k: z[k] for k in ("symbol", "score", "part", "price", "fair", "gap", "yield", "steadyYield", "payout", "set50", "swing")} for z in c[:8]]}
    out = {"asOf": as_of, "rate": {"rf": RF, "erp": ERP, "r": R, "date": RATE_DATE}, "median": float(ratio.median()), "miss": float((ratio - 1).abs().median()), "cheap": int((ratio > 1).sum()), "count": len(ok),
           "rows": {s: {"v": round(r["v"], 2), "lo": round(r["lo"], 2), "hi": round(r["hi"], 2), "gap": r["gap"], "b": r["i"]["b"], "e": r["i"]["e"], "pay": r["i"]["pay"], "swing": r["i"]["swing"]} if r["v"] else {"v": None} for s, r in rows.items()},
           "dividend": pick, "test": history_test(then.load(), value, then.need) if "--test" in sys.argv else old.get("test")}
    save(clean(out), OUT)
    save(clean(monthly_plan(as_of, c, data)), PLAN)
    print(as_of, "ประเมินได้", len(ok), "ถูกกว่าสูตร", out["cheap"], "ค่ากลาง", round(out["median"], 2), "หุ้นปันผล", pick and pick["symbol"], "ทดสอบ", out["test"])

if __name__ == "__main__":
    main()
