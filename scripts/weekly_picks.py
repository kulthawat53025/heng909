#!/usr/bin/env python3
"""ตรวจงบแบบผู้สอบบัญชี ให้คะแนน และเลือกหุ้นที่น่าสนใจประจำสัปดาห์ เขียน public/data/picks.json

ใช้:  python scripts/weekly_picks.py            คิดคะแนน และเปลี่ยนรายชื่อเมื่อขึ้นสัปดาห์ใหม่
      python scripts/weekly_picks.py --force    เลือกใหม่ทันทีแม้ยังอยู่ในสัปดาห์เดิม
      python scripts/weekly_picks.py --test     เดินหน้าทีละสัปดาห์ตั้งแต่ปี 2024 ว่าถ้าทำตามรายชื่อจะได้เท่าไร เขียน public/data/backtest.json

ขั้นแรก ตรวจสัญญาณเตือนในงบ หุ้นที่ติดเรื่องร้ายแรง เรื่องเล็กตั้งแต่สองข้อ หรือกำไรที่อาจอยู่จุดสูงสุดของรอบ ไม่เข้ารอบ
ขั้นที่สอง ให้คะแนนสี่ด้านเท่ากัน คือ คุณภาพ ราคา แนวโน้มกำไร และแรงส่งของราคา เทียบกันเองใน SET100
ขั้นที่สาม เลือก 8 ตัวแรก ไม่เกินสองตัวต่อหมวด ข้อมูลทั้งหมดอยู่ในไฟล์ public/data/fin ไม่ต่อเน็ต
"""
import datetime as dt, json, math, os, re, sys
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data", "picks.json")
TEST = os.path.join(ROOT, "public", "data", "backtest.json")
BANKS = {"Banking", "Finance & Securities", "Insurance"}
PICK, PER_SECTOR, MAX_FLAGS, HISTORY = 8, 2, 1, 104
MIN_CAP_B = 10

def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)

def table(st):
    """งบหนึ่งชุดเป็นตาราง แถวคือรายการ คอลัมน์คือวันสิ้นงวดจากเก่าไปใหม่"""
    out = {}
    for part in st.values():
        for r in part["rows"]:
            for d, v in zip(part["periods"], r["values"]):
                if v is not None:
                    out.setdefault(r["key"], {})[d] = float(v)
    if "Net Income" not in out and "Net Income Common Stockholders" in out:      # Yahoo ไม่มีบรรทัดกำไรสุทธิของบางบริษัท เช่น GFPT
        out["Net Income"] = dict(out["Net Income Common Stockholders"])
    return pd.DataFrame(out).T.sort_index(axis=1) if out else pd.DataFrame()

def get(t, k, i=-1):
    try:
        v = float(t.loc[k].iloc[i])
        return v if math.isfinite(v) else None
    except (KeyError, IndexError):
        return None

def ratio(a, b):
    return a / b if a is not None and b not in (None, 0) else None

def ttm(q, k):
    """รวมสี่ไตรมาสล่าสุด ต้องครบและต่อเนื่อง"""
    if k not in q.index or q.shape[1] < 4 or q.loc[k].iloc[-4:].isna().any():
        return None
    c = pd.to_datetime(q.columns[-4:])
    return float(q.loc[k].iloc[-4:].sum()) if (c[-1] - c[0]).days < 290 else None

def normal(a, q):
    """กำไรที่ใช้วัดความถูกแพง คือค่าที่ต่ำกว่าระหว่างสี่ไตรมาสล่าสุดกับค่าเฉลี่ยหลายปี กันหุ้นวัฏจักรที่กำไรอยู่จุดสูงสุด
    คืน (กำไรที่ใช้, สี่ไตรมาสล่าสุด, ค่าเฉลี่ยรายปี)"""
    ni = a.loc["Net Income"].dropna() if "Net Income" in a.index else pd.Series(dtype=float)
    t = ttm(q, "Net Income")
    t = t if t is not None else (float(ni.iloc[-1]) if len(ni) else None)
    avg = float(ni.mean()) if len(ni) >= 3 else None
    return (min(t, avg) if None not in (t, avg) else t), t, avg

