# SET100 telecom/ICT, electronics and petrochemicals: ADVANC, TRUE, GST, JMART, CCET, DELTA, HANA, KCE, IVL, PTTGC

The JSON profiles are in `companies/<SYMBOL>.json`. This file records the sources, the issues I ran into and the gaps.

## FY2025 and 9M2026 revenue split

### Takeaway
Of the ten companies, only TRUE's segment table comes straight from the company's own 56-1 MD&A. For ADVANC, GST, DELTA, HANA, KCE, CCET and IVL, the FY2025 segment and geography tables come from stockanalysis.com. That site compiles them from company filings via S&P Global, and it rounds to THB 10 million. PTTGC's segment revenue comes from a Quartr summary of the company's 4Q25 deck. JMART has only standalone subsidiary revenue, which still includes intra-group sales. Period splits for 9M2026 were mostly not available. I found 3Q2026 splits for HANA (by plant), GST (two segments) and PTTGC (partial adjusted EBITDA).

### Cited Findings
- TRUE FY2025 total revenue was THB 195,669m, split as mobile service 130,104, online 25,663, PayTV 6,032, other services 3,020, product sales 18,957, network rental 10,893 and IC 1,000. Service revenue excluding IC fell 0.7% to 164,819 — [TRUE 56-1 2025 Enc.4](https://investor.true.th/storage/downloads/financial-documents/2025/true-or2025-enc-04-en.pdf)
- ADVANC FY2025 split, in THB bn: mobile 130.93, FBB 32.26, enterprise non-mobile 10.13, IC & NT 9.24, SIM/device 43.71. Total revenue was THB 226,264m — [stockanalysis](https://stockanalysis.com/quote/bkk/ADVANC/financials/metrics); [Kaohoon](https://www.kaohooninternational.com/markets/576160)
- GST is Thaicom renamed, not a new listing. The ticker changed from THCOM to GST, with trading under the new name from 28 Sep 2026. Gulf holds 41.14% via Gulf Edge — [Kaohoon](https://www.kaohooninternational.com/?p=591284); [Advanced Television](https://www.advanced-television.com/?p=292766). FY2025 segments: satellite 2.45bn, internet/media 32m, elimination -10m — [stockanalysis](https://stockanalysis.com/quote/bkk/GST/financials/metrics). In 3Q26, satellite revenue was 491m and internet/media 120m — [Kaohoon](https://www.kaohooninternational.com/markets/594034)
- DELTA FY2025 split, in THB bn: Power Electronics 125.83, Mobility 33.38, Infrastructure 33.43, Automation 5.02. The US was the largest market at 68.11bn — [stockanalysis](https://stockanalysis.com/quote/bkk/DELTA/financials/metrics)
- HANA FY2025 split, in THB bn: PCBA 14.24, IC 8.72, others 2.16, eliminations -4.56. In 3Q26 by plant: Lamphun PCBA 3.83bn (52%), Ayutthaya IC 1.75bn — [stockanalysis](https://stockanalysis.com/quote/bkk/HANA/financials/metrics); [Kaohoon](https://kaohooninternational.com/markets/594451)
- KCE FY2025 split, in THB bn: PCB 16.56, chemicals 0.90, prepreg/laminate 2.62, eliminations -7.00. Europe was the largest region at 7.46bn before inter-segment elimination — [stockanalysis](https://stockanalysis.com/quote/bkk/KCE/financials/metrics)
- CCET FY2025 split, in THB bn: computer peripherals 147.94, telecom 18.14, eliminations -28.82 — [stockanalysis](https://stockanalysis.com/quote/bkk/CCET/financials/metrics)
- IVL FY2025 split, in THB bn: CPET 275.96, Fibers 100.16, Indovinya 80.15, Indovida 14.45. By country: US 145.39, Brazil 46.02 — [stockanalysis](https://stockanalysis.com/quote/bkk/IVL/financials/metrics)
- PTTGC FY2025 external revenue, in THB m: Upstream 241,787, Polymers & Chemicals 87,285, Performance Chemicals 77,638, Intermediates 59,870, Bio & Circularity 18,705 — [Quartr](https://quartr.com/events/ptt-global-chemical-public-company-limited-pttgc-q4-2025_F6jxlZPS). 3Q26 adjusted EBITDA: Upstream 8,275, P&C 3,433, PerfChem 2,999, out of a total of 15,895 — [Kaohoon](https://kaohooninternational.com/markets/594420)
- JMART FY2025 group revenue was 15,402.6m. Standalone revenue was 10,364m for Jaymart Mobile, 4,801.7m for JMT and 687m for J. SINGER, SGC, KB J and Suki Teenoi are equity-accounted — [InfoQuest](https://www.infoquest.co.th/?p=568740)

### Inferences
- Most of the segment tables are filing-derived, but I read them through an aggregator, so I marked confidence "medium". Only TRUE is "high" and JMART is "low".
- For CCET, the geography split looks like the location of the selling entity: 74% is shown as "Thailand". It does not show end-customer markets, and the JSON says so.

### Gaps
- KCE's split by automotive versus industrial end market was not found. Sources only say automotive is the primary market.
- CCET's split by product (printer, storage) was not found.
- PTTGC's split of olefins, aromatics and refinery was not found as separate lines.
- JMART's "Kashjoy" was not found in any source. The lending arms I found are SGC, SINGER and KB J Capital.
- I found no 9M2026 segment tables for any company.

## Dividend policy and frequency

### Takeaway
I found the stated policies for ADVANC (at least 70%, twice a year), TRUE (at least 50% of consolidated profit, semiannual), DELTA (at least 30%), IVL (at least 30%) and PTTGC (at least 30%). For HANA, KCE, CCET, JMART and GST I found no numeric policy text, so their files describe what the companies have actually paid.

### Cited Findings
- ADVANC: minimum 70% of net profit, paid twice a year. FY2025 total was 34.30 baht, including a 19.00 baht special — [AIS IR](https://investor.ais.co.th/dividend.html); [Kaohoon](https://www.kaohooninternational.com/markets/576160)
- TRUE: at least 50% of consolidated net profit, semiannual. Payments were 0.19 interim for 9M25, a 0.12 final, and a 0.16 interim after 3Q26 — [TRUE IR](https://investor.true.th/en/dividend); [Mitihoon](https://www.mitihoon.com/?p=691492)
- DELTA: at least 30% of net profit. FY2025 dividend was 0.60 baht, a 30.2% payout — [AGM notice](https://www.deltathailand.com/imgadmins/investor/shareholders_pdf/DELTA_shareholders_en2026-03-11_14-14-35.pdf)
- IVL: at least 30% of net profit — [IVL policies](https://www.indoramaventures.com/en/our-company/governance/policies). FY2025 dividend was 0.175 baht despite a loss — [Kaohoon](https://www.kaohooninternational.com/?p=578180)
- PTTGC: no less than 30% of net profit after tax and reserves — [PTTGC IR](https://www.pttgcgroup.com/en/investor-relations/shareholder-information/dividend-information). FY2025 dividend was 0.50 baht, paid 24 Apr 2026 — [Simply Wall St](https://simplywall.st/ja/stocks/th/materials/set-pttgc/ptt-global-chemical-shares)
- HANA pays an interim in December and a final in May. For 2026 it paid a 0.25 interim on 11 Dec 2026 — [Share2Trade](https://www.share2trade.com/news/61059/); [Panphol](https://aio.panphol.com/stock/HANA/dividend)
- KCE paid 0.60 + 0.60 for FY2025 — [Simply Wall St](https://simplywall.st/ja/stocks/de/tech/fra-nvpa/kce-electronics-shares/dividend)
- CCET paid 0.09 (ex-date 19 Mar 2026) and 0.07 (ex-date 31 Aug 2026) — [MarketScreener](https://ae.marketscreener.com/quote/stock/CAL-COMP-ELECTRONICS-THAI-6492523/valuation-dividend/)
- JMART paid 0.67 for FY2025 despite a loss, then a 0.21 interim after 3Q26 — [InfoQuest](https://www.infoquest.co.th/?p=568740); [Share2Trade](https://www.share2trade.com/news/61041/)

### Gaps
- I found no numeric dividend policy for HANA, KCE, CCET, JMART or GST.
- GST's recent dividend amounts are unverified.
- I did not confirm whether IVL's 0.175 is the full-year total or only the final.

## Revenue and margin drivers

### Takeaway
The telecoms depend on ARPU, subscriber mix and the 5G upgrade. DELTA depends on AI data-centre power demand. HANA, KCE and CCET depend on customer volumes, the baht and copper or raw material prices. IVL and PTTGC depend on product spreads and plant shutdowns.

### Cited Findings
- TRUE's 2025 ARPU was 220 baht blended, 423 postpaid and 127 prepaid. Customers who move to 5G handsets pay about 10–15% more — [56-1](https://investor.true.th/storage/downloads/financial-documents/2025/true-or2025-enc-04-en.pdf); [Quartr](https://quartr.com/events/true-corporation-public-company-limited-true-q3-2026_FLx7ZwNr)
- HANA says a 10% move in the THB or CNY against the USD changes operating profit by about 200m baht a quarter — [Kaohoon](https://kaohooninternational.com/markets/594451)
- KCE's 2025 results were hurt by higher copper costs (about 0.93% of sales), a 677m baht FX hit and 65% capacity utilisation. Its 3Q26 average selling price was USD 14.7 per square foot — [Kaohoon](https://www.kaohooninternational.com/markets/576691); [InnovestX](https://www.innovestx.co.th/cafeinvest/th/articles/kce-news-20261105)
- DELTA booked a 3,438m baht global minimum tax top-up in 2025 and a 1.9bn inventory provision in 3Q26 — [Kaohoon](https://www.kaohooninternational.com/?p=576994); [Kaohoon/BLS](https://www.kaohooninternational.com/markets/593338)
- PTTGC's 50-day refinery shutdown in 4Q25 cost about 1.7bn of EBITDA — [Kaohoon/KKPS](https://www.kaohooninternational.com/markets/576723)

## Notable 2026 developments

### Takeaway
2026 was a recovery year for the electronics and petrochemical names. TRUE's turnaround continued and ADVANC's growth came mainly from cost control. The structural events were the Thaicom rebrand to GST with the de-orbiting of THAICOM 4, and PTTGC's proposed olefins merger with SCGC.

### Cited Findings
- ADVANC 9M26: revenue 172,755m (+3.6%), net profit 40,718m (+21%) — [Quartr](https://quartr.com/events/advanced-info-service-public-company-limited-advanc-q3-2026_F6cmbomT)
- TRUE 3Q26: NPAT 6.7bn, leverage 3.6x, seventh consecutive profitable quarter — [Kaohoon](https://www.kaohooninternational.com/markets/593700)
- DELTA 3Q26: sales 75,801m (+42.4%), net profit 7,757m (+4.3%), below expectations — [TBN](https://www.thailand-business-news.com/business/336934-delta-thailand-q3-sales-surge-42-4-on-ai-demand-profit-misses-estimates)
- IVL 9M26: EBITDA 43.5bn (+63%), FY26 EBITDA guidance 54–56bn — [Kaohoon](https://www.kaohooninternational.com/markets/594291); [Quartr](https://quartr.com/events/indorama-ventures-public-company-limited-ivl-q3-2026_FP2QtPDR)
- PTTGC 3Q26: net profit 9,756m. The board approved combining its Thai olefins and polyolefins with SCGC, with a shareholder vote on 3 Dec 2026 — [Kaohoon](https://kaohooninternational.com/markets/594420)
- GST: NT ended THAICOM 4 service on 8 Nov 2026. 9M26 net profit was 488.59m, helped by a 258m FX gain — [Kaohoon](https://www.kaohooninternational.com/markets/594125); [Kaohoon TH](https://kaohoon.com/news/878329)

### Gaps
- The result of PTTGC's 3 Dec 2026 vote was not found.
- IVL's reported 9M26 net profit conflicts between sources: Kaohoon gives 5.3bn and Quartr gives 6.66bn. 3Q26 also conflicts (2.17bn vs 2.55bn), so I left reported net profit out of the JSON.
- set.or.th pages were blocked by bot protection, so I sourced the SET industry and sector labels from my own knowledge of SET classification, not from a page.
- The kaohoon.com Thai page for JMART 3Q26 failed to load. I used figures from its search snippet and from Share2Trade.
