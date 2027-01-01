#!/usr/bin/env python3
"""ข้อมูลรวมของหน้าลองจัดพอร์ต (#lab): ราคารายสัปดาห์กับปันผลของ TDEX และวัน XD สามปีล่าสุดของหุ้น SET100 ทุกตัว

ใช้:  python scripts/lab_data.py     งานรายวัน รันหลัง fetch_financials.py เขียน public/data/lab.json
ราคาและปันผลเต็มของหุ้นแต่ละตัวหน้าเว็บอ่านจาก public/data/fin อยู่แล้ว ไฟล์นี้มีเฉพาะส่วนที่ต้องรู้ทุกตัวพร้อมกัน
"""
import datetime as dt, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data", "lab.json")
# หุ้นที่ราคาก่อนวันนี้เป็นของบริษัทเดิมก่อนควบรวมและแลกหุ้นไม่ใช่ 1 ต่อ 1 ต่อกราฟกันตรง ๆ จะได้กำไรที่ไม่มีจริง
START = {"TRUE": "2023-02-27"}

def dedupe(divs):
    """Yahoo บางครั้งส่งปันผลก้อนเดียวกันมาสองวันติดกัน"""
    out = []
    for x in sorted(divs, key=lambda x: x["date"]):
        gap = (dt.date.fromisoformat(x["date"]) - dt.date.fromisoformat(out[-1][0])).days if out else 99
        if not (out and gap <= 5 and abs(out[-1][1] - x["amount"]) < 1e-6):
            out.append([x["date"], round(x["amount"], 6)])
    return out

def build(tdex, fins, today):
    since = str(today - dt.timedelta(days=3 * 365 + 1))
    return {"asOf": str(today), "start": START,
            "tdex": {"weeks": [[w[0], w[1]] for w in tdex["priceWeekly"]], "div": dedupe(tdex["dividends"])},
            "xd": {s: [x for x in dedupe(d["dividends"]) if x[0] >= since] for s, d in fins.items()}}

def main():
    from weekly_picks import fetch_tdex
    with open(os.path.join(ROOT, "public", "data", "set100.json"), encoding="utf-8") as f:
        names = [c["symbol"] for c in json.load(f)]
    fins = {}
    for s in names:
        p = os.path.join(ROOT, "public", "data", "fin", s + ".json")
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                fins[s] = json.load(f)
    new = build(fetch_tdex("10y"), fins, (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=7)).date())
    if len(new["tdex"]["weeks"]) < 500:
        sys.exit("ราคา TDEX ไม่ครบ ใช้ไฟล์เดิม")
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(new, f, ensure_ascii=False, separators=(",", ":"))
    print("บันทึก", len(new["tdex"]["weeks"]), "สัปดาห์ของ TDEX และ XD ของ", len(new["xd"]), "ตัว")

if __name__ == "__main__":
    main()
