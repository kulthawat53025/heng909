"""บทวิเคราะห์รายหุ้น: รวมข้อความที่เขียนเอง (data/analysis/*.txt) กับตัวเลขที่คิดใหม่จากงบและราคาล่าสุด
เขียนผลเป็น public/data/story/<หุ้น>.json ตัวเลขทุกตัวในส่วน facts มาจาก public/data/fin จึงเปลี่ยนเองเมื่องบใหม่ออก
ใช้: python scripts/story.py"""
import datetime as dt
import glob
import json
import os
import statistics as st

from fetch_financials import own_pe, pick, read_json, write_json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "public", "data")
FINANCE = ("Banking", "Finance & Securities", "Insurance")
NI = ("Net Income Common Stockholders", "Net Income")
REV = ("Total Revenue", "Operating Revenue")
# กลุ่มที่เทียบกันได้จริง ละเอียดกว่าหมวดของตลาด หุ้นตัวหนึ่งใช้กลุ่มแรกที่พบ
PEERS = [
    ("ธนาคาร", "BBL KBANK KKP KTB SCB TCAP TISCO TTB"),
    ("สินเชื่อรายย่อย", "AEONTS KTC MTC SAWAD TIDLOR"),
    ("บริหารหนี้เสีย", "BAM JMT"),
    ("โรงกลั่นและสถานีบริการน้ำมัน", "BCP IRPC SPRC TOP OR PTG"),
    ("พลังงานต้นน้ำและก๊าซ", "PTT PTTEP BANPU"),
    ("โรงไฟฟ้าและสาธารณูปโภค", "BCPG BGRIM EA EGCO GPSC GULF GUNKUL RATCH TTW WHAUP"),
    ("ปิโตรเคมีและบรรจุภัณฑ์", "IVL PTTGC SCC SCGP"),
    ("ค้าปลีก", "BJC COM7 CPALL CRC DOHOME GLOBAL HMPRO MRDIYT AURA"),
    ("ยา อาหารเสริม และสินค้าดูแลสุขภาพ", "MEGA STGT"),
    ("เนื้อสัตว์และอาหารส่งออก", "BTG CPF TFG TU"),
    ("เครื่องดื่มและร้านอาหาร", "CBG ICHI OSP M"),
    ("โรงพยาบาล", "BCH BDMS BH CHG PR9"),
    ("ชิ้นส่วนอิเล็กทรอนิกส์", "CCET DELTA HANA KCE"),
    ("สื่อสารและเทคโนโลยี", "ADVANC TRUE GST JMART"),
    ("บ้านและคอนโด", "AP LH SIRI SPALI"),
    ("นิคมอุตสาหกรรม", "AMATA WHA"),
    ("ศูนย์การค้าและอาคาร", "AWC CPN MBK"),
    ("โรงแรม", "CENTEL ERW MINT"),
    ("สนามบินและสายการบิน", "AAV AOT BA THAI"),
    ("เรือขนส่ง", "PRM PSL RCL"),
    ("รถไฟฟ้าและทางด่วน", "BEM BTS"),
    ("รับเหมาและวัสดุก่อสร้าง", "CK STECON STPI TASCO TOA"),
    ("สื่อโฆษณา", "PLANB VGI"),
    ("ยางพารา", "STA STGT"),
]
SIX = [("value", "ราคาถูก", "P/E และ P/BV ต่ำกว่าตัวอื่น"), ("profit", "ทำกำไรเก่ง", "กำไรต่อทุนสี่ไตรมาสล่าสุดและค่ากลางหลายปี"),
       ("growth", "กำลังโต", "กำไรและรายได้สี่ไตรมาสล่าสุดเทียบปีบัญชีล่าสุด และรายได้เฉลี่ยหลายปี"),
       ("health", "หนี้เบา", "หนี้สินต่อทุน บริษัทการเงินเทียบกันเอง"), ("dividend", "ปันผลดี", "ปันผล 12 เดือนและความสม่ำเสมอ"),
       ("calm", "ราคานิ่ง", "ราคาแกว่งน้อยและเคยตกลึกน้อยกว่าตัวอื่น")]
MON = "ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.".split()

def first(t, keys, i=0):
    return next((v for v in (pick(t, k, i) for k in keys) if v is not None), None)

def days(a, b):
    return (dt.date.fromisoformat(a) - dt.date.fromisoformat(b)).days

def four(t, keys):
    """ผลรวมสี่ไตรมาสล่าสุด คืน None ถ้าไตรมาสไม่ต่อเนื่องหรือขาดตัวเลข"""
    p = t["periods"][:4]
    if len(p) < 4 or not 260 <= days(p[0], p[3]) <= 290:
        return None
    v = [first(t, keys, i) for i in range(4)]
    return None if None in v else sum(v)

def n(v, d=0):
    s = f"{v:,.{d}f}"
    return s[1:] if s.startswith("-") and not s.strip("-0.,") else s

def p(v, d=0):
    return n(v * 100, d) + "%"

def mil(v, cur="THB"):
    """จำนวนเงินเป็นภาษาอ่านง่าย"""
    unit = "บาท" if cur == "THB" else "ดอลลาร์สหรัฐ"
    a = abs(v) / 1e6
    if a >= 1e6:
        return f"{n(a / 1e6, 2)} ล้านล้าน{unit}"
    return f"{n(a, 0 if a >= 100 else 1)} ล้าน{unit}"