def baht_rate(x, a, fx):
    """บางบริษัท Yahoo ระบุสกุลงบเป็นดอลลาร์แต่ให้ตัวเลขเป็นบาท จึงเทียบกับ P/BV ว่าแบบไหนตรงกว่า"""
    c, eq, pb, cap = x["quote"].get("financialCurrency"), get(a, "Stockholders Equity"), x["quote"].get("pb"), x["quote"].get("marketCap")
    if c == "THB" or not c:
        return 1.0
    if eq and eq > 0 and pb and pb > 0:
        return min((1.0, fx), key=lambda r: abs(math.log(eq * r * pb / cap)))
    return fx

def revenue(a):
    """รายได้รวม ถ้า Yahoo ไม่มีหรือให้ค่าที่ไม่ถึงครึ่งของรายได้จากการดำเนินงาน เช่น BTG ใช้รายได้จากการดำเนินงานแทน"""
    none = pd.Series(np.nan, index=a.columns)
    t, o = (a.loc[k] if k in a.index else none for k in ("Total Revenue", "Operating Revenue"))
    return t.where(~(t.isna() | (t < 0.5 * o)), o).dropna()

def audit(a, q, bank, sector=""):
    """สัญญาณเตือนในงบ คืน [(ร้ายแรงไหม, ข้อความ)]"""
    f = []
    add = lambda hard, text: f.append((hard, text))
    ni = a.loc["Net Income"].dropna() if "Net Income" in a.index else pd.Series(dtype=float)
    eq = get(a, "Stockholders Equity")
    if eq is not None and eq <= 0:
        add(True, "ส่วนของผู้ถือหุ้นติดลบ")
    if len(ni) and ni.iloc[-1] <= 0:
        add(True, "ปีล่าสุดขาดทุนสุทธิ")
    elif (ni < 0).any():
        add(False, "เคยขาดทุนใน 4 ปีที่ผ่านมา")
    t = ttm(q, "Net Income")
    if t is not None and t <= 0:
        add(True, "สี่ไตรมาสล่าสุดรวมกันขาดทุน")
    sh = a.loc["Ordinary Shares Number"].dropna() if "Ordinary Shares Number" in a.index else pd.Series(dtype=float)
    if len(sh) >= 2 and sh.iloc[-1] / sh.iloc[0] > 1.10:
        add(False, f"จำนวนหุ้นเพิ่มขึ้น {100 * (sh.iloc[-1] / sh.iloc[0] - 1):.0f}% ในช่วงงบที่มี")
    unusual, pre = get(a, "Total Unusual Items"), get(a, "Pretax Income")
    if not bank and unusual is not None and pre and pre > 0 and unusual / pre > 0.30:
        add(unusual / pre > 0.50, f"กำไรก่อนภาษี {100 * unusual / pre:.0f}% มาจากรายการพิเศษ")
    _, now, mean = normal(a, q)
    if now and mean and mean > 0 and now > 2 * mean:
        add(False, f"กำไรสี่ไตรมาสล่าสุดเป็น {now / mean:.1f} เท่าของค่าเฉลี่ยหลายปี อาจอยู่จุดสูงสุดของรอบ")
    if bank:
        e, ta = get(a, "Stockholders Equity"), get(a, "Total Assets")
        if e and ta and e / ta < 0.07:
            add(False, f"ทุนต่อสินทรัพย์เพียง {100 * e / ta:.1f}%")
        return f
    three = [k for k in a.columns[-3:]]
    both = [(a.at["Operating Cash Flow", c], a.at["Net Income", c]) for c in three if {"Operating Cash Flow", "Net Income"} <= set(a.index)]
    both = [(x, y) for x, y in both if x == x and y == y]
    if len(both) >= 2:
        cfo, n = sum(x for x, _ in both), sum(y for _, y in both)
        if cfo <= 0:
            # ผู้พัฒนาอสังหาฯ ซื้อที่ดินผ่านเงินสดดำเนินงาน ติดลบได้ช่วงขยายโครงการ จึงนับเป็นเรื่องเล็ก
            add(sector != "Property Development", f"เงินสดจากการดำเนินงานรวม {len(both)} ปีติดลบ")
        elif n > 0 and cfo / n < 0.8:
            add(False, f"กำไรกลายเป็นเงินสดแค่ {100 * cfo / n:.0f}% ในรอบ {len(both)} ปี")
    cov = ratio(get(a, "EBIT"), abs(get(a, "Interest Expense") or 0) or None)
    if cov is not None and cov < 1.5:
        add(True, f"กำไรพอจ่ายดอกเบี้ยแค่ {cov:.1f} เท่า")
    elif cov is not None and cov < 3:
        add(False, f"กำไรครอบคลุมดอกเบี้ยแค่ {cov:.1f} เท่า")
    ebitda = (get(a, "EBIT") or 0) + (get(a, "Depreciation And Amortization") or 0)
    debt, cash = get(a, "Total Debt"), get(a, "Cash And Cash Equivalents")
    if debt is not None and cash is not None and ebitda > 0 and (debt - cash) / ebitda > 5:
        add(False, f"หนี้สุทธิสูงถึง {(debt - cash) / ebitda:.1f} เท่าของ EBITDA")
    cr = ratio(get(a, "Current Assets"), get(a, "Current Liabilities"))
    if cr is not None and cr < 0.7:
        add(False, f"สินทรัพย์หมุนเวียนมีแค่ {cr:.2f} เท่าของหนี้ระยะสั้น")
    rev = revenue(a)
    inv = a.loc["Inventory"].dropna() if "Inventory" in a.index else pd.Series(dtype=float)
    if len(rev) >= 2 and len(inv) >= 2 and inv.iloc[-2] > 0 and inv.iloc[-1] / (get(a, "Total Assets") or 1e30) > 0.05:
        gi, gr = inv.iloc[-1] / inv.iloc[-2] - 1, rev.iloc[-1] / rev.iloc[-2] - 1
        if gi > gr + 0.20:
            add(False, f"สินค้าคงเหลือเพิ่ม {100 * gi:.0f}% แต่รายได้เปลี่ยน {100 * gr:+.0f}%")
    gw = ratio(get(a, "Goodwill And Other Intangible Assets"), eq)
    if gw is not None and eq > 0 and gw > 1:
        add(False, f"ค่าความนิยมและสินทรัพย์ไม่มีตัวตนเป็น {gw:.1f} เท่าของทุน")
    if {"Free Cash Flow", "Cash Dividends Paid"} <= set(a.index):
        c = a[three].loc[["Free Cash Flow", "Cash Dividends Paid"]].dropna(axis=1)
        if c.shape[1] >= 3 and c.loc["Free Cash Flow"].sum() < 0 and c.loc["Cash Dividends Paid"].sum() < 0:
            add(False, "จ่ายปันผลทั้งที่กระแสเงินสดอิสระรวม 3 ปีติดลบ")
    return f

