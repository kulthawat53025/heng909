#!/usr/bin/env python3
"""อีเมลของเว็บ วันละไม่เกินสองฉบับ ก่อนตลาดหุ้นไทยเปิดและก่อนตลาดหุ้นสหรัฐเปิด ไม่มีอีเมลอื่นนอกจากนี้

ใช้:  python scripts/mails.py                  รันต่อท้ายงานเฝ้าข่าวทุกชั่วโมง ส่งเมื่อเหลือไม่เกินสองชั่วโมงก่อนตลาดเปิดและวันนี้ยังไม่ได้ส่ง
      python scripts/mails.py --test th        ส่งฉบับตัวอย่างทันทีโดยไม่จดว่าส่งแล้ว เลือก th หรือ us
      ใส่ --dry-run เพื่อพิมพ์ออกหน้าจอแทน --html ไฟล์ เพื่อเก็บหน้าตา และ --now 2027-01-04T20:20 เพื่อลองเวลาอื่น

th  ตลาดโลกเมื่อคืน และเรื่องที่อาจกระทบหุ้นไทย
us  ยอดซื้อถ้าเป็นวันซื้อ ตลาดก่อนเปิด และเรื่องที่เกี่ยวกับของในแผน
SMTP_USER, SMTP_PASSWORD, ALERT_TO และ SMTP_HOST อ่านจาก GitHub Secrets
"""
import datetime as dt, html, json, os, re, smtplib, ssl, sys
from email.message import EmailMessage
import buy_mail
from buy_mail import SITE, TH, day_th
from fair_value import CLOSED
from watch_news import read, sides, write_json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
at = lambda *p: os.path.join(ROOT, *p)
STATE, BUY = at("data", "mails.json"), at("data", "buy_mail.json")
BEFORE = dt.timedelta(hours=2)
LAST_TRY = dt.timedelta(hours=1)        # งานรันทุกชั่วโมง เหลือน้อยกว่านี้แปลว่าเป็นรอบสุดท้ายก่อนเปิด
MAX_NEWS, MAX_STOCKS, MAX_HOLD = {"th": 4, "us": 3}, 5, 4
FOOT = "สร้างอัตโนมัติจากกฎที่ตั้งไว้ อาจจับคู่ข่าวผิดได้ และไม่ใช่คำแนะนำการลงทุน"
INDEX = {"th": [("^GSPC", "S&P 500"), ("^IXIC", "Nasdaq")], "us": [("ES=F", "S&P 500 ล่วงหน้า"), ("NQ=F", "Nasdaq 100 ล่วงหน้า")]}
ALWAYS = ["brent", "gold", "usdthb"]
# ปัจจัยที่ใส่ในฉบับตลาดสหรัฐ และของในแผนที่ผูกกับเรื่องนั้นโดยตรง
US_LINK = {"fed_rate": "", "gold": "GLD", "ai_chip": "QQQ QLD", "us_power": "GEV BE", "brent": "VIST", "copper": "", "us_tariff": "", "geopolitics": ""}
HOLD = ["VOO", "SCHD", "QQQ", "GLD", *buy_mail.VIEW]        # ตัวที่ยังไม่มีใน fund_prices.json จะข้ามไป

date = dt.date.fromisoformat

# ---------- ถึงเวลาส่งหรือยัง
def opening(which, day):
    """เวลาเปิดของตลาดในวันนั้นเป็นเวลาไทย หรือ None ถ้าตลาดปิด"""
    if which == "us":
        return None if buy_mail.shut(day) else buy_mail.opens(day)
    return None if day.weekday() > 4 or str(day) in CLOSED else dt.datetime.combine(day, dt.time(10), TH)

def due(which, now, state, buying=False):
    """วันซื้อยอมให้ส่งช้าได้ถึงหนึ่งชั่วโมงหลังเปิด เพราะยอดซื้อสำคัญกว่าเวลา และแนะนำให้ซื้อหลังจากนั้นอยู่แล้ว"""
    o = opening(which, now.date())
    return bool(o) and state.get(which, {}).get("day") != str(now.date()) and o - BEFORE <= now < o + (dt.timedelta(hours=1) if buying else dt.timedelta(0))