def month(d):
    return f"{MON[int(d[5:7]) - 1]} {int(d[:4]) + 543}"

def year(d):
    return str(int(d[:4]) + 543)

def drawdown(bars):
    """ช่วงตกที่ลึกที่สุดจากราคาปิดรายสัปดาห์: (ความลึก, วันยอด, วันก้น, วันที่กลับมาถึงยอดเดิม)"""
    top, best = bars[0], None
    for b in bars:
        if b[1] >= top[1]:
            top = b
        elif best is None or b[1] / top[1] - 1 < best[0]:
            best = (b[1] / top[1] - 1, top, b)
    if not best:
        return None
    back = next((b[0] for b in bars if b[0] > best[2][0] and b[1] >= best[1][1]), None)
    return best[0], best[1][0], best[2][0], back

def metrics(c, f, year_r):
    A, Q, q = f["annual"], f["quarterly"], f["quote"]
    inc, bal, cf = A["income"], A["balance"], A["cashflow"]
    m = {"sector": c["sector"], "fin": c["sector"] in FINANCE, "cur": q.get("financialCurrency") or "THB", "pe": own_pe(q.get("marketCap"), Q["income"], q.get("pe")) if (q.get("financialCurrency") or "THB") == "THB" and Q["income"].get("periods") else q.get("pe"), "pb": q.get("pb"), "dy": q.get("dividendYield") or 0, "price": q["price"]}
    N = [(x, first(inc, NI, i), first(inc, REV, i)) for i, x in enumerate(inc["periods"])]
    m["years"] = [x for x in N if x[1] is not None][::-1]
    m["ttm"], m["ttmRev"] = four(Q["income"], NI), four(Q["income"], REV)
    m["asof"] = Q["income"]["periods"][0] if Q["income"]["periods"] else None
    new = m["years"] and m["asof"] and m["asof"] > m["years"][-1][0]
    m["new"] = bool(new)
    m["far"] = bool(new and days(m["asof"], m["years"][-1][0]) > 300)   # งบปีล่าสุดขาดไป เทียบการโตไม่ได้
    last, rev = (m["years"][-1][1], m["years"][-1][2]) if m["years"] else (None, None)
    m["ttmG"] = m["ttm"] / last - 1 if new and not m["far"] and m["ttm"] is not None and last and last > 0 else None
    m["revG"] = m["ttmRev"] / rev - 1 if new and not m["far"] and m["ttmRev"] and rev else None
    R = [x for x in m["years"] if x[2] and x[2] > 0]
    m["cagr"] = (R[-1][2] / R[0][2]) ** (1 / (len(R) - 1)) - 1 if len(R) >= 3 else None
    # ไตรมาสล่าสุดเทียบไตรมาสเดียวกันของปีก่อน
    qi = Q["income"]; old = next((i for i, x in enumerate(qi["periods"]) if 350 < days(qi["periods"][0], x) < 380), None) if qi["periods"] else None
    m["q"] = (first(qi, NI, 0), first(qi, NI, old), first(qi, REV, 0), first(qi, REV, old)) if old else None
    # งบดุลล่าสุด
    B = Q["balance"] if Q["balance"]["periods"] and (not bal["periods"] or Q["balance"]["periods"][0] >= bal["periods"][0]) else bal
    eq = pick(B, "Stockholders Equity")
    m["bsDate"] = B["periods"][0] if B["periods"] else None
    debt, nd, lia = pick(B, "Total Debt"), pick(B, "Net Debt"), pick(B, "Total Liabilities Net Minority Interest")
    cash = pick(B, "Cash And Cash Equivalents")
    if nd is None and debt is not None and cash is not None:
        nd = debt - cash
    m["eq"], m["debt"], m["nd"] = eq, debt, nd
    m["de"] = lia / eq if eq and eq > 0 and lia is not None else None
    m["nde"] = nd / eq if eq and eq > 0 and nd is not None else None
    m["cover"], m["coverY"] = None, None
    e, ie = four(Q["income"], ("EBIT",)), four(Q["income"], ("Interest Expense",))
    if e is None or not ie:
        e, ie, m["coverY"] = pick(inc, "EBIT"), pick(inc, "Interest Expense"), year(inc["periods"][0])
    if e is not None and ie and ie > 0:
        m["cover"] = e / ie
    roes = [x["roe"] for x in f["ratios"] if x.get("roe") is not None]
    prof = m["ttm"] if m["ttm"] is not None else last
    m["roe"] = prof / eq if eq and eq > 0 and prof is not None else None
    m["roeMid"] = st.median(roes) if roes else None
    C = [(pick(cf, "Operating Cash Flow", i), pick(cf, "Free Cash Flow", i), first(inc, NI, inc["periods"].index(x))) for i, x in enumerate(cf["periods"]) if x in inc["periods"]]
    C = [x for x in C if None not in x]
    m["cash"] = (len(C), sum(x[0] for x in C), sum(x[1] for x in C), sum(x[2] for x in C), sum(x[1] > 0 for x in C)) if len(C) >= 3 else None
    # ปันผล
    D = {int(k): v for k, v in f["dividendsByYear"].items()}
    Y = year_r - 1
    run = [D.get(y, 0) for y in range(Y - 9, Y + 1)]
    m["paid"] = next((i for i, v in enumerate(reversed(run)) if v <= 0), 10)
    hist = run[-m["paid"]:] if m["paid"] else []
    m["cuts"] = sum(b < a * 0.95 for a, b in zip(hist, hist[1:]))
    m["dps"], m["dpsY"] = hist, Y + 543
    m["payout"] = m["dy"] * m["pe"] if m["pe"] and m["pe"] > 0 and m["dy"] else None
    # ราคา
    W = f["priceWeekly"]
    m["weeks"], m["span"] = len(W), days(W[-1][0], W[0][0]) / 365 if W else 0
    m["lastWeek"] = W[-1][0] if W else None
    m["vol"] = st.pstdev([b[1] / a[1] - 1 for a, b in zip(W[-157:], W[-156:])]) * 52 ** .5 if len(W) > 80 else None
    m["dd"] = drawdown(W) if len(W) > 80 else None
    m["ret"] = {y: W[-1][1] / b[1] - 1 for y in (1, 3, 5) for b in [x for x in W if 0 <= days(W[-1][0], x[0]) - 364 * y < 21][-1:]}
    m["top"] = (f.get("technical") or {}).get("fromHigh52")
    # P/E ปลายปีบัญชี ใช้เฉพาะปีที่จำนวนหุ้นใกล้ปัจจุบัน ไม่อย่างนั้นการแตกพาร์หรือเพิ่มทุนจะทำให้เทียบผิด
    m["pes"] = []
    so = q.get("sharesOutstanding")
    for i, x in enumerate(inc["periods"]):
        sh = pick(bal, "Ordinary Shares Number", bal["periods"].index(x)) if x in bal["periods"] else None
        v = first(inc, NI, i)
        bar = [b for b in W if b[0] <= x][-1:]
        if m["cur"] == "THB" and sh and so and 0.8 < sh / so < 1.25 and v and v > 0 and bar and days(x, bar[0][0]) < 15:
            m["pes"].append((x, bar[0][1] * sh / v))
    m["pes"].reverse()
    return m

