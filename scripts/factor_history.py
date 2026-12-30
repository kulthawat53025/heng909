#!/usr/bin/env python3
"""ดึงราคาย้อนหลังของปัจจัย แล้วทดสอบว่าราคาหุ้นที่จับคู่ไว้ขยับตามจริงหรือไม่

ใช้:  python scripts/factor_history.py          ดึงใหม่แล้วทดสอบ
      python scripts/factor_history.py --study  ทดสอบใหม่จากข้อมูลที่มีอยู่ ไม่ต่อเน็ต

ผลอยู่ใน public/data/factor_history.json
  series  ราคาของปัจจัย รายสัปดาห์ 5 ปีจาก Yahoo Finance หรือรายเดือน 10 ปีจาก FRED และ BIS
  study   ผลทดสอบรายคู่ (ปัจจัย หุ้น)

วิธีทดสอบ: ดูว่าการเปลี่ยนแปลงของปัจจัยอธิบายการเปลี่ยนแปลงของราคาหุ้นได้ไหม หลังหักส่วนที่ขยับตามตลาดรวม
ในช่วงเวลาเดียวกัน (regression กับ TDEX และปัจจัย ค่า t แบบทนความแปรปรวนไม่คงที่) t ตั้งแต่ 2 ถือว่าเห็นผลชัด
"""
import csv, io, json, math, os, subprocess, sys, time, datetime as dt
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data", "factor_history.json")
BIS = "https://raw.githubusercontent.com/datasets/central-bank-policy-rates/main/data/monthly.csv"
MIN_WEEKS, MIN_MONTHS, MIN_CHANGES = 100, 48, 8
SEEN_T = 2.0

def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)

def curl(url):
    """FRED ไม่ตอบ urllib ของ Python แต่ตอบ curl"""
    r = subprocess.run(["curl", "-sSfL", "--max-time", "30", "--retry", "2", "--retry-delay", "4", url], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f"curl {r.returncode}")
    return r.stdout

def points(s, digits=4):
    return [[str(pd.Timestamp(d).date()), round(float(v), digits)] for d, v in s.items() if v is not None and math.isfinite(float(v))]

def yahoo(code, period="5y"):
    import yfinance as yf
    h = yf.Ticker(code).history(period=period, interval="1wk", auto_adjust=False)["Close"].dropna()
    if len(h) < 50:
        raise RuntimeError("ราคาน้อยเกินไป")
    h.index = pd.DatetimeIndex([pd.Timestamp(d.date()) for d in h.index])
    return h

