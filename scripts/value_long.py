#!/usr/bin/env python3
"""ทดสอบซื้อหุ้นที่ถูกกว่ามูลค่าให้ยาวขึ้น ตั้งแต่พฤษภาคม 2565 รันด้วยมือ เขียน public/data/value_test.json

ใช้:  python scripts/value_long.py โฟลเดอร์เก็บงบดิบ

งบปี 2562 ถึง 2564 มาจาก SEC Open Data (แบบ 56-1 One Report ปี 2564) ต้องสมัครขอรหัสฟรีที่ secopendata.sec.or.th แล้วใส่ใน SEC_API_KEY
งบดิบเก็บในโฟลเดอร์ที่ระบุเท่านั้น ห้ามอยู่ใน repo งบตั้งแต่ปี 2565 มาจาก Yahoo เหมือนการทดสอบอื่น กติกาเหมือน more_tests.py ใช้งบไม่เกินสี่ปีล่าสุด
"""
import json, os, sys, time, urllib.request
import pandas as pd
import fair_value as fv, then
from more_tests import COST, cheapest, prices, total, weekly
from weekly_picks import ROOT, backtest, fetch_tdex, read, save, table

API, OUT = "https://api.sec.or.th/v1/one-report/", os.path.join(ROOT, "public", "data", "value_test.json")
START, SPLIT, YEARS = "2022-05-02", pd.Timestamp("2024-05-13"), 4
# หุ้นที่เข้า SET100 ในแต่ละรอบตามประกาศของตลาดหลักทรัพย์ ถอยรายชื่อครึ่งแรกปี 2566 กลับไปได้ แต่ไม่รู้ตัวที่ออกไป จึงขาดหุ้นที่หลุดระหว่างปี 2565
JOINED = {"2023-01-01": {"set100": "AAV BYD DELTA JAS NEX SABUY THG", "set50": "CENTEL COM7 DELTA RATCH"}, "2022-07-01": {"set100": "FORTH ONEE PSL TIPH", "set50": "BLA JMT JMART"}}

def fetch(path, keep):
    if not os.path.exists(keep):
        q = urllib.request.Request(API + path, headers={"Ocp-Apim-Subscription-Key": os.environ["SEC_API_KEY"]} if os.environ.get("SEC_API_KEY") else {})
        with urllib.request.urlopen(q, timeout=60) as f:
            body = f.read()                           # ไม่มีข้อมูลจะได้ 204 เนื้อหาว่าง
        with open(keep, "wb") as f:
            f.write(body)
        time.sleep(0.2)
    with open(keep, encoding="utf-8") as f:
        t = f.read()
    return json.loads(t) if t.strip() else []

def statements(rows, shares):
    """งบสามปีจากรายงานปี 2564 เป็นชื่อรายการเดียวกับ Yahoo รายการที่ ก.ล.ต. ไม่มี เช่น สินค้าคงเหลือ ปล่อยว่าง"""
    f = {}
    for r in rows:
        f.setdefault(r["set_code"], [r[k] * r["unit"] for k in ("asof_year", "asof_yesteryear", "asof_year_before_yesteryear")])
    unit, out = rows[0]["unit"] if rows else 1, {}
    for i, y in enumerate(("2021-12-31", "2020-12-31", "2019-12-31")):
        g = lambda c: f[c][i] if c in f and f[c][i] else None
        ni, eq, cfo, capex, net, fee, debt = (g(c) for c in ("460100", "319999", "519999", "521700", "409996", "429900", "760427"))
        debt, paid = debt or g("710427"), f.get("310400") or [1, 1, 1]
        if not ni or not eq:
            continue
        pre = net + (g("439800") or 0) if net is not None else None
        v = {"Net Income": ni, "Net Income Common Stockholders": ni, "Stockholders Equity": eq, "Pretax Income": pre, "Operating Cash Flow": cfo, "Cash Dividends Paid": g("539800"),
             "Free Cash Flow": cfo + capex if None not in (cfo, capex) else None, "Total Assets": g("309998") * (1 + debt / unit) if g("309998") and debt else None,
             "Ordinary Shares Number": shares * (paid[i] / paid[0] if paid[0] and paid[i] else 1)}
        if fee and pre is not None:
            v |= {"Interest Expense": fee, "EBIT": pre + fee, "Depreciation And Amortization": g("510300")}
        out[y] = {k: z for k, z in v.items() if z is not None}
    return out

