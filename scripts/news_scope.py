"""แยกข่าวของวันนั้นออกจากข่าวที่เล่าภาพรวมย้อนหลัง บทคาดการณ์ และหน้าที่ไม่ใช่ข่าว

scope() ตอบว่าพาดหัวพูดถึงช่วงเวลาไหน สำหรับปัจจัยหนึ่งตัว
  day      เหตุการณ์หรือราคาของวันนั้น ใช้บอกทิศทางและส่งแจ้งเตือนได้
  past     สรุปปี ไตรมาส เดือน หรือข่าวที่ลงวันที่เก่า
  outlook  คาดการณ์ เป้าหมาย บทวิเคราะห์ข้างหน้า
classify() ใช้ scope() กับทุกปัจจัยของข่าว แล้วล้างทิศทางของปัจจัยที่ไม่ใช่เรื่องของวันนั้น
"""
import datetime as dt, re

I = re.I
BKK = dt.timezone(dt.timedelta(hours=7))
# ตัวเลขที่ทางการประกาศเป็นรายเดือนหรือรายไตรมาส วันที่ประกาศถือเป็นข่าวของวันนั้น ส่วนปัจจัยอื่นเป็นราคาที่ขยับทุกวัน
REPORTED = {"tourists", "consumption", "household_debt", "property", "thai_auto", "gov_invest", "fdi", "ad_spend", "arpu", "smartphone", "global_auto", "ft", "sso_rate", "copay"}
# ปัจจัยที่นับเฉพาะเรื่องในไทย
LOCAL = {"tourists", "consumption", "household_debt", "property", "thai_auto", "gov_invest", "fdi", "ad_spend", "arpu", "ft", "sso_rate", "copay", "flood", "energy_control", "transit_fare"}

TH_MON = {m: i for i, ms in enumerate(("ม.ค.|มกราคม", "ก.พ.|กุมภาพันธ์", "มี.ค.|มีนาคม", "เม.ย.|เมษายน", "พ.ค.|พฤษภาคม", "มิ.ย.|มิถุนายน", "ก.ค.|กรกฎาคม",
                                       "ส.ค.|สิงหาคม", "ก.ย.|กันยายน", "ต.ค.|ตุลาคม", "พ.ย.|พฤศจิกายน", "ธ.ค.|ธันวาคม"), 1) for m in ms.split("|")}
EN_MON = {m: i for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}
_TH = "|".join(re.escape(m) for m in TH_MON)
_EN = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b\.?"
DATES = [re.compile(rf"(?<!\d)(?P<d>\d{{1,2}})\s?(?P<m>{_TH})(?:\s?(?:พ\.ศ\.\s?)?(?:20|25)?\d\d(?!\d))?"),
         re.compile(rf"\b(?P<m>{_EN})\s(?P<d>\d{{1,2}})(?:st|nd|rd|th)?\b(?:,?\s(?:20)\d\d\b)?", I),
         re.compile(rf"\b(?P<d>\d{{1,2}})(?:st|nd|rd|th)?[\s-](?P<m>{_EN})(?:[\s-](?:20)?\d\d\b)?", I)]
SINCE = re.compile(r"(?:since|until|from|starting|by|before|ตั้งแต่|นับจาก|เริ่ม|ถึง|ภายใน|ก่อน)\s*(?:วันที่\s*)?$", I)