def metrics(a, q, px, cap, fx, dps, bank):
    """ตัวเลขดิบสี่ด้าน cap เป็นบาท fx แปลงสกุลงบเป็นบาท px คือราคาปิดรายสัปดาห์"""
    ni = ttm(q, "Net Income") or get(a, "Net Income")
    norm = normal(a, q)[0]
    eq = get(q, "Stockholders Equity") or get(a, "Stockholders Equity")
    fcf = ttm(q, "Free Cash Flow")
    fcf = get(a, "Free Cash Flow") if fcf is None else fcf
    ta, last = get(a, "Total Assets"), get(a, "Net Income")
    avg = lambda k, d: (lambda v: float(v.mean()) if len(v) else None)((a.loc[k] / a.loc[d]).dropna()) if {k, d} <= set(a.index) else None
    m = {"roe": ratio(norm, eq), "roeAvg": avg("Net Income", "Stockholders Equity"),
         "ey": ratio(norm * fx if norm is not None else None, cap), "peTtm": ratio(cap, ni * fx) if ni and ni > 0 else None, "by": ratio(eq * fx if eq is not None else None, cap),
         "fcfy": None if bank else ratio(fcf * fx if fcf is not None else None, cap), "dy": ratio(dps, float(px.iloc[-1])),
         "growth": (ni - last) / abs(last) if ni is not None and last else None, "qyoy": None,
         "accrual": None if bank or None in (get(a, "Operating Cash Flow"), last, ta) else (get(a, "Operating Cash Flow") - last) / ta}
    if "Net Income" in q.index and q.shape[1] >= 5:
        n0, n1 = q.loc["Net Income"].iloc[-1], q.loc["Net Income"].iloc[-5]
        if n0 == n0 and n1 == n1 and n1 != 0:
            m["qyoy"] = float((n0 - n1) / abs(n1))
    p = px.values
    m["mom"] = p[-5] / p[-53] - 1 if len(p) >= 53 else None      # 12 เดือน เว้นเดือนล่าสุด
    m["trend"] = p[-1] / p[-40:].mean() - 1 if len(p) >= 40 else None
    return m

