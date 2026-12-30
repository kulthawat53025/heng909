# Energy: oil, gas, refining, fuel retail, coal (PTT, PTTEP, OR, TOP, BCP, SPRC, IRPC, PTG, BANPU)

JSON profiles are in `companies/<SYMBOL>.json`. These notes cover sources, how the figures were derived, and open issues.

## FY2025 / 9M2026 revenue split by business line

### Takeaway
I found full-year 2025 segment tables for PTT, PTTEP (by region), BCP and BANPU. The numbers come from StockAnalysis, which uses S&P Global data, and they match the company-reported totals. OR and PTG are split from company press figures, with one line worked out as the remainder. TOP has FY2024 only. SPRC and IRPC have no business-line split. For 9M2026, only BCP has a full EBITDA split.

### Cited Findings
- PTT FY2025 revenue before eliminations, in THB: Intl Trading 1.53T, Petchem & Refining 1.15T, Oil & Retail 659.49B, Gas 469.53B, E&P 281.45B, NBS 105.64B, Others 12.99B, eliminations -1.55T. Total 2.66T — [StockAnalysis](https://stockanalysis.com/quote/bkk/PTT/financials/metrics)
- PTT FY2025 EBITDA was 332,849 MB, down 16% — [Thairath](https://en.thairath.co.th/money/investment/stocks/2915360). 3Q26 EBITDA: Petchem & Refining 58,613 MB, Gas 16,526 MB — [Kaohoon](https://www.kaohooninternational.com/?p=594598)
- PTTEP FY2025 revenue by region, in USD: Thailand 5.39B, Other SEA 2.08B, Middle East 1.07B, Africa 250M, Other 56M, Corporate 56M, eliminations -340M — [StockAnalysis](https://stockanalysis.com/quote/bkk/PTTEP/financials/metrics). The company reports total revenue of THB 294,849m (about USD 8,970m), which is a different basis — [PTTEP](https://www.pttep.com/en/newsroom/press-releases/1147/pttep-announces-2025-operational-performance)
- OR FY2025: total 658,723 MB. Mobility revenue 597,451 MB with EBITDA 12,509 MB. Lifestyle revenue 25,092 MB with EBITDA 7,024 MB. Global EBITDA 1,279 MB (no revenue figure given) — [Kaohoon](https://www.kaohooninternational.com/markets/576670). The Global/other revenue line in the JSON is the remainder (36,180 MB) and is labelled as such
- TOP FY2024 revenue: refinery 388.10B, aromatics/LAB 24.24B, solvent 19.57B, lube base 18.53B, power 4.48B, ethanol 0.94B. No FY2025 data was available — [StockAnalysis](https://stockanalysis.com/quote/bkk/TOP/financials/metrics)
- BCP FY2025: Refinery & trading 416.91B, Marketing 364.45B, Natural resources 25.90B, Bio-based 17.84B, Power 3.56B, eliminations -322.58B. Total 507.57B. Geography: Thailand 330.95B, Singapore 108.19B, Norway 25.90B — [StockAnalysis](https://stockanalysis.com/quote/bkk/BCP/financials/metrics)
- BCP 9M2026 EBITDA: RMB 43,741 MB, Natural resources 17,199 MB, Power 4,696 MB, Trading 1,644 MB. Total 66,683 MB — [Mitihoon](https://www.mitihoon.com/?p=693115)
- IRPC reports a single segment. FY2025 geography: Thailand 230.90B, Singapore 19.03B, Others 29.64B. This basis differs from the 232,671 MB net sales the company reports — [StockAnalysis](https://stockanalysis.com/quote/bkk/IRPC/financials/metrics); [Naewna](https://www.naewna.com/business/948110)
- PTG FY2025: revenue 224,341 MB, of which Non-Oil 23,654 MB. Gross profit 17,489 MB, of which Non-Oil 37.1% (6,482 MB) — [Amarin](https://www.amarintv.com/spotlight/finance/539395); [Thaipost](https://www.thaipost.net/economy-news/954036/)
- BANPU FY2025 revenue in USD m: mining Indonesia 1,880, Australia 710, China/Mongolia 220, Thailand 49; US gas 913; thermal power US 684 and China 164; renewables 43; Future Tech 704; eliminations -91. Total 5,278 — [StockAnalysis](https://stockanalysis.com/quote/bkk/BANPUU/financials/metrics). Kaohoon puts mining at 2,770M (53%) — [Kaohoon](https://www.kaohooninternational.com/?p=577924)
- SPRC FY2025: revenue USD 7,317.8m, net profit USD 78.8m — [ThaiPR](https://www.thaipr.net/?p=3692782)

### Inferences
- In integrated groups (PTT, BCP), intersegment eliminations are very large. Revenue shares, especially for trading, overstate how much each line contributes to profit. EBITDA shares give a truer picture.

### Gaps
- No 56-1 One Report PDFs were read directly. The segment tables rely on StockAnalysis/S&P, so they are marked medium confidence.
- I found no FY2025 segment data for TOP, no business-line split for SPRC or IRPC, and no 9M2026 revenue split for any company.

## Dividend policy and frequency

### Takeaway
Stated policies were found for PTTEP (≥30%), TOP (≥25%), BCP (≥30%), PTG (≥30% of separate net profit), PTT (≥25%, from a 2021 document) and BANPU (about 50%, from a 2020 document). No policy text was found for OR, IRPC or SPRC.

### Cited Findings
- PTTEP pays at least 30% of net income after tax. Its FY2025 dividend was 8.75 baht (59% payout), and the 1H26 interim was 4.50 — [PTTEP](https://www.pttep.com/en/investor-relations/shareholder-information/dividend-policy-and-payments)
- TOP pays at least 25% of consolidated net profit. Its FY2025 dividend was 1.80 baht (about 28%) — [TOP AGM 2026](https://investor.thaioilgroup.com/storage/download/shareholders-meeting/agm2026/20260422-top-agm2026-minutes-en.pdf)
- BCP pays at least 30% of net profit after the legal reserve — [BCP factsheet](https://investor.bangchak.co.th/en/document/viewer/stream/203355/factsheet-q2-2026). FY2025 was 1.05 baht, paid as a final only — [BCP](https://investor.bangchak.co.th/storage/document/shareholder-meetings/agm2026/bcp-dividend-payment-en.pdf). The 1H26 interim was 3.00 baht (24%) — [BCP](https://investor.bangchak.co.th/storage/document/shareholder-meetings/agm2026/bcp-interim-dividend-payment-en.pdf)
- PTG pays at least 30% of separate net profit — [PTG IR](https://investor.ptgenergy.co.th/th/shareholder-information/dividend-information). FY2025 was 0.35 baht — [Thaipost](https://www.thaipost.net/economy-news/954036/)
- PTT's policy was at least 25% as of 2021 — [PTT AGM 2021](https://investor.pttplc.com/storage/content/downloads/shareholders-meeting/agm2021/20210527-ptt-agm-2021-minutes-en.pdf). FY2025 was 2.30 baht, including a 0.20 special — [Kaohoon](https://www.kaohooninternational.com/markets/578106). PTT has also committed to returning at least 57% to shareholders over three years under JUMP+, and paid a 1.40 interim for 1H26 — [Kaohoon](https://www.kaohooninternational.com/?p=595020)
- BANPU's policy was about 50% of consolidated net profit in 2020 — [Banpu](https://www.banpu.com/wp-content/uploads/2019/11/financial_statement_322_c469c608c0530bf990f3e7426503b901.pdf). It paid 0.18 baht for FY2025 from retained earnings despite a loss — [Kaohoon](https://www.kaohooninternational.com/?p=577924)
- OR paid 0.30 + 0.30 for FY2025 — [MarketLog](https://www.marketlog.com/symbol/or-xbkk/dividends)
- SPRC paid 0.15 + 0.30 for FY2025, and declared a 0.50 interim for 1H26 — [Kaohoon](https://www.kaohooninternational.com/?p=576908); [ThaiPR](https://www.thaipr.net/?p=3750458)
- IRPC paid 0.01 baht for each of FY2024 and FY2025, according to an aggregator — [Panphol](https://aio.panphol.com/stock/IRPC/dividend)

### Inferences
- The refiners (BCP, TOP, SPRC) raised their interim payouts in 2026 because of windfall margins. They will probably fall back as margins normalise, but that is not confirmed.

### Gaps
- No policy text was found for OR, IRPC or SPRC.
- The PTT and BANPU policies come from old documents. BANPU's NewCo policy is unknown.
- I could not confirm whether OR paid a 1H26 interim.

## Revenue and margin drivers

### Takeaway
Refiners (TOP, BCP, IRPC, SPRC) are driven by Market GRM/GIM and stock gains or losses. PTTEP depends on sales volume and its lagged, oil-linked gas price. OR and PTG depend on the marketing margin per litre, which is subject to state price controls, plus non-oil growth. BANPU depends on coal prices, Henry Hub and FX.

### Cited Findings
- IRPC 3Q26: Market GRM 16.47 $/bbl, diesel spread 65.80, PTF 1.87 — [Kaohoon](https://www.kaohooninternational.com/markets/594222)
- TOP 2Q26 GIM excluding stock effects was 23.9 $/bbl, up from 14.8 in 1Q26 — [Kaohoon](https://www.kaohooninternational.com/markets/588448)
- BCP 9M26: adjusted GRM 18.10 $/bbl, marketing margin 0.92 THB/l, hedging loss 15,242 MB — [Mitihoon](https://www.mitihoon.com/?p=693115)
- PTTEP's FY26 guidance is about 550 kboed, a gas price of 6.1–6.2 $/MMBTU, unit cost of 29–30 $/BOE and an EBITDA margin of about 70% — [Quartr](https://quartr.com/events/ptt-exploration-and-production-public-company-limited-pttep-q3-2026_FseYRVj0)
- BANPU's 2025 coal ASP fell 21% to 79.23 $/t on volume of 35.3 Mt. Gas prices rose 41%. FX loss was 144M USD — [Kaohoon](https://www.kaohooninternational.com/?p=577924)
- OR's Mobility EBITDA turned negative in 2Q26 because margins were squeezed — [Quartr](https://quartr.com/events/ptt-oil-and-retail-business-public-company-limited-or-q2-2026_F4NFKNKf)

### Inferences
- The 2026 Middle East and Strait of Hormuz disruption helped refiners and upstream producers. It hurt fuel retailers in 2Q26, when government price control pressured their margins.

### Gaps
- None significant.

## Notable 2026 developments

### Takeaway
2026 was a windfall year for refiners and upstream producers. PTT reported 9M net profit of 118,816 MB (+83.8%), IRPC 15,360 MB (from a loss), BCP 28,232 MB and SPRC USD 750.2m. Retailers had a weak 1H. Structural moves included PTT's Smart Exit and Project Genesis, BCP's acquisition of Chevron HK and start of its SAF unit, and the BANPU–BPP amalgamation.

### Cited Findings
- PTT: Smart Exit from EV manufacturing, Project Genesis selling 10–20% minority stakes, the GC–SCGC olefins tie-up, and a 10 Mtpa LNG target by 2030 — [Kaohoon](https://www.kaohooninternational.com/?p=595020)
- PTT's gas business was hit by the new gas price structure and a cut in the Tc charge from 1 Feb 2026 — [Nation](https://www.nationthailand.com/business/banking-finance/40066233)
- BCP completed the BHK acquisition on 30 Jun 2026 — [Bangchak](https://www.bangchak.co.th/en/newsroom/bangchak-news/1969/bangchak-reports-q2-2026-performance-saf-makes-its-first-contribution-reinforcing-core-business-performance)
- PTG cut its 2026 targets after the Hormuz closure — [Kaohoon](https://www.kaohooninternational.com/markets/589207). It lost 205 MB in 1Q26 and earned 96 MB in 3Q26 — [Share2Trade](https://www.share2trade.com/news/61173/)
- BANPU's NewCo planned to list in 3Q26 — [Amarin](https://www.amarintv.com/spotlight/finance/539893). Its 2Q26 profit was 49M USD after the amalgamation — [Quartr](https://quartr.com/events/banpu-public-company-limited-banpu-q1-2026_FtQxZOj6)

### Inferences
- The aggregator lists Banpu under the ticker BANPUU, which may be a post-amalgamation code. The price-feed script should check it.

### Gaps
- No 3Q26 results were found for BANPU.
- BANPU's FY2025 net loss differs between sources: USD 61.5m (Nation) versus USD 45.9m (Brand Buffet).
- The SET factsheet pages loaded but gave no dividend policy text.
