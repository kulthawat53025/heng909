#!/usr/bin/env python3
"""ทดสอบย้อนหลังเพิ่มเติม รันด้วยมือ เขียน public/data/tests.json

ใช้:  python scripts/more_tests.py

1. ซื้อแค่ตัวคะแนนสูงสุดหนึ่งตัว สองตัว หรือแปดตัวทุกสัปดาห์ ทั้งแบบตั้งขายเมื่อกำไร 1% และไม่ตั้ง
2. ซื้อตัวที่ถูกที่สุดตามสูตรราคาสองสูตรด้วยวิธีเดียวกัน สูตรกำไรส่วนเกินที่เว็บใช้ กับสูตรของ Graham
3. ซื้อหุ้นปันผลที่เลือกปีละครั้งทุกเดือนต่อเนื่องหลายปี โดยแต่ละปีใช้แค่งบและตัวเลขที่ออกแล้วในวันนั้น
"""
import math, os
import numpy as np
import pandas as pd
import fair_value as fv
from weekly_picks import ROOT, backtest, baht_rate, bars, dividends, fetch_tdex, get, load, save, table, testable, usdthb

OUT = os.path.join(ROOT, "public", "data", "tests.json")
COST, GOAL, TAX, MONTHLY = 0.0025, 0.01, 0.10, 10000
LAG = pd.Timedelta(days=120)
# หุ้นกู้ AAA อายุ 5 ปีของไทยและพันธบัตร 10 ปี สิ้นไตรมาสหนึ่งของแต่ละปี จากสรุปรายไตรมาสของ ThaiBMA ไม่มีตัวเลข AAA อายุยาวกว่านี้เผยแพร่ฟรี
AAA = {2023: 0.0276, 2024: 0.0290, 2025: 0.0229, 2026: 0.0209}
RF = {2023: 0.0241, 2024: 0.0251, 2025: 0.0199, 2026: 0.0221}
# ส่วนชดเชยความเสี่ยงหุ้นไทยของ Damodaran หาได้แค่ ม.ค. 2023 กับ ม.ค. 2026 ปีที่ไม่มีใช้ค่าล่าสุดที่รู้ในตอนนั้น
ERP = {2023: 0.0870, 2024: 0.0870, 2025: 0.0870, 2026: 0.0630}
AAA_NOW = 0.0206                                      # สิ้นไตรมาสสามปี 2026
S = lambda t: set(t.split())
# รายชื่อ SET50 ที่ใช้อยู่ในเดือนพฤษภาคมของแต่ละปี ปี 2024 หาไม่ได้จึงใช้ชุดครึ่งหลังของปี 2023
OLD50 = {
    2023: S("ADVANC AOT AWC BANPU BBL BDMS BEM BGRIM BH BTS CBG CENTEL COM7 CPALL CPF CPN CRC DELTA EA EGCO GLOBAL GPSC GULF HMPRO INTUCH IVL JMART JMT KBANK KTB KTC LH MINT MTC OR OSP PTT PTTEP PTTGC RATCH SAWAD SCB SCC SCGP TIDLOR TISCO TOP TRUE TTB TU"),
    2024: S("ADVANC AOT AWC BANPU BBL BDMS BEM BGRIM BH BTS CBG CENTEL COM7 CPALL CPF CPN CRC DELTA EA EGCO GLOBAL GPSC GULF HMPRO INTUCH IVL KBANK KTB KTC LH MINT MTC OR OSP PTT PTTEP PTTGC RATCH SAWAD SCB SCC SCGP TIDLOR TISCO TLI TOP TRUE TTB TU WHA"),
    2025: S("ADVANC AOT AWC BANPU BBL BDMS BEM BGRIM BH BJC BTS CBG CCET COM7 CPALL CPF CPN CRC DELTA EGCO GLOBAL GPSC GULF HMPRO INTUCH ITC IVL KBANK KTB KTC LH MINT MTC OR OSP PTT PTTEP PTTGC RATCH SAWAD SCB SCC SCGP TISCO TLI TOP TRUE TTB TU WHA"),
    2026: S("ADVANC AOT AWC BANPU BBL BDMS BEM BH BJC BTS CBG CCET CENTEL COM7 CPALL CPF CPN CRC DELTA EGCO GPSC GULF HMPRO IVL KBANK KKP KTB KTC LH MINT MTC OR OSP PTT PTTEP PTTGC RATCH SAWAD SCB SCC SCGP TCAP TIDLOR TISCO TLI TOP TRUE TTB TU WHA"),
}
known = lambda t, d: t[max(y for y in t if pd.Timestamp(f"{y}-04-01") <= d or y == min(t))]
total = lambda x: float((1 + x).prod() - 1)

