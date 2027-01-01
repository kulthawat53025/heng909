#!/usr/bin/env python3
"""ดึงราคา งบการเงิน และปันผลของหุ้น SET100 จาก Yahoo Finance แล้วเขียนเป็น JSON ให้หน้าเว็บอ่าน

ใช้:  python scripts/fetch_financials.py            ดึงทุกตัว
      python scripts/fetch_financials.py PTT KBANK  ดึงเฉพาะบางตัว
      python scripts/fetch_financials.py --rsi      ดึงเฉพาะราคา เพื่อคำนวณ RSI และกราฟแท่งเทียน (เร็วกว่า ใช้ร่วมกับชื่อหุ้นได้)

ไฟล์ที่ได้:
  public/data/fin/<SYMBOL>.json   ข้อมูลรายบริษัท (งบปี งบไตรมาส ปันผล ราคาย้อนหลัง อัตราส่วน)
  public/data/summary.json        ตารางสรุปทุกบริษัทสำหรับหน้าแรก

ถ้าดึงตัวไหนไม่สำเร็จ หรือ Yahoo ส่งบางส่วนมาว่าง จะเก็บข้อมูลเดิมของส่วนนั้นไว้ ไม่เขียนทับด้วยข้อมูลว่าง
"""
import json, math, os, sys, time, datetime as dt
import pandas as pd
import yfinance as yf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST = os.path.join(ROOT, "data", "set100.json")
OUT = os.path.join(ROOT, "public", "data")
FIN = os.path.join(OUT, "fin")
BKK = dt.timezone(dt.timedelta(hours=7))
RSI_N = 14                               # จำนวนวันของ RSI
RSI_BACK = 5                             # เทียบกับกี่วันทำการก่อน
GAP_DAYS = 20                            # ราคาขาดช่วงนานกว่านี้ (พักซื้อขาย ควบรวม) ให้เริ่มนับ RSI ใหม่
MARKET_DONE = dt.time(16, 45)            # หลังเวลานี้ถือว่าราคาปิดของวันนี้นิ่งแล้ว
MAX_FAILS = 5                            # งบดึงไม่ได้ติดกันเท่านี้ ถือว่าโดน Yahoo จำกัด ข้ามงบของตัวที่เหลือ

# บรรทัดที่เลือกมาแสดง: (ชื่อใน Yahoo, ชื่อไทย)
INCOME = [("Total Revenue", "รายได้รวม"), ("Operating Revenue", "รายได้จากการดำเนินงาน"),
          ("Cost Of Revenue", "ต้นทุนขาย"), ("Gross Profit", "กำไรขั้นต้น"),
          ("Selling General And Administration", "ค่าใช้จ่ายขายและบริหาร"),
          ("Operating Income", "กำไรจากการดำเนินงาน"), ("Net Interest Income", "รายได้ดอกเบี้ยสุทธิ"),
          ("Interest Income", "รายได้ดอกเบี้ย"), ("Interest Expense", "ดอกเบี้ยจ่าย"),
          ("EBITDA", "EBITDA"), ("EBIT", "EBIT"), ("Pretax Income", "กำไรก่อนภาษี"),
          ("Tax Provision", "ภาษีเงินได้"), ("Net Income Common Stockholders", "กำไรสุทธิส่วนของผู้ถือหุ้นใหญ่"),
          ("Net Income", "กำไรสุทธิ"), ("Normalized Income", "กำไรปกติ (ไม่รวมรายการพิเศษ)"),
          ("Total Unusual Items", "รายการพิเศษ"), ("Basic EPS", "กำไรต่อหุ้น (บาท)")]
BALANCE = [("Total Assets", "สินทรัพย์รวม"), ("Current Assets", "สินทรัพย์หมุนเวียน"),
           ("Cash And Cash Equivalents", "เงินสดและรายการเทียบเท่า"), ("Inventory", "สินค้าคงเหลือ"),
           ("Net PPE", "ที่ดิน อาคาร อุปกรณ์สุทธิ"), ("Goodwill And Other Intangible Assets", "ค่าความนิยมและสินทรัพย์ไม่มีตัวตน"),
           ("Total Liabilities Net Minority Interest", "หนี้สินรวม"), ("Current Liabilities", "หนี้สินหมุนเวียน"),
           ("Total Debt", "หนี้สินที่มีภาระดอกเบี้ย"), ("Net Debt", "หนี้สุทธิ"),
           ("Stockholders Equity", "ส่วนของผู้ถือหุ้นบริษัทใหญ่"), ("Minority Interest", "ส่วนได้เสียที่ไม่มีอำนาจควบคุม"),
           ("Total Equity Gross Minority Interest", "ส่วนของผู้ถือหุ้นรวม"), ("Ordinary Shares Number", "จำนวนหุ้น")]
