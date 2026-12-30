#!/usr/bin/env python3
"""ทดสอบย้อนหลังการซื้อหุ้นปันผลเดือนละ 10,000 บาท เลือกตัวใหม่ได้ทุกเดือน เขียน public/data/dividend_test.json รันด้วยมือ

ใช้:  python scripts/dividend_test.py --news    ดึงพาดหัวข่าวเก่าที่ยังไม่มีมาเก็บใน data/archive/headlines.json แล้วคำนวณ
      python scripts/dividend_test.py           คำนวณจากข่าวที่เก็บไว้แล้ว

ทุกครั้งที่ซื้อใช้เฉพาะงบ ราคา ปันผล ดอกเบี้ย ค่าเงิน รายชื่อ SET50 และ SET100 ราคาปัจจัย และข่าว ที่มีแล้วก่อนตลาดเปิดเช้าวันนั้น (ดู then.py)
ข้อมูลเดียวที่มาจากวันนี้คือความเห็นว่าปัจจัยไหนดีหรือร้ายกับหุ้นตัวไหน (data/sensitivity.json) และรายการคำด้านล่าง
"""
import concurrent.futures, datetime as dt, json, multiprocessing, os, re, sys, time, urllib.parse, urllib.request
import numpy as np
import pandas as pd
import fair_value as fv, then, watch_news as w
from more_tests import COST, prices
from weekly_picks import ROOT, fetch_tdex, load, read, save

OUT, NEWS = os.path.join(ROOT, "public", "data", "dividend_test.json"), os.path.join(ROOT, "data", "archive", "headlines.json")
TAX, MONTHLY = 0.10, 10000
START, DEEP = pd.Timestamp("2023-05-01"), 5           # งบปีแรกที่มีคือปี 2565 ซึ่งรู้ครบราวสิ้นเดือนเมษายน 2566
WEIGHT, STEP = {"high": 3, "medium": 2, "low": 1}, {"policy_rate": 0.25, "fed_rate": 0.25, "household_debt": 0.5}
GOOD = r"กำไร[^ ]{0,12}(?:โต|พุ่ง|เพิ่ม|ทะยาน|กระโดด|นิวไฮ|ฟื้น|ดีกว่าคาด|สูงสุด)|โตต่อ|โตแกร่ง|โตเด่น|แนะ(?:นำ)?[ \"“']{0,2}(?:ซื้อ|สะสม)|เพิ่มเป้า|ปรับเป้า[^ ]{0,8}ขึ้น|อัพเป้า|อัปเป้า|อัพไซด์|อัปไซด์|นิวไฮ|ทำสถิติ|รับอานิสงส์|รับผลดี|ได้ประโยชน์|คว้างาน|เซ็นสัญญา|ปันผล(?:สูง|เด่น|พิเศษ|เพิ่ม)|ประกาศจ่ายปันผล|จ่ายปันผล|ซื้อหุ้นคืน|ฟื้นตัว|หุ้นเด่น|Top ?[Pp]ick|ราคา(?:หุ้น)?พุ่ง|บวกแรง|แกร่ง|(?<!จุด)เด่น"
BAD = r"ขาดทุน|กำไร[^ ]{0,12}(?:ลด|หด|วูบ|ทรุด|ร่วง|ดิ่ง|ต่ำกว่าคาด|อ่อน|แผ่ว)|หั่นเป้า|ลดเป้า|หั่นกำไร|ลดประมาณการ|แนะ(?:นำ)?[ \"“']{0,2}(?:ขาย|ลด|เลี่ยง)|ดาวน์เกรด|ร่วง|ดิ่ง|ทรุด|รูด|กดดัน|เสี่ยง|กังวล|ฟ้อง|ถูกปรับ|กล่าวโทษ|สอบสวน|หนี้เสีย|ผิดนัด|ไฟไหม้|ระเบิด|รั่ว|หยุดผลิต|เทขาย|งดจ่ายปันผล|งดปันผล|เพิ่มทุน|ชะลอ|หลุด|ปรับตัวลง|อ่อนตัว"
MARKET = r"หุ้น|กำไร|ปันผล|รายได้|ผลประกอบการ|ยอดขาย|ยอดโอน|โบรก|CONSENSUS|(?<![A-Za-z])[A-Z]{3,}(?![A-Za-z])"      # ข่าวที่ไม่บอกทิศทางแสดงเฉพาะที่เกี่ยวกับหุ้นหรือธุรกิจ

