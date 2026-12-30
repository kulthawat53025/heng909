#!/usr/bin/env python3
"""จับคู่ทุกปัจจัยกับหุ้นทั้ง 100 ตัว ไม่สนใจหมวด หาว่ามีอะไรที่หุ้นขยับตามจริง เขียน public/data/scan.json

ใช้:  python scripts/cross_scan.py                      ส่วนราคาปัจจัย ไม่ต่อเน็ต ไม่กี่วินาที
      python scripts/cross_scan.py พาดหัว.pkl [...]     เพิ่มส่วนผลหลังข่าว จากพาดหัวที่ news_study.py เก็บไว้

same   ปัจจัยกับหุ้นในงวดเดียวกัน (สัปดาห์หรือเดือน)
next   ปัจจัยขยับงวดนี้ หุ้นงวดหน้าเป็นอย่างไร ตัดงวดที่หุ้นวิ่งไปก่อนแล้วออก
news   ผลตอบแทน 5 และ 20 วันหลังวันข่าว ตัดครั้งที่หุ้นวิ่งเกินกำหนดใน 5 วันก่อนข่าวออก
ทดสอบหลายพันคู่ย่อมมีคู่ที่ดูดีโดยบังเอิญ จึงคุมสัดส่วนผลลวงที่ 5% (Benjamini Hochberg) และต้องเห็นผลทางเดียวกันทั้งครึ่งแรกและครึ่งหลัง
ผลหลังข่าวหาจากข่าวก่อนปีล่าสุด แล้วยืนยันกับข่าวปีล่าสุด และเทียบกับการสุ่มเลื่อนวันข่าว
"""
import datetime as dt, json, math, os, pickle, sys, warnings
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import factor_history as h

OUT = os.path.join(h.ROOT, "public", "data", "scan.json")
RAN = {True: 0.03, False: 0.06}         # หุ้นขยับเทียบตลาดเกินนี้ในงวดเดียวกับข่าว ถือว่าวิ่งไปแล้ว (รายสัปดาห์, รายเดือน)
FILTERS = (None, 0.05, 0.03)
EVENT_NEWS = 2                          # พาดหัวขั้นต่ำต่อวัน ต่ำกว่า news_study.py เพราะข่าวเก่าใน Google News มีน้อยกว่า ถ้าใช้ 3 จะเหลือไม่กี่ปัจจัย
warnings.filterwarnings("ignore", category=RuntimeWarning)

def excess(px, market):
    """ผลตอบแทนหุ้นส่วนที่ไม่ได้มาจากตลาดรวม"""
    m, out = np.log(market).diff(), {}
    for s in px:
        y = np.log(px[s]).diff()
        d = pd.concat([y.where(y.abs() < 0.5), m], axis=1).dropna()
        if len(d) >= 48:
            b = np.polyfit(d.iloc[:, 1], d.iloc[:, 0], 1)
            out[s] = d.iloc[:, 0] - np.polyval(b, d.iloc[:, 1])
    return pd.DataFrame(out)

def corr(d):
    r = np.corrcoef(d.values.T)[0, 1]
    return (r, r * math.sqrt((len(d) - 2) / (1 - r * r))) if r == r else (0.0, 0.0)