SIDES = {"quality": ("roe", "roeAvg", "accrual"), "value": ("ey", "by", "fcfy", "dy"), "earnings": ("growth", "qyoy"), "momentum": ("mom", "trend")}

def score(df):
    """จัดอันดับเทียบกันเองเป็น 0 ถึง 100 ในแต่ละตัวเลข แล้วเฉลี่ยในด้าน และเฉลี่ยสี่ด้าน"""
    r = df[[k for ks in SIDES.values() for k in ks]].astype(float).rank(pct=True) * 100
    out = pd.DataFrame({s: r[list(ks)].mean(axis=1) for s, ks in SIDES.items()})
    out["total"] = out.mean(axis=1, skipna=False)
    return out

def bars(x, k=1):
    """ราคารายสัปดาห์ k=1 คือราคาปิด k=2 คือราคาเปิด"""
    s = pd.Series({pd.Timestamp(p[0]): float(p[k]) for p in x["priceWeekly"]}).sort_index()
    return s[~s.index.duplicated(keep="last")]

def dividends(x, end):
    lo = end - pd.Timedelta(days=365)
    return sum(d["amount"] for d in x["dividends"] if lo < pd.Timestamp(d["date"]) <= end)

def usdthb():
    try:
        return read("public", "data", "factor_history.json")["series"]["usdthb"]["points"][-1][1]
    except (FileNotFoundError, KeyError, IndexError):
        return 33.0

def eligible(df):
    return df[(df["hard"] == 0) & ~df["peak"].astype(bool) & (df["flags"] <= MAX_FLAGS) & (df["cap"] >= MIN_CAP_B * 1e9)].dropna(subset=["total"])

def choose(df):
    ok = eligible(df).sort_values("total", ascending=False)
    n, out = {}, []
    for s, r in ok.iterrows():
        if n.get(r["sector"], 0) < PER_SECTOR:
            n[r["sector"]] = n.get(r["sector"], 0) + 1
            out.append(s)
        if len(out) == PICK:
            break
    return out