YEAR = r"(?:20[1-4]\d|25[5-9]\d)(?!\d)"
# ช่วงเวลาที่ยาวกว่าวัน
PERIOD = re.compile(
    rf"ปี\s?['’]?(?:{YEAR}|[67]\d(?!\d))|(?<![\d,.]){YEAR}(?![,.]\d)|(?:ตลอด|ทั้ง|รอบ|สรุป|ปิด|สิ้น|ผ่านพ้น)ปี(?!ใหม่)|ปิดฉาก|รายปี|ต่อปี|ปีก่อน|ปีที่แล้ว|ปีที่ผ่านมา|(?:จาก|ตั้งแต่)ต้นปี|ครึ่งปี(?:แรก|หลัง)|ปีหน้า|ปีนี้"
    r"|ไตรมาส|เดือนที่แล้ว|เดือนก่อน|เดือนที่ผ่านมา|รายเดือน|รายไตรมาส|รายสัปดาห์|สัปดาห์ที่(?:แล้ว|ผ่านมา)|ทั้งสัปดาห์|สถิติ.{0,15}ย้อนหลัง"
    r"|\b(?:annual(?:ly)?|yearly|year[- ]to[- ]date|ytd|year in review|(?:last|past|this|next|full|for the|of the|worst|best) (?:year|quarter|month|week)|year[- ]end|(?:end|half) of (?:the )?year|ends? (?:the )?year"
    r"|since 20\d\d|since (?:19)\d\d|Q[1-4]|[1-4]Q|(?:first|second|third|fourth) quarter|quarterly|monthly|weekly|w-o-w|m-o-m|y-o-y|for months|decade)\b"
    rf"|\bin (?:january|february|march|april|may|june|july|august|september|october|november|december)\b", I)
RECAP = re.compile(r"reshap(?:e|es|ed)\b|^inside\b|year in review|a look back|looking back|timeline|key events|\b\d+ (?:geopolitical )?events\b|lessons|how .{3,40} (?:war|changed)|ย้อนรอย|ย้อนดู|ย้อนหลัง|ประมวลภาพ|ประมวล|เปลี่ยนโลก|เขย่า|ถอดบทเรียน|เปิดผลงาน|ปีทอง|ที่สุดแห่งปี", I)
OUTLOOK = re.compile(r"คาด(?!ไม่ถึง|เข็มขัด|เดา)|แนวโน้ม|พยากรณ์|ทำนาย|ลุ้น|เป้า(?!ใหญ่)|มองทอง|ชี้ทิศทาง|ทิศทาง.{0,20}ปี|จ่อพุ่ง|อาจ(?!ารย์)|มุมมอง|โอกาส|จับจังหวะ|ความเป็นไปได้|สัญญาณเทคนิค"
                     r"|\b(?:forecasts?|forecasting|outlook|predicts?|predictions?|projected|projects|expected|expects?|seen|could|may(?! \d)|might|would|likely|targets?|by 20[2-4]\d|toward 20\d\d|poised|what to expect|why i|scenario|probability|bets?|sees)\b", I)
# คำที่ยืนยันว่าพูดถึงวันนั้น
TODAY = re.compile(r"วันนี้|ล่าสุด|วันเดียว|(?:เปิด|ปิด)(?:ตลาด|การซื้อขาย|เช้า|บวก|ลบ|ร่วง|พุ่ง|ดิ่ง)|ภาคเช้า|ภาคบ่าย|รอบบ่าย|เช้านี้|คืนนี้|เมื่อคืน|เมื่อวาน|ภาวะตลาด|(?:บวก|ลบ|ร่วง|พุ่ง|ดิ่ง)\s?[\d.,]+\s?(?:จุด|ดอลลาร์|ดอลล์|เหรียญ)"
                   r"|\b(?:today|tonight|overnight|intraday|this (?:morning|evening)|daily|(?:first|last|final) (?:trading )?(?:day|session)|session|early trade|settles?|(?:on )?(?:mon|tues|wednes|thurs|fri)day|live|breaking|markets wrap)\b", I)