def prices(data, tdex, k):
    d = pd.DataFrame({s: bars(x, k) for s, x in ({s: x for s, (_, x) in data.items()} | {"TDEX": tdex}).items()})
    d.index = d.index - pd.to_timedelta(d.index.weekday, unit="D")
    return d

def limit(p, goal):
    """ราคาตั้งขาย ปัดขึ้นให้ลงช่องราคาของตลาดหลักทรัพย์"""
    x = p * (1 + goal)
    t = next((t for top, t in ((2, .01), (5, .02), (10, .05), (25, .1), (100, .25), (200, .5), (400, 1)) if x < top), 2)
    return math.ceil(round(x / t, 6)) * t

def weekly(names, r, each, O, H, n, goal=None, luck=0):
    """ซื้อ n ตัวแรกของแต่ละสัปดาห์ที่ราคาเปิดวันจันทร์ ถ้าราคาสูงสุดของสัปดาห์ถึงราคาตั้งขายถือว่าขายได้ แล้วถือเงินสดจนจบสัปดาห์"""
    held, out, fees, hit, count = set(), [], [], 0, 0
    for d in r.index:
        p, got, sold = names[d][:n], [], set()
        for s in p:
            v = each.at[d, s]
            count += 1
            if goal and H.at[d, s] >= limit(O.at[d, s], goal) - 1e-9:
                v = limit(O.at[d, s], goal) / O.at[d, s] - 1
                sold.add(s)
            got.append(v)
        hit += len(sold)
        fee = 2 * COST * len(set(p) - held) / n
        out.append(np.nanmean(got) - fee)
        fees.append(fee)
        held = set(p) - sold
    x = pd.Series(out, index=r.index)
    c, m = (1 + x).cumprod(), x - r["tdex"]
    res = {"ret": total(x), "drop": float((c / c.cummax().clip(lower=1) - 1).min()), "win": float((m > 0).mean()), "t": float(m.mean() / m.std() * len(m) ** .5), "worst": float(x.min()),
           "years": {y: total(g) for y, g in x.groupby(x.index.year)}, "hit": hit / count if goal else None}
    if luck:                                          # สุ่มหยิบจำนวนเท่ากันจากหุ้นชุดเดียวกัน เสียค่าซื้อขายเท่ากัน
        rng, z = np.random.default_rng(1), np.ones(luck)
        for (_, e), fee in zip(each.iterrows(), fees):
            v = e.dropna().values
            z *= 1 + v[rng.random((luck, len(v))).argpartition(n, axis=1)[:, :n]].mean(axis=1) - fee
        res["luck"] = float((z - 1 < res["ret"]).mean())
    return res, x

