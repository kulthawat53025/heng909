#!/usr/bin/env python3
"""ทดสอบว่าวันที่มีข่าวปัจจัย หุ้นที่จับคู่ไว้ขยับตามที่คาดจริงไหม เขียน public/data/news_study.json
รันเองเป็นครั้งคราว ไม่ได้อยู่ในงานอัตโนมัติ เพราะต้องดึงพาดหัวย้อนหลังกว่าพันครั้ง (ราว 20 นาที)

ใช้:  python scripts/news_study.py [ไฟล์เก็บพาดหัว.pkl] [ไฟล์เก็บราคา.pkl]
      ถ้าใส่ชื่อไฟล์ที่มีอยู่แล้วจะใช้ข้อมูลในไฟล์แทนการดึงใหม่

วิธี: เก็บพาดหัวไทยย้อนหลัง 1 ปีจาก Google News ของแต่ละปัจจัย ให้กฎเดียวกับ watch_news.py บอกทิศทาง
ข่าวหลัง 16:30 นับเป็นวันทำการถัดไป วันข่าวคือวันที่มีอย่างน้อย 3 พาดหัวไปทางเดียวกันและมากกว่าอีกทางสองเท่า
วัดผลด้วยผลตอบแทนของหุ้นที่คาดว่าได้ ลบหุ้นที่คาดว่าเสีย หลังหักส่วนที่ขยับตามตลาด (TDEX)
"""
import concurrent.futures, datetime as dt, json, os, pickle, sys, time, urllib.parse, urllib.request
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watch_news as w

OUT = os.path.join(w.ROOT, "public", "data", "news_study.json")
MIN_NEWS, MIN_DAYS = 3, 8
SPANS = {"before": (-5, -1), "day": (0, 0), "after": (1, 5)}      # วันทำการเทียบวันข่าว

def collect(factors, today):
    def one(job):
        f, a, b = job
        q = " OR ".join(f'"{k}"' if " " not in k else f"({k})" for k in f["keywords_th"]) + f" after:{a} before:{b}"
        url = f"https://news.google.com/rss/search?q={urllib.parse.quote(q)}&hl=th&gl=TH&ceid=TH:th"
        for wait in (5, 20, 0):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; rss-reader)"}), timeout=20) as r:
                    got = w.parse(r.read(), None, "th")
                time.sleep(0.5)
                return f["id"], got
            except Exception:
                time.sleep(wait)
        return f["id"], []
    spans = [(today - dt.timedelta(days=15 * (i + 1)), today - dt.timedelta(days=15 * i)) for i in range(24)]
    out = {}
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for fid, got in pool.map(one, [(f, a, b) for a, b in spans for f in factors]):
            out.setdefault(fid, []).extend(got)
    return out

def prices(symbols, period="2y"):
    import yfinance as yf
    from dividend_basket import dedupe
    px = yf.download([s + ".BK" for s in symbols] + ["TDEX.BK"], period=period, auto_adjust=True, progress=False)["Close"].rename(columns=lambda c: c.replace(".BK", ""))
    h = yf.Ticker("TDEX.BK").history(period=period, auto_adjust=False)      # Yahoo บันทึกปันผลของ TDEX ซ้ำบางปี ราคาที่ปรับแล้วจึงเพี้ยนในวันนั้น
    h.index = h.index.tz_localize(None)
    px["TDEX"] = ((h["Close"] + dedupe(h["Dividends"])) / h["Close"].shift()).fillna(1).cumprod().reindex(px.index)
    return px

def count_days(f, items, days):
    """จำนวนพาดหัวต่อวันทำการแยกทิศทาง คืน ({ลำดับวัน: {up, down}}, จำนวนพาดหัวไม่ซ้ำ)"""
    seen, count = set(), {}
    for it in items:
        k = w.key(it)
        if k in seen:
            continue
        seen.add(k)
        d = next((x["dir"] for x in w.match(it["title"], [f])), None)
        if not d:
            continue
        t = it["time"].astimezone(w.BKK)
        day = pd.Timestamp(t.date()) + pd.Timedelta(days=int((t.hour, t.minute) >= (16, 30)))
        i = days.searchsorted(day)
        if i < len(days) and (days[i] - day).days <= 5:
            count.setdefault(int(i), {"up": 0, "down": 0})[d] += 1
    return count, len(seen)

def news_days(count, way, least=MIN_NEWS):
    other = "down" if way == "up" else "up"
    return sorted(i for i, c in count.items() if c[way] >= least and c[way] >= 2 * c[other] and i >= 5)