def price_scan():
    factors, sens = {f["id"]: f for f in h.read("data", "factors.json")}, h.read("data", "sensitivity.json")
    series = h.read("public", "data", "factor_history.json")["series"]
    known = {(p["factor"], s): p["direction"] for s, ps in sens.items() for p in ps}
    market = h.price(series["stock_market"]["points"])
    px = pd.DataFrame({s: h.live(h.price(h.read("public", "data", "fin", s + ".json")["priceWeekly"])) for s in sens})
    month = lambda x: x.groupby(x.index.to_period("M")).mean()
    Y = {True: excess(px, market), False: excess(month(px), month(market))}
    rows, used = [], set()
    for fid, s in series.items():
        c = factors[fid]["chart"]
        if fid == "stock_market" or s["freq"] == "quarter":
            continue
        week = s["freq"] == "week"
        raw = pd.Series({pd.Timestamp(d): v for d, v in s["points"]})
        f = h.price(s["points"]) if week else raw.set_axis(raw.index.to_period("M"))
        f = f.diff() if c.get("change") == "diff" or (f <= 0).any() else np.log(f).diff()
        for sym, y in Y[week].items():
            for lag in (0, 1):
                z = y.shift(-1).where(y.abs() <= RAN[week]) if lag else y
                d = pd.concat([z, f], axis=1).dropna()
                if len(d) < 48 or (d.iloc[:, 1] != 0).sum() < 8:
                    continue
                r, t = corr(d)
                k = len(d) // 2
                big = d.iloc[:, 1].abs().sort_values(ascending=False).index[: max(8, len(d) // 10)]
                hit = int((np.sign(d.iloc[:, 0][big]) == np.sign(d.iloc[:, 1][big]) * np.sign(r)).sum())
                used.add(fid)
                rows.append({"factor": fid, "symbol": sym, "lag": lag, "r": r, "t": t, "t1": corr(d.iloc[:k])[1], "t2": corr(d.iloc[k:])[1],
                             "p": math.erfc(abs(t) / math.sqrt(2)), "n": len(d), "hit": hit, "big": len(big), "freq": s["freq"], "paired": known.get((fid, sym))})
    out = {}
    for lag, name in ((0, "same"), (1, "next")):
        g = pd.DataFrame([r for r in rows if r["lag"] == lag]).sort_values("p").reset_index(drop=True)
        g["q"] = (g["p"] * len(g) / (g.index + 1))[::-1].cummin()[::-1]
        ok = g[(g["q"] < 0.05) & (np.sign(g["t1"]) == np.sign(g["t2"])) & (g[["t1", "t2"]].abs().min(axis=1) >= 1)]
        out[name] = {"tests": len(g), "loose": int((g["t"].abs() > 2).sum()), "chance": round(len(g) * 0.0455),
                     "found": [{"factor": r["factor"], "symbol": r["symbol"], "r": round(r["r"], 2), "hit": r["hit"], "big": r["big"], "n": r["n"], "freq": r["freq"],
                                "paired": r["paired"] if isinstance(r["paired"], str) else None, "agrees": (r["paired"] == "positive") == (r["r"] > 0) if isinstance(r["paired"], str) else None} for _, r in ok.iterrows()]}
    return out, len(used)

def news_scan(files):
    import news_study as ns, watch_news as w
    factors = w.read(os.path.join(w.ROOT, "data", "factors.json"))
    heads = {}
    for p in files:
        with open(p, "rb") as f:
            for k, v in pickle.load(f).items():
                heads.setdefault(k, []).extend(v)
    cache = os.environ.get("PRICES")
    px = pd.read_pickle(cache) if cache else ns.prices(sorted(w.read(os.path.join(w.ROOT, "data", "sensitivity.json"))), "5y")
    ret = np.log(px).diff().where(px.diff().ne(0) | (px.rolling(3).std() > 0))
    mk = ret.pop("TDEX")
    ret, mk = ret[mk.notna()], mk.dropna()
    ret = ret.where(ret.abs() < 0.35)
    ab = ret.sub(np.outer(mk, ret.apply(lambda s: s.cov(mk) / mk[s.notna()].var())))
    ab = ab - ab.mean()
    days, A = ab.index, ab.values
    N = len(days)
    zero = np.zeros((1, A.shape[1]))
    C, M = np.vstack([zero, np.nancumsum(A, 0)]), np.vstack([zero, np.cumsum(np.isnan(A), 0)])
    def window(lo, hi):
        o = np.full_like(A, np.nan)
        for i in range(max(0, -lo), N - max(0, hi)):
            o[i] = np.where(M[i + hi + 1] - M[i + lo] > 0, np.nan, C[i + hi + 1] - C[i + lo])
        return o
    pre, post = window(-5, -1), {5: window(1, 5), 20: window(1, 20)}
    events, total, span = {}, 0, []
    for f in factors:
        f["_rx"] = w.compile_words(f)
        count, uniq = ns.count_days(f, heads.get(f["id"], []), days)
        total += uniq
        for way in ("up", "down"):
            last, e = -99, []
            for i in ns.news_days(count, way, EVENT_NEWS):
                if i - last > 5:                 # นับเฉพาะวันแรกของข่าวแต่ละระลอก
                    e.append(i)
                last = i
            if len(e) >= 10:
                events[(f["id"], way)] = np.array(e)
    lo = min(e.min() for e in events.values())
    cut = days.searchsorted(days[-1] - pd.Timedelta(days=365))
    rng = np.random.default_rng(1)
    def stat(X):
        n = (~np.isnan(X)).sum(0)
        m = np.nanmean(X, 0)
        return np.where(n >= 8, m / (np.nanstd(X, 0, ddof=1) / np.sqrt(n)), np.nan), m, n
    grid = []
    for flt in FILTERS:
        for days_after, P in post.items():
            Q = P if flt is None else np.where(np.abs(pre) <= flt, P, np.nan)
            scan = lambda s=0: np.array([stat(Q[(e - lo + s) % (N - lo) + lo])[0] for e in events.values()])
            T = scan()
            fake = [int((np.abs(scan(int(s))) >= 3).sum()) for s in rng.integers(20, N - lo - 20, 200)]
            found = same = 0
            ok = []
            for (fid, way), e in events.items():
                a, b = e[e < cut], e[e >= cut]
                if len(a) < 8 or len(b) < 5:
                    continue
                t1, m1, n1 = stat(Q[a])
                X = Q[b]
                n2, m2 = (~np.isnan(X)).sum(0), np.nanmean(X, 0)
                t2 = m2 / (np.nanstd(X, 0, ddof=1) / np.sqrt(n2))
                for s in np.where((np.abs(t1) >= 2.5) & (n2 >= 5))[0]:
                    found += 1
                    same += int(np.sign(m2[s]) == np.sign(m1[s]))
                    if t2[s] * np.sign(t1[s]) >= 2:
                        ok.append({"factor": fid, "dir": way, "symbol": ab.columns[s], "before": round(m1[s] * 100, 1), "after": round(m2[s] * 100, 1), "n1": int(n1[s]), "n2": int(n2[s])})
            grid.append({"filter": flt, "days": days_after, "tests": int(np.isfinite(T).sum()), "strong": int((np.abs(T) >= 3).sum()), "random": round(float(np.mean(fake)), 1),
                         "random95": int(np.percentile(fake, 95)), "found": found, "same": same, "confirmed": ok})
            g = grid[-1]
            print({k: v for k, v in g.items() if k != "confirmed"}, "ยืนยัน", len(ok), ok[:6])
    dates = [x["time"].date() for v in heads.values() for x in v]
    return {"from": str(min(dates)), "to": str(max(dates)), "headlines": total, "factors": len({k[0] for k in events}), "sets": len(events), "events": int(sum(len(e) for e in events.values())), "split": str(days[cut].date()), "grid": grid}

def main(argv):
    try:
        old = h.read("public", "data", "scan.json")
    except FileNotFoundError:
        old = {}
    price, used = price_scan()
    out = {"updatedAt": f"{dt.datetime.now(dt.timezone.utc):%Y-%m-%dT%H:%MZ}", "factors": used, **price, "news": news_scan(argv) if argv else old.get("news")}
    print({k: (out[k]["tests"], out[k]["loose"], out[k]["chance"], len(out[k]["found"])) for k in ("same", "next")})
    with open(OUT + ".tmp", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    os.replace(OUT + ".tmp", OUT)

if __name__ == "__main__":
    main(sys.argv[1:])