# ---------- เหตุผลสนับสนุน ----------

def factor_push(s, d, sens, names):
    """แต่ละปัจจัยของหุ้นเปลี่ยนไปเท่าไรในสามเดือนก่อนหน้า นับเมื่อขยับถึง 3% หรือ 0.25 จุดสำหรับดอกเบี้ย"""
    out = []
    for r in sens.get(s, []):
        k = r["factor"]
        p = then.factor(k, d) if k in then._points else []
        old = [v for t, v in p if p and t <= p[-1][0] - pd.Timedelta(days=88)]
        if not old:
            continue
        ch = p[-1][1] - old[-1] if k in STEP else p[-1][1] / old[-1] - 1
        move = 0 if abs(ch) < STEP.get(k, 0.03) - 1e-9 else 1 if ch > 0 else -1
        out.append({"id": k, "name": names[k], "ch": ch, "points": k in STEP, "asOf": str(p[-1][0].date()), "push": move * (1 if r["direction"] == "positive" else -1), "w": WEIGHT[r["strength"]], "why": r["reason_th"]})
    return out

def tone(title):
    return bool(re.search(GOOD, title)) - bool(re.search(BAD, title))

def support(s, d, sens, names, news):
    """รวมปัจจัยกับข่าว ฝั่งละไม่เกินหนึ่งแต้ม เกินศูนย์คือมีเหตุผลสนับสนุน"""
    F, N = factor_push(s, d, sens, names), news.get(s, {}).get(str(d.date()))
    good, bad = [n for n in N or [] if tone(n[1]) > 0], [n for n in N or [] if tone(n[1]) < 0]
    f = sum(x["push"] * x["w"] for x in F) / sum(x["w"] for x in F) if F else 0.0
    n = (len(good) - len(bad)) / (len(good) + len(bad)) if good or bad else 0.0
    return {"net": f + n, "factor": f, "news": n, "count": None if N is None else len(N), "good": len(good), "bad": len(bad), "factors": sorted([x for x in F if x["push"]], key=lambda x: (-abs(x["push"] * x["w"]), -abs(x["ch"])))[:3],
            "heads": [{"t": h[1], "src": h[2], "url": h[3], "date": h[0], "tone": tone(h[1])} for h in (good[:2] + bad[:1] if n >= 0 else bad[:2] + good[:1]) or [h for h in N or [] if re.search(MARKET, h[1])][:1]]}

def fetch_news(jobs, cfg):
    """พาดหัวจาก Google News ของหุ้น s ในสามสิบวันก่อนวัน d เก็บเฉพาะที่ออกก่อนเวลาซื้อและมีชื่อหุ้นในพาดหัว"""
    box = read("data", "archive", "headlines.json") if os.path.exists(NEWS) else {}
    jobs = [(s, d) for s, d in jobs if str(d.date()) not in box.get(s, {})]
    def one(job):
        s, d = job
        th = [a for a in cfg["aliases"].get(s, []) if not a.isascii()]
        q = " OR ".join(f'"{k}"' for k in ["หุ้น " + s, *([] if s in cfg["need_hun_prefix"] else [s]), *th]) + f" after:{(d - pd.Timedelta(days=31)).date()} before:{(d + pd.Timedelta(days=1)).date()}"
        url = f"https://news.google.com/rss/search?q={urllib.parse.quote(q)}&hl=th&gl=TH&ceid=TH:th"
        for wait in (5, 20, 60, 0):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; rss-reader)"}), timeout=20) as r:
                    got = w.parse(r.read(), None, "th")
                time.sleep(0.5)
                break
            except Exception:
                time.sleep(wait)
        else:
            return s, d, None
        end = d.tz_localize("Asia/Bangkok") + pd.Timedelta(hours=9, minutes=30)      # ก่อนตลาดเปิดเช้าวันที่ซื้อ
        one_name = {"aliases": {s: cfg["aliases"].get(s, [])}, "need_hun_prefix": cfg["need_hun_prefix"]}
        keep = {w.key(i): i for i in sorted(got, key=lambda i: i["time"]) if end - pd.Timedelta(days=30) <= i["time"] < end and w.stocks_in(i["title"], "th", one_name)}
        return s, d, [[i["time"].astimezone(dt.timezone(dt.timedelta(hours=7))).strftime("%Y-%m-%d"), i["title"], i["source"], i["url"]] for i in sorted(keep.values(), key=lambda i: i["time"], reverse=True)[:20]]
    lost = 0
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for s, d, got in pool.map(one, jobs):
            if got is None:
                lost += 1
            else:
                box.setdefault(s, {})[str(d.date())] = got
    if jobs:
        save(box, NEWS)
    print("ดึงข่าว", len(jobs), "ชุด ไม่ได้", lost)

