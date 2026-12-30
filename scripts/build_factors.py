#!/usr/bin/env python3
"""ตรวจ data/factors.json กับ data/sensitivity.json แล้วรวมเป็น public/data/factors.json ให้หน้าเว็บอ่าน

ใช้:  python scripts/build_factors.py     รันทุกครั้งหลังแก้สองไฟล์นี้

ทุกคู่ต้องมี source.quote ซึ่งเป็นข้อความที่มีอยู่จริงใน public/data/research/<SYMBOL>.json
ถ้าไฟล์ผิดรูปแบบหรือหาข้อความอ้างอิงไม่เจอ สคริปต์จะบอกจุดที่ผิดและไม่เขียนทับไฟล์เดิม
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIELDS = {"revenue_drivers_th", "analysis_th", "recent_th", "business_th"}

def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)

def check(companies, factors, sens):
    """คืนรายการข้อผิดพลาด ว่างแปลว่าผ่าน"""
    err = []
    ids = [f["id"] for f in factors]
    if len(ids) != len(set(ids)):
        err.append("factors.json มี id ซ้ำ")
    for f in factors:
        for k in ("name_th", "name_en", "up_th", "down_th", "category", "keywords_th", "keywords_en"):
            if not f.get(k):
                err.append(f"ปัจจัย {f['id']}: ไม่มี {k}")
        if f.get("ticker") and not f.get("alert_pct"):
            err.append(f"ปัจจัย {f['id']}: มี ticker แต่ไม่มี alert_pct")
        for x in f.get("leads_to", []):
            if x["factor"] not in ids or x["direction"] not in ("up", "down"):
                err.append(f"ปัจจัย {f['id']}: leads_to ไม่ถูกต้อง {x}")
    syms = {c["symbol"] for c in companies}
    for s in sorted(set(sens) - syms):
        err.append(f"{s}: ไม่อยู่ใน data/set100.json")
    for s in sorted(syms):
        pairs = sens.get(s, [])
        if not 3 <= len(pairs) <= 6:
            err.append(f"{s}: ต้องมี 3 ถึง 6 ปัจจัย ตอนนี้มี {len(pairs)}")
        if len({p["factor"] for p in pairs}) != len(pairs):
            err.append(f"{s}: ปัจจัยซ้ำ")
        path = os.path.join(ROOT, "public", "data", "research", s + ".json")
        research = read(path) if os.path.exists(path) else {}
        for p in pairs:
            at = f"{s}/{p.get('factor')}"
            src = p.get("source") or {}
            if p.get("factor") not in ids:
                err.append(f"{at}: ไม่มีปัจจัยนี้ใน factors.json")
            if p.get("direction") not in ("positive", "negative") or p.get("strength") not in ("high", "medium", "low"):
                err.append(f"{at}: direction หรือ strength ไม่ถูกต้อง")
            if not isinstance(p.get("certain"), bool) or not p.get("reason_th"):
                err.append(f"{at}: ต้องมี certain (true/false) และ reason_th")
            if src.get("field") not in FIELDS or not src.get("quote") or src["quote"] not in (research.get(src["field"]) or ""):
                err.append(f"{at}: ไม่พบข้อความอ้างอิงในไฟล์ research")
    return err

def main():
    companies, factors, sens = read("data", "set100.json"), read("data", "factors.json"), read("data", "sensitivity.json")
    err = check(companies, factors, sens)
    if err:
        print("\n".join(err))
        sys.exit(f"พบ {len(err)} จุดที่ต้องแก้ ยังไม่ได้เขียนไฟล์")
    out = os.path.join(ROOT, "public", "data", "factors.json")
    with open(out + ".tmp", "w", encoding="utf-8") as f:
        json.dump({"factors": factors, "sensitivity": sens}, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(out + ".tmp", out)
    pairs = [p for v in sens.values() for p in v]
    print(f"{len(factors)} ปัจจัย  {len(pairs)} คู่  ไม่แน่ใจ {sum(not p['certain'] for p in pairs)} คู่")

if __name__ == "__main__":
    main()