CASH = [("Operating Cash Flow", "กระแสเงินสดจากการดำเนินงาน"), ("Capital Expenditure", "รายจ่ายลงทุน (CAPEX)"),
        ("Free Cash Flow", "กระแสเงินสดอิสระ"), ("Investing Cash Flow", "กระแสเงินสดจากการลงทุน"),
        ("Financing Cash Flow", "กระแสเงินสดจากการจัดหาเงิน"), ("Cash Dividends Paid", "เงินปันผลจ่าย"),
        ("Repurchase Of Capital Stock", "ซื้อหุ้นคืน"), ("Depreciation And Amortization", "ค่าเสื่อมราคาและค่าตัดจำหน่าย")]

def num(x):
    try:
        x = float(x)
        return None if math.isnan(x) or math.isinf(x) else x
    except (TypeError, ValueError):
        return None

def table(df, rows, n):
    """DataFrame ของ Yahoo (แถว = รายการ, คอลัมน์ = งวด) -> {periods:[...], rows:[{key,th,values}]}"""
    if df is None or df.empty:
        return {"periods": [], "rows": []}
    keys = [k for k, _ in rows if k in df.index]
    # ตัดงวดที่ไม่มีตัวเลขเลย (Yahoo มักใส่ปีเก่าที่ว่างไว้)
    cols = [c for c in sorted(df.columns, reverse=True) if any(num(df.at[k, c]) is not None for k in keys)][:n]
    out = {"periods": [str(pd.Timestamp(c).date()) for c in cols], "rows": []}
    for key, th in rows:
        if key in df.index:
            vals = [num(df.at[key, c]) for c in cols]
            if any(v is not None for v in vals):
                out["rows"].append({"key": key, "th": th, "values": vals})
    return out

def pick(t, key, i=0):
    for r in t["rows"]:
        if r["key"] == key and i < len(r["values"]):
            return r["values"][i]
    return None

def own_pe(cap, inc, yahoo):
    """P/E จากมูลค่าตลาดหารกำไรสี่ไตรมาสล่าสุด แม่นกว่าค่าของ Yahoo หลังควบรวมหรือเพิ่มทุน (GULF, GPSC)
    ใช้ค่าของ Yahoo เมื่อไตรมาสไม่ต่อเนื่องหรือขาดตัวเลข"""
    per = inc["periods"][:4]
    if not cap or len(per) < 4 or not 260 <= (pd.Timestamp(per[0]) - pd.Timestamp(per[3])).days <= 290:
        return yahoo
    v = [pick(inc, "Net Income Common Stockholders", i) for i in range(4)]
    if None in v:
        v = [pick(inc, "Net Income", i) for i in range(4)]
    if None in v:
        return yahoo
    return cap / sum(v) if sum(v) > 0 else None

def ratio(a, b):
    return a / b if a is not None and b not in (None, 0) else None