def backtest(data, tdex, cost=0.0025, start="2024-05-06", years=None):
    """เดินหน้าทีละสัปดาห์ ใช้ราคาปิดของสัปดาห์ก่อนกับงบปีที่ออกแล้ว (นับ 4 เดือนหลังสิ้นปี) เลือก 8 ตัว ซื้อที่ราคาเปิดต้นสัปดาห์ถัดไป แล้วเปลี่ยนชุดที่ราคาเปิดของสัปดาห์ต่อไป
    รวมปันผลที่ขึ้น XD ระหว่างถือ หักค่าซื้อขายตามจำนวนหุ้นที่เปลี่ยนจริง เทียบกับ TDEX และการถือทุกตัวเท่ากัน
    data มาจาก then.load() ใช้รายชื่อ SET100 และค่าเงินของสัปดาห์นั้น ไม่มีงบไตรมาสย้อนหลังพอ จึงใช้แค่งบปี
    years จำกัดให้ใช้งบล่าสุดกี่ปี ไม่ใส่คือใช้ทุกปีที่มี
    คืน (ตารางผลรายสัปดาห์, ผลตอบแทนรายหุ้นของทุกตัวที่มีสิทธิ์ถูกเลือกในสัปดาห์นั้น)"""
    import then
    both = {s: x for s, (_, x) in data.items()} | {"TDEX": tdex}
    P, O = (pd.DataFrame({s: bars(x, k) for s, x in both.items()}) for k in (1, 2))
    monday = lambda i: i - pd.to_timedelta(i.weekday, unit="D")
    P.index, O.index = monday(P.index), monday(O.index)
    A = {s: (table(x["annual"]), c["sector"], x) for s, (c, x) in data.items()}
    xd = {s: [(pd.Timestamp(d["date"]), d["amount"]) for d in x["dividends"]] for s, x in both.items()}
    days, res, each, held = P.index[P.index >= start], [], {}, set()
    none = pd.DataFrame()
    for i, d in enumerate(days[:-1]):
        buy, sell = days[i + 1], days[i + 2] if i + 2 < len(days) else None
        end = O.loc[sell] if sell is not None else P.loc[buy]
        got = lambda s: sum(v for t, v in xd[s] if buy <= t and (sell is None or t < sell))
        rows, inside = {}, then.members(buy)
        for s, (a, sector, x) in A.items():
            if s not in inside:
                continue
            a = a[[c for c in a.columns if pd.Timestamp(c) + pd.Timedelta(days=120) <= d]] if not a.empty else a
            a = a.iloc[:, -years:] if years else a
            px = P[s].loc[:d].dropna()
            sh = get(a, "Ordinary Shares Number") if a.shape[1] >= 2 else None
            if not sh or len(px) < 53 or px.index[-1] != d or "Net Income" not in a.index:
                continue
            bank, cap = sector in BANKS, sh * px.iloc[-1]
            fl = audit(a, none, bank, sector)
            g = a.loc["Net Income"].dropna()
            r = metrics(a, none, px, cap, then.rate(x, buy), dividends(x, d), bank)
            r["growth"] = (g.iloc[-1] - g.iloc[-2]) / abs(g.iloc[-2]) if len(g) > 1 and g.iloc[-2] else None
            rows[s] = {**r, "sector": sector, "cap": cap, "peak": any("จุดสูงสุด" in t for _, t in fl), "flags": len(fl), "hard": sum(h for h, _ in fl)}
        df = pd.DataFrame(rows).T
        df = df.join(score(df))
        p = choose(df)
        f = pd.Series({s: (end[s] + got(s)) / O.at[buy, s] - 1 for s in [*rows, "TDEX"]})
        t = f[list(rows)].dropna()
        fee = cost * 2 * len(set(p) - held) / PICK
        q = df["total"].astype(float).dropna().index.intersection(t.index)
        res.append({"d": buy, "names": p, "pick": f[p].mean() - fee, "fee": fee, "all": t.mean(), "tdex": f["TDEX"], "ok": list(eligible(df).index),
                    "ic": float(df.loc[q, "total"].astype(float).rank().corr(t[q].rank())), "failed": t[[s for s in t.index if rows[s]["hard"]]].mean(), "turn": len(set(p) - held) / PICK})
        each[buy] = t
        held = set(p)
    return pd.DataFrame(res).set_index("d"), pd.DataFrame(each).T