# ---------- เนื้อหา
def quotes(which):
    """[(ชื่อ, ราคา, เปลี่ยนแปลง %, วันที่)] ดึงตัวไหนไม่ได้ก็ไม่ใส่"""
    import yfinance as yf
    out = []
    for t, name in INDEX[which]:
        try:
            tk = yf.Ticker(t)
            c = tk.history(period="10d", interval="1d", auto_adjust=False)["Close"].dropna()
            pct = tk.history_metadata.get("regularMarketChangePercent") if t.endswith("=F") else None
            out.append((name, float(c.iloc[-1]), float(pct if pct is not None else (c.iloc[-1] / c.iloc[-2] - 1) * 100), c.index[-1].date()))
        except Exception as e:
            print(f"  ราคา {t} ดึงไม่ได้: {type(e).__name__}")
    return out

def events(which, now, moves, queue, state, factors, sens, cfg):
    """ราคาที่ขยับแรงและข่าวที่หลายแหล่งรายงานตรงกันตั้งแต่ฉบับก่อนของตลาดเดียวกัน ปัจจัยละหนึ่งเรื่อง"""
    byid, mine = {f["id"]: f for f in factors}, state.get(which, {})
    ok = lambda fid: fid in byid and (which == "th" or fid in US_LINK)
    since = max(dt.datetime.fromisoformat(mine["at"]) if mine.get("at") else now - dt.timedelta(hours=96), now - dt.timedelta(hours=96))
    pct, news, out = {m["id"]: m["pct"] for m in moves}, {}, []
    for q in sorted(queue, key=lambda q: q["at"]):
        if ok(q["key"].split(":")[0]) and dt.datetime.fromisoformat(q["at"]) > since:
            news[q["key"].split(":")[0]] = q                         # เรื่องเดียวกันเก็บอันล่าสุด
    for m in sorted((m for m in moves if m["alert"] and ok(m["id"])), key=lambda m: -abs(m["pct"]) / byid[m["id"]]["alert_pct"]):
        f, way = byid[m["id"]], "up" if m["pct"] > 0 else "down"
        q = news.pop(m["id"], None)
        if f"{m['id']}:{way}:{m['date']}" in mine.get("moves", []):
            continue                                                 # ราคาของวันเดิมบอกไปแล้ว
        q = q if q and q["key"].endswith(":" + way) else None
        if which == "us" and not q and not US_LINK[m["id"]]:
            continue                                                 # ไม่มีข่าวและไม่เกี่ยวกับของในแผน ตัวเลขในตารางพอแล้ว
        out.append({"id": m["id"], "head": f"{f['up_th'] if way == 'up' else f['down_th']} {abs(m['pct']):.1f}% ในวันเดียว", "title": q and q["title"], "url": q and q["url"],
                    "note": q and q["note"], "summary": q and q.get("summary"), **sides(m["id"], way, factors, sens, cfg)})
    for fid, q in sorted(news.items(), key=lambda x: -x[1]["n"]):
        p = pct.get(fid)
        if p is None or abs(p) < byid[fid]["alert_pct"] / 4 or (p > 0) == q["key"].endswith(":up"):     # ราคาจริงไปคนละทางกับข่าว ไม่ใส่
            out.append({"id": fid, **q})
    return out[:MAX_NEWS[which]]