def rank(M, key, high=True, only=None):
    """ตำแหน่ง 0 ถึง 1 ของแต่ละตัว 1 คือดีที่สุด"""
    v = {s: key(m) for s, m in M.items() if (only is None or only(m)) and key(m) is not None}
    o = sorted(v.values())
    if len(o) < 2:
        return {}
    return {s: ((sum(a < x for a in o) + sum(a <= x for a in o) - 1) / 2 / (len(o) - 1)) * (1 if high else -1) + (0 if high else 1) for s, x in v.items()}

def six(M):
    def mix(*R):
        o = {}
        for s in M:
            v = [r[s] for r in R if s in r]
            if len(v) * 2 >= len(R):
                o[s] = sum(v) / len(v)
        return o
    ey = lambda m: 1 / m["pe"] if m["pe"] and m["pe"] > 0 else (-1 if m["ttm"] is not None and m["ttm"] < 0 else None)
    score = {
        "value": mix(rank(M, ey), rank(M, lambda m: m["pb"] if m["pb"] and m["pb"] > 0 else None, False)),
        "profit": mix(rank(M, lambda m: m["roe"]), rank(M, lambda m: m["roeMid"])),
        "growth": mix(rank(M, lambda m: m["ttmG"] if m["ttmG"] is not None else (-9 if (m["ttm"] or 0) < 0 else None)), rank(M, lambda m: m["revG"]), rank(M, lambda m: m["cagr"])),
        "health": {**rank(M, lambda m: m["de"], False, lambda m: m["fin"]), **rank(M, lambda m: m["de"], False, lambda m: not m["fin"])},
        "dividend": mix(rank(M, lambda m: m["dy"]), rank(M, lambda m: m["paid"] - 1.5 * m["cuts"])),
        "calm": mix(rank(M, lambda m: m["vol"], False), rank(M, lambda m: m["dd"] and m["dd"][0])),
    }
    out = {s: {} for s in M}
    for k, r in score.items():
        for s, v in r.items():
            group = [x for t, x in r.items() if k != "health" or M[t]["fin"] == M[s]["fin"]]
            out[s][k] = [1 + sum(x > v + 1e-12 for x in group), len(group)]
    return out