def cheapest(data, r, worth, rate):
    """ทุกสัปดาห์ เรียงหุ้นที่ผ่านด่านงบจากถูกไปแพงตามสูตร ใช้ราคาปิดของสัปดาห์ก่อนกับงบปีที่ออกแล้ว"""
    fx, P = usdthb(), prices(data, next(iter(data.values()))[1], 1)
    A = {s: table(x["annual"]) for s, (_, x) in data.items()}
    rates = {s: baht_rate(x, A[s], fx) for s, (_, x) in data.items()}
    out, ratio = {}, {}
    for buy, ok in r["ok"].items():
        d = P.index[P.index.get_loc(buy) - 1]
        z = {}
        for s in ok:
            a, x = A[s], data[s][1]
            a = a[[c for c in a.columns if pd.Timestamp(c) + LAG <= d]]
            i = fv.inputs(a, pd.DataFrame(), get(a, "Ordinary Shares Number"), rates[s], dividends(x, d))
            v = i and worth(i["b"], i["e"], i["pay"], rate(d))
            if v and v > 0:
                z[s] = v / P.at[d, s]
        out[buy], ratio[buy] = sorted(z, key=z.get, reverse=True), z
    return pd.Series(out), ratio

def asof(x, day):
    """ข้อมูลของหุ้นหนึ่งตัวเท่าที่รู้ในวันนั้น"""
    y = {**x, "technical": None, "dividends": [d for d in x["dividends"] if pd.Timestamp(d["date"]) < day], "priceWeekly": [p for p in x["priceWeekly"] if pd.Timestamp(p[0]) < day],
         "quarterly": {k: {"periods": [], "rows": []} for k in x["quarterly"]}, "annual": {}}
    for k, t in x["annual"].items():
        ix = [i for i, p in enumerate(t["periods"]) if pd.Timestamp(p) + LAG <= day]
        y["annual"][k] = {"periods": [t["periods"][i] for i in ix], "rows": [{**q, "values": [q["values"][i] for i in ix]} for q in t["rows"]]}
    a = table(y["annual"])
    sh = get(a, "Ordinary Shares Number") if not a.empty else None
    if not sh or not y["priceWeekly"] or (day - pd.Timestamp(y["priceWeekly"][-1][0])).days > 14:
        return None
    px = y["priceWeekly"][-1][1]
    y["quote"] = {"price": px, "marketCap": sh * px, "pb": None, "financialCurrency": x["quote"].get("financialCurrency")}
    return y

def yearly(data, day, worth, r):
    fx = usdthb()
    cut = {s: (c, z) for s, (c, x) in data.items() if (z := asof(x, day))}
    rates = {s: baht_rate(data[s][1], table(data[s][1]["annual"]), fx) for s in cut}
    return fv.dividend_scores(cut, fv.appraise(cut, day, r, worth, rates), OLD50[day.year], day)

def xirr(flow):
    lo, hi, t0 = -0.95, 5.0, flow[0][0]
    for _ in range(80):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if sum(c / (1 + m) ** ((d - t0).days / 365) for d, c in flow) > 0 else (lo, m)
    return m

