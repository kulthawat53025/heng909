#!/usr/bin/env python3
"""เก็บสำเนาถาวรของงบ ราคา ปันผล และราคาปัจจัย ไว้ใน data/archive เผื่อ Yahoo ตัดปีเก่าออก

ใช้:  python scripts/archive.py      รันต่อจาก fetch_financials.py ทุกวัน

กติกาคือเพิ่มได้อย่างเดียว ตัวเลขที่เก็บแล้วไม่ถูกเขียนทับ ถ้า Yahoo ส่งตัวเลขที่ต่างจากเดิมมาให้ จะจดไว้ใน revised
ถ้าหุ้นแตกพาร์ ราคาทั้งชุดจะเปลี่ยนสเกล จึงเก็บไฟล์เดิมไว้อีกชื่อก่อนแล้วปรับราคาเก่าให้เข้ากัน
"""
import datetime as dt, glob, json, os
import numpy as np
from weekly_picks import ROOT, baht_rate, read, save, table, usdthb

DIR = os.path.join(ROOT, "data", "archive")
GROUPS = ("annual", "quarterly")

def merge_statements(old, x, today, revised):
    for g in GROUPS:
        for t, tab in x[g].items():
            box = old.setdefault(g, {}).setdefault(t, {})
            for i, p in enumerate(tab["periods"]):
                for r in tab["rows"]:
                    v = r["values"][i]
                    if v is None:
                        continue
                    row = box.setdefault(p, {})
                    if r["key"] not in row:
                        row[r["key"]] = v
                        old["seen"].setdefault(p, today)
                    elif abs(v - row[r["key"]]) > 0.005 * max(abs(v), abs(row[r["key"]])):
                        note = [g, t, p, r["key"], v]
                        if note not in [n[1:] for n in revised]:
                            revised.append([today, *note])

def merge_prices(old, x, today):
    """เก็บเฉพาะสัปดาห์ที่จบแล้ว คืนสัดส่วนราคาใหม่ต่อราคาเดิมถ้ามีการแตกพาร์"""
    week = dt.date.fromisoformat(today)
    done = [p for p in x["priceWeekly"] if dt.date.fromisoformat(p[0]) + dt.timedelta(days=5) <= week]
    have = {p[0]: p for p in old["priceWeekly"]}
    both = [(p[1], have[p[0]][1]) for p in done if p[0] in have and have[p[0]][1]]
    k = float(np.median([a / b for a, b in both])) if len(both) >= 8 else 1.0
    if abs(k - 1) <= 0.02:
        k = 1.0
    else:
        for p in have.values():
            p[1:5] = [round(v * k, 4) for v in p[1:5]]
    for p in done:
        have.setdefault(p[0], list(p))
    old["priceWeekly"] = [have[d] for d in sorted(have)]
    paid = {d["date"]: d["amount"] * k for d in old["dividends"]}
    for d in x["dividends"]:
        paid.setdefault(d["date"], d["amount"])
    old["dividends"] = [{"date": d, "amount": round(paid[d], 6)} for d in sorted(paid)]
    return k

def size(o):
    return sum(len(r) for g in GROUPS for t in o.get(g, {}).values() for r in t.values()), len(o["priceWeekly"]), len(o["dividends"])

def update(old, x, c, unit, today):
    """คืน (สำเนาใหม่, สัดส่วนแตกพาร์) ถ้าผลลัพธ์มีข้อมูลน้อยกว่าเดิมจะหยุดทันที"""
    new = json.loads(json.dumps(old)) if old else {"symbol": x["symbol"], "since": today, "seen": {}, "priceWeekly": [], "dividends": [], "revised": []}
    before = size(new)
    new |= {k: c[k] for k in ("name_th", "sector") if c.get(k)}
    new.setdefault("unit", unit)                      # หน่วยของงบที่เก็บไว้แล้วไม่เปลี่ยนตามรอบที่ Yahoo ส่งงบผิดบริษัทมา
    merge_statements(new, x, today, new["revised"])
    k = merge_prices(new, x, today)
    if any(a < b for a, b in zip(size(new), before)):
        raise RuntimeError("ข้อมูลน้อยลง")
    return new, k

def store(c, x, today, folder=DIR):
    path = os.path.join(folder, c["symbol"] + ".json")
    old = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else None
    a = table(x["annual"])
    unit = "THB" if baht_rate(x, a, usdthb()) == 1 else "USD"
    new, k = update(old, x, c, unit, today)
    if old and k != 1:
        save(old, os.path.join(folder, f"{c['symbol']}.before-{today}.json"))
    if new != old:
        save(new, path)
    return new != old

def factors(today, folder=DIR):
    """ราคาปัจจัยที่ใช้ทำกราฟมีแค่ห้าถึงสิบปีล่าสุด เก็บจุดเก่าไว้ด้วย"""
    path = os.path.join(folder, "_factors.json")
    old = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    new = json.loads(json.dumps(old))
    for k, s in read("public", "data", "factor_history.json")["series"].items():
        box = new.setdefault(k, {"freq": s["freq"], "source": s["source"], "code": s["code"], "points": []})
        have = {d: v for d, v in box["points"]}
        for d, v in s["points"][:-1]:             # จุดล่าสุดอาจยังไม่จบสัปดาห์หรือเดือน
            have.setdefault(d, v)
        box["points"] = [[d, have[d]] for d in sorted(have)]
    if new != old:
        save(new, path)

def rounds(today):
    """จดรายชื่อ SET50 และ SET100 ของแต่ละครึ่งปีเมื่อ data/set100.json เปลี่ยน"""
    path, L = os.path.join(ROOT, "data", "index_history.json"), read("data", "set100.json")
    h, day = read("data", "index_history.json"), dt.date.fromisoformat(today)
    now = {"set50": sorted(c["symbol"] for c in L if c.get("set50")), "set100": sorted(c["symbol"] for c in L)}
    if now != {k: h[max(h)][k] for k in now}:
        start = day.replace(month=7 if 6 <= day.month < 12 else 1, day=1, year=day.year + (day.month == 12))
        h.setdefault(str(start), now)
        save(h, path)

def main():
    today = str(dt.datetime.now(dt.timezone(dt.timedelta(hours=7))).date())
    os.makedirs(DIR, exist_ok=True)
    changed, bad = 0, []
    for c in read("data", "set100.json"):
        try:
            changed += store(c, read("public", "data", "fin", c["symbol"] + ".json"), today)
        except Exception as e:                    # ตัวหนึ่งพังไม่ควรทำให้ตัวอื่นไม่ถูกเก็บ
            bad.append(f"{c['symbol']}: {type(e).__name__} {e}")
    factors(today)
    rounds(today)
    print("เก็บเพิ่ม", changed, "ตัว รวม", len(glob.glob(os.path.join(DIR, "[A-Z]*.json"))), "ไฟล์", "ไม่สำเร็จ" if bad else "", *bad)

if __name__ == "__main__":
    main()
