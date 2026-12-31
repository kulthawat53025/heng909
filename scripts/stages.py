#!/usr/bin/env python3
"""จัดหุ้นไทยทุกตัวเป็น stage 1 ถึง 4 ตามแนวของ Stan Weinstein เขียน public/data/stages.json
และเส้นราคาย้อนหลังของหุ้น SET100 สำหรับกราฟแถบสี เขียน public/data/stage_chart.json

ใช้:  python scripts/stages.py                    งานรายวัน คิดใหม่เฉพาะเมื่อจบสัปดาห์ใหม่ (ปิดตลาดวันศุกร์) ราว 5 นาที
      python scripts/stages.py --force            คิดใหม่ทันทีแม้สัปดาห์นี้คิดไปแล้ว
      python scripts/stages.py --week 2027-01-01  ระบุวันศุกร์ของสัปดาห์เอง ใช้เมื่อวันศุกร์เป็นวันหยุดและตลาดปิดสัปดาห์แล้ว

กติกา ใช้ราคาปิดรายสัปดาห์ที่ไม่รวมปันผล ผู้ใช้เลือกวิธีนี้แทนวิธีเดิมที่ดูความชันของเส้น เมื่อ 2026-12-31
2 ขาขึ้น    ราคาปิดสูงสุดในรอบ 39 สัปดาห์ แล้วอยู่ต่อจนราคาหลุดใต้ค่าเฉลี่ย 30 สัปดาห์เกินความผันผวนหนึ่งสัปดาห์
4 ขาลง     ราคาปิดต่ำสุดในรอบ 39 สัปดาห์ แล้วอยู่ต่อจนราคาขึ้นเหนือค่าเฉลี่ย 30 สัปดาห์เกินความผันผวนหนึ่งสัปดาห์
3 ทำยอด    ออกจาก 2 แล้วยังไม่ทำจุดสูงสุดหรือต่ำสุดใหม่
1 สร้างฐาน  ออกจาก 4 แล้วยังไม่ทำจุดสูงสุดหรือต่ำสุดใหม่
ความผันผวนคือส่วนเบี่ยงเบนมาตรฐานของการขยับรายสัปดาห์ในรอบ 26 สัปดาห์ อย่างน้อย 1%
"""
import datetime as dt, os, sys
import numpy as np
import pandas as pd
from weekly_picks import ROOT, read, save
from dividend_basket import download

OUT = os.path.join(ROOT, "public", "data", "stages.json")
CHART, SHOW = os.path.join(ROOT, "public", "data", "stage_chart.json"), 208      # กราฟย้อนหลัง 4 ปี
START = "2018-01-01"      # stage ขึ้นกับอดีต จึงเริ่มจากวันเดิมทุกครั้ง
WEEKS, BACK, BREAK, OTHER = 30, 5, 39, (26, 52)      # OTHER คือรอบที่ใช้ดูว่า stage ชัดหรือก้ำกึ่ง
IDLE_DAYS, HOLE_DAYS, STOP_DAYS, MAX_FAIL = 30, 45, 180, 0.05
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

def label(c, n=BREAK):
    """คืน (เส้นเฉลี่ย, เส้นขยับกี่เท่า, stage ของทุกสัปดาห์) 0 คือยังจัดไม่ได้"""
    ma = c.rolling(WEEKS).mean()
    vol = np.log(c).diff().rolling(26, min_periods=20).std().clip(lower=0.01)
    hi, lo = c.rolling(n).max(), c.rolling(n).min()
    up, down = (c >= hi) & (hi > lo), (c <= lo) & (hi > lo)
    out, now = [], 0
    for u, d, above, below in zip(up, down, c > ma * (1 - vol), c < ma * (1 + vol)):
        now = 2 if u else 4 if d else 3 if now == 2 and not above else 1 if now == 4 and not below else now
        out.append(now)
    return ma, ma / ma.shift(BACK) - 1, out

def row(h, end, day):
    traded, h = h.index[h["Volume"] > 0], h[h["Close"] > 0]
    for a, b in zip(traded, traded[1:]):      # พักซื้อขายเกินครึ่งปี เช่น THAI Yahoo ให้ราคาเดิมค้างไว้ ตัดทิ้งแล้วเริ่มนับใหม่
        if (b - a).days > STOP_DAYS:
            h = h[(h.index <= a) | (h.index >= b)]
    hole = np.flatnonzero(np.diff(h.index.values) > np.timedelta64(HOLE_DAYS, "D"))      # Yahoo ขาดราคาหลายเดือน เช่น BANPU เริ่มนับใหม่หลังช่วงนั้น
    h = h.iloc[hole[-1] + 1:] if len(hole) else h
    c = h["Close"].astype(float).resample("W-FRI").last().ffill()
    c = c.reindex(pd.date_range(c.index[0], end, freq="W-FRI")).ffill()
    ma, slope, st = label(c)
    recent = h[h.index > day - pd.Timedelta(days=90)]
    now = st[-1]
    num = lambda v, d=4: None if v is None or not np.isfinite(v) else round(float(v), d)
    r = {"stage": now, "prev": st[-2] if len(st) > 1 else 0, "weeks": next((i for i, v in enumerate(reversed(st)) if v != now), len(st)),
         "clear": all(label(c, n)[2][-1] == now for n in OTHER), "close": num(c.iloc[-1], 2), "ma": num(ma.iloc[-1], 2),
         "dist": num(c.iloc[-1] / ma.iloc[-1] - 1), "slope": num(slope.iloc[-1]), "value": num((recent["Close"] * recent["Volume"]).median() / 1e6, 1)}
    if not len(traded) or traded[-1] < day - pd.Timedelta(days=IDLE_DAYS):
        r.update(stage=0, why="idle")
    elif not now or h.index[-1] < day - pd.Timedelta(days=HOLE_DAYS):
        r.update(stage=0, why="short")
    hist = None if not r["stage"] else {"c": [num(v, 2) for v in c.iloc[-SHOW:]], "m": [num(v, 2) for v in ma.iloc[-SHOW:]], "s": "".join(map(str, st[-SHOW:]))}
    return r, hist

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
    rows, chart = {}, {}
    for s in sorted(raw):
        r, hist = row(raw[s], end, day)
        if s in sets and hist:
            chart[s] = hist
        rows[s] = {"name": names[s][0].replace(" Public Company Limited", ""), "sector": names[s][1], **r}
    save({"week": str(end.date()), "date": str(day.date()), "rows": chart}, CHART)
    save({"week": str(end.date()), "date": str(day.date()), "failed": failed, "rows": rows}, OUT)
    n = [sum(r["stage"] == k for r in rows.values()) for k in range(5)]
    print(f"สัปดาห์ {end.date()} ราคาวันที่ {day.date()} ได้ {len(rows)} ตัว stage 1-4 {n[1:]} จัดไม่ได้ {n[0]} ดึงไม่สำเร็จ {failed}")

if __name__ == "__main__":
    main()