class Saver:
    """ซื้อทุกเดือนที่ราคาเปิดสัปดาห์แรก ถือทุกหุ้นที่เคยซื้อ ปันผลหลังหักภาษีเอาไปซื้อหุ้นตัวที่เลือกอยู่ในตอนนั้น"""
    def __init__(self, data, tdex, start, end):
        self.O, self.P = prices(data, tdex, 2), prices(data, tdex, 1).ffill()
        self.weeks, self.end = [d for d in self.O.index if d >= start], end
        xd = {s: x["dividends"] for s, (_, x) in data.items()} | {"TDEX": tdex["dividends"]}
        self.D = {s: {} for s in xd}
        for s, l in xd.items():
            for y in l:
                d = pd.Timestamp(y["date"])
                d -= pd.Timedelta(days=d.weekday())
                self.D[s][d] = self.D[s].get(d, 0) + y["amount"]

    def run(self, plan, monthly=MONTHLY, first=0, switch=False):
        held, cash, flow, div, value, month, last = {}, 0.0, [], 0.0, [], None, None
        for i, d in enumerate(self.weeks):
            names = [s for s in plan(d) if self.O.at[d, s] == self.O.at[d, s]]
            add = (monthly if (d.year, d.month) != month else 0) + (first if i == 0 else 0)
            month = (d.year, d.month)
            if add:
                flow.append((d, -add))
                cash += add
            if switch and last not in (None, names):
                cash += sum(n * self.O.at[d, s] * (1 - COST) for s, n in held.items())
                held = {}
            last = names
            if cash > 1:
                for s in names:
                    held[s] = held.get(s, 0) + cash / len(names) * (1 - COST) / self.O.at[d, s]
                cash = 0.0
            got = sum(self.D[s].get(d, 0) * n for s, n in held.items()) * (1 - TAX)
            cash += got
            div += got
            value.append(cash + sum(n * self.P.at[d, s] for s, n in held.items()))
        paid = -sum(c for _, c in flow)
        return {"paid": paid, "value": round(value[-1]), "gain": value[-1] / paid - 1, "irr": xirr(flow + [(self.end, value[-1])]), "dividends": round(div),
                "held": {s: round(n * self.P[s].iloc[-1]) for s, n in held.items()} if len(held) < 9 else None}, [round(v) for v in value]

    def grew(self, s, a, b):
        """ผลตอบแทนรวมปันผลหลังภาษีจากสัปดาห์ a ถึง b"""
        last = b is None
        p = self.P[s].iloc[-1] if last else self.O.at[b, s]
        return (p + sum(v for d, v in self.D[s].items() if a <= d and (last or d < b)) * (1 - TAX)) / self.O.at[a, s] - 1

def saving(data, tdex, end):
    starts = [d + pd.Timedelta(days=-d.weekday() % 7) for d in (pd.Timestamp(f"{y}-05-01") for y in OLD50)]
    sv = Saver(data, tdex, starts[0], end)
    pick = lambda names: lambda d: names[sum(d >= m for m in starts) - 1]
    every = [s for s in data if sv.O.at[starts[0], s] == sv.O.at[starts[0], s]]
    out = {"from": str(starts[0].date()), "weeks": [str(d.date()) for d in sv.weeks], "stocks": len(every)}
    out["tdex"], out["all"] = ({**(q := sv.run(plan))[0], "curve": q[1]} for plan in (lambda d: ["TDEX"], lambda d: every))
    out["tdex"]["one"] = sv.run(lambda d: ["TDEX"], 0, 100000)[0]["gain"]
    rng = np.random.default_rng(1)
    luck = np.array([sv.run(pick([[s] for s in rng.choice(every, len(starts))]))[0]["gain"] for _ in range(500)])
    out["mid"] = float(np.median(luck))
    for key, worth, rate in (("ri", fv.value, {y: RF[y] + ERP[y] for y in RF}), ("graham", fv.graham, AAA)):
        c = [yearly(data, d, worth, rate[d.year]) for d in starts]
        top = [[z["symbol"] for z in l] for l in c]
        keep = []
        for l in top:                                 # กติกาบนหน้าเว็บ เปลี่ยนเมื่อหุ้นเดิมหลุดสามอันดับแรก
            keep.append(keep[-1] if keep and keep[-1] in l[:fv.KEEP_TOP] else l[0])
        res, curve = sv.run(pick([l[:1] for l in top]))
        out[key] = {**res, "curve": curve, "luck": float((luck < res["gain"]).mean()), "one": sv.run(pick([l[:1] for l in top]), 0, 100000, True)[0]["gain"],
                    "top3": sv.run(pick([l[:3] for l in top]))[0]["gain"], "second": sv.run(pick([l[1:2] for l in top]))[0]["gain"], "keep": sv.run(pick([[s] for s in keep]))[0]["gain"], "keepNames": keep,
                    "years": [{"date": str(d.date()), "symbol": l[0]["symbol"], "score": l[0]["score"], "price": l[0]["price"], "fair": l[0]["fair"], "yield": l[0]["yield"], "payout": l[0]["payout"], "count": len(l), "rate": rate[d.year],
                               "ret": sv.grew(l[0]["symbol"], d, b), "tdex": sv.grew("TDEX", d, b), "next": [z["symbol"] for z in l[1:4]], "fy": d.year - 1} for d, b, l in zip(starts, starts[1:] + [None], c)]}
    names = [yearly(data, d, fv.graham, 0.044)[0]["symbol"] for d in starts]      # ถ้าไม่ปรับด้วยดอกเบี้ย คือให้ 4.4 / Y เท่ากับหนึ่ง
    out["graham"]["flat"] = {"names": names, "gain": sv.run(pick([[s] for s in names]))[0]["gain"]}
    return out

