#!/usr/bin/env python3
"""จัดหุ้นไทยทุกตัวเป็น stage 1 ถึง 4 ตามแนวของ Stan Weinstein เขียน public/data/stages.json

ใช้:  python scripts/stages.py                    งานรายวัน คิดใหม่เฉพาะเมื่อจบสัปดาห์ใหม่ (ปิดตลาดวันศุกร์) ราว 5 นาที
      python scripts/stages.py --force            คิดใหม่ทันทีแม้สัปดาห์นี้คิดไปแล้ว
      python scripts/stages.py --week 2027-01-01  ระบุวันศุกร์ของสัปดาห์เอง ใช้เมื่อวันศุกร์เป็นวันหยุดและตลาดปิดสัปดาห์แล้ว

กติกา ใช้ราคาปิดรายสัปดาห์ที่ไม่รวมปันผล เทียบกับค่าเฉลี่ย 30 สัปดาห์
2 ขาขึ้น    ราคาอยู่เหนือเส้น และเส้นขึ้นเกิน 1% ใน 5 สัปดาห์
4 ขาลง     ราคาอยู่ใต้เส้น และเส้นลงเกิน 1% ใน 5 สัปดาห์
3 ทำยอด    เคยเป็น 2 แต่เงื่อนไขขาขึ้นไม่ครบแล้ว
1 สร้างฐาน  เคยเป็น 4 แต่เงื่อนไขขาลงไม่ครบแล้ว
จะเปลี่ยนต้องเข้าเงื่อนไขใหม่สองสัปดาห์ติดกัน ตัวเลข 1% และสองสัปดาห์เรากำหนดเอง
"""
import datetime as dt, os, sys
import numpy as np
import pandas as pd
from weekly_picks import ROOT, read, save
from dividend_basket import download

OUT = os.path.join(ROOT, "public", "data", "stages.json")
START = "2018-01-01"      # stage ขึ้นกับอดีต จึงเริ่มจากวันเดิมทุกครั้ง
WEEKS, BACK, FLAT, LOOSE = 30, 5, 0.01, (0.005, 0.02)
IDLE_DAYS, HOLE_DAYS, MAX_FAIL = 30, 45, 0.05
# บริษัทจริงที่ไม่มีใน data/thai_stocks.json ไม่เติมลงไฟล์นั้น เพราะพอร์ตปันผลที่ล็อกกติกาแล้วอ่านไฟล์เดียวกัน
EXTRA = {"AOT": ["Airports of Thailand Public Company Limited", "Industrials"], "ATP30": ["ATP 30 Public Company Limited", "Industrials"],
         "B52": ["B-52 Capital Public Company Limited", "Real Estate"], "BEM": ["Bangkok Expressway and Metro Public Company Limited", "Industrials"],
         "DMT": ["Don Muang Tollway Public Company Limited", "Industrials"], "RP": ["Raja Ferry Port Public Company Limited", "Industrials"],
         "S11": ["S 11 Group Public Company Limited", "Financials"], "SAV": ["Samart Aviation Solutions Public Company Limited", "Industrials"],
         "SMD100": ["SMD Rise Public Company Limited", "Health Care"]}

def last_week(now):
    """วันศุกร์ของสัปดาห์ล่าสุดที่จบแล้ว now เป็นเวลาไทย"""
    d = now.date() - dt.timedelta(days=(now.weekday() - 4) % 7)
    return d if d < now.date() or now.hour >= 17 else d - dt.timedelta(days=7)

def label(c, flat=FLAT):
    """คืน (เส้นเฉลี่ย, เส้นขยับกี่เท่า, stage ของทุกสัปดาห์) 0 คือยังจัดไม่ได้"""
    ma = c.rolling(WEEKS).mean()
    slope = ma / ma.shift(BACK) - 1
    out, now, before = [], 0, None
    for p, m, s in zip(c, ma, slope):
        if np.isnan(s):
            out.append(0)
            continue
        want = 2 if p > m and s > flat else 4 if p < m and s < -flat else 0
        if before is None or want == before:
            now = want or {2: 3, 4: 1}.get(now, now)
        out.append(now)
        before = want
    return ma, slope, out

