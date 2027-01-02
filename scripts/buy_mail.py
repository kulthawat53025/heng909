#!/usr/bin/env python3
"""ยอดซื้อของเดือน สำหรับใส่บนสุดของอีเมลก่อนตลาดสหรัฐเปิดในวันซื้อ scripts/mails.py เป็นตัวส่ง

สัดส่วนมาจาก public/data/us.json ซึ่งต้องคิดจากราคาปิดวันสุดท้ายของเดือนก่อนแล้วเท่านั้น ถ้าข้อมูลไม่มาทัน จะบอกว่าอย่าเพิ่งซื้อ
แล้วใส่ยอดในอีเมลของวันทำการถัดไปให้ ไม่รู้ว่าผู้ใช้ถืออะไรอยู่ เพราะข้อมูลนั้นอยู่ในเบราว์เซอร์ ยอดซื้อจึงเป็นยอดของเงินใหม่ตามสัดส่วนล้วน
"""
import datetime as dt, math, os, re
from zoneinfo import ZoneInfo

ROOT, SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "https://heng909.pages.dev/"
BUDGET, UNTIL, VIEW = 30000, "2027-12", {"GEV": 2, "BE": 1, "VIST": 1, "MRK": 1, "AZN": 0.5, "RVMD": 0.5, "RTX": 1, "MP": 0.7, "USAR": 0.3}        # ต้องตรงกับ VIEW และเงินตั้งต้นใน public/assets/app.js หน่วยเป็นส่วนใน 30
ORDER = ["SPY", "SCHD", *VIEW, "GLD", "QQQ", "QLD"]        # ลำดับเดียวกับ MIXED ใน app.js ใช้ตอนเศษเท่ากัน
SCHD = 0.3        # ส่วนของ S&P 500 ที่แบ่งไป SCHD ต้องตรงกับ VIEW.schd
GOLD = 0.05        # ส่วนของทั้งแผนที่เป็นทอง ต้องตรงกับ VIEW.gold
TH = ZoneInfo("Asia/Bangkok")
DAYS = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"]
MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]
day_th = lambda d: f"{DAYS[d.weekday()]} {d.day} {MONTHS[d.month - 1]}"
LATE_DAYS = 7          # ถ้าวันซื้อส่งยอดไม่ได้ ตามส่งให้อีกไม่เกินกี่วัน