DEED = re.compile(r"\b(?:impos(?:es?|ed|ing)|signs?|signed|announc(?:es?|ed|ement)|approv(?:es?|ed)|launch(?:es|ed)?|attack(?:s|ed)?|hits?|struck|kill(?:s|ed)?|weigh(?:s|ing)?|warns?|bans?|ceasefire|reopens?)\b", I)
AHEAD_OF_YEAR = re.compile(r"\b(?:forecast|outlook)s?\b.{0,12}20\d\d|20\d\d.{0,12}\b(?:forecast|outlook)", I)      # หัวเรื่องเป็นบทคาดการณ์ทั้งปี
TO_MOVE = re.compile(r"\bto (?:rise|fall|drop|climb|retreat|ease|decline|rebound|slip|hit|reach|average)\b", I)
# บอกว่ายังไม่โจมตี ไม่ใช่ความตึงเครียดที่เพิ่มขึ้น
CALM = re.compile(r"nothing imminent|\b(?:no|not)\b.{0,25}(?:imminent|strikes?\b)|(?:rul(?:es?|ed|ing)|call(?:s|ed)?) (?:out|off)\b.{0,30}(?:strikes?|attacks?|war\b)"
                  r"|\b(?:strikes?|attacks?|war)\b.{0,15}\bunlikely|unlikely to .{0,20}(?:order|strike|attack|resume|launch)|\b(?:halts?|pauses?|suspends?|postpones?|cancels?) .{0,20}(?:strikes?|attacks?)"
                  r"|\bden(?:y|ies|ied) .{0,30}(?:strikes?|attacks?)|(?:won't|will not|not going to|no plans? to) (?:\w+ )?(?:strike|attack|resume)|(?:ยังไม่มี|ไม่มี|ยังไม่)(?:แผน|ตัดสินใจ)"
                  r"|(?:ไม่น่า(?:จะ)?|ไม่คิดจะ|ยังไม่|จะไม่|ไม่ได้|ไม่)(?:สั่ง|เปิดฉาก)?โจมตี|(?:ปฏิเสธ|ระงับ|ยกเลิก|เลื่อน|ชะลอ|ยุติ)(?:ข่าว|แผน|การ)*โจมตี", I)
# เอ่ยถึงสงครามเฉย ๆ ไม่พอ ต้องมีเหตุการณ์ และบทอธิบายหรือผลสำรวจไม่นับ
CLASH = re.compile(r"\b(?:attack|strike|struck|hit|missile|drone|blockade|escalat|tension|threat|resum|ready for (?:return to )?war|war risk)|โจมตี|ยิง|ปะทะ|ปิดช่องแคบ|ตึงเครียด|ขีปนาวุธ|ถล่ม|พร้อมรบ|(?:ทำ|เปิด|ประกาศ)สงคราม", I)
EXPLAIN = re.compile(r"\bpolls?\b|differences between|things .{0,30}need to know|what .{0,20}residents need to know|explain(?:er|ed)|^(?:why|how|what) |ผลสำรวจ|โพล|คืออะไร|วิธีใช้", I)
MOVE = re.compile(r"\b(?:ris(?:es?|ing)|rose|jump(?:s|ed)?|surg(?:es?|ed|ing)|soar(?:s|ed|ing)?|climb(?:s|ed)?|gain(?:s|ed)?|rall(?:y|ies|ied)|spik(?:es?|ed)|rebound(?:s|ed)?|lifts?|advances?|(?:up|down) (?:nearly|over|more|about|around|by|\d)|higher"
                  r"|falls?|fell|falling|drop(?:s|ped)?|slump(?:s|ed)?|plung(?:es?|ed)|slid(?:es?)?|sinks?|sank|declin(?:es?|ed)|tumbl(?:es?|ed)|eas(?:es?|ed|ing)|slip(?:s|ped)?|dip(?:s|ped)?|retreat(?:s|ed)?|lower)\b", I)