def row(h, end, day):
    traded, h = h.index[h["Volume"] > 0], h[h["Close"] > 0]
    hole = np.flatnonzero(np.diff(h.index.values) > np.timedelta64(HOLE_DAYS, "D"))      # Yahoo ขาดราคาหลายเดือน เช่น BANPU เริ่มนับใหม่หลังช่วงนั้น
    h = h.iloc[hole[-1] + 1:] if len(hole) else h
    c = h["Close"].astype(float).resample("W-FRI").last().ffill()
    c = c.reindex(pd.date_range(c.index[0], end, freq="W-FRI")).ffill()
    ma, slope, st = label(c)
    recent = h[h.index > day - pd.Timedelta(days=90)]
    now = st[-1]
    num = lambda v, d=4: None if v is None or not np.isfinite(v) else round(float(v), d)
    r = {"stage": now, "prev": st[-2] if len(st) > 1 else 0, "weeks": next((i for i, v in enumerate(reversed(st)) if v != now), len(st)),
         "clear": all(label(c, f)[2][-1] == now for f in LOOSE), "close": num(c.iloc[-1], 2), "ma": num(ma.iloc[-1], 2),
         "dist": num(c.iloc[-1] / ma.iloc[-1] - 1), "slope": num(slope.iloc[-1]), "value": num((recent["Close"] * recent["Volume"]).median() / 1e6, 1)}
    if not len(traded) or traded[-1] < day - pd.Timedelta(days=IDLE_DAYS):
        r.update(stage=0, why="idle")
    elif not now or h.index[-1] < day - pd.Timedelta(days=HOLE_DAYS):
        r.update(stage=0, why="short")
    return r, st

def main():
    now = dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=7)
    end = dt.date.fromisoformat(sys.argv[sys.argv.index("--week") + 1]) if "--week" in sys.argv else last_week(now)
    old = read("public", "data", "stages.json") if os.path.exists(OUT) else {}
    if "--force" not in sys.argv and old.get("week", "") >= end.isoformat():
        return print("คิดสัปดาห์", old["week"], "ไปแล้ว")
    sets = {c["symbol"]: c for c in read("data", "set100.json")}
    names = {**read("data", "thai_stocks.json"), **EXTRA}
    names.update({s: [c["name_en"], ""] for s, c in sets.items() if s not in names})
    raw, failed = download(sorted(names), START)
    if len(failed) > MAX_FAIL * len(names) or len(raw) < 0.8 * len(names):
        sys.exit(f"ดึงราคาได้ {len(raw)} จาก {len(names)} ตัว ใช้ผลเดิมไปก่อน")
    end = pd.Timestamp(end)
    raw = {s: h[(h.index <= end) & (h.index >= sets.get(s, {}).get("since", START))] for s, h in raw.items()}
    raw = {s: h for s, h in raw.items() if (h["Close"] > 0).any()}
    day = pd.Series([h.index[-1] for h in raw.values()]).mode()[0]      # วันทำการสุดท้ายของสัปดาห์
    if (end - day).days > 6:
        sys.exit(f"ยังไม่มีราคาของสัปดาห์ {end.date()} ใช้ผลเดิมไปก่อน")
    rows = {}
    for s in sorted(raw):
        r, _ = row(raw[s], end, day)
        rows[s] = {"name": names[s][0].replace(" Public Company Limited", ""), "sector": names[s][1], **r}
    save({"week": str(end.date()), "date": str(day.date()), "failed": failed, "rows": rows}, OUT)
    n = [sum(r["stage"] == k for r in rows.values()) for k in range(5)]
    print(f"สัปดาห์ {end.date()} ราคาวันที่ {day.date()} ได้ {len(rows)} ตัว stage 1-4 {n[1:]} จัดไม่ได้ {n[0]} ดึงไม่สำเร็จ {failed}")

if __name__ == "__main__":
    main()
