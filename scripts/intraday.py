"""แท่งเทียนระหว่างวันของวันทำการล่าสุด แท่งละ 15 นาที สำหรับกราฟเล็กข้างชื่อหุ้น

ใช้: python scripts/intraday.py
เขียน public/data/intraday.json: {date, at, times, rows: {หุ้น: {prev, close, day, c}}}
  at     เวลาของราคาล่าสุด   times เวลาเริ่มของแต่ละแท่ง
  prev   ราคาปิดวันทำการก่อนหน้า   close ราคาล่าสุดของวันนั้น (หลังตลาดปิดคือราคาปิด)
  day    แท่งรายวันของวันนี้ [เปิด สูง ต่ำ ปิด ปริมาณ]
  c      แท่งเรียงตาม times แท่งละ [เปิด สูง ต่ำ ปิด] ช่วงที่ไม่มีการซื้อขายเป็น null
สร้างจากราคา 5 นาทีของ Yahoo ซึ่งไม่มีราคาตอนเปิดและตอนปิดตลาด จึงใช้ราคาเปิดและปิดรายวันกับแท่งแรกและแท่งสุดท้าย
และ public/data/daily.json: {dates, rows: {หุ้น: แท่งรายวัน 30 วันทำการก่อนวันนี้}} หน้าเว็บต่อท้ายด้วย day เอง
หุ้นที่ Yahoo ไม่มีราคารายวันครบ รวมจากราคา 5 นาทีย้อนหลัง 60 วันแทน ซึ่งขาดรายการตอนเปิดและปิดตลาด
แถว SET คือดัชนีตลาด  ดึงไม่ได้หรือได้ไม่ถึงครึ่ง จะเก็บไฟล์เดิมไว้
"""
import json
import os
import sys
import time
from collections import Counter

import pandas as pd
import yfinance as yf

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
COLS = ["Open", "High", "Low", "Close", "Volume"]
INDEX = "SET"                       # ดัชนีตลาด ใน Yahoo ใช้ชื่อ ^SET.BK
SLOTS = [f"{h}:{m:02d}" for h, m in [(h, m) for h in (10, 11, 12, 14, 15, 16) for m in (0, 15, 30, 45)]
         if not (h in (12, 16) and m >= 30)]            # 10:00 ถึง 12:30 และ 14:00 ถึง 16:30
OUT = os.path.join(ROOT, "public", "data")
DAYS = 30                           # แท่งรายวันในหน้าหุ้น


def ticker(s):
    return ("^" if s == INDEX else "") + s + ".BK"


def prices(symbols, tries=3, **kw):
    """ราคาเปิด สูง ต่ำ ปิด และปริมาณ ของหลายหุ้น ลองซ้ำเฉพาะตัวที่ยังไม่ได้"""
    got, left = {}, list(symbols)
    for n in range(tries):
        if not left:
            break
        time.sleep(20 * n)
        for i in range(0, len(left), 25):          # แบ่งเป็นชุด กันโดนจำกัดจำนวนครั้ง
            part = left[i:i + 25]
            try:
                h = yf.download([ticker(s) for s in part], group_by="ticker", auto_adjust=False,
                                actions=False, progress=False, threads=4, **kw)
            except Exception as e:
                print("ดึงชุดนี้ไม่ได้", e)
                continue
            for s in part:
                if ticker(s) in h.columns.get_level_values(0):
                    c = h[ticker(s)][COLS].dropna()
                    if len(c):
                        got[s] = c
            time.sleep(2)
        left = [s for s in left if s not in got]
    return got


def slot(t):
    """ช่องของแท่งที่เวลานี้อยู่ ราคาหลังจบรอบเช้าหรือบ่ายนับเข้าแท่งสุดท้ายของรอบ"""
    return max((s for s in SLOTS if s <= t.strftime("%H:%M")), default=SLOTS[0])