CLAUSE = re.compile(r"\s*[,;:|]\s+|\s[–—-]\s|\.\s+|\s(?:as|while|but|amid|ahead of|despite)\s|\s(?=after\s)|\s(?=on (?:a )?(?:fresh )?(?:reports?|fears?)\b)", I)
TH_CLAUSE = re.compile(r"\s?(?:แต่|ขณะที่|ขณะ|หลังจาก|หลัง(?!คา)|เซ่น|เหตุ(?!การณ์)|เตรียม|กังวล)")
TH_MOVE = re.compile(r"(?:บวก|ลบ|ร่วง|พุ่ง|ดิ่ง|ขึ้น|ลง|ลด|เพิ่ม)[^\d]{0,8}\d[\d.,]*\s?%|ลงนาม|ประกาศ(?!ครั้ง)|อนุมัติ|ไฟเขียว|เห็นชอบ|โจมตี|หยุดยิง")
TARIFF = re.compile(r"tariff|ภาษี|duty|duties", I)

# ไม่ใช่ข่าว เช่น หน้าแสดงราคา ตารางราคาทองของเมืองในอินเดีย ดวง และบทขายของ
NOISE = re.compile(r"stock price, news|quote (?:&|and) history|share price today|\bquote - |price, oi|seasonal returns|perpetual price|ข้อมูล(?:ประมาณการ|เปรียบเทียบ|ตัวชี้วัด|ทางเทคนิค)|ปฏิทินการประชุม|ส่องหุ้นร้อน"
                   r"|gold (?:rate|price)s?,? .{0,40}\b(?:in [A-Z][a-z]+.{0,30}(?:carat|\d\dk)|check.{0,20}(?:city|\d\dk))|(?:\d\dk|carat).{0,60}(?:delhi|mumbai|chennai|city)|per (?:tola|bhori|sovereign)|\ba bhori|\btk \d|/10g|ดองต่อ|ล้านดอง|\bSJC\b|ทองครึ่งสลึง"
                   r"|ราศี|ดวงชะตา|เลขเด็ด|baba vanga|rolex|omega |reference by reference|market demand rises toward|share gaps? up", I)
NOISE_SRC = re.compile(r"vietnam\.vn|simply wall st|^univest|^tikr|kalkine|traders union|journalarta|indexbox|marketbeat", I)
ABROAD = re.compile(r"เวียดนาม|ฮานอย|โฮจิมินห์|ดานัง|ฟู้โกว๊ก|เซี่ยงไฮ้|ปักกิ่ง|อินโดนีเซีย|สุลาเวซี|สุมาตรา|มาเลเซีย|ฟิลิปปินส์|สิงคโปร์|กัมพูชา|ลาว|เมียนมา|เปรู|บราซิล|แคลิฟอร์เนีย|สหรัฐ|มะกัน|ไทม์สแควร์|ญี่ปุ่น|เกาหลี|อินเดีย|ยุโรป|ยูเครน|รัสเซีย|ออสเตรเลีย"
                    r"|\b(?:vietnam|hanoi|china's|shanghai|indonesia|malaysia|philippines|singapore|peru|brazil|california|india|japan|korea|europe|australia)\b", I)
