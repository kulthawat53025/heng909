#!/usr/bin/env python3
"""ทดสอบทุกตารางบนเว็บซ้ำให้ยาวขึ้น ตั้งแต่พฤษภาคม 2565 รันด้วยมือ เขียน public/data/long_tests.json

ใช้:  python scripts/long_tests.py โฟลเดอร์เก็บงบดิบ [--news]

กติกาเหมือน weekly_picks.py more_tests.py และ dividend_test.py ทุกข้อ ต่างแค่เติมงบปี 2562 ถึง 2564 จาก SEC Open Data (ดู value_long.py) และใช้งบไม่เกินสี่ปีล่าสุด
"""
import os, sys
import numpy as np
import pandas as pd
import dividend_test as dv, fair_value as fv, then
from more_tests import COST, GOAL, cheapest, prices, total, weekly
from value_long import START, YEARS, prepare
from weekly_picks import ROOT, backtest, fetch_tdex, save, summary

OUT = os.path.join(ROOT, "public", "data", "long_tests.json")

def drop(x):
    c = (1 + x).cumprod()
    return float((c / c.cummax().clip(lower=1) - 1).min())

def main(keep, news):
    data, got = prepare(keep)
    then.YEARS = YEARS
    tdex = fetch_tdex("10y")
    r, each = backtest(data, tdex, COST, START, YEARS)
    s, have = summary(r, each), each.notna().sum(axis=1)
    out = {"sec": len(got), "years": YEARS, "stocks": [int(have.min()), int(have[have.index < "2024-05-01"].median())], "picks": {k: s[k] for k in ("from", "to", "weeks", "pick", "tdex", "all", "years", "drop", "win", "t", "luck", "perYear", "best", "worst")}}
    O, H, names = prices(data, tdex, 2), prices(data, tdex, 3), {"score": r["names"]}
    names["ri"], _ = cheapest(data, r, fv.value, then.need, YEARS)
    names["graham"], _ = cheapest(data, r, fv.graham, then.aaa, YEARS)
    for k, p in names.items():
        out[k] = {f"{n}{'goal' if g else ''}": weekly(p, r, each, O, H, n, g, 0 if g else 5000)[0] for n in (1, 2, 8) for g in (None, GOAL)}
        out[k]["often"] = p.map(lambda l: l[0]).value_counts().head(3).to_dict()
    out["sort"] = {k: fv.history_test(data, w, q, START, YEARS) for k, w, q in (("ri", fv.value, then.need), ("graham", fv.graham, then.aaa))}
    d = dv.compute(data, tdex, pd.Timestamp("2022-05-01"), news)
    out["monthly"] = {"from": d["from"], "to": d["to"], "months": len(d["months"]), "pool": [min(d["pool"]), float(np.median(d["pool"]))], "luck": d["luck"], "noNews": sum(b["symbol"] is not None and b["why"]["count"] is None for b in d["buys"]),
                      "plans": {k: {q: v[q] for q in ("paid", "value", "gain", "dividends", "irr", "drop", "idle", "held")} | ({"buy": v["buy"]} if k in ("month", "year", "graham", "grahamYear") else {}) for k, v in d["plans"].items()}}
    save(fv.clean(out), OUT)
    print({k: out["picks"][k] for k in ("from", "weeks", "pick", "tdex", "all", "drop", "t", "luck", "years")}, out["stocks"], len(got))
    for k in names:
        print(k, {q: (round(v["ret"], 3), round(v["drop"], 3), round(v["t"], 2), v.get("luck")) for q, v in out[k].items() if q != "often"}, out[k]["often"])
    print(out["sort"])

if __name__ == "__main__":
    main(sys.argv[1], "--news" in sys.argv)