# ---------- การเลือกและการออม ----------

def ranking(data, day, worth, rate):
    """หุ้นปันผลที่ผ่านเกณฑ์ในวันนั้น เรียงตามคะแนน"""
    cut = {s: (data[s][0], z) for s in sorted(then.members(day)) if s in data and (z := then.asof(data[s][1], day))}
    return fv.dividend_scores(cut, fv.appraise(cut, day, rate(day), worth, {s: then.rate(z, day) for s, (_, z) in cut.items()}), then.members(day, "set50"), day)

def rank_job(job):
    day, kind = job
    global _data
    if "_data" not in globals():
        _data = then.load()
    return ranking(_data, day, *((fv.value, then.need) if kind == "ri" else (fv.graham, then.aaa if kind == "graham" else lambda d: 0.044)))

def luck_job(job):
    """ผลตอบแทนของการสุ่มหนึ่งตัวต่อเดือนจากรายชื่อที่ให้มา"""
    sv, pools, seed, n = job
    rng = np.random.default_rng(seed)
    return [sv.run(spread(sv, [[rng.choice(p)] if p else [] for p in pools], 1))["gain"] for _ in range(n)]

def xirr(flow):
    lo, hi, t0 = -0.95, 5.0, flow[0][0]
    for _ in range(80):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if sum(c / (1 + m) ** ((d - t0).days / 365) for d, c in flow) > 0 else (lo, m)
    return m

class Saver:
    """ซื้อที่ราคาเปิดของสัปดาห์แรกในเดือน ถือทุกหุ้นที่เคยซื้อ ปันผลหลังหักภาษีเอาไปซื้อตัวที่เลือกอยู่ในตอนนั้น เดือนที่ไม่มีตัวให้ซื้อเก็บเป็นเงินสด"""
    def __init__(self, data, tdex, start, end):
        O, P = prices(data, tdex, 2), prices(data, tdex, 1).ffill()
        self.weeks, self.end, self.col = [d for d in O.index if d >= start], end, {s: i for i, s in enumerate(O.columns)}
        self.O, self.P = O.loc[self.weeks].values, P.loc[self.weeks].values
        self.D = np.zeros_like(self.O)
        row = {d: i for i, d in enumerate(self.weeks)}
        for s, x in {**{s: x for s, (_, x) in data.items()}, "TDEX": tdex}.items():
            for v in x["dividends"]:
                d = pd.Timestamp(v["date"])
                if (i := row.get(d - pd.Timedelta(days=d.weekday()))) is not None:
                    self.D[i, self.col[s]] += v["amount"]
        ym = [(d.year, d.month) for d in self.weeks]
        self.first = [i for i, m in enumerate(ym) if i == 0 or m != ym[i - 1]]
        self.size = [ym.count(m) for m in ym]

    def run(self, plan, weekly=False, book=False):
        """plan คือรายชื่อหุ้นของแต่ละสัปดาห์ weekly แบ่งเงินเดือนละก้อนเป็นรายสัปดาห์"""
        n, cash, paid, div, flow, rows, idle, worth, unit = np.zeros(len(self.col)), 0.0, 0.0, 0.0, [], [], 0, 0.0, [1.0]
        for i, names in enumerate(plan):
            add = MONTHLY / self.size[i] if weekly else MONTHLY if i in self.first else 0
            j = [k for s in names if self.O[i, k := self.col[s]] == self.O[i, k]]
            if add:
                flow.append((self.weeks[i], -add))
                cash, paid, idle = cash + add, paid + add, idle + (not j)
            if j and cash > 1:
                n[j] += cash / len(j) * (1 - COST) / self.O[i, j]
                cash = 0.0
            on = n > 0
            got = float(n[on] @ self.D[i, on]) * (1 - TAX)
            cash, div = cash + got, div + got
            before, worth = worth + add, cash + float(n[on] @ self.P[i, on])
            unit.append(unit[-1] * worth / before if before else unit[-1])
            if book:
                rows.append((paid, worth, div, cash))
        r = {"paid": paid, "value": worth, "gain": worth / paid - 1, "dividends": div, "idle": idle}
        if book:
            back = {v: k for k, v in self.col.items()}
            r |= {"irr": xirr(flow + [(self.end, worth)]), "held": dict(sorted(((back[k], float(n[k] * self.P[-1, k])) for k in np.flatnonzero(n)), key=lambda z: -z[1])), "cash": cash}
            ends = [*[k - 1 for k in self.first[1:]], len(self.weeks) - 1]
            u = np.array(unit)                        # มูลค่าต่อหน่วยรายสัปดาห์ ไม่นับเงินที่ใส่เพิ่ม
            r["drop"] = float((u / np.maximum.accumulate(u) - 1).min())
            r["months"] = [[round(v) for v in rows[e]] for e in ends]
        return r