def f_profit(m):
    Y, cur = m["years"], m["cur"]
    if len(Y) < 2:
        return None
    a, b = Y[-2][1], Y[-1][1]
    s, yb = [], "ปีบัญชี " + year(Y[-1][0])
    if b > 0 and a > 0:
        g = b / a - 1
        s.append(f"{yb} กำไรสุทธิ {mil(b, cur)} " + ("ใกล้เคียงปีก่อน" if abs(g) < .03 else f"{'เพิ่มขึ้น' if g > 0 else 'ลดลง'} {p(abs(g))} จากปีก่อน"))
    elif b > 0:
        s.append(f"{yb} พลิกจากขาดทุนมาเป็นกำไรสุทธิ {mil(b, cur)}")
    else:
        s.append(f"{yb} ขาดทุนสุทธิ {mil(b, cur)}" + (f" จากที่เคยกำไร {mil(a, cur)} ในปีก่อน" if a > 0 else " และเป็นการขาดทุนต่อจากปีก่อน"))
    pos = [x for x in Y if x[1] > 0]
    if len(Y) >= 3:
        hi, lo = max(Y, key=lambda x: x[1]), min(Y, key=lambda x: x[1])
        if lo[1] <= 0:
            s.append(f"ในงบ {len(Y)} ปีที่มี มีปีที่ขาดทุน {len(Y) - len(pos)} ปี กำไรของบริษัทนี้จึงใช้ปีเดียวตัดสินไม่ได้")
        elif hi[1] / lo[1] > 2:
            s.append(f"ช่วง {len(Y)} ปีที่ผ่านมากำไรเหวี่ยงมาก ปีที่ดีที่สุดคือ {year(hi[0])} ทำได้ {n(hi[1] / lo[1], 1)} เท่าของปีที่แย่ที่สุดคือ {year(lo[0])}")
        elif hi[1] / lo[1] < 1.3:
            s.append(f"ช่วง {len(Y)} ปีที่ผ่านมากำไรค่อนข้างนิ่ง ปีที่ดีที่สุดกับแย่ที่สุดต่างกันแค่ {p(hi[1] / lo[1] - 1)}")
    t, head = m["ttm"], None
    if m["new"] and t is not None:
        if t <= 0:
            s.append(f"สี่ไตรมาสล่าสุดถึง {month(m['asof'])} รวมกันขาดทุน {mil(t, cur)}"); head = "สี่ไตรมาสล่าสุดยังขาดทุน" if b <= 0 else "จากกำไรกลายเป็นขาดทุน"
        elif b <= 0:
            s.append(f"สี่ไตรมาสล่าสุดถึง {month(m['asof'])} กลับมากำไร {mil(t, cur)}"); head = "กลับมามีกำไรแล้ว"
        else:
            g = t / b - 1
            s.append(f"สี่ไตรมาสล่าสุดถึง {month(m['asof'])} รวมกันได้ {mil(t, cur)} " + (f"ใกล้เคียงกับทั้ง{yb}" if abs(g) < .03 else f"หรือ {n(g + 1, 1)} เท่าของทั้ง{yb}" if g >= 2 else f"{'สูงกว่า' if g > 0 else 'ต่ำกว่า'}ทั้ง{yb} {p(abs(g))}"))
            if m["far"]:
                s.append("งบปีเต็มหลังจากนั้นยังไม่มีในแหล่งข้อมูล การเทียบนี้จึงห่างกันเกินหนึ่งปี")
            head = "กำไรทรงตัว" if abs(g) < .05 else "กำไรกำลังโต" if g > 0 and g < .5 else "กำไรพุ่งแรงกว่าปกติ" if g > 0 else "กำไรกำลังลดลง"
    if m["q"] and None not in m["q"][:2]:
        x, y = m["q"][:2]
        w = None
        if x > 0 and y > 0:
            g = x / y - 1
            w = "ใกล้เคียงไตรมาสเดียวกันของปีก่อน" if abs(g) < .03 else f"{'เพิ่มขึ้น' if g > 0 else 'ลดลง'} {p(abs(g))} จากไตรมาสเดียวกันของปีก่อน" if g < 2 else f"คิดเป็น {n(g + 1, 1)} เท่าของไตรมาสเดียวกันของปีก่อน"
            w = f"กำไร {mil(x, cur)} " + w
        elif x > 0:
            w = f"กำไร {mil(x, cur)} จากที่ขาดทุนในไตรมาสเดียวกันของปีก่อน"
        else:
            w = f"ขาดทุน {mil(x, cur)}" + (" จากที่เคยกำไรในไตรมาสเดียวกันของปีก่อน" if y > 0 else f" เทียบกับขาดทุน {mil(y, cur)} ในไตรมาสเดียวกันของปีก่อน")
        s.append("เฉพาะไตรมาสล่าสุด " + w)
    if t is None:
        s.append("งบรายไตรมาสในแหล่งข้อมูลขาดช่วง จึงยังรวมสี่ไตรมาสล่าสุดไม่ได้")
    if not head:
        g = b / a - 1 if a > 0 and b > 0 else None
        head = "ปีล่าสุดขาดทุน" if b <= 0 else "กลับมามีกำไร" if g is None else "กำไรทรงตัว" if abs(g) < .05 else "กำไรโตขึ้น" if g > 0 else "กำไรลดลง"
    big = t if m["new"] and t is not None else b
    return {"id": "profit", "h": head, "k": ("" if big >= 0 else "−") + n(abs(big) / 1e6), "u": ("กำไรสี่ไตรมาสล่าสุด" if big is t else "กำไร" + yb) + (" (ล้านบาท)" if cur == "THB" else " (ล้านดอลลาร์)"), "p": s,
            "bars": [[year(x[0]), x[1]] for x in Y] + ([["4 ไตรมาสล่าสุด", t]] if m["new"] and t is not None else [])}

