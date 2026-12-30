#!/usr/bin/env python3
"""ดึงราคา งบการเงิน และปันผลของหุ้น SET100 จาก Yahoo Finance แล้วเขียนเป็น JSON ให้หน้าเว็บอ่าน

ใช้:  python scripts/fetch_financials.py            ดึงทุกตัว
      python scripts/fetch_financials.py PTT KBANK  ดึงเฉพาะบางตัว

ไฟล์ที่ได้:
  public/data/fin/<SYMBOL>.json   ข้อมูลรายบริษัท (งบปี งบไตรมาส ปันผล ราคาย้อนหลัง อัตราส่วน)
  public/data/summary.json        ตารางสรุปทุกบริษัทสำหรับหน้าแรก

ถ้าดึงตัวไหนไม่สำเร็จ จะเก็บไฟล์เดิมไว้ ไม่เขียนทับด้วยข้อมูลว่าง
"""
import json, math, os, sys, time, datetime as dt
import pandas as pd
import yfinance as yf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST = os.path.join(ROOT, "data", "set100.json")
OUT = os.path.join(ROOT, "public", "data")
FIN = os.path.join(OUT, "fin")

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

def fetch(sym, tries=3):
    t = yf.Ticker(sym + ".BK")
    for k in range(tries):
        try:
            info = t.info or {}
            hist = t.history(period="10y", interval="1wk", auto_adjust=False)
            inc_a, inc_q = t.income_stmt, t.quarterly_income_stmt
            bal_a, bal_q = t.balance_sheet, t.quarterly_balance_sheet
            cf_a, cf_q = t.cashflow, t.quarterly_cashflow
            dv = t.dividends
            break
        except Exception as e:
            if k == tries - 1:
                raise
            time.sleep(10 * (k + 1))
    divs = [{"date": str(pd.Timestamp(d).date()), "amount": round(float(v), 4)} for d, v in dv.items()] if dv is not None else []
    by_year = {}
    for d in divs:
        by_year[d["date"][:4]] = round(by_year.get(d["date"][:4], 0) + d["amount"], 4)
    inc, bal, cf = table(inc_a, INCOME, 5), table(bal_a, BALANCE, 5), table(cf_a, CASH, 5)
    # ปันผลที่จ่ายในปี Y+1 มักเป็นของผลงานปี Y: ใช้ปีที่จ่ายจริงเป็นหลัก และบอกไว้ในหน้าเว็บ
    weekly = []
    if hist is not None and not hist.empty:
        for d, r in hist.iterrows():
            c = num(r.get("Close"))
            if c is not None:
                weekly.append([str(pd.Timestamp(d).date()), round(c, 3)])
    price = num(info.get("currentPrice") or info.get("regularMarketPrice")) or (weekly[-1][1] if weekly else None)
    last12 = sum(d["amount"] for d in divs if pd.Timestamp(d["date"]) >= pd.Timestamp.today() - pd.Timedelta(days=365))
    q = {"income": table(inc_q, INCOME, 8), "balance": table(bal_q, BALANCE, 8), "cashflow": table(cf_q, CASH, 8)}
    return {
        "symbol": sym, "updatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "quote": {"price": price, "currency": info.get("currency", "THB"), "financialCurrency": info.get("financialCurrency") or "THB", "marketCap": num(info.get("marketCap")),
                  "pe": num(info.get("trailingPE")), "forwardPe": num(info.get("forwardPE")), "pb": num(info.get("priceToBook")),
                  "dividendYield": ratio(last12, price) if price else None, "dividend12m": round(last12, 4),
                  "beta": num(info.get("beta")), "high52": num(info.get("fiftyTwoWeekHigh")), "low52": num(info.get("fiftyTwoWeekLow")),
                  "sharesOutstanding": num(info.get("sharesOutstanding")), "employees": info.get("fullTimeEmployees"),
                  "website": info.get("website"), "summaryEn": info.get("longBusinessSummary")},
        "annual": {"income": inc, "balance": bal, "cashflow": cf},
        "quarterly": q,
        "ratios": ratios(inc, bal, cf, by_year),
        "dividends": divs, "dividendsByYear": by_year,
        "priceWeekly": weekly[-520:],
    }

def main():
    companies = json.load(open(LIST, encoding="utf-8"))
    only = set(a.upper() for a in sys.argv[1:])
    os.makedirs(FIN, exist_ok=True)
    ok, failed = [], []
    for c in companies:
        s = c["symbol"]
        if only and s not in only:
            continue
        try:
            d = fetch(s)
            if not d["annual"]["income"]["periods"] and not d["priceWeekly"]:
                raise RuntimeError("empty")
            json.dump(d, open(os.path.join(FIN, f"{s}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
            ok.append(s)
        except Exception as e:
            failed.append(f"{s}: {e}")
        time.sleep(1.5)                      # Yahoo จำกัดจำนวนคำขอ ช้าไว้ก่อนดีกว่าโดนบล็อก
    # summary สร้างจากไฟล์ทั้งหมดที่มี (รวมตัวที่รอบนี้ดึงไม่ได้แต่มีไฟล์เก่า)
    rows = []
    for c in companies:
        p = os.path.join(FIN, f"{c['symbol']}.json")
        if not os.path.exists(p):
            rows.append({**c, "missing": True}); continue
        d = json.load(open(p, encoding="utf-8"))
        r0 = d["ratios"][0] if d["ratios"] else {}
        inc = d["annual"]["income"]
        rows.append({**c, "price": d["quote"]["price"], "marketCap": d["quote"]["marketCap"], "pe": d["quote"]["pe"],
                     "pb": d["quote"]["pb"], "dividendYield": d["quote"]["dividendYield"],
                     "fy": inc["periods"][0][:4] if inc["periods"] else None,
                     "revenue": pick(inc, "Total Revenue") or pick(inc, "Operating Revenue"),
                     "netIncome": pick(inc, "Net Income Common Stockholders") or pick(inc, "Net Income"),
                     "revenueGrowth": r0.get("revenueGrowth"), "profitGrowth": r0.get("profitGrowth"),
                     "netMargin": r0.get("netMargin"), "roe": r0.get("roe"), "fcur": d["quote"].get("financialCurrency", "THB"), "updatedAt": d["updatedAt"]})
    meta = {"updatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "ok": len(ok), "failed": failed,
            "source": "Yahoo Finance (yfinance)", "index": "SET100 งวด 1 ม.ค. – 30 มิ.ย. 2570"}
    json.dump({"meta": meta, "rows": rows}, open(os.path.join(OUT, "summary.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"ok {len(ok)}  failed {len(failed)}")
    for f in failed:
        print("  ", f)

if __name__ == "__main__":
    main()