def easter(y):
    a, b, c = y % 19, y // 100, y % 100
    h = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    k = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    q = h + k - 7 * ((a + 11 * h + 22 * k) // 451) + 114
    return dt.date(y, q // 31, q % 31 + 1)

def shut(d):
    """ตลาดหุ้นสหรัฐปิดหรือไม่ ช่วงต้นเดือนและสิ้นเดือนต้องได้ผลเดียวกับ usShut ใน app.js"""
    m, n, w = d.month, d.day, d.weekday()
    fixed = lambda M, D: (m == M and n == D) or (m == M and n == D + 1 and w == 0) or (m == M and n == D - 1 and w == 4)     # ตรงวันอาทิตย์เลื่อนไปวันจันทร์ ตรงวันเสาร์เลื่อนมาวันศุกร์
    return (w >= 5 or (m == 1 and (n == 1 or (n == 2 and w == 0))) or fixed(6, 19) or fixed(7, 4) or fixed(12, 25)
            or (w == 0 and ((m in (1, 2) and 15 <= n <= 21) or (m == 5 and n > 24) or (m == 9 and n < 8)))
            or (m == 11 and w == 3 and 22 <= n <= 28) or d == easter(d.year) - dt.timedelta(2))

def first_day(d):
    """วันทำการแรกของเดือน"""
    d = d.replace(day=1)
    while shut(d):
        d += dt.timedelta(1)
    return d

def last_day(d):
    """วันทำการสุดท้ายของเดือนก่อนหน้า"""
    d = d.replace(day=1) - dt.timedelta(1)
    while shut(d):
        d -= dt.timedelta(1)
    return d

def next_day(d):
    """วันซื้อรอบถัดไปหลังวันนี้"""
    f = first_day(d)
    return f if f > d else first_day(d.replace(day=28) + dt.timedelta(5))

def opens(d):
    """เวลาไทยที่ตลาดสหรัฐเปิดในวันนั้น ปรับเวลาออมแสงให้เอง"""
    return dt.datetime.combine(d, dt.time(9, 30), ZoneInfo("America/New_York")).astimezone(TH)

def same_rule():
    """สัดส่วนและเงินตั้งต้นในสคริปต์นี้ตรงกับหน้าเว็บหรือไม่"""
    with open(os.path.join(ROOT, "public", "assets", "app.js"), encoding="utf-8") as f:
        js = f.read()
    m = re.search(r"const VIEW = \{until: '([\d-]+)', w: \{([^}]*)\}", js)
    w = {k: float(v) for k, v in re.findall(r"(\w+): ([\d.]+) / 30", m[2])} if m else None
    return bool(m) and m[1] == UNTIL and w == VIEW and m[2].count(":") == len(VIEW) and "schd: 3 / 10, gold: 1 / 20," in js and "!['TLT', 'TMF', 'GLD', 'UGL'].includes(x.symbol)" in js and f"store.get('mixBudget', {BUDGET})" in js

def orders(mix, day):
    """ยอดซื้อของเงินใหม่ ปัดเป็นหลักร้อยโดยผลรวมเท่าเดิม ต้องได้ผลเดียวกับ mixOrders ใน app.js"""
    w = {x["symbol"]: float(x["weight"]) for x in mix}
    w = {s: v for s, v in w.items() if s not in ("TLT", "TMF", "GLD", "UGL")}        # ไม่ซื้อพันธบัตร ทองถือกองเดียวเท่ากับ GOLD
    view = VIEW if day[:7] <= UNTIL else {}
    keep = (1 - GOLD - sum(view.values()) / 30) / sum(w.values())        # ที่เหลือแบ่งให้กองหุ้นตามสัดส่วนในสูตร
    w = {s: v * keep for s, v in w.items()}
    if view and "SPY" in w:
        w["SPY"], w["SCHD"] = w["SPY"] * (1 - SCHD), w["SPY"] * SCHD
    w.update({s: v / 30 for s, v in view.items()}, GLD=GOLD)
    raw = {s: v * BUDGET for s, v in w.items()}
    out = {s: int(v / 100 + 1e-6) * 100 for s, v in raw.items()}
    for s in sorted(raw, key=lambda s: (-math.floor(raw[s] - out[s] + .5), ORDER.index(s) if s in ORDER else 99)):
        if round(sum(raw.values())) - sum(out.values()) >= 100:
            out[s] += 100
    return w, out

def weights(us, need):
    """สัดส่วนที่คิดจากราคาปิดวัน need จากตัวเลขล่าสุด หรือจากรอบที่เริ่มไปแล้วเมื่อเลยวันซื้อมา คืน None ถ้ายังไม่มี"""
    p, r = us.get("preview") or {}, (us.get("rounds") or [{}])[-1]
    for day, mix in ((p.get("date"), p.get("mix")), (r.get("signal"), (r.get("mix") or {}).get("picks"))):
        if day == need and mix and abs(sum(x["weight"] for x in mix) - 1) < 0.01 and all(x["weight"] >= 0 for x in mix):
            return mix

def plan(day, us, done):
    """สิ่งที่ต้องทำวันนี้ คืน (กุญแจของเดือน, "sent" เมื่อมียอดซื้อ หรือ "warned" เมื่อข้อมูลยังไม่พร้อม, หัวข้อ, ตาราง, [ย่อหน้า]) หรือ None ถ้าวันนี้ไม่ต้องซื้อ"""
    first = first_day(day)
    key, need = str(first), str(last_day(day))
    if done.get(key) == "sent" or not first <= day <= first + dt.timedelta(LATE_DAYS):
        return None
    mix, rule, at = weights(us, need), same_rule(), opens(day)
    if not (mix and rule):
        why = "แผนในอีเมลกับหน้าเว็บไม่ตรงกัน" if mix else "ข้อมูลสัดส่วนของเดือนนี้ยังไม่อัปเดต"
        return key, "warned", "คืนนี้อย่าเพิ่งซื้อตามแผน", [], [f"{why} รอวันทำการถัดไปได้ ไม่ต้องรีบ ถ้าข้อมูลมาแล้วยอดซื้อจะอยู่ในอีเมลฉบับหน้า", f"ดูสถานะล่าสุดที่ {SITE}#plan"]
    w, out = orders(mix, key)
    name = {"SPY": "VOO", "CASH": "เงินสด"}
    rows = [(name.get(s, s), f"{out[s]:,} บาท", f"{w[s] * 100:.1f}%") for s in sorted(out, key=lambda s: -w[s])]
    return key, "sent", f"วันนี้ซื้อตามแผน {sum(out.values()):,} บาท", rows, [
        f"ตลาดเปิด {at:%H:%M} น. ซื้อหลัง {at + dt.timedelta(hours=1):%H:%M} น. ราคาจะแกว่งน้อยกว่า",
        "ซื้อ VOO เป็นรายการแรก เพราะ Dime ฟรีค่าคอมรายการแรกของเดือน นับรวมหุ้นไทยด้วย แล้วซื้อที่เหลือต่อในคืนเดียวกัน ไม่ต้องรอวันโปร ดูค่าคอมในหน้ายืนยันคำสั่งก่อนกดซื้อ",
        f"ยอดนี้แบ่งเฉพาะเงินใหม่ ถ้ามีของเดิมอยู่แล้ว ให้เปิดพอร์ตจริง กดใช้มูลค่านี้ในแผนซื้อ แล้วทำตามยอดในหน้านั้นแทน ซื้อเสร็จจดจำนวนหน่วยและราคาไว้ที่ {SITE}#port",
        f"สัดส่วนคิดจากราคาปิดวัน{day_th(last_day(day))} สูตรนี้ยังไม่พิสูจน์ว่าชนะ S&P 500"]