PLACE_ABROAD = re.compile(r"เวียดนาม|ฮานอย|โฮจิมินห์|ดานัง|ฟู้โกว๊ก|เซี่ยงไฮ้|ปักกิ่ง|ไทม์สแควร์|มะกัน|\b(?:vietnam|hanoi|shanghai)\b", I)      # นักท่องเที่ยวจากประเทศอื่นมาไทยยังนับ
HOME = re.compile(r"ไทย|\bthai(?:land)?\b|กรุงเทพ|bangkok|ททท|phuket|ภูเก็ต|พัทยา|pattaya", I)
# ข่าวที่พูดถึงนักท่องเที่ยวแต่ไม่บอกอะไรเรื่องจำนวน
TOURIST_COUNT = re.compile(r"ล้านคน|แสนคน|หมื่นคน|จำนวนนักท่องเที่ยว|ยอดนักท่องเที่ยว|ต่างชาติเที่ยวไทย|นักท่องเที่ยว(?:ต่างชาติ|จีน).{0,30}(?:เพิ่ม|ลด|โต|หด|พุ่ง|ร่วง|ฟื้น|%)|arrivals|visitors?.{0,30}(?:%|million)|tourism (?:revenue|receipts)", I)
INCIDENT = re.compile(r"บาดเจ็บ|เสียชีวิต|จมน้ำ|สลด|(?:^|\s)ดับ|รวบ|จับกุม|ขโมย|อุบัติเหตุ|ร่วงใส่|พุ่งชน|ชนเกาะ|ช้างป่า|\b(?:injured|drowns?|arrested|scam)\b", I)
BAHT_SUM = re.compile(r"\d[\d.,]*\s?(?:bn|billion|million|m|k)?[\s-]?baht|\bTHB\s?\d|\d\s?THB", I)
BAHT_RATE = re.compile(r"ค่าเงิน|เงินบาท|บาทแข็ง|บาทอ่อน|usd/?thb|dollar|ดอลลาร์|\b(?:thai )?baht (?:weak|strong|ris|ros|fall|fell|gain|slid|slip|steady|open|clos|hit|at)", I)
EQUITY = re.compile(r"\b(?:share price|shares (?:jump|ris|ros|fall|fell|drop|gain|slip|retreat|rall|surg|gap|advance|down|up)|(?:stock|shares?) (?:gains|falls|jumps)|miners|drifts (?:lower|higher))|หุ้นทองแดง|หุ้นทอง(?!คำแท่ง)|สำรวจ", I)
PCT = re.compile(r"(\d{1,3}(?:\.\d+)?)\s?(?:%|percent|per cent|pct|pc\b|เปอร์เซ็นต์)", I)

def old_date(text, now):
    """ทุกวันที่ในพาดหัวเก่ากว่าสองวัน เช่น ราคาทองวันที่ 29 ที่ถูกลงซ้ำวันที่ 31"""
    days = []
    for rx in DATES:
        for m in rx.finditer(text):
            if SINCE.search(text[:m.start()]):
                return False
            mon = TH_MON.get(m["m"]) or EN_MON.get(m["m"][:3].lower())
            best = []
            for y in (now.year - 1, now.year, now.year + 1):
                try:
                    best.append((dt.date(y, mon, int(m["d"])) - now.date()).days)
                except ValueError:
                    pass
            if best:
                days.append(min(best, key=abs))
    # "ราคาวันนี้" ที่ลงวันที่ของเมื่อวาน และเผยแพร่หลังเที่ยง คือข่าวเก่าที่ถูกลงซ้ำ
    return bool(days) and (max(days) < -1 or max(days) == -1 and now.hour >= 12 and bool(re.search(r"วันนี้|today", text, I)))

def strip_dates(text):
    for rx in DATES:
        text = rx.sub(" ", text)
    text = re.sub(r"(?:วัน)?(?:สิ้นปี|ส่งท้ายปี(?:เก่า)?|ท้ายปี|ต้อนรับปีใหม่|รับปี(?:ใหม่)?)(?:\s?\d+)?", " ", text)       # บอกว่าเป็นช่วงไหนของปี ไม่ได้สรุปทั้งปี
    text = re.sub(r"\bopen(?:s|ed)? 20\d\d\b", " ", text, flags=I)
    return re.sub(rf"\b(?:from|starting|effective|as of|in) (?:early |late )?{_EN} 20\d\d\b", " ", text, flags=I)