def spread(sv, picks, every):
    """picks[m] คือรายชื่อของเดือนที่ m แปลงเป็นรายสัปดาห์ เลือกใหม่ทุก every เดือน"""
    out, m = [], -1
    for i in range(len(sv.weeks)):
        m += i in sv.first
        out.append(picks[m - m % every])
    return out

def five(l, sector):
    """ห้าตัวแรกตามคะแนน หมวดละหนึ่งตัว ปันผลปกติเกิน 3%"""
    out, seen = [], set()
    for z in l:
        if z["steadyYield"] > 0.03 and sector[z["symbol"]] not in seen and len(out) < 5:
            out.append(z["symbol"])
            seen.add(sector[z["symbol"]])
    return out

def compute(data, tdex, start, deep_news):
    global _data
    _data, fork = data, multiprocessing.get_context("fork")      # ให้ตัวช่วยคำนวณใช้ข้อมูลชุดเดียวกัน
    sens, facts, cfg = read("data", "sensitivity.json"), read("data", "factors.json"), read("data", "news_config.json")
    names = {f["id"]: f["name_th"] for f in facts}
    end = pd.Timestamp(max(x["technical"]["date"] for _, x in load().values() if x.get("technical")))
    sv = Saver(data, tdex, start, end)
    days = [sv.weeks[i] for i in sv.first]
    with concurrent.futures.ProcessPoolExecutor(mp_context=fork) as pool:
        W = list(pool.map(rank_job, [(d, "ri") for d in sv.weeks], chunksize=8))
        G, flat = ([[z["symbol"] for z in l] for l in pool.map(rank_job, [(d, kind) for d in days], chunksize=4)] for kind in ("graham", "flat"))      # flat คือให้ 4.4 / Y เท่ากับหนึ่ง
    R = [W[i] for i in sv.first]
    if deep_news:
        fetch_news([(z["symbol"], d) for d, l in zip(days, R) for z in l[:DEEP]], cfg)
    news = read("data", "archive", "headlines.json")
    top = [[z["symbol"] for z in l] for l in R]
    sup = [{s: support(s, d, sens, names, news) for s in l[:DEEP]} for d, l in zip(days, top)]
    chosen = [next((s for s in l[:DEEP] if u[s]["net"] > 0), None) for l, u in zip(top, sup)]
    keep = []
    for l in top:
        keep.append(keep[-1] if keep and keep[-1] in l[:fv.KEEP_TOP] else l[0] if l else None)
    one = lambda x: [[s] if s else [] for s in x]
    first = one([l[0] if l else None for l in top])
    g1 = one([l[0] if l else None for l in G])
    plans = {"support": spread(sv, one(chosen), 1), "month": spread(sv, first, 1), "quarter": spread(sv, first, 3), "half": spread(sv, first, 6), "year": spread(sv, first, 12), "keep": spread(sv, one(keep), 1),
             "top3": spread(sv, [l[:3] for l in top], 1), "graham": spread(sv, g1, 1), "grahamYear": spread(sv, g1, 12), "flat": spread(sv, one([l[0] if l else None for l in flat]), 1), "all": spread(sv, [sorted(s for s in then.members(d) if s in data) for d in days], 1), "tdex": [["TDEX"]] * len(sv.weeks)}
    plans |= {"fit": spread(sv, top, 1), "five": spread(sv, [five(l, {s: c["sector"] for s, (c, _) in data.items()}) for l in R], 1)}
    res = {k: sv.run(p, book=True) for k, p in plans.items()}
    res["week"] = sv.run(one([l[0]["symbol"] if l else None for l in W]), weekly=True, book=True)
    for k in ("support", "month", "quarter", "half", "year", "keep", "graham", "grahamYear"):
        res[k]["buy"] = [(plans[k][i] or [None])[0] for i in sv.first]
    res["week"]["buy"] = [list(dict.fromkeys(W[i][0]["symbol"] for i in range(a, b) if W[i])) for a, b in zip(sv.first, [*sv.first[1:], len(sv.weeks)])]
    anyone = [[s for s in sorted(then.members(d)) if s in data and sv.O[i, sv.col[s]] == sv.O[i, sv.col[s]]] for i, d in zip(sv.first, days)]
    with concurrent.futures.ProcessPoolExecutor(mp_context=fork) as pool:      # สุ่มจากทั้ง SET100 และสุ่มเฉพาะตัวที่ผ่านเกณฑ์หุ้นปันผลในเดือนนั้น อย่างละพันแบบ
        got = list(pool.map(luck_job, [(sv, p, k, 250) for p in (anyone, top) for k in range(4)]))
    luck, fit = np.concatenate(got[:4]), np.concatenate(got[4:])
    buys = []
    for m, (d, l, u, c) in enumerate(zip(days, R, sup, chosen)):
        z = next((z for z in l if z["symbol"] == c), None)
        b = {"date": str(d.date()), "symbol": c, "count": len(l), "rate": then.need(d), "skip": [{"symbol": s, **{k: u[s][k] for k in ("net", "factor", "news")}} for s in top[m][:DEEP] if s != c and (c is None or top[m].index(s) < top[m].index(c))]}
        if z:
            i = sv.first[m]
            k = sv.col[c]
            b |= {"rank": top[m].index(c) + 1, "score": z["score"], "price": float(sv.O[i, k]), "fair": z["fair"], "gap": z["gap"], "yield": z["yield"], "set50": z["set50"], "why": u[c],
                  "ret": float((sv.P[-1, k] + sv.D[i:, k].sum() * (1 - TAX)) / sv.O[i, k] - 1)}
        buys.append(b)
    out = {"from": str(days[0].date()), "to": str(end.date()), "months": [str(d.date())[:7] for d in days], "monthly": MONTHLY, "plans": res,
           "luck": {"mid": float(np.median(luck)), "beat": {k: float((luck < res[k]["gain"]).mean()) for k in res}, "fit": float(np.median(fit)), "fitBeat": {k: float((fit < res[k]["gain"]).mean()) for k in res}}, "buys": buys}
    for k, v in res.items():
        print(f"{k:11}", round(v["paid"]), round(v["value"]), f"{v['gain']:+.1%}", f"irr {v['irr']:.1%} ลง {v['drop']:.1%}", "ปันผล", round(v["dividends"]), "ว่าง", v["idle"], "ชนะสุ่ม", out["luck"]["beat"][k], out["luck"]["fitBeat"][k], len(v["held"]))
    print("สุ่ม", out["luck"]["mid"], out["luck"]["fit"], "\nคะแนนสูงสุด", " ".join(res["month"]["buy"]), "\nมีเหตุผล", " ".join(str(x) for x in chosen))
    out["pool"] = [len(l) for l in top]
    return fv.clean(out)

def main():
    save(compute(then.load(), fetch_tdex(), START, "--news" in sys.argv), OUT)

if __name__ == "__main__":
    main()
