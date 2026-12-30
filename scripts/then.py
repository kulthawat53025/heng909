"""ข้อมูลเท่าที่รู้ในวันนั้น ใช้กับการทดสอบย้อนหลังทุกแบบ ไม่มีค่าไหนมาจากหลังวันที่ถาม

งบนับว่ารู้หลังสิ้นงวด 120 วัน ราคาและปันผลรู้ก่อนวันนั้น ราคาปัจจัยรายสัปดาห์รู้หลังจบสัปดาห์ รายเดือนรู้หลังเริ่มเดือนนั้น 45 วัน รายไตรมาส 150 วัน
ข้อจำกัดคือตัวเลขในงบเป็นฉบับที่ Yahoo ให้วันนี้ ซึ่งอาจเป็นฉบับที่บริษัทแก้ภายหลัง
"""
import glob, json, os
import pandas as pd
from weekly_picks import ROOT, read, table, get

LAG = pd.Timedelta(days=120)
YEARS = None                                          # ให้ asof ใช้งบล่าสุดกี่ปี ไม่ใส่คือทุกปีที่มี
SEEN = {"week": 5, "month": 45, "quarter": 150}
# สิ้นไตรมาส: พันธบัตรไทย 10 ปี, หุ้นกู้ AAA อายุ 5 ปี จากสรุปรายไตรมาสของ ThaiBMA (ไตรมาสที่ไม่มีคือหาตัวเลขไม่ได้ ใช้ไตรมาสก่อนหน้า)
YIELD = {"2021-12-31": (.0189, None), "2022-03-31": (.0235, None), "2022-09-30": (.0321, None), "2022-12-31": (.0264, None), "2023-03-31": (.0241, .0276), "2023-06-30": (.0258, .0302), "2023-09-30": (.0318, .0348), "2023-12-31": (.0270, None), "2024-03-31": (.0251, .0290), "2024-06-30": (.0268, .0315),
         "2024-09-30": (.0248, .0297), "2024-12-31": (.0231, .0281), "2025-03-31": (.0199, .0229), "2025-09-30": (.0142, .0171), "2025-12-31": (.0166, .0181), "2026-03-31": (.0221, .0209), "2026-09-30": (.0237, .0206)}
ERP = {"2022-01-05": .0582, "2023-01-05": .0870, "2026-01-05": .0630}      # ส่วนชดเชยความเสี่ยงหุ้นไทยของ Damodaran ปี 2024 และ 2025 หาไม่ได้ ใช้ค่าล่าสุดที่รู้

def last(t, d):
    ok = [k for k in t if pd.Timestamp(k) < d]
    return t[max(ok)] if ok else t[min(t)]

rf = lambda d: last({k: v[0] for k, v in YIELD.items()}, d)
aaa = lambda d: last({k: v[1] for k, v in YIELD.items() if v[1]}, d)
need = lambda d: rf(d) + last(ERP, d)

_rounds, _factors = read("data", "index_history.json"), read("data", "archive", "_factors.json")
_points = {k: ([pd.Timestamp(p[0]) for p in s["points"]], [p[1] for p in s["points"]], pd.Timedelta(days=SEEN[s["freq"]])) for k, s in _factors.items()}

def members(d, which="set100"):
    # สัปดาห์ที่คร่อมวันเริ่มรอบใช้รายชื่อรอบเก่า
    return set(_rounds[max(k for k in _rounds if pd.Timestamp(k) <= d)][which])

def factor(k, d):
    """จุดข้อมูลของปัจจัยที่เผยแพร่แล้วในวันนั้น"""
    days, vals, lag = _points[k]
    return [(t, v) for t, v in zip(days, vals) if t + lag <= d]

def fx(d):
    p = factor("usdthb", d)
    return p[-1][1] if p else 33.0

def load():
    """ข้อมูลทุกตัวจากสำเนาถาวร รวมหุ้นที่เคยอยู่ใน SET100 แต่ออกไปแล้ว หน้าตาเหมือนไฟล์ใน public/data/fin"""
    out = {}
    for p in sorted(glob.glob(os.path.join(ROOT, "data", "archive", "[A-Z]*.json"))):
        if ".before-" in p:
            continue
        with open(p, encoding="utf-8") as f:
            o = json.load(f)
        x = {"symbol": o["symbol"], "unit": o["unit"], "priceWeekly": o["priceWeekly"], "dividends": o["dividends"], "quote": {"financialCurrency": o["unit"]}, "technical": None}
        for g in ("annual", "quarterly"):
            x[g] = {}
            for t, box in o.get(g, {}).items():
                per = sorted(box, reverse=True)
                x[g][t] = {"periods": per, "rows": [{"key": k, "values": [box[q].get(k) for q in per]} for k in dict.fromkeys(k for q in per for k in box[q])]}
        if not table(x["annual"]).empty:
            out[o["symbol"]] = ({"symbol": o["symbol"], "name_th": o.get("name_th", ""), "sector": o["sector"]}, x)
    for s, (c, x) in out.items():                     # สัปดาห์ที่ยังไม่จบอยู่ในไฟล์ปัจจุบันเท่านั้น ใช้คิดมูลค่าล่าสุด
        if os.path.exists(os.path.join(ROOT, "public", "data", "fin", s + ".json")):
            done = x["priceWeekly"][-1][0] if x["priceWeekly"] else ""
            x["priceWeekly"] = x["priceWeekly"] + [p for p in read("public", "data", "fin", s + ".json")["priceWeekly"] if p[0] > done]
    return out

def rate(x, d):
    return fx(d) if x["unit"] == "USD" else 1.0

def asof(x, d):
    """ข้อมูลของหุ้นหนึ่งตัวเท่าที่รู้ก่อนวัน d คืน None ถ้ายังไม่มีงบหรือไม่มีราคา"""
    y = {**x, "dividends": [v for v in x["dividends"] if pd.Timestamp(v["date"]) < d], "priceWeekly": [p for p in x["priceWeekly"] if pd.Timestamp(p[0]) + pd.Timedelta(days=5) <= d],
         "quarterly": {k: {"periods": [], "rows": []} for k in x["quarterly"]}, "annual": {}, "dividendsByYear": {}}
    for v in y["dividends"]:
        y["dividendsByYear"][v["date"][:4]] = y["dividendsByYear"].get(v["date"][:4], 0) + v["amount"]
    for k, t in x["annual"].items():
        ix = [i for i, p in enumerate(t["periods"]) if pd.Timestamp(p) + LAG <= d]
        ix = sorted(ix, key=lambda i: t["periods"][i], reverse=True)[:YEARS] if YEARS else ix
        y["annual"][k] = {"periods": [t["periods"][i] for i in ix], "rows": [{**q, "values": [q["values"][i] for i in ix]} for q in t["rows"]]}
    a = table(y["annual"])
    sh = get(a, "Ordinary Shares Number") if not a.empty else None
    if not sh or not y["priceWeekly"] or (d - pd.Timestamp(y["priceWeekly"][-1][0])).days > 14:
        return None
    px = y["priceWeekly"][-1][1]
    y["quote"] = {"price": px, "marketCap": sh * px, "pb": None, "financialCurrency": x["unit"]}
    return y