def extend(data, keep):
    """เติมงบเก่าให้หุ้นที่ ก.ล.ต. มี คืนรายชื่อที่เติมได้"""
    info = {r["symbol"]: r for y in (2022, 2021) for r in fetch(f"sbo/{y}/info/T", os.path.join(keep, f"info_{y}.json")) if r.get("symbol")}
    done = []
    for s, (_, x) in data.items():
        if s not in info:
            continue
        old = table(x["annual"])
        rows = fetch(f"fs/2021/financial_statement/{info[s]['unique_id']}", os.path.join(keep, f"fs_{s}_2021.json"))
        shares = info[s]["common_paidup_share"]
        if s == "SPALI":                              # หุ้นซื้อคืนที่ยังไม่ตัดออกจากทุนตอนนั้น ใช้จำนวนตามทุนชำระแล้ว (พาร์ 1 บาท)
            shares = 1952206910
        for y, v in statements(rows, shares).items():
            if y in old.columns and old[y].notna().sum() > 10:
                continue
            t = x["annual"]["income"]
            t["periods"].append(y)
            for q in t["rows"]:
                q["values"].append(v.pop(q["key"], None))
            t["rows"] += [{"key": k, "values": [None] * (len(t["periods"]) - 1) + [z]} for k, z in v.items()]
            done.append(s)
    return sorted(set(done))

def prepare(keep):
    """ข้อมูลของทุกตัวพร้อมงบเก่าและรายชื่อดัชนีของปี 2565 คืน (data, รายชื่อที่เติมงบได้)"""
    os.makedirs(keep, exist_ok=True)
    data = then.load()
    for new, prev in (("2023-01-01", "2022-07-01"), ("2022-07-01", "2022-01-01")):
        then._rounds[prev] = {k: [s for s in then._rounds[new][k] if s not in v.split()] for k, v in JOINED[new].items()}
    return data, extend(data, keep)

def main(keep):
    data, got = prepare(keep)
    tdex = fetch_tdex("10y")
    r, each = backtest(data, tdex, COST, START, YEARS)
    O, H = prices(data, tdex, 2), prices(data, tdex, 3)
    names, _ = cheapest(data, r, fv.value, then.need, YEARS)
    def part(ix):
        q, e, c = r.loc[ix], each.loc[ix], (1 + r.loc[ix, "tdex"]).cumprod()
        have = e.notna().sum(axis=1)
        o = {"from": str(ix[0].date()), "weeks": len(ix), "stocks": [int(have.min()), int(have.median())], "tdex": {"ret": total(q["tdex"]), "drop": float((c / c.cummax().clip(lower=1) - 1).min()), "years": {y: total(g) for y, g in q["tdex"].groupby(ix.year)}}}
        for n in (2, 8):
            w, x = weekly(names.loc[ix], q, e, O, H, n, None, 5000)
            o[str(n)] = {k: w[k] for k in ("ret", "drop", "win", "t", "luck", "years")}
        return o
    i = r.index
    held = {s: total(pd.Series([each.at[d, s] for d in i[i >= SPLIT] if s in names[d][:2]])) for s in {s for d in i[i >= SPLIT] for s in names[d][:2]}}
    old = read("public", "data", "tests.json")
    out = {"to": old["to"], "sec": len(got), "all": part(i), "early": part(i[i < SPLIT]), "late": part(i[i >= SPLIT]), "before": {n: {k: old["ri"][n][k] for k in ("ret", "drop")} for n in ("2", "8")}, "held": dict(sorted(held.items(), key=lambda z: z[1]))}
    save(fv.clean(out), OUT)
    print(json.dumps(fv.clean(out), ensure_ascii=False, indent=1), got)

if __name__ == "__main__":
    main(sys.argv[1])
