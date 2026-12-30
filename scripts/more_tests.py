#!/usr/bin/env python3
"""ทดสอบย้อนหลังเพิ่มเติม รันด้วยมือ เขียน public/data/tests.json

ใช้:  python scripts/more_tests.py

1. ซื้อแค่ตัวคะแนนสูงสุดหนึ่งตัว สองตัว หรือแปดตัวทุกสัปดาห์ ทั้งแบบตั้งขายเมื่อกำไร 1% และไม่ตั้ง
2. ซื้อตัวที่ถูกที่สุดตามสูตรราคาสองสูตรด้วยวิธีเดียวกัน สูตรกำไรส่วนเกินที่เว็บใช้ กับสูตรของ Graham
การซื้อหุ้นปันผลทุกเดือนอยู่ใน dividend_test.py
"""
import math, os
import numpy as np
import pandas as pd
import fair_value as fv, then
from weekly_picks import ROOT, backtest, bars, dividends, fetch_tdex, get, load, save, table

OUT = os.path.join(ROOT, "public", "data", "tests.json")
COST, GOAL = 0.0025, 0.01
AAA_NOW = then.aaa(pd.Timestamp("2100-01-01"))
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
        p, got, sold = [s for s in names[d] if O.at[d, s] == O.at[d, s]][:n], [], set()      # ตัวที่สัปดาห์นั้นไม่มีราคาเปิดซื้อไม่ได้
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

def cheapest(data, r, worth, rate, years=None):
    """ทุกสัปดาห์ เรียงหุ้นที่ผ่านด่านงบจากถูกไปแพงตามสูตร ใช้ราคาปิดของสัปดาห์ก่อนกับงบปี ดอกเบี้ย และค่าเงินที่รู้แล้ว"""
    P = prices(data, next(iter(data.values()))[1], 1)
    A = {s: table(x["annual"]) for s, (_, x) in data.items()}
    out, ratio = {}, {}
    for buy, ok in r["ok"].items():
        d = P.index[P.index.get_loc(buy) - 1]
        z = {}
        for s in ok:
            a, x = A[s], data[s][1]
            a = a[[c for c in a.columns if pd.Timestamp(c) + then.LAG <= d]]
            a = a.iloc[:, -years:] if years else a
            i = fv.inputs(a, pd.DataFrame(), get(a, "Ordinary Shares Number"), then.rate(x, buy), dividends(x, d))
            v = i and worth(i["b"], i["e"], i["pay"], rate(buy))
            if v and v > 0:
                z[s] = v / P.at[d, s]
        out[buy], ratio[buy] = sorted(z, key=z.get, reverse=True), z
    return pd.Series(out), ratio

def main():
    data, tdex = then.load(), fetch_tdex()
    r, each = backtest(data, tdex, COST)
    O, H = prices(data, tdex, 2), prices(data, tdex, 3)
    end = pd.Timestamp(max(x["technical"]["date"] for _, x in load().values() if x.get("technical")))
    out = {"from": str(r.index[0].date()), "to": str(end.date()), "weeks": len(r), "tdex": total(r["tdex"]), "all": total(r["all"]), "tdexYears": {y: total(g) for y, g in r["tdex"].groupby(r.index.year)}}
    formula = {"score": r["names"].copy()}
    # คะแนนรวมเรียงจากมากไปน้อยอยู่แล้วใน names
    formula["ri"], a = cheapest(data, r, fv.value, then.need)
    formula["graham"], b = cheapest(data, r, fv.graham, then.aaa)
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
    out["sort"] = {"ri": fv.history_test(data, fv.value, then.need), "graham": fv.history_test(data, fv.graham, then.aaa)}
    now = {s: x for s, x in fv.appraise(load(), end, AAA_NOW, fv.graham).items() if x["v"]}
    out["now"] = {"aaa": AAA_NOW, "count": len(now), "cheap": sum(x["v"] > x["price"] for x in now.values()), "median": float(np.median([x["v"] / x["price"] for x in now.values()])),
                  "sample": {s: [now[s]["price"], now[s]["v"]] for s in ("PTTEP", "BBL", "ADVANC", "CPALL", "PTT")}}
    save(fv.clean(out), OUT)
    for k in formula:
        print(k, {q: (round(v["ret"], 3), round(v["drop"], 3), round(v["win"], 2), round(v["t"], 2), v.get("luck"), v["hit"] and round(v["hit"], 2)) for q, v in out[k].items() if q != "often"}, out[k]["often"])
    print("ตลาด", round(out["tdex"], 3), round(out["all"], 3), "ถูกกว่าสูตร", out["over"], "ซ้ำกัน", round(out["same"], 2))

if __name__ == "__main__":
    main()