def f_cash(m):
    if m["fin"] or not m["cash"]:
        return None
    k, o, fc, ni_, plus = m["cash"]
    cur, s = m["cur"], []
    s.append(f"{k} ปีบัญชีล่าสุดรวมกัน ธุรกิจสร้างเงินสดจากการดำเนินงาน {mil(o, cur)}" if o > 0 else f"{k} ปีบัญชีล่าสุดรวมกัน ธุรกิจใช้เงินสดไปมากกว่าที่เก็บได้ {mil(o, cur)}")
    if ni_ > 0 and o > 0:
        r = o / ni_
        s[0] += f" เทียบกับกำไรสุทธิ {mil(ni_, cur)}"
        s.append("เงินสดเข้ามากกว่ากำไรในบัญชี กำไรจึงมีเงินจริงรองรับ ส่วนหนึ่งเป็นเพราะค่าเสื่อมราคาถูกหักจากกำไรแต่ไม่ได้จ่ายเป็นเงินสด" if r >= 1.1 else "เงินสดเข้าพอ ๆ กับกำไรในบัญชี" if r >= .8 else "เงินสดเข้าน้อยกว่ากำไรในบัญชี แปลว่ากำไรบางส่วนยังเป็นลูกหนี้ สินค้าค้าง หรือกำไรที่ไม่ได้รับเป็นเงินสด")
    if fc > 0:
        s.append(f"หลังหักเงินลงทุนแล้วยังเหลือเงินสดอิสระ {mil(fc, cur)}" + (f" และเป็นบวกทุกปี" if plus == k else f" โดยเป็นบวก {plus} จาก {k} ปี"))
    else:
        s.append(f"แต่เงินลงทุนสูงกว่าเงินที่หาได้ เงินสดอิสระรวมจึงติดลบ {mil(fc, cur)} ส่วนที่ขาดต้องมาจากเงินกู้ เงินเพิ่มทุน หรือเงินสดเดิม" if o > 0 else f"เมื่อหักเงินลงทุนด้วย เงินสดอิสระรวมติดลบ {mil(fc, cur)}")
    head = "เงินสดเหลือทุกปี" if fc > 0 and plus == k else "เงินสดยังเหลือหลังลงทุน" if fc > 0 else "ลงทุนเกินเงินที่หาได้" if o > 0 else "ธุรกิจยังกินเงินสด"
    return {"id": "cash", "h": head, "k": ("" if fc >= 0 else "−") + n(abs(fc) / 1e6), "u": f"เงินสดอิสระรวม {k} ปี " + ("(ล้านบาท)" if cur == "THB" else "(ล้านดอลลาร์)"), "p": s}

def c_bank(m):
    return m["sector"] != "Insurance"

def f_debt(m):
    if not m["eq"]:
        return None
    when, cur = month(m["bsDate"]), m["cur"]
    if m["eq"] <= 0:
        return {"id": "debt", "h": "หนี้มากกว่าสินทรัพย์", "k": mil(m["eq"], cur), "u": "ส่วนของผู้ถือหุ้นติดลบ", "p": [f"ณ สิ้น {when} หนี้สินรวมมากกว่าสินทรัพย์ ส่วนของผู้ถือหุ้นจึงติดลบ {mil(m['eq'], cur)}"]}
    if m["fin"]:
        if m["de"] is None:
            return None
        return {"id": "debt", "h": "หนี้ต่ำสำหรับบริษัทการเงิน" if m["de"] < 1 else "ใช้เงินคนอื่นทำธุรกิจเป็นปกติ", "k": n(m["de"], 1) + " เท่า", "u": "หนี้สินต่อทุน",
                "p": [f"ณ สิ้น {when} หนี้สินรวมเท่ากับ {n(m['de'], 1)} เท่าของทุน " + ("บริษัทการเงินส่วนใหญ่กู้มากกว่านี้มาก" if m["de"] < 1 else "ตัวเลขนี้สูงเป็นปกติของธุรกิจการเงิน ซึ่งใช้เงินของลูกค้าหรือเจ้าหนี้มาปล่อยกู้และลงทุน จึงเทียบได้เฉพาะกับบริษัทการเงินด้วยกัน")] + ([] if m["de"] < 1 else ["สิ่งที่ต้องดูคู่กันคือหนี้เสียและเงินสำรอง เพราะทุนบางเมื่อเทียบกับเงินที่ปล่อยกู้ หนี้เสียเพิ่มไม่มากก็กินกำไรได้ทั้งปี"] if c_bank(m) else [])}
    if m["nde"] is None:
        return None
    r, s = m["nde"], []
    if r <= 0:
        s.append(f"ณ สิ้น {when} บริษัทมีเงินสดมากกว่าเงินกู้ {mil(m['nd'], cur)} จึงไม่ต้องกังวลเรื่องดอกเบี้ยขึ้นหรือการต่ออายุหนี้")
        head = "เงินสดมากกว่าหนี้"
    else:
        s.append(f"ณ สิ้น {when} หลังหักเงินสดแล้วมีหนี้ที่มีดอกเบี้ย {mil(m['nd'], cur)} เท่ากับ {n(r, 2)} เท่าของทุน")
        head = "หนี้ไม่มาก" if r < .5 else "หนี้ระดับกลาง" if r < 1.2 else "หนี้ค่อนข้างสูง" if r < 2 else "หนี้สูง"
    if m["cover"] is not None and r > 0.05:
        c = m["cover"]
        s.append("กำไรก่อนดอกเบี้ยและภาษียังติดลบ จึงยังไม่พอจ่ายดอกเบี้ย" if c <= 0 else f"กำไรก่อนดอกเบี้ยและภาษี{'ปีบัญชี ' + m['coverY'] + ' ' if m['coverY'] else ''}เท่ากับ {n(c, 1)} เท่าของดอกเบี้ย " + ("แปลว่ากำไรยังไม่พอจ่ายดอกเบี้ย" if c < 1 else "ซึ่งบางมาก ถ้ากำไรตกอีกเล็กน้อยจะเริ่มตึง" if c < 2 else "อยู่ในระดับพอรับได้ แต่ไม่เหลือเผื่อมาก" if c < 4 else "จึงรับดอกเบี้ยได้สบาย"))
    return {"id": "debt", "h": head, "k": n(r, 2) + " เท่า" if r > 0 else mil(m["nd"], cur), "u": "หนี้สุทธิต่อทุน" if r > 0 else "เงินสดสุทธิ", "p": s}