def scope(text, factor, now, alert_pct=None):
    """day, past หรือ outlook ของข้อความหนึ่งต่อปัจจัยหนึ่งตัว"""
    now = now.astimezone(BKK)
    if old_date(text, now):
        return "past"
    t = strip_dates(text)
    if factor in REPORTED:
        t = re.sub(rf"(?:ใน)?ไตรมาส\s?(?:ที่\s?)?[1-4](?:[\s/]*(?:ปี\s?)?(?:{YEAR}|\d\d))?|\bQ[1-4](?:\s?{YEAR})?|(?:เดือน)?(?:{_TH})\s?\d\d|\bin {_EN}", " ", t, flags=I)
    if TODAY.search(t):
        return "day"
    if RECAP.search(t):
        return "past"
    thai = bool(re.search(r"[ก-๙]", t))
    parts = [c for c in (TH_CLAUSE if thai else CLAUSE).split(t) if c and c.strip()]
    main = next((c for c in parts if (TH_MOVE if thai else MOVE).search(c) or not thai and DEED.search(c)), "")
    # ตัวเลขใหญ่เกินการขยับในวันเดียวมาก คือผลทั้งปีหรือหลายเดือน
    if alert_pct and not TARIFF.search(t) and any(float(p) >= 5 * alert_pct for p in PCT.findall(main or t)):
        return "past"
    period, ahead = PERIOD.search(t), OUTLOOK.search(t)
    if period and alert_pct and not PCT.search(main) and any(float(p) >= 5 * alert_pct for p in PCT.findall(t)) and not TARIFF.search(t):
        return "past"
    if AHEAD_OF_YEAR.search(t):
        return "outlook"
    if not period and not ahead:
        return "day"
    # ท่อนหลักเล่าเหตุการณ์โดยไม่ผูกกับช่วงเวลายาว เช่น "Oil jumps 6%, heads for biggest annual gain" ถือเป็นข่าวของวัน
    late = main.lower().startswith("after ") or re.search(r"despite\s+$", t[:t.find(main)], I) or TO_MOVE.search(main) or thai and main is not parts[0]
    if main and not late and not PERIOD.search(main) and not OUTLOOK.search(main):
        return "day"
    if ahead:
        return "outlook"
    years = [int(y) - (543 if int(y) > 2400 else 0) for y in re.findall(YEAR, period.group())]
    return "outlook" if years and (years[0] > now.year or years[0] == now.year and now.month <= 6) or "ปีหน้า" in period.group() else "past"

def classify(item, factors, now):
    """แก้ item["factors"] ให้เหลือทิศทางเฉพาะเรื่องของวันนั้น คืน day, past, outlook หรือ noise (ควรทิ้ง)
    item ต้องมี title source factors stocks และถ้ามี lead (ต้นเรื่องจากฟีด) จะอ่านประกอบ"""
    title, lead, byid = item["title"], item.get("lead") or "", {f["id"]: f for f in factors}
    if NOISE.search(title) or NOISE_SRC.search(item["source"]):
        return "noise"
    keep, seen = [], []
    for x in item["factors"]:
        fid = x["id"]
        if fid in LOCAL and (PLACE_ABROAD if fid == "tourists" else ABROAD).search(title) and not HOME.search(title):
            continue
        if fid == "tourists" and INCIDENT.search(title):
            continue
        if fid == "usdthb" and BAHT_SUM.search(title) and not BAHT_RATE.search(title):
            continue
        pct = byid.get(fid, {}).get("alert_pct") if byid.get(fid, {}).get("ticker") else None
        s = scope(title, fid, now, pct)
        # พาดหัวไม่บอกว่าเป็นของวันนี้ แต่ต้นเรื่องพูดถึงทั้งปีหรือไตรมาส ให้เชื่อเนื้อข่าว
        if s == "day" and lead and not TODAY.search(title) and not TODAY.search(lead) and not DEED.search(title):
            s = scope(lead, fid, now, pct)
        way = x["dir"] if s == "day" else None
        if fid == "tourists" and not TOURIST_COUNT.search(title) or pct and EQUITY.search(title):
            way = None
        if fid == "geopolitics" and way == "up" and (CALM.search(title) or not CLASH.search(title)) or EXPLAIN.search(title):
            way = None
        keep.append({"id": fid, "dir": way})
        seen.append(s)
    if item["factors"] and not keep and not item["stocks"]:
        return "noise"
    item["factors"] = keep
    if item["stocks"] or not seen or "day" in seen:     # ข่าวบริษัท เช่น กำไรไตรมาส เป็นข่าวของวันที่ประกาศ
        return "day"
    return "past" if "past" in seen else "outlook"
