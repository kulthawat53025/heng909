#!/usr/bin/env python3
"""อีเมลวันซื้อ เดือนละครั้งในเย็นวันทำการแรกของตลาดสหรัฐ บอกว่าเดือนนี้ซื้ออะไรกี่บาท

ใช้:  python scripts/buy_mail.py              ทำงานในงานเฝ้าข่าวทุกชั่วโมง ส่งเฉพาะวันซื้อหลัง 17:00 น. เวลาไทย
      python scripts/buy_mail.py --dry-run    พิมพ์อีเมลออกหน้าจอ ไม่ส่งและไม่จด ใส่ --now 2027-01-04T18:00 เพื่อลองวันอื่น

สัดส่วนมาจาก public/data/us.json ซึ่งต้องคิดจากราคาปิดวันสุดท้ายของเดือนก่อนแล้วเท่านั้น ถ้าถึง 21:00 น. ยังไม่มา จะส่งเตือนว่าอย่าเพิ่งซื้อ
ไม่รู้ว่าผู้ใช้ถืออะไรอยู่ เพราะข้อมูลนั้นอยู่ในเบราว์เซอร์ ยอดซื้อจึงเป็นยอดของเงินใหม่ตามสัดส่วนล้วน
"""
import datetime as dt, html, json, math, os, re, sys
from zoneinfo import ZoneInfo
from watch_news import mail_ready, send

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA, STATE, SITE = os.path.join(ROOT, "public", "data", "us.json"), os.path.join(ROOT, "data", "buy_mail.json"), "https://heng909.pages.dev/"
BUDGET, UNTIL, VIEW = 30000, "2027-12", {"GEV": 2, "BE": 1, "MRK": 1, "AZN": 0.5, "RVMD": 0.5, "RTX": 1, "MP": 0.7, "USAR": 0.3}        # ต้องตรงกับ VIEW และเงินตั้งต้นใน public/assets/app.js หน่วยเป็นส่วนใน 30
ORDER = ["SPY", "SCHD", *VIEW, "GLD", "UGL", "QQQ", "QLD"]        # ลำดับเดียวกับ MIXED ใน app.js ใช้ตอนเศษเท่ากัน
SCHD = 0.3        # ส่วนของ S&P 500 ที่แบ่งไป SCHD ต้องตรงกับ VIEW.schd
TH = ZoneInfo("Asia/Bangkok")

def render(subject, parts):
    """parts: [(หัวข้อ, [บรรทัด])] คืน (หัวเรื่อง, ข้อความ, html)"""
    foot, e = "อีเมลนี้สร้างอัตโนมัติจากกฎที่ตั้งไว้ ไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคล", html.escape
    link = lambda x: re.sub(r"(https://\S+)", r'<a href="\1">\1</a>', e(x))
    text = "\n".join("\n".join([h, *a, ""]) for h, a in parts) + "\n" + foot
    body = "".join(f'<h3 style="margin:24px 0 4px">{e(h)}</h3><p style="margin:0">' + "<br>".join(map(link, a)) + "</p>" for h, a in parts)
    return subject, text, f'<div style="font-family:sans-serif;font-size:16px;line-height:1.6;max-width:640px">{body}<p style="color:#666;margin-top:24px">{foot}</p></div>'

