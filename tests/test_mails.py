"""รันด้วย python tests/test_mails.py จำลองงานรายชั่วโมงหนึ่งสัปดาห์แล้วนับอีเมลที่ส่งจริง ไม่ต่ออินเทอร์เน็ตและไม่แตะไฟล์จริง"""
import datetime as dt, json, os, shutil, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import mails as M
tmp = tempfile.mkdtemp()
os.makedirs(tmp + "/public/data"); os.makedirs(tmp + "/data")
for n in ("factors", "sensitivity", "news_config"):
    shutil.copy(f"{ROOT}/data/{n}.json", f"{tmp}/data/")
put = lambda p, x: json.dump(x, open(f"{tmp}/{p}", "w"))
M.at = lambda *p: os.path.join(tmp, *p)
M.STATE, M.BUY = tmp + "/data/mails.json", tmp + "/data/buy_mail.json"
M.quotes = lambda w: [("S&P 500", 7265.61, -0.9, dt.date(2026, 12, 31))]
sent, down = [], False
M.send = lambda mail: False if down else sent.append(mail) or True
mix = [{"symbol": "SPY", "weight": .5}, {"symbol": "TLT", "weight": .2}, {"symbol": "GLD", "weight": .3}]
fresh = {"preview": {"date": "2026-12-31", "mix": mix}}; stale = {"preview": {"date": "2026-12-30", "mix": mix}}
late = {"preview": {"date": "2027-01-04", "mix": mix}, "rounds": [{"signal": "2026-12-31", "mix": {"picks": mix}}]}
news = lambda at, key, n=5: {"at": at, "key": key, "n": n, "head": key, "title": "พาดหัว <b> " + key, "url": "https://example.com/?a=1&b=2", "note": "แหล่ง", "summary": None, "good": ["PTT"], "bad": ["AAV"]}
def reset(us=fresh, moves=(), queue=()):
    sent.clear(); [os.path.exists(f) and os.remove(f) for f in (M.STATE, M.BUY)]
    put("public/data/us.json", us); put("public/data/news.json", {"moves": list(moves)}); put("data/news_seen.json", {"queue": list(queue)})
def run(a): M.main(["--now", a])
def hours(d0, days, minute=20):
    for i in range(days):
        for h in range(7, 23):
            yield (dt.datetime.fromisoformat(d0) + dt.timedelta(days=i, hours=h, minutes=minute)).isoformat()
# หนึ่งสัปดาห์: วันทำการละสองฉบับ เสาร์อาทิตย์ไม่มี ยอดซื้อครั้งเดียว
reset()
log = []
for t in hours("2027-01-02", 9):
    n = len(sent); run(t); log += [(t[:16], m[0]) for m in sent[n:]]
assert [t for t, _ in log] == [f"2027-01-0{d}T{h}:20" for d in range(4, 9) for h in ("08", "20")], log
assert sum("วันนี้ซื้อตามแผน" in s for _, s in log) == 1 and "30,000" in log[1][1] and "1 ก.พ." in sent[3][1]
# วันหยุดไทยส่งแค่ฉบับสหรัฐ วันหยุดสหรัฐส่งแค่ฉบับไทย เวลาออมแสงเลื่อนให้เอง
for d, want in {"2027-02-22": ["20:20"], "2027-02-15": ["08:20"], "2027-06-09": ["08:20", "19:20"]}.items():
    reset(); got = []
    for t in hours(d, 1):
        n = len(sent); run(t); got += [t[11:16]] * (len(sent) - n)
    assert got == want, (d, got)
# ส่งไม่ได้รอบแรก รอบถัดไปลองใหม่ เลยเวลาเปิดแล้วไม่ส่ง ยกเว้นยอดซื้อ
reset(); down = True; run("2027-01-06T08:20"); down = False; run("2027-01-06T09:20"); run("2027-01-06T09:50"); assert len(sent) == 1
reset(); put("data/buy_mail.json", {"2027-01-04": "sent"}); run("2027-01-06T10:20"); run("2027-01-06T22:20"); assert not sent
reset(); run("2027-01-04T22:20"); assert len(sent) == 1 and "30,000" in sent[0][0]
# ข้อมูลวันซื้อมาไม่ทัน: รอรอบสุดท้ายแล้วเตือน วันถัดไปยอดตามมา รวมแล้วยังวันละฉบับ
reset(us=stale); run("2027-01-04T20:20"); assert not sent
run("2027-01-04T21:20"); run("2027-01-04T22:20"); assert len(sent) == 1 and "อย่าเพิ่งซื้อ" in sent[0][0]
put("public/data/us.json", late); run("2027-01-05T20:20"); run("2027-01-06T20:20"); assert "30,000" in sent[1][0] and "30,000" not in sent[2][0]
# ข่าวค้างข้ามสุดสัปดาห์ไม่หาย ข่าวเดิมไม่ซ้ำในฉบับถัดไป ราคากับข่าวสวนกันไม่ใส่ ฉบับสหรัฐไม่มีเรื่องเฉพาะไทย
mv = lambda id, pct, alert, day="2027-01-04": {"id": id, "date": day, "price": 1, "pct": pct, "alert": alert}
q = [news("2027-01-02T09:00+00:00", "tourists:up"), news("2027-01-02T09:00+00:00", "gold:up"), news("2027-01-02T10:00+00:00", "brent:up"), news("2027-01-02T11:00+00:00", "fed_rate:down")]
reset(moves=[mv("brent", 7, True), mv("gold", -2, False)], queue=q)
json.dump({"th": {"day": "2027-01-01", "at": "2027-01-01T08:20+07:00"}}, open(M.STATE, "w"))
run("2027-01-04T08:20"); t, h = sent[0][1:]
assert "tourists:up" in t and "น้ำมันขึ้น 7.0%" in sent[0][0] and "พาดหัว <b> brent:up" in t and "gold:up" not in t and "&lt;b&gt;" in h and "a=1&amp;b=2" in h
run("2027-01-05T08:20"); assert "tourists:up" not in sent[1][1] and "7.0%" not in sent[1][0]
q = [news("2027-01-06T09:00+00:00", k) for k in ("tourists:up", "fed_rate:down", "ai_chip:up")]
reset(moves=[mv("brent", 7, True, "2027-01-06")], queue=q); run("2027-01-06T20:20")
assert "tourists" not in sent[0][1] and "fed_rate:down" in sent[0][1] and "QQQ, QLD" in sent[0][1] and "มักได้ประโยชน์" not in sent[0][1]
# ตัวอย่างไม่จดว่าส่งแล้ว
reset(); M.main(["--now", "2027-01-06T12:00", "--test", "th"]); assert len(sent) == 1 and not os.path.exists(M.STATE)
shutil.rmtree(tmp); print("ok")