def main():
    data, tdex = testable(load()), fetch_tdex()
    r, each = backtest(data, tdex, COST)
    O, H = prices(data, tdex, 2), prices(data, tdex, 3)
    end = pd.Timestamp(max(x["technical"]["date"] for _, x in data.values() if x.get("technical")))
    out = {"from": str(r.index[0].date()), "to": str(end.date()), "weeks": len(r), "tdex": total(r["tdex"]), "all": total(r["all"]), "tdexYears": {y: total(g) for y, g in r["tdex"].groupby(r.index.year)}}
    formula = {"score": r["names"].copy()}
    # คะแนนรวมเรียงจากมากไปน้อยอยู่แล้วใน names
    formula["ri"], a = cheapest(data, r, fv.value, lambda d: fv.R)
    formula["graham"], b = cheapest(data, r, fv.graham, lambda d: known(AAA, d))
    out["over"] = {k: float(np.mean([np.mean([v > 1 for v in z.values()]) for z in q.values()])) for k, q in (("ri", a), ("graham", b))}
    out["same"] = float(np.mean([len(set(x[:8]) & set(y[:8])) / 8 for x, y in zip(formula["ri"], formula["graham"])]))
    for k, names in formula.items():
        out[k] = {}
        for n in (1, 2, 8):
            for goal in (None, GOAL):
                res, x = weekly(names, r, each, O, H, n, goal, 5000 if goal is None else 0)
                out[k][f"{n}{'goal' if goal else ''}"] = res
        out[k]["often"] = names.map(lambda p: p[0]).value_counts().head(5).to_dict()
    # หุ้นที่ถูกที่สุดหนึ่งในห้าตามแต่ละสูตร ให้ผลตอบแทนหลังจากนั้นดีกว่ากลุ่มที่แพงที่สุดแค่ไหน
    out["sort"] = {"ri": fv.history_test(data), "graham": fv.history_test(data, fv.graham, lambda d: known(AAA, d))}
    now = {s: x for s, x in fv.appraise(load(), end, AAA_NOW, fv.graham).items() if x["v"]}
    out["now"] = {"aaa": AAA_NOW, "count": len(now), "cheap": sum(x["v"] > x["price"] for x in now.values()), "median": float(np.median([x["v"] / x["price"] for x in now.values()])),
                  "sample": {s: [now[s]["price"], now[s]["v"]] for s in ("PTTEP", "BBL", "ADVANC", "CPALL", "PTT")}}
    out["dividend"] = saving(data, tdex, end)
    save(fv.clean(out), OUT)
    for k in formula:
        print(k, {q: (round(v["ret"], 3), round(v["drop"], 3), round(v["win"], 2), round(v["t"], 2), v.get("luck"), v["hit"] and round(v["hit"], 2)) for q, v in out[k].items() if q != "often"}, out[k]["often"])
    print("ตลาด", round(out["tdex"], 3), round(out["all"], 3), "ถูกกว่าสูตร", out["over"], "ซ้ำกัน", round(out["same"], 2))
    d = out["dividend"]
    for k in ("ri", "graham", "tdex", "all"):
        print(k, {q: v for q, v in d[k].items() if q not in ("curve", "years")})
        for y in d[k].get("years", []):
            print("  ", {q: round(v, 3) if isinstance(v, float) else v for q, v in y.items()})
    print("สุ่มกลาง", d["mid"], d["stocks"])

if __name__ == "__main__":
    main()
