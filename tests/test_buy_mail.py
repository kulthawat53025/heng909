"""รันด้วย python tests/test_buy_mail.py"""
import datetime as dt, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import buy_mail as B
us = json.load(open(B.DATA, encoding="utf-8")); at = lambda s: dt.datetime.fromisoformat(s).replace(tzinfo=B.TH)
mix = [{"symbol": "SPY", "weight": .5}, {"symbol": "TLT", "weight": .16}, {"symbol": "TMF", "weight": .105}, {"symbol": "GLD", "weight": .067}, {"symbol": "UGL", "weight": .066}, {"symbol": "QQQ", "weight": .052}, {"symbol": "QLD", "weight": .05}]
new = {"preview": {"date": "2026-12-31", "mix": mix}}; old = {"preview": {"date": "2026-12-30", "mix": mix}}
assert B.same_rule()
for a, b in {"2027-01-20": "2027-01-04", "2027-02-10": "2027-02-01", "2027-05-10": "2027-05-03", "2028-01-09": "2028-01-03", "2027-08-09": "2027-08-02", "2026-09-09": "2026-09-01", "2025-09-09": "2025-09-02"}.items():
    assert str(B.first_day(dt.date.fromisoformat(a))) == b, (a, B.first_day(dt.date.fromisoformat(a)))
assert str(B.last_day(dt.date(2027, 1, 4))) == "2026-12-31" and str(B.last_day(dt.date(2027, 6, 1))) == "2027-05-28" and B.shut(dt.date(2027, 3, 26)) and B.shut(dt.date(2029, 3, 30))
assert B.compose(at("2027-01-04T16:59"), new, {}) is None and B.compose(at("2027-01-05T18:00"), new, {}) is None
k, st, m = B.compose(at("2027-01-04T17:17"), new, {}); assert st == "sent" and "30,000" in m[0] and "VOO  11,600 บาท" in m[1] and "SCHD  5,000" in m[1] and "GEV  2,000" in m[1] and "MRK  1,000" in m[1] and "AZN  500" in m[1] and "RVMD  500" in m[1] and "RTX  1,000" in m[1] and "MP  700" in m[1] and "USAR  300" in m[1] and "21:30" in m[1]
assert B.compose(at("2027-01-04T18:17"), new, {k: "sent"}) is None
assert B.compose(at("2027-01-04T18:17"), old, {}) is None                                   # ข้อมูลเก่า ยังไม่ส่งยอด
k, st, m = B.compose(at("2027-01-04T21:17"), old, {}); assert st == "warned" and "อย่าเพิ่ง" in m[0] and "11,600" not in m[1]
assert B.compose(at("2027-01-04T22:17"), old, {k: "warned"}) is None and B.compose(at("2027-01-04T22:17"), new, {k: "warned"})[1] == "sent"
assert "20:30" in B.compose(at("2027-06-01T18:00"), {"preview": {"date": "2027-05-28", "mix": mix}}, {})[2][1]
w, o = B.orders(mix, "2028-01-03"); assert "GEV" not in o and "SCHD" not in o and "MRK" not in o and o["SPY"] == 21600 and o["GLD"] == 2000 and "TLT" not in o and sum(o.values()) == 30000
w, o = B.orders(mix, "2027-01-04"); assert sum(o.values()) == 30000 and "TMF" not in o and "TLT" not in o and all(v % 100 == 0 for v in o.values())
print("ok")