def f_price(m, r, mid, peer):
    pe, s = m["pe"], []
    if not pe or pe <= 0:
        if m["ttm"] is None:
            s.append("งบรายไตรมาสในแหล่งข้อมูลขาดช่วง จึงรวมกำไรสี่ไตรมาสล่าสุดและคิด P/E ไม่ได้" + (f" เทียบได้แค่ P/BV ซึ่งอยู่ที่ {n(m['pb'], 2)} เท่า" if m["pb"] and m["pb"] > 0 else ""))
            return {"id": "price", "h": "เทียบได้จากมูลค่าทางบัญชีเท่านั้น", "k": n(m["pb"], 2) + " เท่า" if m["pb"] else "ไม่มี", "u": "P/BV", "p": s}
        s.append("สี่ไตรมาสล่าสุดไม่มีกำไรให้หาร จึงคิด P/E ไม่ได้")
        if m["pb"] and m["pb"] > 0:
            s.append(f"ใช้ได้แค่ P/BV ซึ่งอยู่ที่ {n(m['pb'], 2)} เท่า ราคาวันนี้จึงเป็นการเดิมพันว่ากำไรจะกลับมา ไม่ใช่การซื้อกำไรที่มีอยู่แล้ว")
        return {"id": "price", "h": "ราคานี้ซื้อความหวังว่ากำไรจะกลับมา", "k": n(m["pb"], 2) + " เท่า" if m["pb"] else "ไม่มี", "u": "P/BV" if m["pb"] else "P/E", "p": s}
    s.append(f"ราคา {n(m['price'], 2)} บาทเท่ากับ {n(pe, 1)} เท่าของกำไร " + f"ค่ากลางของ SET100 อยู่ที่ {n(mid, 1)} เท่า" + (f" ส่วนกลุ่ม{peer[0]}อยู่ที่ {n(peer[1], 1)} เท่า" if peer else ""))
    flat = 1 / pe / r
    if flat >= 1.6:
        s.append("ราคานี้ต่ำกว่ามูลค่าของกำไรที่ไม่โตเลยอยู่มาก แปลว่าตลาดไม่เชื่อว่ากำไรระดับนี้จะอยู่นาน P/E ที่ต่ำแบบนี้จึงไม่ได้แปลว่าหุ้นถูกเสมอไป")
        head = "ตลาดคาดว่ากำไรจะลดลงมาก"
    elif flat >= 1.05:
        s.append(f"ถ้ากำไรไม่โตอีกเลยและผู้ถือหุ้นต้องการผลตอบแทน {p(r, 1)} ต่อปี หุ้นจะมีค่า {n(m['price'] * flat, 2)} บาท ซึ่งสูงกว่าราคาวันนี้ แปลว่าตลาดคาดว่ากำไรระดับนี้จะอยู่ไม่นาน")
        head = "ตลาดคาดว่ากำไรจะลดลง"
    elif flat >= .9:
        s.append(f"ราคานี้ใกล้เคียงกับมูลค่าของกำไรที่ไม่โตเลย เมื่อผู้ถือหุ้นต้องการผลตอบแทน {p(r, 1)} ต่อปี ตลาดจึงแทบไม่ได้จ่ายเงินให้การเติบโต"); head = "ราคาไม่ได้คิดการเติบโตไว้"
    else:
        s.append(f"ถ้ากำไรไม่โตอีกเลยและผู้ถือหุ้นต้องการผลตอบแทน {p(r, 1)} ต่อปี หุ้นจะมีค่าแค่ {n(m['price'] * flat, 2)} บาท ราคาส่วนที่เหลืออีก {p(1 - flat)} คือเงินที่จ่ายล่วงหน้าให้การเติบโต")
        head = "ราคาคิดการเติบโตไว้บ้าง" if flat > .6 else "ราคาคิดการเติบโตไว้มาก" if flat > .3 else "ราคาฝากไว้กับการเติบโตเกือบทั้งหมด"
    if len(m["pes"]) >= 3:
        v = [x[1] for x in m["pes"]]
        pos = "ต่ำกว่าทุกปีในช่วงนั้น" if pe < min(v) else "สูงกว่าทุกปีในช่วงนั้น" if pe > max(v) else "อยู่ในช่วงเดิม"
        s.append(f"ปลายปีบัญชี {year(m['pes'][0][0])} ถึง {year(m['pes'][-1][0])} หุ้นนี้เคยอยู่ระหว่าง {n(min(v), 1)} ถึง {n(max(v), 1)} เท่า วันนี้{pos}")
    if m["ttmG"] is not None and m["ttmG"] > .5:
        s.append("ต้องระวังว่ากำไรสี่ไตรมาสล่าสุดสูงกว่าปีก่อนมาก P/E จึงดูต่ำกว่าที่ควรเป็นถ้ากำไรกลับสู่ระดับเดิม")
    return {"id": "price", "h": head, "k": n(pe, 1) + " เท่า", "u": "P/E", "p": s}

