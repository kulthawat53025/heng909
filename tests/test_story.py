"""รันด้วย python tests/test_story.py ตรวจการอ่านบทวิเคราะห์ที่เขียนเองและตัวเลขที่ออกมา"""
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import story

GOOD = "# 2027-01-01\n@ABC\nหัว\nเกริ่น\n+ ก | ข\n+ ก | ข\n- ก | ข\n- ก | ข\n^ ดี\nv แย่\n? ก | ข\n? ก | ข\n"
x = story.parse_text(GOOD)["ABC"]
assert x["h"] == "หัว" and x["lead"] == "เกริ่น" and x["good"][0] == ["ก", "ข"] and x["up"] == "ดี" and x["down"] == "แย่" and len(x["watch"]) == 2
for bad in (GOOD.replace("^ ดี\n", ""), GOOD + GOOD, GOOD + "เกิน\n", GOOD.replace("# 2027-01-01\n", "")):
    try:
        story.parse_text(bad)
    except ValueError:
        continue
    raise AssertionError("ต้องไม่ยอมรับข้อความที่ผิดรูปแบบ")
out, M = story.build()
assert not [s for s, v in story.load_text().items() if re.search("[–—•]", str(v))]
for s, v in out.items():
    ids = [f["id"] for f in v["facts"]]
    assert {"price", "dividend", "risk"} <= set(ids), (s, ids)
    assert all(1 <= k["r"] <= k["n"] for k in v["six"]), s
    assert not re.search(r"nan|None|inf\b|0%ปี", str([f["p"] + [f["h"], f["k"]] for f in v["facts"]])), s
print("ok", len(out))