def ratios(inc, bal, cf, divs_by_year):
    """อัตราส่วนรายปีจากงบปี"""
    out = []
    for i, p in enumerate(inc["periods"]):
        rev = pick(inc, "Total Revenue", i) or pick(inc, "Operating Revenue", i)
        prev = (pick(inc, "Total Revenue", i + 1) or pick(inc, "Operating Revenue", i + 1)) if i + 1 < len(inc["periods"]) else None
        ni = pick(inc, "Net Income Common Stockholders", i) or pick(inc, "Net Income", i)
        ni_prev = (pick(inc, "Net Income Common Stockholders", i + 1) or pick(inc, "Net Income", i + 1)) if i + 1 < len(inc["periods"]) else None
        j = bal["periods"].index(p) if p in bal["periods"] else None
        g = (lambda k: pick(bal, k, j)) if j is not None else (lambda k: None)
        eq, ta = g("Stockholders Equity"), g("Total Assets")
        k = cf["periods"].index(p) if p in cf["periods"] else None
        fcf = pick(cf, "Free Cash Flow", k) if k is not None else None
        eps = pick(inc, "Basic EPS", i)
        dps = divs_by_year.get(p[:4])
        out.append({"period": p,
                    "revenueGrowth": ratio(rev - prev, abs(prev)) if rev is not None and prev else None,
                    "profitGrowth": ratio(ni - ni_prev, abs(ni_prev)) if ni is not None and ni_prev else None,
                    "grossMargin": ratio(pick(inc, "Gross Profit", i), rev),
                    "operatingMargin": ratio(pick(inc, "Operating Income", i), rev),
                    "netMargin": ratio(ni, rev),
                    "roe": ratio(ni, eq), "roa": ratio(ni, ta),
                    "debtToEquity": ratio(g("Total Debt"), eq),
                    "liabilitiesToEquity": ratio(g("Total Liabilities Net Minority Interest"), eq),
                    "currentRatio": ratio(g("Current Assets"), g("Current Liabilities")),
                    "freeCashFlow": fcf, "eps": eps, "dps": dps,
                    "payout": ratio(dps, eps) if dps is not None and eps and eps > 0 else None})
    return out

def older(sym, d, keep=12):
    """ไตรมาสเก่าที่ Yahoo ตัดออกแล้วแต่ยังอยู่ใน data/archive ใช้เทียบกำไรกับปีก่อนบนหน้าเว็บเท่านั้น"""
    a = read_json(os.path.join(ROOT, "data", "archive", f"{sym}.json"), {})
    out = {}
    if (a.get("unit") == "USD") != (d["quote"].get("financialCurrency") == "USD"):
        return out                       # หน่วยเงินไม่ตรงกัน เทียบกันไม่ได้
    for part, names in (("income", INCOME), ("balance", BALANCE), ("cashflow", CASH)):
        have, box = d["quarterly"][part]["periods"], a.get("quarterly", {}).get(part, {})
        per = sorted((p for p in box if have and p < have[-1]), reverse=True)[:max(0, keep - len(have))]
        if per:
            out[part] = {"periods": per, "rows": [{"key": k, "th": th, "values": [box[p].get(k) for p in per]} for k, th in names if any(k in box[p] for p in per)]}
    return out

def retry(fn, tries=3):
    """เรียก fn ซ้ำเมื่อพลาด โดยรอนานขึ้นทุกครั้ง"""
    for k in range(tries):
        try:
            return fn()
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(10 * (k + 1))

def wilder_rsi(closes, n=RSI_N):
    """RSI แบบ Wilder คืนรายการยาวเท่า closes ช่วงแรกที่ข้อมูลยังไม่พอเป็น None

    ค่าแรกใช้ค่าเฉลี่ยธรรมดาของ n วัน หลังจากนั้น avg = (avg เดิม * (n-1) + ค่าวันนี้) / n
    """
    out = [None] * len(closes)
    if len(closes) <= n:
        return out
    diff = [b - a for a, b in zip(closes, closes[1:])]
    gain = sum(max(d, 0) for d in diff[:n]) / n
    loss = sum(max(-d, 0) for d in diff[:n]) / n
    for i in range(n, len(closes)):
        if i > n:
            d = diff[i - 1]
            gain = (gain * (n - 1) + max(d, 0)) / n
            loss = (loss * (n - 1) + max(-d, 0)) / n
        out[i] = 100 * gain / (gain + loss) if gain + loss else 50.0
    return out