def merge(h, by):
    """รวมแท่งสั้นเป็นแท่งยาวตามกลุ่ม by"""
    g = h.groupby(by).agg({"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"})
    return {k: [float(v) for v in b] for k, b in zip(g.index, g.values)}


def tidy(b):
    return [round(v, 3) for v in b[:4]] + [int(v) for v in b[4:]]


def build(fine, day, long):
    """fine แท่ง 5 นาทีล่าสุด  day แท่งรายวัน  long แท่ง 5 นาที 60 วันของหุ้นที่ราคารายวันไม่ครบ"""
    fine, long = ({s: h.tz_convert("Asia/Bangkok") for s, h in x.items()} for x in (fine, long))
    last = max(h.index[-1].date() for h in fine.values())
    daily = {}
    for s in fine:                                 # ราคารายวันมาก่อน ไม่มีจึงใช้ที่รวมจาก 5 นาที
        daily[s] = {d: b for h in (long.get(s), fine[s]) if h is not None for d, b in merge(h, h.index.date).items()}
        if s in day:
            daily[s].update({pd.Timestamp(t).date(): [float(v) for v in b] for t, b in zip(day[s].index, day[s].values)})
    today = {s: h[h.index.date == last] for s, h in fine.items()}
    at = max(h.index[-1] for h in today.values() if len(h))
    times = SLOTS[:SLOTS.index(slot(at)) + 1]
    rows = {}
    for s, h in today.items():
        before = [daily[s][d] for d in sorted(daily[s]) if d < last]
        if not before:
            continue
        d, bars = daily[s].get(last), merge(h, [slot(t) for t in h.index]) if len(h) else {}
        if bars and d:                             # ราคาเปิดและปิดไม่อยู่ในข้อมูล 5 นาที
            a, z = bars[min(bars)], bars[max(bars)]
            a[0], a[1], a[2] = d[0], max(a[1], d[0]), min(a[2], d[0])
            z[1], z[2], z[3] = max(z[1], d[3]), min(z[2], d[3]), d[3]
        rows[s] = {"prev": round(before[-1][3], 3), "close": round((d or before[-1])[3], 3), "day": tidy(d) if d else None,
                   "c": [tidy(bars[t][:4]) if t in bars else None for t in times]}
    count = Counter(d for b in daily.values() for d in b if d < last)
    dates = sorted(d for d, n in count.items() if n > len(daily) / 2)[-DAYS:]
    return ({"date": str(last), "at": at.strftime("%H:%M"), "times": times, "rows": rows},
            {"dates": [str(d) for d in dates], "rows": {s: [tidy(b[d]) if d in b else None for d in dates] for s, b in daily.items()}})


def save(name, d):
    with open(os.path.join(OUT, name + ".tmp"), "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(os.path.join(OUT, name + ".tmp"), os.path.join(OUT, name))


def main():
    with open(os.path.join(OUT, "set100.json"), encoding="utf-8") as f:
        symbols = [INDEX] + [c["symbol"] for c in json.load(f)]
    fine = prices(symbols, period="5d", interval="5m")
    day = prices(symbols, period="3mo", interval="1d")
    short = [s for s in symbols if s not in day or len(day[s]) <= DAYS]
    if len(fine) < len(symbols) / 2 or len(short) > len(symbols) / 2:
        sys.exit(f"ได้ {len(fine)} จาก {len(symbols)} ตัว ราคารายวันไม่ครบ {len(short)} ตัว เก็บไฟล์เดิมไว้")
    res, daily = build(fine, day, prices(short, period="60d", interval="5m"))
    save("intraday.json", res)
    save("daily.json", daily)
    print(f"{res['date']} ถึง {res['at']} ได้ {len(res['rows'])} ตัว {len(res['times'])} แท่ง รายวัน {len(daily['dates'])} วัน ใช้ราคา 5 นาทีแทน {short} ขาด",
          [s for s in symbols if s not in res["rows"]])


if __name__ == "__main__":
    main()