def f_dividend(m):
    D, s = m["dps"], []
    if not m["dy"]:
        return {"id": "dividend", "h": "ยังไม่มีปันผลให้", "k": "0%", "u": "ปันผล 12 เดือน", "p": ["ไม่พบการจ่ายปันผลในช่วง 12 เดือนล่าสุด ผลตอบแทนจึงต้องมาจากราคาหุ้นอย่างเดียว"]}
    s.append(f"ปันผล 12 เดือนล่าสุดเท่ากับ {p(m['dy'], 1)} ของราคา" + (f" คิดเป็น {p(m['payout'])} ของกำไรสี่ไตรมาสล่าสุด" if m["payout"] and m["payout"] < 5 else ""))
    if m["payout"] and m["payout"] > 1:
        s.append("จ่ายมากกว่ากำไรที่หาได้ อาจมีปันผลพิเศษรวมอยู่ ระดับนี้จ่ายต่อไปเรื่อย ๆ ไม่ได้ถ้ากำไรไม่เพิ่ม")
    if m["paid"] >= 3:
        s.append(("จ่ายทุกปีตลอดสิบปีที่ผ่านมา" if m["paid"] >= 10 else f"จ่ายติดต่อกันมา {m['paid']} ปี") + (" และไม่เคยลดเกิน 5% เลย" if not m["cuts"] else f" แต่มี {m['cuts']} ปีที่ลดลงเกิน 5% จากปีก่อนหน้า"))
        if D[0] > 0 and len(D) >= 5:
            g = D[-1] / D[-5]
            s.append(f"ปี {m['dpsY']} จ่าย {n(D[-1], 2)} บาทต่อหุ้น " + (f"ใกล้เคียงกับปี {m['dpsY'] - 4}" if abs(g - 1) < .05 else f"{'มากกว่า' if g > 1 else 'น้อยกว่า'}ปี {m['dpsY'] - 4} ที่จ่าย {n(D[-5], 2)} บาท"))
    head = "จ่ายเกินกำไร" if m["payout"] and m["payout"] > 1 else "จ่ายสม่ำเสมอและไม่เคยลด" if m["paid"] >= 5 and not m["cuts"] else "ปันผลสูงแต่ขึ้นลงตามกำไร" if m["dy"] >= .05 and m["cuts"] >= 2 else "ปันผลสูง" if m["dy"] >= .05 else "ปันผลเป็นของแถม" if m["dy"] < .025 else "ปันผลระดับกลาง"
    return {"id": "dividend", "h": head, "k": p(m["dy"], 1), "u": "ปันผล 12 เดือน", "p": s}

def f_risk(m, midv):
    if not m["dd"] or m["dd"][0] > -.02:
        return {"id": "risk", "h": "ราคายังสั้นเกินจะบอกนิสัย", "k": str(m["weeks"]), "u": "สัปดาห์ที่มีราคา", "p": ["หุ้นนี้มีประวัติราคาในรูปแบบปัจจุบันไม่ถึงปีครึ่ง จึงยังบอกไม่ได้ว่าเวลาแย่จะตกลึกแค่ไหน"]}
    d, a, b, back = m["dd"]
    yrs = m["span"]
    s = [f"ในช่วง {n(yrs) if yrs < 9.5 else '10'} ปีที่มีข้อมูล ครั้งที่ตกหนักที่สุดคือจาก {month(a)} ถึง {month(b)} ราคาหายไป {p(-d)} " + (f"และใช้เวลาถึง {month(back)} กว่าจะกลับมาที่เดิม" if back else "และวันนี้ราคายังอยู่ใกล้จุดต่ำสุดนั้น" if days(m["lastWeek"], b) < 60 else "และจนถึงวันนี้ราคายังไม่กลับไปที่เดิม")]
    R = m["ret"]
    if R:
        s.append("ไม่นับปันผล ราคาวันนี้" + " ".join(f"ใกล้เคียง {y} ปีก่อน" if abs(R[y]) < .03 else f"{'สูงกว่า' if R[y] > 0 else 'ต่ำกว่า'} {y} ปีก่อน {p(abs(R[y]))}" for y in sorted(R)))
    if m["vol"]:
        k = m["vol"] / midv
        s.append("ราคาแกว่ง" + ("น้อยกว่าหุ้นกลาง ๆ ใน SET100 ชัดเจน" if k < .8 else "มากกว่าหุ้นกลาง ๆ ใน SET100 ชัดเจน" if k > 1.25 else "พอ ๆ กับหุ้นกลาง ๆ ใน SET100"))
    return {"id": "risk", "h": "เคยตกลึกกว่าครึ่งทาง" if d < -.5 else "เคยตกแรงแต่ไม่ถึงครึ่ง" if d < -.35 else "ตกไม่ลึกเมื่อเทียบกับตัวอื่น", "k": "−" + p(-d), "u": "ตกลึกที่สุดในช่วงที่มีข้อมูล", "p": s}