def summary(r, each, draws=5000):
    """สรุปผลเดินหน้า และเทียบกับการสุ่มหยิบ 8 ตัวจากหุ้นชุดเดียวกันทุกสัปดาห์โดยเสียค่าซื้อขายเท่ากัน"""
    t = lambda x: round(float(x.mean() / x.std() * math.sqrt(len(x))), 2)
    total = lambda x: float((1 + x).prod() - 1)
    rng, luck = np.random.default_rng(1), np.ones(draws)
    for (_, e), fee in zip(each.iterrows(), r["fee"]):
        v = e.dropna().values
        luck *= 1 + v[rng.random((draws, len(v))).argpartition(PICK, axis=1)[:, :PICK]].mean(axis=1) - fee
    names = sorted({s for p in r["names"] for s in p})
    part = pd.Series({s: sum(each.at[d, s] / PICK for d, p in r["names"].items() if s in p) for s in names}).sort_values(ascending=False)
    curve = (1 + r[["pick", "tdex", "all"]]).cumprod()
    return {"from": str(r.index[0].date()), "to": str(r.index[-1].date()), "weeks": len(r), **{k: round(total(r[k]), 4) for k in ("pick", "all", "tdex", "failed")},
            "perYear": {k: round((1 + total(r[k])) ** (52 / len(r)) - 1, 4) for k in ("pick", "all", "tdex")},
            "drop": {k: round(float((curve[k] / curve[k].cummax().clip(lower=1) - 1).min()), 4) for k in curve},
            "t": t(r["pick"] - r["tdex"]), "tAll": t(r["pick"] - r["all"]), "win": round(float((r["pick"] > r["tdex"]).mean()), 3), "up": round(float((r["pick"] > 0).mean()), 3),
            "luck": {"beat": round(float((luck - 1 < total(r["pick"])).mean()), 3), "mid": round(float(np.median(luck)) - 1, 4)},
            "best": [{"symbol": s, "add": round(float(v), 4), "weeks": sum(s in p for p in r["names"])} for s, v in part.head(5).items()],
            "worst": [{"symbol": s, "add": round(float(v), 4), "weeks": sum(s in p for p in r["names"])} for s, v in part.tail(3)[::-1].items()],
            "years": {str(y): {k: round(total(g[k]), 4) for k in ("pick", "all", "tdex", "failed")} for y, g in r.groupby(r.index.year)},
            "list": [[str(d.date()), round(float(x["pick"]), 5), round(float(x["tdex"]), 5), round(float(x["all"]), 5), x["names"]] for d, x in r.iterrows()]}

def fetch_tdex(period="4y"):
    """กองทุน TDEX แทนตลาด ราคาเปิดและปิดรายสัปดาห์กับปันผล Yahoo บางครั้งส่งปันผลก้อนเดียวกันมาสองวัน จึงตัดตัวซ้ำ"""
    import yfinance as yf
    from fetch_financials import daily, retry, weekly_bars
    def pull():
        h = daily(yf.Ticker("TDEX.BK"), period)
        dv = yf.Ticker("TDEX.BK").dividends
        if h is None or h.empty:
            raise RuntimeError("ไม่มีราคา TDEX")
        return h, dv
    h, dv = retry(pull)
    out = []
    for d, v in dv.items():
        d = str(pd.Timestamp(d).date())
        if not (out and out[-1]["amount"] == float(v) and (pd.Timestamp(d) - pd.Timestamp(out[-1]["date"])).days < 30):
            out.append({"date": d, "amount": float(v)})
    return {"priceWeekly": weekly_bars(h), "dividends": out}

def load():
    return {c["symbol"]: (c, read("public", "data", "fin", c["symbol"] + ".json")) for c in read("data", "set100.json")}

def frame(data):
    rows, why = {}, {}
    fx = usdthb()
    for s, (c, x) in data.items():
        a, q, px, bank = table(x["annual"]), table(x["quarterly"]), bars(x), c["sector"] in BANKS
        if a.empty or len(px) < 53 or not x["quote"].get("marketCap"):
            continue
        flags = audit(a, q, bank, c["sector"])
        rate = baht_rate(x, a, fx)
        rows[s] = {**metrics(a, q, px, x["quote"]["marketCap"], rate, dividends(x, pd.Timestamp.today().normalize()), bank),
                   "sector": c["sector"], "cap": x["quote"]["marketCap"], "price": (x.get("technical") or {}).get("close") or x["quote"]["price"],
                   "rsi": (x.get("technical") or {}).get("rsi14"), "peak": any("จุดสูงสุด" in t for _, t in flags), "flags": len(flags), "hard": sum(h for h, _ in flags), "fy": a.columns[-1], "fq": q.columns[-1] if q.shape[1] else None}
        why[s] = flags
    df = pd.DataFrame(rows).T
    return df.join(score(df)), why

