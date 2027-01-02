"""รันด้วย python tests/test_buy_mail.py"""
import datetime as dt, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import buy_mail as B
D = dt.date.fromisoformat
mix = [{"symbol": "SPY", "weight": .5}, {"symbol": "TLT", "weight": .16}, {"symbol": "TMF", "weight": .105}, {"symbol": "GLD", "weight": .067}, {"symbol": "UGL", "weight": .066}, {"symbol": "QQQ", "weight": .052}, {"symbol": "QLD", "weight": .05}]
new, old = {"preview": {"date": "2026-12-31", "mix": mix}}, {"preview": {"date": "2026-12-30", "mix": mix}}
assert B.same_rule()
for a, b in {"2027-01-20": "2027-01-04", "2027-02-10": "2027-02-01", "2027-05-10": "2027-05-03", "2028-01-09": "2028-01-03", "2027-08-09": "2027-08-02", "2026-09-09": "2026-09-01", "2025-09-09": "2025-09-02"}.items():
    assert str(B.first_day(D(a))) == b, (a, B.first_day(D(a)))
assert str(B.last_day(D("2027-01-04"))) == "2026-12-31" and str(B.last_day(D("2027-06-01"))) == "2027-05-28"
# วันหยุดตลาดสหรัฐทั้งปี 2027 และ 2026 ตามประกาศของ NYSE
for y, want in {2027: "01-01 01-18 02-15 03-26 05-31 06-18 07-05 09-06 11-25 12-24", 2026: "01-01 01-19 02-16 04-03 05-25 06-19 07-03 09-07 11-26 12-25"}.items():
    days = [dt.date(y, 1, 1) + dt.timedelta(i) for i in range(365)]
    assert " ".join(f"{d:%m-%d}" for d in days if d.weekday() < 5 and B.shut(d)) == want, y
assert str(B.next_day(D("2027-01-05"))) == "2027-02-01" and str(B.next_day(D("2027-01-31"))) == "2027-02-01" and str(B.next_day(D("2027-12-31"))) == "2028-01-03"
k, st, head, rows, paras = B.plan(D("2027-01-04"), new, {})
assert k == "2027-01-04" and st == "sent" and "30,000" in head and "21:30" in paras[0] and "22:30" in paras[0] and "VOO เป็นรายการแรก" in paras[1] and rows[0][0] == "VOO"
assert [r[:2] for r in rows][:2] == [("VOO", "11,900 บาท"), ("SCHD", "5,100 บาท")] and ("GEV", "2,000 บาท") in [r[:2] for r in rows] and not {"TLT", "TMF", "UGL"} & {r[0] for r in rows}
# ข้อมูลจริงสิ้นปี 2026 ต้องได้ยอดเดียวกับหน้าเว็บ
real = [("SPY", .5), ("TLT", .157615), ("TMF", .101947), ("GLD", .068712), ("UGL", .066665), ("QQQ", .053325), ("QLD", .051736)]
assert B.orders([{"symbol": s, "weight": v} for s, v in real], "2027-01-04")[1] == {"SPY": 11900, "SCHD": 5100, "GLD": 1500, "QQQ": 1800, "QLD": 1700, "GEV": 2000, "BE": 1000, "VIST": 1000, "MRK": 1000, "AZN": 500, "RVMD": 500, "RTX": 1000, "MP": 700, "USAR": 300}
assert B.plan(D("2027-01-04"), new, {k: "sent"}) is None and B.plan(D("2027-01-20"), new, {}) is None and B.plan(D("2027-01-02"), new, {}) is None
k, st, head, rows, paras = B.plan(D("2027-01-04"), old, {})
assert st == "warned" and "อย่าเพิ่ง" in head and not rows
# วันถัดมา ตัวเลขล่าสุดเลยไปแล้ว ต้องใช้สัดส่วนที่ล็อกไว้ตอนเริ่มเดือน และยังนับเป็นของวันซื้อเดิม
later = {"preview": {"date": "2027-01-04", "mix": mix}, "rounds": [{"signal": "2026-12-31", "mix": {"picks": mix}}]}
assert B.plan(D("2027-01-05"), later, {k: "warned"})[:2] == ("2027-01-04", "sent")
assert B.plan(D("2027-01-05"), {**later, "rounds": []}, {k: "warned"})[1] == "warned"
assert "20:30" in B.plan(D("2027-06-01"), {"preview": {"date": "2027-05-28", "mix": mix}}, {})[4][0]
w, o = B.orders(mix, "2028-01-03"); assert "GEV" not in o and "SCHD" not in o and "MRK" not in o and o["SPY"] == 23700 and o["GLD"] == 1500 and "UGL" not in o and "TLT" not in o and sum(o.values()) == 30000
w, o = B.orders(mix, "2027-01-04"); assert sum(o.values()) == 30000 and "TMF" not in o and "TLT" not in o and all(v % 100 == 0 for v in o.values())
print("ok")
