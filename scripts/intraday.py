"""แท่งเทียนระหว่างวันของวันทำการล่าสุด แท่งละ 15 นาที สำหรับกราฟเล็กข้างชื่อหุ้น

ใช้: python scripts/intraday.py
เขียน public/data/intraday.json: {date, at, times, rows: {หุ้น: {prev, close, c}}}
  at     เวลาของราคาล่าสุด   times เวลาเริ่มของแต่ละแท่ง
  prev   ราคาปิดวันทำการก่อนหน้า   close ราคาล่าสุดของวันนั้น (หลังตลาดปิดคือราคาปิด)
  c      แท่งเรียงตาม times แท่งละ [เปิด สูง ต่ำ ปิด] ช่วงที่ไม่มีการซื้อขายเป็น null
สร้างจากราคา 5 นาทีของ Yahoo ซึ่งไม่มีราคาตอนเปิดและตอนปิดตลาด จึงใช้ราคาเปิดและปิดรายวันกับแท่งแรกและแท่งสุดท้าย
แถว SET คือดัชนีตลาด  ดึงไม่ได้หรือได้ไม่ถึงครึ่ง จะเก็บไฟล์เดิมไว้
"""
import json
import os
import sys
import time

import pandas as pd
import yfinance as yf

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
INDEX = "SET"                       # ดัชนีตลาด ใน Yahoo ใช้ชื่อ ^SET.BK
SLOTS = [f"{h}:{m:02d}" for h, m in [(h, m) for h in (10, 11, 12, 14, 15, 16) for m in (0, 15, 30, 45)]
         if not (h in (12, 16) and m >= 30)]            # 10:00 ถึง 12:30 และ 14:00 ถึง 16:30
OUT = os.path.join(ROOT, "public", "data", "intraday.json")


def ticker(s):
    return ("^" if s == INDEX else "") + s + ".BK"


def prices(symbols, tries=3, **kw):
    """ราคาเปิด สูง ต่ำ ปิด ของหลายหุ้น ลองซ้ำเฉพาะตัวที่ยังไม่ได้"""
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
                    c = h[ticker(s)][["Open", "High", "Low", "Close"]].dropna()
                    if len(c):
                        got[s] = c
            time.sleep(2)
        left = [s for s in left if s not in got]
    return got


def slot(t):
    """ช่องของแท่งที่เวลานี้อยู่ ราคาหลังจบรอบเช้าหรือบ่ายนับเข้าแท่งสุดท้ายของรอบ"""
    return max((s for s in SLOTS if s <= t.strftime("%H:%M")), default=SLOTS[0])


def build(fine, day):
    """fine แท่ง 5 นาที  day แท่งรายวัน"""
    bkk = {s: c.tz_convert("Asia/Bangkok") for s, c in fine.items()}
    last = max(c.index[-1].date() for c in bkk.values())
    today = {s: c[c.index.date == last] for s, c in bkk.items()}
    at = max(c.index[-1] for c in today.values() if len(c))
    times = SLOTS[:SLOTS.index(slot(at)) + 1]
    rows = {}
    for s, c in today.items():
        d = {pd.Timestamp(t).date(): float(v) for t, v in day[s]["Close"].items()} if s in day else {}
        first = {pd.Timestamp(t).date(): float(v) for t, v in day[s]["Open"].items()} if s in day else {}
        before = [d[t] for t in sorted(d) if t < last]
        older = bkk[s][bkk[s].index.date < last]
        if not before and len(older):              # หุ้นเพิ่งกลับมาซื้อขาย Yahoo ยังไม่มีราคารายวันย้อนหลัง
            before = [float(older["Close"].iloc[-1])]
        if not before:
            continue
        g = c.groupby([slot(t) for t in c.index]).agg({"Open": "first", "High": "max", "Low": "min", "Close": "last"})
        bars = {t: [float(v) for v in b] for t, b in zip(g.index, g.values)}
        now = d.get(last) or (float(c["Close"].iloc[-1]) if len(c) else before[-1])
        if bars:
            if last in first:                      # ราคาเปิดก็ไม่อยู่ในข้อมูล 5 นาที
                b = bars[min(bars)]
                b[0], b[1], b[2] = first[last], max(b[1], first[last]), min(b[2], first[last])
            b = bars[max(bars)]
            b[1], b[2], b[3] = max(b[1], now), min(b[2], now), now
        rows[s] = {"prev": round(before[-1], 3), "close": round(now, 3),
                   "c": [[round(v, 3) for v in bars[t]] if t in bars else None for t in times]}
    return {"date": str(last), "at": at.strftime("%H:%M"), "times": times, "rows": rows}


def main():
    with open(os.path.join(ROOT, "public", "data", "set100.json"), encoding="utf-8") as f:
        symbols = [INDEX] + [c["symbol"] for c in json.load(f)]
    fine = prices(symbols, period="5d", interval="5m")
    day = prices(symbols, period="1mo", interval="1d")
    res = build(fine, day) if fine else {"rows": {}}
    if len(res["rows"]) < len(symbols) / 2:
        sys.exit(f"ได้ {len(res['rows'])} จาก {len(symbols)} ตัว เก็บไฟล์เดิมไว้")
    with open(OUT + ".tmp", "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(OUT + ".tmp", OUT)
    print(f"{res['date']} ถึง {res['at']} ได้ {len(res['rows'])} ตัว {len(res['times'])} แท่ง ขาด",
          [s for s in symbols if s not in res["rows"]])


if __name__ == "__main__":
    main()
