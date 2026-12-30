# Construction services, construction materials, packaging (CK, STECON, STPI, SCC, TASCO, TOA, SCGP)

JSON files: companies/CK.json, STECON.json, STPI.json, SCC.json, TASCO.json, TOA.json, SCGP.json (all validated).

## Revenue split by segment and geography

### Takeaway
I got segment tables with baht values from company filings for SCC and STECON, plus TASCO's main lines. SCGP, TOA and STPI have only percentage splits. For CK I found no FY2025 segment table and used the 1Q2026 split (construction is 98.74% of revenue). Geography is available only for SCC.

### Cited Findings
- SCC FY2025 revenue by business, before eliminations (THB m): SCGC 209,313; Smart Living + Distribution & Retail 131,813; SCGP 124,374; Cement & Green Solutions 82,723; SCGD 22,676. Consolidated sales were 496,925, down 3%. — [SCC 4Q25 analyst presentation](https://scc.listedcompany.com/misc/presentations/20260129-scc-analyst-conference-4q2025.pdf); the same figures appear on [stockanalysis](https://stockanalysis.com/quote/bkk/SCC/financials/metrics)
- SCC FY2025 sales by geography: Thailand 53%, ASEAN excluding Thailand 29% (Vietnam 9%), rest of world 18%. — [SCC 4Q25 presentation](https://scc.listedcompany.com/misc/presentations/20260129-scc-analyst-conference-4q2025.pdf)
- SCGP FY2025 revenue structure: packaging paper 38%, fiber packaging 25%, polymer packaging 13%, fibrous 19%, recycling 5%. Total was 124,374 (down 6%). — [SCGP snapshot FY25](https://investor.scgpackaging.com/storage/downloads/company-snapshot/20260310-scgp-company-snapshot-fy25-en.pdf). IPB revenue was 95,221 (down 5%). — [SCGP One Report 2025](https://investor.scgpackaging.com/storage/content/or/year-2025/document/20260316-scgp-operating-en.pdf)
- SCGP 3Q26: IPB revenue 25,323 (up 8%); FB revenue 6,676 (up 11%), with FB net profit of 59. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/593278)
- TOA FY2025: decorative 62.7%, non-decorative 34.9%, other 2.4%. Sales were 21,589.3 (up 2.1%) and net profit 2,917 (up 52%). — [SET snapshot TOA](https://lssmedia.setlink.set.or.th/2025/YE/TOA-YE68-ListedCompanySnapshot-EN.html)
- TASCO FY2025: asphalt 92.09% (25,086), construction 6.89% (1,876), others 1.02%. Total revenue was 27,240, on about 1.2 Mt sold. — [SET snapshot TASCO](https://lssmedia.setlink.set.or.th/2025/YE/TASCO-YE68-ListedCompanySnapshot-EN.html); [InfoQuest](https://www.infoquest.co.th/?p=570969)
- STECON FY2025: total revenue 33,779, made up of construction contracts 33,088, sales and services 306, rental 77 and dividend income 222. — [Share2Trade](https://www.share2trade.com/news/53012/)
- STPI FY2025: fabrication 49.97%, sales and services 30.74%, electricity 10.77%, rental 3.87%, other 4.65%. — [SET snapshot STPI](https://lssmedia.setlink.set.or.th/2025/YE/STPI-YE68-ListedCompanySnapshot-EN.html)
- CK 1Q26: construction revenue 12,163, which is 98.74% of total; share of profit from associates 296. — [Kaohoon](https://www.kaohoon.com/news/832031). 3Q26: construction revenue about 11.6bn (up 6%), TTW dividend 232, gain of about 300 on selling 200m BEM shares. — [Panphol](https://aio.panphol.com/blog/28444), [Kaohoon/Krungsri](https://www.kaohoon.com/news/881796)
- Backlog: CK 146,300 at end-2Q26. — [Thansettakij](https://www.thansettakij.com/pr-news/real-estate/666939). STECON about 100bn in mid-2025. — [InfoQuest/KGI](https://www.infoquest.co.th/2025/528327)
- STPI's sector is Property & Construction / Construction Services. — [Gapfocus](https://stock.gapfocus.com/detail/STPI); the [Panphol](https://aio.panphol.com/stock/STPI) label agrees

### Inferences
- SCC segment shares in the JSON are computed on the pre-elimination total (570,899), not on consolidated revenue.

### Gaps
- No country split for CK, STECON, STPI, TASCO, TOA or SCGP. TASCO's snapshot only says Thailand is the main market.
- No CK FY2025 split by project type. The One Report PDF was not reachable, and the SET snapshot URL for CK returned an error.
- STECON government vs private split: a Panphol oppday summary claims 95/5, but its revenue figures don't match STECON's financials, so I did not use it.

## Dividend policy and frequency

### Takeaway
Only SCGP's written policy was confirmed: at least 20% of consolidated net profit. For the others I record recent practice only.

### Cited Findings
- SCGP's policy is not less than 20% of consolidated net profit. It paid 0.60 for FY2025 (0.25 interim + 0.35 final). — [SCGP IR](https://investor.scgpackaging.com/en/shareholder-information/dividend-payment), [Investing](https://th.investing.com/equities/scg-packaging-plc-dividends)
- SCC paid 5.00 for FY2025 (2.50 + 2.50), a 43% payout. — [SCC presentation](https://scc.listedcompany.com/misc/presentations/20260129-scc-analyst-conference-4q2025.pdf), [Prachachat](https://www.prachachat.net/finance/news-1984201)
- TOA paid 0.75 for FY2025 (0.36 + 0.39). — [Thaipost](https://www.thaipost.net/public-relations-news/954882/)
- TASCO paid 0.80 interim (Dec 2025) + 0.20 final (Apr 2026), plus a 0.30 interim after 3Q26. — [ThaiPR](https://www.thaipr.net/?p=3663722), [Panphol](https://aio.panphol.com/stock/TASCO/dividend), [Kaohoon](https://www.kaohoon.com/news/880602)
- CK paid 0.45 for FY2025 (0.20 + 0.25). — [Panphol MD&A extract](https://aio.panphol.com/stock/CK/fin/22569)
- STECON paid 0.55 for FY2025 in one payment. — [Share2Trade](https://www.share2trade.com/news/53012/)
- STPI's last dividend was paid in 2020. — [Panphol](https://aio.panphol.com/stock/STPI/dividend)

### Gaps
- No written dividend policy found for SCC, TOA, TASCO, CK, STECON or STPI. I did not fill these in from memory.

## Revenue and margin drivers; 2026 developments

### Cited Findings
- SCC: SCGC took a 3,477 inventory loss and 5,300 in restructuring costs (NocNoc closed). Adjusted profit was 4,962. The 2026 target is revenue above 500bn, and LSP is due by end-2027. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/577394), [Thairath](https://en.thairath.co.th/money/investment/stocks/2910891)
- TASCO 3Q26: revenue 9,511 (up 45.8%), net profit 447 (up 148%). Regional asphalt supply was tight, and exports to Vietnam and Malaysia rose. 9M26: revenue 24,754, net profit 1,326. — [Kaohoon](https://www.kaohoon.com/news/880602), [Thansettakij](https://www.thansettakij.com/finance/673628)
- TOA 9M26: revenue 16,850 (up 4%), net profit 2,329 (up 12%). 3Q26: net profit 658 (down 4.2%), gross margin 37.7%, with higher raw-material costs. — [Marketeer](https://marketeeronline.co/archives/500600)
- STECON 3Q26: revenue 11,561.9 (up 53.4%) from data centers, rail and clean energy. 9M26 net profit was 1,640.2. Two sources disagree on 3Q net profit: [Kaohoon](https://kaohoon.com/news/881006) gives 386.91 and [Share2Trade](https://www.share2trade.com/news/61229) gives 381.9.
- STPI: 1Q26 net profit 24.53 (down 80%) after the rig-decommissioning work ended; 3Q26 net profit 48. It plans an RO/PP capital raise of about 1.25bn at 5.55 for data centers and clean energy. — [Kaohoon](https://www.kaohoon.com/news/832189), [Panphol](https://aio.panphol.com/blog/28230)

### Gaps
- No SCC 9M2026 consolidated figures were collected.
- Panphol "AiO" pages are AI summaries with obvious errors (repeated identical numbers across quarters), so I used them only where the text quotes company documents. That is why CK confidence is low.