def words(r, df):
    """เหตุผลสั้น ๆ จากตัวเลขที่เด่นเทียบกับทั้ง SET100"""
    v = lambda k: float(r[k]) if r[k] is not None and r[k] == r[k] else None
    top = lambda k: v(k) is not None and (df[k].astype(float) < v(k)).mean() >= 0.7
    out = []
    if top("ey") and v("ey") > 0:
        out.append(f"ราคาต่อกำไร {1 / v('ey'):.1f} เท่า ถูกกว่าหุ้นส่วนใหญ่")
    elif top("by"):
        out.append(f"ราคาต่อมูลค่าทางบัญชี {1 / v('by'):.2f} เท่า ต่ำกว่าหุ้นส่วนใหญ่")
    if v("roe") is not None and v("roe") >= 0.12 and v("roe") < 1:
        out.append(f"กำไรต่อทุน {100 * v('roe'):.0f}% ต่อปี")
    if v("qyoy") is not None and 0.05 <= v("qyoy") < 5:
        out.append(f"กำไรไตรมาสล่าสุดโต {100 * v('qyoy'):.0f}% จากปีก่อน")
    elif v("growth") is not None and 0.05 <= v("growth") < 5:
        out.append(f"กำไรสี่ไตรมาสล่าสุดสูงกว่าปีก่อน {100 * v('growth'):.0f}%")
    if top("fcfy"):
        out.append(f"กระแสเงินสดอิสระ {100 * v('fcfy'):.0f}% ของมูลค่าบริษัท")
    if v("dy") is not None and v("dy") >= 0.045:
        out.append(f"ปันผลย้อนหลัง 12 เดือน {100 * v('dy'):.1f}%")
    if top("mom"):
        out.append(f"ราคาขึ้น {100 * v('mom'):.0f}% ในรอบปีก่อนหน้า แรงกว่าหุ้นส่วนใหญ่")
    return out[:4]

def caution(sym, r):
    """ส่วนที่เตือนความเสี่ยงในบทวิเคราะห์ของหน้าบริษัท"""
    try:
        text = read("public", "data", "research", sym + ".json").get("analysis_th") or ""
    except FileNotFoundError:
        text = ""
    m = re.search(r"(ความเสี่ยงคือ|ความเสี่ยงหลัก|จุดที่ต้องระวัง|ข้อควรระวัง|ข้อจำกัด|จุดอ่อน|สิ่งที่ต้อง|สิ่งที่ควร|แต่ธุรกิจ|แต่ก็).*", text)
    rsi = r["rsi"]
    return (m.group(0) if m else "", "RSI เกิน 70 ราคาขึ้นมาแรงในช่วงสั้น" if rsi and rsi > 70 else "")

def hold_week(now):
    """สัปดาห์ที่รายชื่อนี้ใช้ เลือกตั้งแต่ปิดตลาดวันศุกร์เป็นของสัปดาห์ถัดไป"""
    day = now.date()
    after = now.weekday() > 4 or (now.weekday() == 4 and now.hour >= 17)
    return day + dt.timedelta(days=(7 if after else 0) - day.weekday())

def last_market():
    return read("public", "data", "factor_history.json")["series"]["stock_market"]["points"][-1][1]

def market_paid(since, to):
    """ปันผลของ TDEX ที่ขึ้น XD ระหว่างถือ ตลาดต้องนับปันผลเหมือนหุ้นที่เลือก"""
    global _paid
    try:
        _paid = _paid if _paid is not None else fetch_tdex()["dividends"]
    except Exception as e:
        print("ดึงปันผล TDEX ไม่สำเร็จ รอบนี้ยังไม่นับปันผลของตลาด", e)
        return 0.0
    return sum(d["amount"] for d in _paid if since < d["date"] <= to)
_paid = None