def tstat(x):
    return float(x.mean() / (x.std(ddof=1) / np.sqrt(len(x)))) if len(x) > 2 and x.std(ddof=1) > 0 else 0.0

def main(argv):
    factors, sens = (w.read(os.path.join(w.ROOT, "data", n + ".json")) for n in ("factors", "sensitivity"))
    for f in factors:
        f["_rx"] = w.compile_words(f)
    def cached(i, make):
        if len(argv) > i and os.path.exists(argv[i]):
            with open(argv[i], "rb") as fh:
                return pickle.load(fh)
        got = make()
        if len(argv) > i:
            with open(argv[i], "wb") as fh:
                pickle.dump(got, fh)
        return got
    heads = cached(0, lambda: collect(factors, dt.date.today()))
    px = cached(1, lambda: prices(sorted(sens)))
    for c in w.read(os.path.join(w.ROOT, "data", "set100.json")):
        if c.get("since") and c["symbol"] in px:       # ราคาก่อนจดทะเบียนใหม่เป็นของหุ้นอีกตัว
            px.loc[:c["since"], c["symbol"]] = np.nan
    ret = np.log(px).diff().where(px.diff().ne(0) | (px.rolling(3).std() > 0))     # ช่วงหยุดซื้อขายราคานิ่ง ไม่นับ
    mkt = ret.pop("TDEX")
    ret, mkt = ret[mkt.notna()].iloc[-500:], mkt.dropna().iloc[-500:]
    beta = ret.apply(lambda s: s.cov(mkt) / mkt[s.notna()].var())
    ab = ret.sub(np.outer(mkt, beta))
    days = ab.index

    w.STUDY = {}                       # วัดการจับคู่ตั้งต้น ไม่ใช้ผลทดสอบราคามาคัดคู่ก่อน ไม่งั้นผลจะดูดีเกินจริง
    total, rows, pool = 0, [], []
    for f in factors:
        count, uniq = count_days(f, heads.get(f["id"], []), days)
        total += uniq
        for way in ("up", "down"):
            hit = news_days(count, way)
            good, bad = w.impact(f["id"], way, factors, sens, "medium")
            good, bad = ([s for s in a if s in ab] for a in (good, bad))
            if len(hit) < MIN_DAYS or not good + bad:
                continue
            side = lambda a: ab[a].mean(axis=1) if a else None
            g, b = side(good), side(bad)
            spread = g.sub(b) if g is not None and b is not None else g if g is not None else -b
            row = {"factor": f["id"], "dir": way, "days": len(hit), "gain": good, "lose": bad}
            for name, (lo, hi) in SPANS.items():
                v = np.array([spread.iloc[i + lo:i + hi + 1].sum() for i in hit if i + hi < len(days)]) * 100
                row[name] = {"avg": round(float(v.mean()), 2), "hit": int((v > 0).sum()), "n": len(v), "t": round(tstat(v), 1)}
            pool += [(i, float(spread.iloc[i]) * 100, spread.iloc[i - 5:i].sum() * 100, spread.iloc[i + 1:i + 6].sum() * 100 if i + 5 < len(days) else np.nan) for i in hit]
            rows.append(row)
    p = pd.DataFrame(pool, columns=["i", "day", "before", "after"])
    by = p.groupby("i").mean()         # หลายปัจจัยในวันเดียวกันไม่ได้เป็นอิสระต่อกัน จึงเฉลี่ยรายวันก่อนคิดสถิติ
    allv = {k: {"avg": round(float(p[k].mean()), 2), "hit": int((p[k] > 0).sum()), "n": int(p[k].notna().sum()), "t": round(tstat(by[k].dropna()), 1)} for k in SPANS}
    span = [x["time"].astimezone(w.BKK).date() for v in heads.values() for x in v]
    w.write_json(OUT, {"from": str(min(span)), "to": str(max(span)), "headlines": total, "events": len(p), "all": allv, "rows": sorted(rows, key=lambda r: -r["day"]["t"])})
    print(total, "พาดหัว", len(p), "วันข่าว", allv)
    for r in sorted(rows, key=lambda r: -r["day"]["t"]):
        print(f"{r['factor']:15}{r['dir']:5}{r['days']:4}  " + "  ".join(f"{k} {r[k]['avg']:+.2f}% {r[k]['hit']}/{r[k]['n']} t{r[k]['t']:+.1f}" for k in SPANS))

if __name__ == "__main__":
    main(sys.argv[1:])