def parse_text(raw):
    """อ่านบทวิเคราะห์ที่เขียนเอง บรรทัดแรกของไฟล์คือ # วันที่เขียน แต่ละหุ้นขึ้นต้นด้วย @ชื่อ แล้วตามด้วยหัวเรื่องและเกริ่น
    + จุดแข็ง  - จุดเสี่ยง  ^ ทางที่ดี  v ทางที่แย่  ? สิ่งที่ควรดูต่อ โดยใช้ | คั่นหัวข้อกับเนื้อความ"""
    out, cur, day = {}, None, None
    for line in filter(None, (x.strip() for x in raw.splitlines())):
        mark, rest = line[0], line[1:].strip()
        if mark == "#":
            day = rest
        elif mark == "@":
            if rest in out:
                raise ValueError(f"{rest} มีบทวิเคราะห์ซ้ำ")
            cur = out[rest] = {"day": day, "h": None, "lead": None, "good": [], "risk": [], "up": None, "down": None, "watch": []}
        elif line[:2] in ("+ ", "- ", "? "):
            a, b = (x.strip() for x in rest.split(" | ", 1))
            cur[{"+": "good", "-": "risk", "?": "watch"}[mark]].append([a, b])
        elif line[:2] in ("^ ", "v "):
            cur["up" if mark == "^" else "down"] = rest
        elif cur["h"] is None:
            cur["h"] = line
        elif cur["lead"] is None:
            cur["lead"] = line
        else:
            raise ValueError(f"อ่านบรรทัดนี้ไม่ออก: {line[:60]}")
    for s, x in out.items():
        if not (x["day"] and x["h"] and x["lead"] and x["up"] and x["down"] and min(len(x["good"]), len(x["risk"]), len(x["watch"])) >= 2):
            raise ValueError(f"บทวิเคราะห์ของ {s} ไม่ครบ")
    return out

def load_text():
    W = {}
    for path in sorted(glob.glob(os.path.join(ROOT, "data", "analysis", "*.txt"))):
        with open(path, encoding="utf-8") as f:
            x = parse_text(f.read())
        if W.keys() & x.keys():
            raise ValueError(f"บทวิเคราะห์ซ้ำ: {' '.join(W.keys() & x.keys())}")
        W |= x
    return W

def build():
    L = read_json(os.path.join(PUB, "set100.json"))
    F = {c["symbol"]: read_json(os.path.join(PUB, "fin", c["symbol"] + ".json")) for c in L}
    r = read_json(os.path.join(PUB, "fair.json"))["rate"]["r"]
    W = load_text()
    Y = max(f["priceWeekly"][-1][0] for f in F.values() if f and f["priceWeekly"])[:4]
    M = {c["symbol"]: metrics(c, F[c["symbol"]], int(Y)) for c in L if F[c["symbol"]]}
    S = six(M)
    pos = lambda v: [x for x in v if x and x > 0]
    mid, midv = st.median(pos(m["pe"] for m in M.values())), st.median(pos(m["vol"] for m in M.values()))
    out = {}
    for c in L:
        s = c["symbol"]
        if s not in M:
            continue
        m = M[s]
        g = next(((t, [x for x in names.split() if x in M]) for t, names in PEERS if s in names.split()), None)
        peer = None
        if g and len(g[1]) >= 3:
            v = pos(M[x]["pe"] for x in g[1])
            peer = (g[0], st.median(v)) if len(v) >= 3 else None
        facts = [x for x in (f_profit(m), f_cash(m), f_debt(m), f_price(m, r, mid, peer), f_dividend(m), f_risk(m, midv)) if x]
        out[s] = {"symbol": s, "asOf": (F[s].get("technical") or {}).get("date"), "fin": m["fin"], "text": W.get(s), "six": [{"t": th, "d": note, "r": S[s][k][0], "n": S[s][k][1]} for k, th, note in SIX if S[s].get(k)], "facts": facts,
                  "peers": {"name": g[0], "rows": [{"s": x, "pe": M[x]["pe"], "pb": M[x]["pb"], "roe": M[x]["roe"], "dy": M[x]["dy"], "g": M[x]["ttmG"], "loss": (M[x]["ttm"] or 0) < 0, "y": M[x]["ret"].get(1)} for x in g[1]]} if g and len(g[1]) > 1 else None}
    return out, M

def main():
    out, _ = build()
    d = os.path.join(PUB, "story")
    os.makedirs(d, exist_ok=True)
    for s, x in out.items():
        write_json(os.path.join(d, s + ".json"), x)
    none = [s for s, x in out.items() if not x["text"]]
    print(f"เขียนบทวิเคราะห์ {len(out)} ตัว" + (f" ยังไม่มีข้อความที่เขียนเอง {len(none)} ตัว: {' '.join(none)}" if none else ""))

if __name__ == "__main__":
    main()
