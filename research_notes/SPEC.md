# Output spec for every company (read this fully)

Context: these files feed a Thai-language website about the SET100 (Stock Exchange of Thailand) constituents for 1 Jan – 30 Jun 2027. Financial statement numbers, prices, ratios and the dividend history are pulled automatically from Yahoo Finance by a separate script, so DO NOT spend effort collecting income statement / balance sheet tables or past dividend per share amounts. Your job is what the automatic feed cannot give: where the revenue comes from, the dividend policy, and a short qualitative read of the business, all sourced.

Today is 30 December 2026. The latest full-year filings are for FY2025 (56-1 One Report / annual report published around March–April 2026). Quarterly results up to 3Q2026 (9M2026) are out, with MD&A (คำอธิบายและการวิเคราะห์ของฝ่ายจัดการ). Use the newest period you can source; prefer FY2025 for the full-year segment table and add 9M2026 if the MD&A gives it.

Good sources: the company's investor relations site (One Report / 56-1, annual report, MD&A, analyst presentation, factsheet), SET company pages (set.or.th factsheet / "ข้อมูลบริษัท"), SEC Thailand filings, and reputable Thai financial press (Kaohoon, Thansettakij, Bangkok Biz News, Prachachat, InfoQuest, The Standard Wealth) or broker research summaries. If a site will not load, try another source; never guess.

For each company write ONE JSON file (UTF-8, valid JSON, no comments) to:
  /home/claude/set100/research_notes/SET100 รายได้ ปันผล งบการเงิน/companies/<SYMBOL>.json

Schema (all text fields ending in _th are written in Thai):
{
  "symbol": "CPALL",
  "name_th": "บริษัท ซีพี ออลล์ จำกัด (มหาชน)",
  "name_en": "CP ALL Public Company Limited",
  "set_industry": "Services",            // SET industry group in English (e.g. Financials, Resources, Services, Property & Construction, Agro & Food Industry, Technology, Industrials, Consumer Products)
  "set_sector": "Commerce",              // SET sector in English as SET classifies it
  "business_th": "...",                  // 2–4 sentences: what the company actually does and how it earns money
  "segments": {                          // revenue split by business line; null only if truly unavailable
    "period": "FY2025",                  // or "9M2026"
    "basis": "revenue",                  // "revenue" normally; "operating income" / "net interest income + fees" for banks etc. Say which.
    "unit": "THB million",
    "items": [ {"name_th": "ร้านสะดวกซื้อ", "name_en": "Convenience stores", "value": 450000.0, "share_pct": 50.1} ],
    "note_th": "..."                     // how the figures were derived, e.g. before inter-segment elimination
  },
  "segments_extra": null,                // optional second table, e.g. 9M2026 split or revenue by country; same shape as segments
  "geography": null,                     // optional: same shape as segments, revenue by country/region
  "revenue_drivers_th": "...",           // 2–4 sentences: what moves revenue and margin (volume, prices, spreads, tariffs, store count...)
  "dividend_policy_th": "...",           // the stated policy quoted or paraphrased, e.g. "ไม่ต่ำกว่าร้อยละ 40 ของกำไรสุทธิหลังหักภาษี" ; say if no fixed policy
  "dividend_frequency": "semiannual",    // "annual", "semiannual", "quarterly", "none", or "irregular"
  "dividend_notes_th": "...",            // 1–3 sentences: recent practice (e.g. paid interim + final for FY2025, any cut/suspension and why)
  "analysis_th": "...",                  // 3–5 sentences: balanced read of strengths, risks and what to watch, based on the sources (no buy/sell advice)
  "recent_th": "...",                    // 1–3 sentences: notable 2026 developments (results trend in 9M2026, deals, regulation)
  "sources": [ {"title": "56-1 One Report 2025", "url": "https://...", "date": "2026-03"} ],
  "confidence": "high",                  // high = segment numbers from company filings; medium = press/broker; low = partial
  "gaps": ""                             // what you could not find
}

Rules:
- Every number must come from a source you list. If you only find percentages, fill share_pct and leave value null. Never invent or estimate figures. If segments cannot be found, set "segments": null and explain in "gaps".
- share_pct should add up to about 100 when the table is complete; note eliminations or "others" in note_th.
- Thai writing style: plain, warm and natural, like a careful Thai financial journalist explaining to a friend. Short sentences. Concrete facts and numbers over adjectives. No bullet points, no dashes used as punctuation, no emoji, no hype words (เช่น "โดดเด่นอย่างยิ่ง", "ปฏิวัติ", "ครบวงจรที่สุด"), no filler openers like "ในยุคปัจจุบัน" or "ไม่ว่าจะเป็น...ก็ตาม", no closing summaries like "โดยสรุปแล้ว". Do not write like an AI assistant. Use company names and Thai terms people actually use (เช่น สเปรดน้ำมัน, ค่า Ft, NIM, NPL).
- Validate each file with: python3 -c "import json,sys; json.load(open(sys.argv[1]))" <file>
- Also save a short markdown notes file for your group (sources tried, issues) at the notes path given in your prompt.
- Your final reply to the coordinator: one line per symbol with confidence and the segment period found, nothing else.