def rsi_block(bars, now=None):
    """bars = [(วันที่, high, close, volume)] เรียงเก่าไปใหม่ -> ข้อมูล RSI ที่หน้าเว็บใช้"""
    now = now or dt.datetime.now(BKK)
    days = []
    for d, high, close, vol in bars:
        if close is None:
            continue
        if d == now.date() and now.time() < MARKET_DONE:
            continue                     # ตลาดยังไม่ปิด ยังไม่ใช่ราคาปิด
        if not vol and days and close == days[-1][2]:
            continue                     # วันหยุดหรือวันที่ไม่มีการซื้อขาย
        if days and (d - days[-1][0]).days > GAP_DAYS:
            days = []                    # ราคาก่อนและหลังช่วงที่หายไปเทียบกันไม่ได้
        days.append((d, high if high is not None else close, close))
    if days and (now.date() - days[-1][0]).days > GAP_DAYS:
        days = []                        # ราคาล่าสุดเก่าเกินไป ไม่ใช่ RSI ของวันนี้แล้ว
    rsi = wilder_rsi([x[2] for x in days])
    if not rsi or rsi[-1] is None:       # หุ้นเพิ่งเข้าหรือกลับมาซื้อขาย
        return {"date": str(days[-1][0]) if days else None, "close": round(days[-1][2], 3) if days else None,
                "rsi14": None, "rsi14Prev": None, "prevDate": None, "high52": None, "fromHigh52": None, "days": len(days)}
    last, close = days[-1][0], days[-1][2]
    high52 = max(x[1] for x in days if x[0] > last - dt.timedelta(days=365))
    back = rsi[-1 - RSI_BACK] if len(rsi) > RSI_BACK else None
    return {"date": str(last), "close": round(close, 3), "rsi14": round(rsi[-1], 2),
            "rsi14Prev": round(back, 2) if back is not None else None,
            "prevDate": str(days[-1 - RSI_BACK][0]) if back is not None else None,
            "high52": round(high52, 3), "fromHigh52": round(close / high52 - 1, 4)}

def fetch_rsi(sym):
    """ราคารายวัน 2 ปี (ยาวพอให้ค่าเฉลี่ยของ Wilder นิ่ง) -> RSI"""
    def get():
        h = daily(yf.Ticker(sym + ".BK"), "2y")
        if h is None or h.empty:
            raise RuntimeError("ไม่มีราคารายวัน")
        return h
    h = retry(get)
    return rsi_block([(pd.Timestamp(d).date(), num(r.get("High")), num(r.get("Close")), num(r.get("Volume")))
                      for d, r in h.iterrows()])

def daily(t, period):
    """ราคารายวัน ช่วงดึก Yahoo ส่งราคาปิดของวันล่าสุดมาว่างในชุดยาว จึงเติมจากแท่งรายสัปดาห์ซึ่งมีครบ"""
    h = t.history(period=period, interval="1d", auto_adjust=False)
    if h is not None and len(h) and num(h["Close"].iloc[-1]) is None and num(h["Volume"].iloc[-1]):
        w = t.history(period="1mo", interval="1wk", auto_adjust=False)["Close"].dropna()
        if len(w) and 0 <= (h.index[-1].date() - w.index[-1].date()).days < 7:
            h.loc[h.index[-1], "Close"] = w.iloc[-1]
    return h

def weekly_bars(h):
    """แท่งรายสัปดาห์จากราคารายวัน [วันจันทร์, ปิด, เปิด, สูง, ต่ำ, ปริมาณ]
    ไม่ใช้แท่งรายสัปดาห์ของ Yahoo เพราะสัปดาห์ที่วันจันทร์ตลาดปิด Yahoo เอาราคาปิดของสัปดาห์ก่อนมาเป็นราคาเปิด ซึ่งซื้อจริงไม่ได้"""
    weeks = {}
    for d, r in (h.iterrows() if h is not None else ()):
        o, hi, lo, c = (num(r.get(k)) for k in ("Open", "High", "Low", "Close"))
        if c is None:
            continue
        o = o or c
        day = pd.Timestamp(d).date()
        weeks.setdefault(str(day - dt.timedelta(days=day.weekday())), []).append((c, o, max(x for x in (o, hi, c) if x), min(x for x in (o, lo, c) if x), int(num(r.get("Volume")) or 0)))
    out = []
    for mon, l in weeks.items():
        l = [x for x in l if x[4]] or l                 # วันที่ไม่มีการซื้อขาย Yahoo ใส่ราคาเดิมซ้ำมา
        out.append([mon, round(l[-1][0], 3), round(l[0][1], 3), round(max(x[2] for x in l), 3), round(min(x[3] for x in l), 3), sum(x[4] for x in l)])
    return out