def shut(d):
    """วันหยุดตลาดสหรัฐที่อาจตกต้นเดือนหรือสิ้นเดือน กติกาเดียวกับ usShut ใน app.js รวม Good Friday"""
    m, n, w = d.month, d.day, d.weekday()
    a, b, c = d.year % 19, d.year // 100, d.year % 100
    h = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    k = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    q = h + k - 7 * ((a + 11 * h + 22 * k) // 451) + 114
    easter = dt.date(d.year, q // 31, q % 31 + 1)
    return w >= 5 or (m == 1 and (n == 1 or (n == 2 and w == 0))) or (m == 5 and w == 0 and n > 24) or (m == 9 and w == 0 and n < 8) or d == easter - dt.timedelta(2)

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

def same_rule():
    """สัดส่วนและเงินตั้งต้นในสคริปต์นี้ตรงกับหน้าเว็บหรือไม่"""
    with open(os.path.join(ROOT, "public", "assets", "app.js"), encoding="utf-8") as f:
        js = f.read()
    m = re.search(r"const VIEW = \{until: '([\d-]+)', w: \{([^}]*)\}", js)
    w = {k: float(v) for k, v in re.findall(r"(\w+): ([\d.]+) / 30", m[2])} if m else None
    return bool(m) and m[1] == UNTIL and w == VIEW and m[2].count(":") == len(VIEW) and "schd: 3 / 10," in js and "list = noBonds(all)" in js and "gold(x) ? x :" in js and f"store.get('mixBudget', {BUDGET})" in js

def orders(mix, day):
    """ยอดซื้อของเงินใหม่ ปัดเป็นหลักร้อยโดยผลรวมเท่าเดิม ต้องได้ผลเดียวกับ mixOrders ใน app.js"""
    w = {x["symbol"]: float(x["weight"]) for x in mix}
    cut = w.pop("TLT", 0) + w.pop("TMF", 0)        # ไม่ซื้อพันธบัตร แบ่งเงินส่วนนั้นให้กองหุ้นตามสัดส่วนเดิม ทองไม่เพิ่ม
    stock = sum(v for s, v in w.items() if s not in ("GLD", "UGL"))
    w = {s: v if s in ("GLD", "UGL") else v * (stock + cut) / stock for s, v in w.items()}
    if day[:7] <= UNTIL and "SPY" in w:
        keep = 1 - sum(VIEW.values()) / 30        # ลดทุกกองด้วย % เท่ากันเพื่อให้มีที่สำหรับหุ้นรายตัว
        w = {s: v * keep for s, v in w.items()}
        w["SPY"], w["SCHD"] = w["SPY"] * (1 - SCHD), w["SPY"] * SCHD
        w.update({s: v / 30 for s, v in VIEW.items()})
    raw = {s: v * BUDGET for s, v in w.items()}
    out = {s: int(v / 100 + 1e-6) * 100 for s, v in raw.items()}
    for s in sorted(raw, key=lambda s: (-math.floor(raw[s] - out[s] + .5), ORDER.index(s) if s in ORDER else 99)):
        if round(sum(raw.values())) - sum(out.values()) >= 100:
            out[s] += 100
    return w, out

def compose(now, us, done):
    """คืน (กุญแจกันส่งซ้ำ, อีเมล) หรือ None เมื่อยังไม่ถึงเวลา"""
    day = now.date()
    if day != first_day(day) or now.hour < 17:
        return None
    key, need = str(day), str(last_day(day))
    p = us.get("preview") or {}
    sure = p.get("date") == need and p.get("mix") and abs(sum(x["weight"] for x in p["mix"]) - 1) < 0.01 and all(x["weight"] >= 0 for x in p["mix"])
    summer = dt.datetime.combine(day, dt.time(9, 30), ZoneInfo("America/New_York")).astimezone(TH)
    if sure and same_rule():
        if done.get(key) == "sent":
            return None
        w, out = orders(p["mix"], key)
        name = {"SPY": "VOO", "CASH": "เงินสด"}
        lines = [f"{name.get(s, s)}  {out[s]:,} บาท  ({w[s] * 100:.1f}%)" for s in sorted(out, key=lambda s: -w[s])]
        return key, "sent", render(f"วันนี้ซื้อตามแผน {sum(out.values()):,} บาท", [
            (f"ตลาดสหรัฐเปิด {summer:%H:%M} น. ซื้อหลัง {summer + dt.timedelta(hours=1):%H:%M} น. ราคาจะแกว่งน้อยกว่า", lines),
            ("ถ้ามีของเดิมอยู่แล้ว", ["ยอดข้างบนแบ่งเฉพาะเงินใหม่ตามสัดส่วน ไม่รู้ว่าคุณถืออะไรอยู่", "เปิดหน้าพอร์ตจริง กดใช้มูลค่านี้ในแผนซื้อ แล้วทำตามยอดในหน้านั้นแทน " + SITE + "#port"]),
            ("ซื้อเสร็จแล้ว", ["จดจำนวนหน่วยและราคาไว้ที่ " + SITE + "#port", f"สัดส่วนคิดจากราคาปิดวันที่ {need} สูตรนี้ยังไม่พิสูจน์ว่าชนะ S&P 500"])])
    if now.hour >= 21 and key not in done:
        why = "ข้อมูลสัดส่วนของเดือนนี้ยังไม่อัปเดต" if not sure else "แผนในอีเมลกับหน้าเว็บไม่ตรงกัน"
        return key, "warned", render("อย่าเพิ่งซื้อตามแผนคืนนี้", [("เหตุผล", [why, "ซื้อพรุ่งนี้ได้ ไม่ต้องรีบ ถ้าข้อมูลมาก่อน 22:30 น. จะส่งยอดซื้อให้อีกฉบับ", "ดูสถานะล่าสุดที่ " + SITE + "#plan"])])
    return None

def main(argv):
    dry = "--dry-run" in argv
    now = dt.datetime.fromisoformat(argv[argv.index("--now") + 1]).replace(tzinfo=TH) if "--now" in argv else dt.datetime.now(TH)
    with open(DATA, encoding="utf-8") as f:
        us = json.load(f)
    done = {}
    if os.path.exists(STATE):
        with open(STATE, encoding="utf-8") as f:
            done = json.load(f)
    got = compose(now, us, done)
    if not got:
        return print("วันนี้ไม่มีอีเมลวันซื้อ")
    key, state, mail = got
    if not dry and not mail_ready():
        return print("ยังไม่ได้ตั้งค่าอีเมล")
    if send(mail, dry) and not dry:
        done[key] = state
        with open(STATE, "w", encoding="utf-8") as f:
            json.dump(done, f, indent=1)

if __name__ == "__main__":
    main(sys.argv[1:])
