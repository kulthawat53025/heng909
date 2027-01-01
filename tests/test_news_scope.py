"""รันด้วย python tests/test_news_scope.py พาดหัวทั้งหมดเป็นของจริงช่วง 30 ธ.ค. 2569 ถึง 1 ม.ค. 2570"""
import datetime as dt, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import news_scope as N, watch_news as W
F = json.load(open(os.path.join(ROOT, "data", "factors.json"), encoding="utf-8"))
for f in F: f["_rx"] = W.compile_words(f)
NOW = dt.datetime(2027, 1, 1, 10, tzinfo=dt.timezone.utc)
def run(title, lead="", source="x", stocks=(), now=NOW):
    it = {"title": title, "lead": lead, "source": source, "stocks": list(stocks), "factors": W.match(title, F)}
    return N.classify(it, F, now), {x["id"]: x["dir"] for x in it["factors"]}
def check(want, fid, way, titles):
    for t in titles:
        s, d = run(t); assert s == want and (fid is None or d.get(fid) == way), (t, s, d)

check("day", "brent", "up", ["Oil Prices Surge Nearly 7pc Amid Renewed Iran War Fears", "Oil prices rise 7% on the first day of 2027", "WTI ปิดบวก 6% กังวลสหรัฐฯ เปิดฉากโจมตีอิหร่านรอบใหม่",
      "Oil prices jump more than 4% as crude heads for biggest annual gain in five years", "Global Oil Prices Surge 6%, Set for Biggest Annual Gain in Five Years"])
check("day", "gold", "up", ["ราคาทองวันนี้ 1 ม.ค. 70 ครั้งที่ 1 ปรับขึ้น 300 บาท ทองแท่งขาย 57,800 บาท", "Spot gold rises on weak rupee; global bullion markets shut for New Year"])
check("day", "copper", "up", ["ราคาทองแดงพุ่งขึ้น 8% ในวันเดียว หลังสหรัฐฯ เรียกเก็บภาษีนำเข้า 15% สำหรับทองแดงบริสุทธิ์", "Copper Futures Surge 18% as Trump Imposes 15% Tariff"])
check("past", "brent", None, ["ปิดปี 2026 ราคาน้ำมันเบรนท์พุ่งขึ้นกว่า 6%", "Oil Enters 2027 After Massive Year-End Rally – WTI Gains 41% and Brent 48% in 2026", "ราคาน้ำมันดิบพุ่งขึ้นปี 2026 แรงสุดในรอบ 5 ปี จับตาโจมตีอิหร่าน",
      "Brent oil rose by 48.3% in 2026 — Anadolu Agency", "ราคาน้ำมันดิบไตรมาส 4 พุ่งขึ้น 12%", "Brent crude rises for third quarter on tight supply"])
check("past", "gold", None, ["Global gold prices fall 17% in 2026 amid Fed concerns", "ราคาทองวันนี้ 29 ธ.ค. ปิดตลาดลด 100 บาท ทองแท่งขายออก 58,050 บาท"])
check("past", "tourists", None, ["สรุปท่องเที่ยวปี 2569 โกย 2.7 ล้านล้าน ต่างชาติเที่ยวไทย 31.6 ล้านคน เปิด 5 ชาติเข้าไทยสูงสุด"])
check("outlook", "brent", None, ["Crude Oil Prices Seen Easing in 2027 as Supply Rebounds, Though War Risks Linger", "Oil prices expected to fall in 2027 despite risk of a spike"])
check("outlook", "gold", None, ["YLG มองแนวโน้มราคาทองคำปี 2570 ต้นปีพักฐาน ครึ่งปีหลังจ่อพุ่งแรง"])
check("noise", None, None, ["Gold price rises Rs1,600 per tola in Pakistan", "ราศีใด จะได้ลาภที่ลงทุนไว้ อาจเป็นมรดกอสังหาริมทรัพย์ บริวารจะนำข่าวดีมาบอก", "มะพร้าวชายหาดบางแสน ร่วงใส่ศีรษะนักท่องเที่ยวสาว ได้รับบาดเจ็บ หามส่งโรงพยาบาล"])
# พาดหัวไม่บอกช่วงเวลา แต่ต้นเรื่องพูดถึงทั้งปี
assert run("ราคาน้ำมันดิบพุ่งขึ้นแรง", "ราคาน้ำมันดิบเบรนท์ตลอดปี 2569 เพิ่มขึ้น 48% จากความขัดแย้งในตะวันออกกลาง")[1]["brent"] is None
assert run("ราคาน้ำมันดิบพุ่งขึ้นแรง", "ราคาน้ำมันดิบเบรนท์ปิดตลาดเมื่อคืนเพิ่มขึ้น 6% หลังมีข่าวโจมตีอิหร่าน")[1]["brent"] == "up"
# ตัวเลขทางการรายเดือนและรายไตรมาส และกำไรบริษัท เป็นข่าวของวันที่ประกาศ
assert run("GDP ไทย ไตรมาส 3 ขยายตัว 2.1%") == ("day", {"consumption": "up"})
assert run("ปตท.สผ. กำไรไตรมาส 3 โต 12%", stocks=["PTTEP"])[0] == "day"
# ยังไม่โจมตี ไม่ใช่ตึงเครียดขึ้น
assert run("ทรัมป์แสดงความไม่พอใจอิหร่าน แต่ยังไม่มีแผนโจมตีเร็ว ๆ นี้")[1]["geopolitics"] is None
for t in ("IRAN STRIKES UNLIKELY: Trump Says He is Highly Unlikely to Order Iran Strikes if Talks Progress", "Trump rules out imminent Iran strikes as Tehran warns of war", "Trump Says Iran is ‘Misbehaving’ as US Denies New Year Strikes",
          "Trump calls off planned attack on Iran", "ทรัมป์ชี้ไม่น่าจะโจมตีอิหร่านในเร็ว ๆ นี้", "สหรัฐฯ ปฏิเสธข่าวโจมตีอิหร่าน", "สหรัฐฯ ระงับแผนโจมตีอิหร่าน"):
    assert run(t)[1].get("geopolitics") != "up", t
check("day", "geopolitics", "up", ["Iran attacks two tankers in Strait of Hormuz", "อิหร่านโจมตีเรือน้ำมันในช่องแคบฮอร์มุซ"])
for t in ("Israelis fear internal violence more than war with Iran: Poll", "Middle East war: 6 things UAE residents need to know this evening, January 1, 2027"):
    assert not any(run(t)[1].values()), t
check("day", "geopolitics", "up", ["Trump Weighs New Military Strikes Against Iran Amid Rising Strait of Hormuz Tensions", "อิหร่านลั่นไม่ต้องขู่ พร้อมรบ! ขณะทรัมป์เล็งโจมตีรอบใหม่"])
# แจ้งเตือนต้องมีราคาจริงขยับไปทางเดียวกัน
cfg, sens = (json.load(open(os.path.join(ROOT, "data", n), encoding="utf-8")) for n in ("news_config.json", "sensitivity.json"))
st = [{"title": "Oil jumps", "url": "https://x", "source": s, "lang": "en", "time": "2027-01-01T09:00Z", "factors": [{"id": "brent", "dir": "up"}], "stocks": [], "also": []} for s in "abc"]
pick = lambda pct: W.pick_events(st, {"alerts": {}}, F, sens, cfg, NOW, [{"id": "brent", "pct": pct}])
assert pick(5) and not pick(.3) and not pick(-5)
print("ok")