def other_company(new, old):
    """บางครั้ง Yahoo ส่งงบของอีกบริษัทมาแทน เช่น BANPU ได้งบของ BPP ดูจากกำไรและสินทรัพย์ของงวดเดียวกันที่ต่างไปเกินครึ่งแทบทุกงวด"""
    off = []
    for part, key in (("income", "Net Income"), ("balance", "Total Assets")):
        a, b = ({p: v for r in x["annual"][part]["rows"] if r["key"] == key for p, v in zip(x["annual"][part]["periods"], r["values"]) if v} for x in (new, old))
        off += [abs(a[p] - b[p]) > 0.5 * max(abs(a[p]), abs(b[p])) for p in a.keys() & b.keys()]
    return len(off) >= 4 and sum(off) >= 0.75 * len(off)

def relisted(d, c, old=None):
    """หุ้นที่เพิ่งจดทะเบียนใหม่หลังควบรวม Yahoo ต่อราคาและปันผลของหุ้นอีกตัวไว้ข้างหน้า ตัดทุกอย่างก่อนวันซื้อขายวันแรก (since ใน data/set100.json)
    สัปดาห์แรกใช้ firstWeek เพราะแท่งจาก Yahoo ปนราคาหุ้นเก่า"""
    if not c.get("since"):
        return d
    mon = c["firstWeek"][0]
    bars = {p[0]: p for p in ((old or {}).get("priceWeekly") or []) + d["priceWeekly"] if p[0] > mon}      # สัปดาห์ที่ Yahoo ทำหายไปใช้ของเดิม
    d["priceWeekly"] = [c["firstWeek"]] + [bars[k] for k in sorted(bars)]
    d["dividends"] = [x for x in d["dividends"] if x["date"] >= c["since"]]
    d["dividendsByYear"] = {}
    for x in d["dividends"]:
        d["dividendsByYear"][x["date"][:4]] = round(d["dividendsByYear"].get(x["date"][:4], 0) + x["amount"], 4)
    q, year = d["quote"], pd.Timestamp.today() - pd.Timedelta(days=365)
    q["dividend12m"] = round(sum(x["amount"] for x in d["dividends"] if pd.Timestamp(x["date"]) >= year), 4)
    q["dividendYield"] = ratio(q["dividend12m"], q["price"]) if q["price"] else None
    if pd.Timestamp(c["since"]) > year:
        q["high52"] = q["low52"] = None      # ซื้อขายยังไม่ครบ 52 สัปดาห์
    for r in d["ratios"]:
        if r["period"][:4] <= c["since"][:4]:
            r["dps"] = r["payout"] = None
    return d

def fetch_weekly(sym):
    def get():
        bars = weekly_bars(daily(yf.Ticker(sym + ".BK"), "10y"))
        if not bars:
            raise RuntimeError("ไม่มีราคารายสัปดาห์")
        return bars[-520:]
    return retry(get)

