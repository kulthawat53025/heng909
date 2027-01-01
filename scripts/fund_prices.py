#!/usr/bin/env python3
"""ราคาปิดรายวันของกองทุนและหุ้นในแผนซื้อ พร้อมปันผล การแตกพาร์ และค่าเงินบาท สำหรับหน้าพอร์ตจริง (#port)

ใช้:  python scripts/fund_prices.py     งานรายวัน เขียน public/data/fund_prices.json
มีแต่ราคาตลาด ไม่มีข้อมูลว่าใครถืออะไร รายการซื้อขายอยู่ในเบราว์เซอร์ของผู้ใช้เท่านั้น
ราคาของ Yahoo ปรับการแตกพาร์ย้อนหลังให้แล้ว จึงดึงใหม่ทั้งชุดทุกครั้ง และเก็บวันแตกพาร์ไว้ปรับจำนวนหน่วยที่ซื้อก่อนหน้า
"""
import datetime as dt, json, math, os, sys, time
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, START = os.path.join(ROOT, "public", "data", "fund_prices.json"), "2026-12-01"
NAMES, FX = ["VOO", "SCHD", "GEV", "BE", "VIST", "MRK", "AZN", "RVMD", "RTX", "MP", "USAR", "TLT", "TMF", "GLD", "UGL", "QQQ", "QLD"], "THB=X"

def fetch(s):
    import yfinance as yf
    for wait in (0, 5, 20):
        time.sleep(wait)
        try:
            h = yf.Ticker(s).history(start=START, interval="1d", auto_adjust=False)
            if len(h):
                return {str(i.date()): {"c": float(r["Close"]), "d": float(r.get("Dividends", 0) or 0), "s": float(r.get("Stock Splits", 0) or 0)} for i, r in h.iterrows()}
        except Exception as e:
            print(f"  {s} ดึงไม่ได้: {type(e).__name__}")
    return {}

def build(raw, today):
    """ใช้เฉพาะวันที่มีราคาปิดครบทุกรายการ คืน None ถ้ารายการไหนไม่มีราคาเลย"""
    good = {s: {d: v for d, v in raw.get(s, {}).items() if d <= today and math.isfinite(v["c"]) and v["c"] > 0} for s in [*NAMES, FX]}
    if not all(good.values()):
        return None
    days = sorted(set.intersection(*(set(good[s]) for s in NAMES)))
    fxd = sorted(good[FX])
    days = [d for d in days if fxd[0] <= d]
    if not days:
        return None
    fx = [round(good[FX][max(x for x in fxd if x <= d)]["c"], 4) for d in days]
    rows = {s: {"c": [round(good[s][d]["c"], 4) for d in days],
                "d": {d: round(v["d"], 6) for d, v in good[s].items() if v["d"] > 0 and days[0] <= d <= days[-1]},
                "s": {d: v["s"] for d, v in good[s].items() if v["s"] > 0 and days[0] <= d <= days[-1]}} for s in NAMES}
    return {"asOf": days[-1], "days": days, "fx": fx, "rows": rows}

def main():
    now = dt.datetime.now(ZoneInfo("America/New_York"))
    today = str((now if now.hour >= 17 else now - dt.timedelta(days=1)).date())      # ก่อนตลาดปิด ราคาของวันนี้ยังไม่ใช่ราคาปิด
    new = build({s: fetch(s) for s in [*NAMES, FX]}, today)
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            old = json.load(f)
        if new and len(new["days"]) < len(old["days"]):
            new = None                                                               # ได้วันน้อยกว่าเดิมแปลว่า Yahoo ส่งมาไม่ครบ
    if not new:
        sys.exit("ราคาไม่ครบ ใช้ไฟล์เดิม")
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(new, f, ensure_ascii=False, separators=(",", ":"))
    print("บันทึกราคาถึง", new["asOf"], len(new["days"]), "วัน")

if __name__ == "__main__":
    main()