def track(entry, price_of, divs, market, paid):
    """ผลตอบแทนตั้งแต่วันเลือก รวมปันผลที่ขึ้น XD ระหว่างถือ เทียบกับ TDEX"""
    got = [price_of[p["symbol"]] / p["entry"] - 1 + divs(p["symbol"], entry["asOf"]) / p["entry"] for p in entry["picks"] if p["symbol"] in price_of]
    return {"ret": round(float(np.mean(got)), 4) if got else None, "market": round((market + paid) / entry["marketEntry"] - 1, 4)}

def write(data, force, now=None):
    df, why = frame(data)
    now = now or dt.datetime.now(dt.timezone.utc)
    price_of = {s: float(r["price"]) for s, r in df.iterrows()}
    as_of = max(x["technical"]["date"] for _, x in data.values() if x.get("technical"))
    week = str(hold_week(now.astimezone(dt.timezone(dt.timedelta(hours=7)))))
    divs = lambda s, since: sum(d["amount"] for d in data[s][1]["dividends"] if since < d["date"] <= as_of)
    try:
        old = read("public", "data", "picks.json")
    except FileNotFoundError:
        old = None
    market = last_market()
    history = old["history"] if old else []
    if old and (old["week"] == week and not force):
        cur = {k: old[k] for k in ("week", "asOf", "marketEntry", "picks")}
    else:
        if old and old["week"] != week:
            history = [{k: old[k] for k in ("week", "asOf", "marketEntry")} | {"picks": [{"symbol": p["symbol"], "entry": p["entry"]} for p in old["picks"]],
                       "to": as_of, **track(old, price_of, divs, market, market_paid(old["asOf"], as_of))}] + history
        before = {p["symbol"] for p in old["picks"]} if old else set()
        cur = {"week": week, "asOf": as_of, "marketEntry": market, "picks": []}
        for s in choose(df):
            r = df.loc[s]
            risk, extra = caution(s, r)
            cur["picks"].append({"symbol": s, "new": bool(old) and s not in before, "entry": price_of[s], "score": round(float(r["total"]), 1),
                                 "sides": {k: round(float(r[k])) for k in SIDES}, "why": words(r, df), "flags": [t for _, t in why[s]] + ([extra] if extra else []), "risk": risk, "fq": r["fq"] or r["fy"]})
    def rest(rows, key):
        return [{"symbol": s, "score": round(float(df.loc[s, "total"]), 1) if df.loc[s, "total"] == df.loc[s, "total"] else None, "flags": [t for h, t in why[s] if key(h, t)]} for s in rows]
    order = df.sort_values("total", ascending=False)
    peak = [s for s in order.index if df.at[s, "hard"] == 0 and any("จุดสูงสุด" in t for _, t in why[s])]
    hard = [s for s in order.index if df.at[s, "hard"] > 0]
    out = {**cur, "updatedAt": f"{now:%Y-%m-%dT%H:%MZ}", "priceDate": as_of, "now": {p["symbol"]: price_of.get(p["symbol"]) for p in cur["picks"]},
           "result": track(cur, price_of, divs, market, market_paid(cur["asOf"], as_of)), "counts": {"all": len(df), "passed": int(len(eligible(df))), "hard": len(hard)},
           "peak": rest(peak, lambda h, t: "จุดสูงสุด" in t), "hard": rest(hard, lambda h, t: True), "history": history[:HISTORY]}
    save(out)
    print(week, [p["symbol"] for p in cur["picks"]], out["result"], out["counts"])

def save(out, path=OUT):
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    os.replace(path + ".tmp", path)

if __name__ == "__main__":
    data = load()
    if "--test" in sys.argv:
        import then
        r, each = backtest(then.load(), fetch_tdex())
        test = summary(r, each)
        print(json.dumps({k: v for k, v in test.items() if k != "list"}, ensure_ascii=False, indent=1), "turnover", round(r["turn"].mean(), 2), "IC", round(r["ic"].mean(), 3))
        save(test, TEST)
    else:
        write(data, "--force" in sys.argv)