_bis = []
def series(c):
    if c["source"] == "yahoo":
        return points(yahoo(c["code"], c.get("period", "5y"))), "week"
    if c["source"] == "crack":      # เบนซิน 2 ส่วน ดีเซล 1 ส่วน ต่อน้ำมันดิบ 3 บาร์เรล (1 บาร์เรล = 42 แกลลอน)
        rb, ho, bz = (yahoo(x) for x in c["code"].split(","))
        d = pd.concat([rb, ho, bz], axis=1).dropna()
        return points((2 * d.iloc[:, 0] * 42 + d.iloc[:, 1] * 42 - 3 * d.iloc[:, 2]) / 3, 2), "week"
    lo = f"{dt.date.today().year - 10}-01"
    if c["source"] == "bis":
        if not _bis:
            _bis.extend(csv.DictReader(io.StringIO(curl(BIS))))
        return [[r["date"] + "-01", float(r["rate"])] for r in _bis if r["country_code"] == c["code"] and r["date"] >= lo and r["rate"]], "month"
    rows = [r for r in csv.reader(io.StringIO(curl("https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + c["code"]))) if len(r) == 2][1:]
    pts = [[d, round(float(v), 4)] for d, v in rows if v not in ("", ".") and d >= lo]
    gap = (pd.Timestamp(pts[-1][0]) - pd.Timestamp(pts[-2][0])).days
    return pts, "quarter" if gap > 45 else "month"

# ---------- ทดสอบกับราคาหุ้น
def ols(y, X):
    """คืนสัมประสิทธิ์และค่า t (HC1)"""
    X = np.column_stack([np.ones(len(X)), X])
    inv = np.linalg.inv(X.T @ X)
    b = inv @ X.T @ y
    e = y - X @ b
    v = inv @ (X.T * e**2) @ X @ inv * len(y) / (len(y) - X.shape[1])
    return b, b / np.sqrt(np.diag(v))

def price(pts):
    s = pd.Series({pd.Timestamp(p[0]): float(p[1]) for p in pts}).sort_index()
    s.index = s.index - pd.to_timedelta(s.index.weekday, unit="D")     # ให้เป็นวันจันทร์ของสัปดาห์
    return s[~s.index.duplicated(keep="last")]

def live(s):
    """ตัดช่วงพักซื้อขาย คือราคาไม่ขยับติดกันตั้งแต่ 4 สัปดาห์"""
    run = (s.diff() != 0).cumsum()
    return s.where(s.groupby(run).transform("size") < 5)

def study(factors, sens, data):
    market = price(data["stock_market"]["points"])
    stock = {}
    def load(sym):
        if sym not in stock:
            stock[sym] = live(price(read("public", "data", "fin", sym + ".json")["priceWeekly"]))
        return stock[sym]
    out = {}
    for f in factors:
        s, c = data.get(f["id"]), f.get("chart")
        if not s or c.get("study") is False or s["freq"] == "quarter":
            continue
        week = s["freq"] == "week"
        raw = pd.Series({pd.Timestamp(d): v for d, v in s["points"]})
        fac = price(s["points"]) if week else raw.set_axis(raw.index.to_period("M"))
        step = (lambda x: x.diff()) if c.get("change") == "diff" or (fac <= 0).any() else (lambda x: np.log(x).diff())
        for sym, pairs in sens.items():
            p = next((x for x in pairs if x["factor"] == f["id"]), None)
            if not p:
                continue
            px, mk = load(sym), market
            if not week:
                px, mk = (x.groupby(x.index.to_period("M")).mean() for x in (px, mk))
            d = pd.concat([np.log(px).diff(), np.log(mk).diff(), step(fac)], axis=1, keys=list("ymf"), sort=True).dropna()
            d = d[(d["y"].abs() < 0.5)]
            if len(d) < (MIN_WEEKS if week else MIN_MONTHS) or (d["f"] != 0).sum() < MIN_CHANGES:
                continue
            b, t = ols(d["y"].values, d[["m", "f"]].values)
            want = 1 if p["direction"] == "positive" else -1
            sd = float(d["f"].std())
            # ช่วงที่ปัจจัยขยับแรงที่สุด 10%: หุ้นชนะหรือแพ้ตลาดตรงทิศที่คาดกี่ครั้ง
            rest = d["y"] - b[0] - b[1] * d["m"]
            big = d["f"].abs().sort_values(ascending=False).index[: max(8, len(d) // 10)]
            big = [i for i in big if d["f"][i] != 0]
            hit = sum(np.sign(rest[i]) == np.sign(d["f"][i]) * want for i in big)
            out.setdefault(f["id"], {})[sym] = {
                "verdict": "follows" if t[2] * want >= SEEN_T else "against" if t[2] * want <= -SEEN_T else "unclear",
                "t": round(float(t[2] * want), 2), "n": len(d), "hit": int(hit), "big": len(big),
                "move": round(float(b[2]) * sd * 100, 2), "sd": round(sd if c.get("change") == "diff" else sd * 100, 2)}
    return out

def main(argv):
    factors, sens = read("data", "factors.json"), read("data", "sensitivity.json")
    try:
        old = read("public", "data", "factor_history.json")
    except FileNotFoundError:
        old = {"series": {}}
    data = dict(old["series"])
    if "--study" not in argv:
        for f in factors:
            c = f.get("chart")
            if not c:
                data.pop(f["id"], None)
                continue
            try:
                pts, freq = series(c)
                data[f["id"]] = {"freq": freq, "source": c["source"], "code": c["code"], "points": pts}
                print(f"{f['id']:16} {freq:8} {len(pts):4} ถึง {pts[-1]}")
            except Exception as e:
                print(f"{f['id']:16} ดึงไม่ได้ ใช้ของเดิม: {type(e).__name__} {str(e)[:60]}")
            time.sleep(0.5)
    res = study(factors, sens, data) if "stock_market" in data else old.get("study", {})
    flat = [v["verdict"] for x in res.values() for v in x.values()]
    print({k: flat.count(k) for k in ("follows", "unclear", "against")})
    with open(OUT + ".tmp", "w", encoding="utf-8") as fh:
        json.dump({"updatedAt": f"{dt.datetime.now(dt.timezone.utc):%Y-%m-%dT%H:%MZ}", "series": data, "study": res}, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(OUT + ".tmp", OUT)

if __name__ == "__main__":
    main(sys.argv[1:])