def fetch(sym, old=None):
    """ดึงงบ ปันผล และราคารายสัปดาห์ ส่วนไหน Yahoo ส่งมาว่างใช้ของเดิมจาก old"""
    old = old or {}
    t = yf.Ticker(sym + ".BK")
    def get():
        return (t.info or {}, daily(t, "10y"),
                t.income_stmt, t.quarterly_income_stmt, t.balance_sheet, t.quarterly_balance_sheet,
                t.cashflow, t.quarterly_cashflow, t.dividends)
    info, hist, inc_a, inc_q, bal_a, bal_q, cf_a, cf_q, dv = retry(get)
    stale = []
    def keep(new, group, part):
        prev = old.get(group, {}).get(part)
        if not new["periods"] and prev and prev["periods"]:
            stale.append(f"{group}.{part}")
            return prev
        return new
    weekly = weekly_bars(hist)
    divs = [{"date": str(pd.Timestamp(d).date()), "amount": round(float(v), 4)} for d, v in dv.items()] if dv is not None else []
    if not weekly and old.get("priceWeekly"):
        stale.append("price")
        weekly = old["priceWeekly"]
    if not divs and old.get("dividends"):
        stale.append("dividends")
        divs = old["dividends"]
    by_year = {}
    for d in divs:
        by_year[d["date"][:4]] = round(by_year.get(d["date"][:4], 0) + d["amount"], 4)
    # ปันผลที่จ่ายในปี Y+1 มักเป็นของผลงานปี Y: ใช้ปีที่จ่ายจริงเป็นหลัก และบอกไว้ในหน้าเว็บ
    inc = keep(table(inc_a, INCOME, 5), "annual", "income")
    bal = keep(table(bal_a, BALANCE, 5), "annual", "balance")
    cf = keep(table(cf_a, CASH, 5), "annual", "cashflow")
    q = {"income": keep(table(inc_q, INCOME, 8), "quarterly", "income"),
         "balance": keep(table(bal_q, BALANCE, 8), "quarterly", "balance"),
         "cashflow": keep(table(cf_q, CASH, 8), "quarterly", "cashflow")}
    last_close = weekly[-1][1] if weekly else None
    last12 = sum(d["amount"] for d in divs if pd.Timestamp(d["date"]) >= pd.Timestamp.today() - pd.Timedelta(days=365))
    if num(info.get("currentPrice") or info.get("regularMarketPrice") or info.get("marketCap")) is None and old.get("quote"):
        # Yahoo ปิดหรือจำกัดส่วนข้อมูลบริษัท: เก็บของเดิม แล้วปรับเฉพาะราคา
        stale.append("quote")
        quote = {**old["quote"], "price": last_close or old["quote"].get("price")}
    else:
        price = num(info.get("currentPrice") or info.get("regularMarketPrice")) or last_close
        quote = {"price": price, "currency": info.get("currency", "THB"), "financialCurrency": info.get("financialCurrency") or "THB", "marketCap": num(info.get("marketCap")),
                 "pe": num(info.get("trailingPE")), "forwardPe": num(info.get("forwardPE")), "pb": num(info.get("priceToBook")),
                 "beta": num(info.get("beta")), "high52": num(info.get("fiftyTwoWeekHigh")), "low52": num(info.get("fiftyTwoWeekLow")),
                 "sharesOutstanding": num(info.get("sharesOutstanding")), "employees": info.get("fullTimeEmployees"),
                 "website": info.get("website"), "summaryEn": info.get("longBusinessSummary")}
    # Yahoo ระบุบางบริษัท เช่น PTTEP ว่างบเป็นดอลลาร์ แต่ให้ตัวเลขเป็นบาท ดูจาก P/BV ว่าหน่วยไหนตรงกับมูลค่าตลาด
    eq = next((r["values"][0] for r in bal["rows"] if r["key"] == "Stockholders Equity" and r["values"]), None)
    if quote.get("financialCurrency") == "USD" and eq and eq > 0 and (quote.get("pb") or 0) > 0 and quote.get("marketCap") and 0.2 < eq * quote["pb"] / quote["marketCap"] < 5:
        quote["financialCurrency"] = "THB"
    if quote.get("financialCurrency") == "THB":
        quote["pe"] = own_pe(quote.get("marketCap"), q["income"], quote.get("pe"))
    quote["dividend12m"] = round(last12, 4)
    quote["dividendYield"] = ratio(last12, quote["price"]) if quote["price"] else None
    return {
        "symbol": sym, "updatedAt": utcnow(),
        "quote": quote,
        "annual": {"income": inc, "balance": bal, "cashflow": cf},
        "quarterly": q,
        "ratios": ratios(inc, bal, cf, by_year),
        "dividends": divs, "dividendsByYear": by_year,
        "priceWeekly": weekly[-520:],
    }, stale

def utcnow():
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

def read_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)

def write_json(path, data):
    """เขียนไฟล์ชั่วคราวก่อนแล้วค่อยสลับ ถ้าสคริปต์ถูกหยุดกลางทาง ไฟล์เดิมจะไม่พัง"""
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(path + ".tmp", path)