def compose(which, now, d):
    """ประกอบอีเมล d มี news, queue, state, done, us, funds, picks, quotes, factors, sens, cfg
    คืน (หัวเรื่อง, [ส่วน], สถานะวันซื้อ) ส่วนคือ (หัวข้อ, ตาราง, [ย่อหน้า], [เรื่อง])"""
    day, byid = now.date(), {f["id"]: f for f in d["factors"]}
    moves = [m for m in d["news"].get("moves", []) if (day - date(m["date"])).days <= 4]
    evs = events(which, now, moves, d["queue"], d["state"], d["factors"], d["sens"], d["cfg"])
    parts, buy, heads = [], None, [e["head"] for e in evs[:2]]
    if which == "us":
        buy = buy_mail.plan(day, d["us"], d["done"])
        if buy:
            parts.append((buy[2], buy[3], buy[4], []))
            heads = [buy[2]]
    row = lambda name, v, p: (name, f"{v:,.2f}", f"{p:+.1f}%")
    rows = [row(n, v, p) for n, v, p, _ in d["quotes"]]
    at_ = {m["id"]: m for m in moves}
    rows += [row(byid[i]["name_th"], at_[i]["price"], at_[i]["pct"]) for i in ALWAYS if i in at_]
    old = [x[3] for x in d["quotes"]]
    note = [f"ตลาดหุ้นสหรัฐปิดล่าสุดวัน{day_th(max(old))}"] if which == "th" and old else []
    if rows:
        parts.append(("ตลาดโลกล่าสุด" if which == "th" else "ก่อนตลาดเปิด", rows, note, []))
    if which == "us":
        P = d["funds"]
        if len(P.get("days", [])) > 1 and (day - date(P["asOf"])).days <= 5:
            got = [(s, c[-1], (c[-1] / c[-2] - 1) * 100) for s in HOLD if s in P["rows"] for c in [P["rows"][s]["c"]]]
            top = sorted(got[1:], key=lambda x: -abs(x[2]))[:MAX_HOLD]
            parts.append((f"VOO และของในแผนที่ขยับแรงสุด {len(top)} ตัว", [row(*x) for x in got[:1] + top], [f"ราคาปิดวัน{day_th(date(P['asOf']))}"], []))
        for e in evs:
            e["link"] = US_LINK[e["id"]]
    parts.append(("เรื่องที่อาจกระทบหุ้นไทย" if which == "th" else "เรื่องที่ควรรู้", [], [] if evs else ["ไม่มีเรื่องใหม่ที่หลายแหล่งรายงานตรงกัน"], evs))
    if which == "th" and d["picks"].get("picks") and str(day) == first_open(d["picks"]["week"]):
        parts.append(("หุ้นน่าสนใจประจำสัปดาห์", [], [", ".join(p["symbol"] for p in d["picks"]["picks"]), f"คัดด้วยกฎอัตโนมัติ ผลทดสอบย้อนหลังและความเสี่ยงอยู่ที่ {SITE}#picks"], []))
    if which == "us" and not buy:
        parts.append(("แผนซื้อ", [], [f"วันนี้ไม่ต้องซื้ออะไร รอบถัดไปวัน{day_th(buy_mail.next_day(day))}"], []))
    subject = ("ก่อนตลาดไทยเปิด: " if which == "th" else "ก่อนตลาดสหรัฐเปิด: ") + (" และ".join(heads) or "ไม่มีเรื่องใหญ่")
    return subject, parts, buy

def first_open(monday):
    """วันแรกของสัปดาห์นั้นที่ตลาดไทยเปิด"""
    d = date(monday)
    while not opening("th", d) and d.weekday() < 5:
        d += dt.timedelta(1)
    return str(d)

# ---------- หน้าตา
def render(which, now, subject, parts):
    e, text = html.escape, []
    link = lambda x: re.sub(r"(https://\S+)", r'<a href="\1" style="color:#0b6b4f">\1</a>', e(x))
    cap = lambda a: ", ".join(a[:MAX_STOCKS]) + (f" และอีก {len(a) - MAX_STOCKS} ตัว" if len(a) > MAX_STOCKS else "")
    o = opening(which, now.date())
    intro = f"วัน{day_th(now.date())}" + (f" ตลาดเปิด {o:%H:%M} น." if o else "")
    body = [f'<p style="margin:0;color:#666">{e(intro)}</p>']
    text += [intro, ""]
    for head, rows, paras, evs in parts:
        text += [head, *("  ".join(r) for r in rows), *paras]
        body.append(f'<h2 style="font-size:18px;margin:28px 0 8px">{e(head)}</h2>')
        if rows:
            tone = lambda x: ";color:#b3261e" if x.startswith("-") else ";color:#0b6b4f" if x.startswith("+") else ";color:#666"
            body.append('<table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;font-size:16px">' + "".join(
                '<tr>' + "".join(f'<td style="padding:6px 0;border-bottom:1px solid #e3e3e3{s}">{e(c)}</td>' for c, s in
                                 zip(r, ("", ";text-align:right;white-space:nowrap", ";text-align:right;white-space:nowrap;width:72px" + tone(r[2])))) + "</tr>" for r in rows) + "</table>")
        body += [f'<p style="margin:8px 0 0">{link(p)}</p>' for p in paras]
        for x in evs:
            sub = [("มักได้ประโยชน์ " + cap(x["good"])) if x["good"] else "", ("มักเสียประโยชน์ " + cap(x["bad"])) if x["bad"] else ""] if which == "th" else ["ของในแผนที่เกี่ยวข้อง " + x["link"].replace(" ", ", ")] if x["link"] else []
            sub = [s for s in sub if s]
            say = x.get("summary") or x["title"]
            text += [x["head"], *([f"{say} ({x['note']})", x["url"]] if say else []), *sub, ""]
            body.append(f'<p style="margin:0 0 16px"><strong>{e(x["head"])}</strong>' + (f'<br><a href="{e(x["url"], quote=True)}" style="color:#0b6b4f">{e(say)}</a> <span style="color:#666">{e(x["note"])}</span>' if say else "")
                        + "".join("<br>" + e(s) for s in sub) + "</p>")
        text.append("")
    page = SITE + "#news"
    text += [f"ข่าวทั้งหมด {page}", "", FOOT]
    body.append(f'<p style="margin:28px 0 8px"><a href="{page}" style="color:#0b6b4f">ดูข่าวทั้งหมดบนเว็บ</a></p><p style="margin:0;color:#666;font-size:14px">{e(FOOT)}</p>')
    return subject, "\n".join(text), '<div style="font-family:sans-serif;font-size:16px;line-height:1.6;max-width:560px">' + "".join(body) + "</div>"