def main():
    companies = read_json(LIST)
    rsi_only = "--rsi" in sys.argv[1:]
    only = set(a.upper() for a in sys.argv[1:] if not a.startswith("--"))
    os.makedirs(FIN, exist_ok=True)
    ok, failed, rsi_ok, rsi_failed, in_row = [], [], [], [], 0
    for c in companies:
        s = c["symbol"]
        if only and s not in only:
            continue
        path = os.path.join(FIN, f"{s}.json")
        old = read_json(path)
        d = old
        if not rsi_only:
            try:
                if in_row >= MAX_FAILS:
                    raise RuntimeError("ข้าม เพราะ Yahoo ปฏิเสธหลายตัวติดกัน")
                new, stale = fetch(s, old)
                if not new["annual"]["income"]["periods"] and not new["priceWeekly"]:
                    raise RuntimeError("empty")
                if old and other_company(new, old):
                    stale.append("งบ เพราะ Yahoo ส่งงบของบริษัทอื่นมา")
                    new |= {k: old[k] for k in ("annual", "quarterly", "ratios")}
                    new["quote"] |= {k: old["quote"].get(k) for k in ("financialCurrency", "pb")}
                if old and old.get("technical"):
                    new["technical"] = old["technical"]
                d, in_row = relisted(new, c, old), 0
                ok.append(s)
                if stale:
                    print(f"{s}: ใช้ข้อมูลเดิมของ {', '.join(stale)}")
            except Exception as e:
                in_row += 1
                failed.append(f"{s}: {e}")
            time.sleep(1.5)              # Yahoo จำกัดจำนวนคำขอ ช้าไว้ก่อนดีกว่าโดนบล็อก
        # RSI ใช้คนละช่องทางกับงบ จึงลองดึงเสมอแม้งบจะดึงไม่ได้
        try:
            block = fetch_rsi(s)
            if d:
                d["technical"] = block
                if rsi_only:
                    before, d["priceWeekly"] = {"priceWeekly": d["priceWeekly"]}, fetch_weekly(s)
                    relisted(d, c, before)
                rsi_ok.append(s)
        except Exception as e:
            rsi_failed.append(f"{s}: {e}")
        time.sleep(0.7)
        if d:
            old_q = older(s, d)
            d.pop("quarterlyOlder", None)
            if old_q:
                d["quarterlyOlder"] = old_q
            write_json(path, d)
    # summary สร้างจากไฟล์ทั้งหมดที่มี (รวมตัวที่รอบนี้ดึงไม่ได้แต่มีไฟล์เก่า)
    rows = []
    for c in companies:
        p = os.path.join(FIN, f"{c['symbol']}.json")
        if not os.path.exists(p):
            rows.append({**c, "missing": True}); continue
        d = read_json(p)
        tech = d.get("technical") or {}
        r0 = d["ratios"][0] if d["ratios"] else {}
        inc = d["annual"]["income"]
        rows.append({**c, "price": d["quote"]["price"], "marketCap": d["quote"]["marketCap"], "pe": d["quote"]["pe"],
                     "pb": d["quote"]["pb"], "dividendYield": d["quote"]["dividendYield"],
                     "fy": inc["periods"][0][:4] if inc["periods"] else None,
                     "revenue": pick(inc, "Total Revenue") or pick(inc, "Operating Revenue"),
                     "netIncome": pick(inc, "Net Income Common Stockholders") or pick(inc, "Net Income"),
                     "revenueGrowth": r0.get("revenueGrowth"), "profitGrowth": r0.get("profitGrowth"),
                     "netMargin": r0.get("netMargin"), "roe": r0.get("roe"), "fcur": d["quote"].get("financialCurrency", "THB"), "updatedAt": d["updatedAt"],
                     "rsi": tech.get("rsi14"), "rsiPrev": tech.get("rsi14Prev"), "rsiDate": tech.get("date"),
                     "rsiClose": tech.get("close"), "fromHigh52": tech.get("fromHigh52")})
    dates = [r["rsiDate"] for r in rows if r.get("rsiDate")]
    meta = {"updatedAt": utcnow(), "ok": len(ok), "failed": failed,
            "source": "Yahoo Finance (yfinance)", "index": "SET100 งวด 1 ม.ค. – 30 มิ.ย. 2570"}
    old_meta = read_json(os.path.join(OUT, "summary.json"), {}).get("meta") or {}
    if rsi_only or only:                 # ไม่ได้ดึงงบครบทุกตัว จึงคงเวลาและจำนวนของรอบเต็มไว้ตามเดิม
        meta = {**meta, **old_meta}
    if not (only and old_meta.get("rsi")):
        meta["rsi"] = {"updatedAt": utcnow(), "date": max(dates, default=None), "ok": len(rsi_ok), "failed": rsi_failed}
    write_json(os.path.join(OUT, "summary.json"), {"meta": meta, "rows": rows})
    short = [r["symbol"] for r in rows if r.get("rsi") is None]
    if short:
        print("ยังไม่มี RSI:", ", ".join(short))
    print(f"งบ: ok {len(ok)}  failed {len(failed)}   RSI: ok {len(rsi_ok)}  failed {len(rsi_failed)}")
    for f in failed + rsi_failed:
        print("  ", f)

if __name__ == "__main__":
    main()