# ---------- ส่ง
def mail_ready():
    return all(os.environ.get(k) for k in ("SMTP_USER", "SMTP_PASSWORD", "ALERT_TO"))

def send(mail):
    if not mail_ready():
        print("ยังไม่ได้ตั้งค่าอีเมลใน GitHub Secrets ข้ามการส่ง")
        return False
    subject, text, page = mail
    m = EmailMessage()
    m["Subject"], m["From"], m["To"] = subject, os.environ["SMTP_USER"], os.environ["ALERT_TO"]
    m.set_content(text)
    m.add_alternative(page, subtype="html")
    try:
        with smtplib.SMTP_SSL(os.environ.get("SMTP_HOST") or "smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=30) as s:
            s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"].replace(" ", ""))
            s.send_message(m)
        print("ส่งอีเมลแล้ว")
        return True
    except (smtplib.SMTPException, OSError) as e:      # ไม่พิมพ์รายละเอียด เพราะ log ของ repo สาธารณะเปิดให้ทุกคนอ่าน
        print(f"ส่งอีเมลไม่สำเร็จ ({type(e).__name__} {getattr(e, 'smtp_code', '')}) จะลองใหม่รอบหน้า")
        return False

def main(argv):
    opt = lambda k: argv[argv.index(k) + 1] if k in argv else None
    dry, test = "--dry-run" in argv, opt("--test")
    now = dt.datetime.fromisoformat(opt("--now")).replace(tzinfo=TH) if opt("--now") else dt.datetime.now(TH)
    pub = lambda n, default=None: read(at("public", "data", n + ".json"), default)
    d = {"state": read(STATE, {"th": {}, "us": {}}), "done": read(BUY, {}), "queue": read(at("data", "news_seen.json"), {"queue": []}).get("queue", []),
         "news": pub("news", {"moves": []}), "us": pub("us", {"preview": {}}), "funds": pub("fund_prices", {"days": []}), "picks": pub("picks", {"picks": []}),
         **{k: read(at("data", n + ".json")) for k, n in (("factors", "factors"), ("sens", "sensitivity"), ("cfg", "news_config"))}}
    for which in [test] if test else ("th", "us"):
        pending = which == "us" and buy_mail.plan(now.date(), d["us"], d["done"])
        if not test:
            if not due(which, now, d["state"], bool(pending)):
                continue
            if pending and pending[1] == "warned" and opening("us", now.date()) - now > LAST_TRY:
                print("ข้อมูลวันซื้อยังไม่มา รอรอบหน้าก่อนเปิดตลาด")
                continue
        subject, parts, buy = compose(which, now, {**d, "quotes": quotes(which)})
        mail = render(which, now, ("ตัวอย่าง " if test else "") + subject, parts)
        if opt("--html"):
            with open(opt("--html"), "w", encoding="utf-8") as f:
                f.write('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">' + mail[2])
        if dry:
            print(f"\n===== {mail[0]} =====\n{mail[1]}\n")
        elif send(mail) and not test:
            moves = [f"{m['id']}:{'up' if m['pct'] > 0 else 'down'}:{m['date']}" for m in d["news"].get("moves", []) if m["alert"]]
            d["state"][which] = {"day": str(now.date()), "at": now.isoformat(timespec="minutes"), "moves": moves}
            write_json(STATE, d["state"], indent=1)
            if buy:
                d["done"] = {**d["done"], buy[0]: buy[1]}
                write_json(BUY, d["done"], indent=1)

if __name__ == "__main__":
    main(sys.argv[1:])
