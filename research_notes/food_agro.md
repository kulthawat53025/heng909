# SET100 food, beverage, agribusiness and gloves: BTG, CBG, CPF, ICHI, M, OSP, TFG, TU, STA, STGT

JSON profiles are in `companies/<SYMBOL>.json`. The generator script is at /home/claude/set100/scripts_food/write_food.py. Sources tried: company IR pages and One Reports (BTG worked; CPF results deck worked), SGX filings for STA and STGT, SET factsheet and Listed Company Snapshot pages (the factsheet for CBG had no revenue structure or dividend policy), Kaohoon International, Thansettakij, Dailynews, Nation, SeafoodSource, and stockanalysis (aggregator, used for TU and CBG segment values). The SeafoodSource TU 3Q26 page failed to load (client error).

## FY2025 revenue split (and 9M2026 if available)

### Takeaway
Full FY2025 segment tables in baht came from company filings for CPF and BTG only. TU and CBG values come from an aggregator. OSP has percentages only, and TFG and STA have partial splits. No brand split for M was found. A clean 9M2026 split was not found for any of the ten; 3Q2026 quarterly figures are used where available.

### Cited Findings
- CPF FY2025 sales 571,135m THB: Thai livestock 194,789; Thai aqua 23,206; overseas livestock 315,406; overseas aqua 37,734. Feed 131,058 / farm 308,851 / food 131,226. Thailand domestic 186,174, Thai export 31,821, Vietnam 101,341, China 43,959, others 207,840. — [CPF FY2025 results deck](https://www.cpfworldwide.com/storage/public_present/pdf_en_CPF_FY2025_Results%20Final_1772705279.pdf)
- CPF 3Q26 sales 149,120m (+8%), Vietnam 27,656m (+21%), China 12,010m (+12%), Thailand domestic 48,977m (+3%), international 67%. — [Kaohoon](https://kaohooninternational.com/markets/594586)
- TU FY2025 segment revenue before eliminations: ambient 79.38bn, frozen & chilled 45.75bn, petcare 23.42bn, value-added & others 17.40bn, eliminations -33.23bn, total 132.72bn. — [stockanalysis](https://stockanalysis.com/quote/bkk/TU/financials/metrics) (aggregator, not checked against the filing)
- TU 3Q26: ambient 17.9bn (+3.9%), total about 35.7bn (+3.4%). — [SeafoodSource (snippet)](https://www.seafoodsource.com/news/business-finance/thai-union-posts-record-q3-sales-despite-weaker-frozen-seafood-demand); [Mitihoon](https://www.mitihoon.com/?p=691708)
- CBG FY2025 total revenue 22.04bn; domestic 17.89bn (+17%); overseas 4.14bn (-26%); third-party distribution 8.94bn (+17%). — [Kaohoon](https://www.kaohooninternational.com/markets/577534). Own-brand 11.85bn, distribution 8.95bn, OEM 245m. — [stockanalysis](https://stockanalysis.com/quote/bkk/CBG/financials/metrics/)
- OSP 2025 structure: beverages 84%, personal care 11%, others 5%. — [Thansettakij](https://www.thansettakij.com/business/652402). Sales 25,561m (-5.6%), international beverage 6,493m (+4.8%). — [Kaohoon](https://www.kaohooninternational.com/markets/577911). 3Q26: domestic beverage 3,809m, international 859m, personal care 796m, total 5,741m. — [Kaohoon](https://kaohooninternational.com/markets/594494)
- M: FY2025 revenue 15,421m (-2.5%), net profit 838m. — [Thansettakij](https://www.thansettakij.com/business/marketing/652502). 9M26 sales 12,460m (+11.1%); Bonus Suki is 13% of revenue with 48 outlets. — [Thansettakij](https://www.thansettakij.com/business/673752); [Nation](https://www.nationthailand.com/business/corporate/40073780)
- ICHI FY2025 sales 8,086.2m: domestic 7,399.6m (91.51%), export 686.6m (8.49%). DKSH accounts for 78.1% of revenue. — [Ichitan](https://www.ichitangroup.com/en/businesses/business-overview)
- BTG FY2025 segments (One Report): agro 31,874.1; consumer food 35,500.4; non-package meat 9,286.2; co/by-products 13,589.1; livestock 5,637.7; pet 2,659.8; new/other 94.5; international 9,082.9; export 14,645.8 (sum 122,370.4). Geography: Thailand 97,359.2; SEA 10,864.3; other Asia 7,407.1; Europe 5,993.8; others 746.0. — [BTG One Report 2025](https://btg.listedcompany.com/misc/one-report/2025/20260319-btg-one-report-2025-en.pdf)
- TFG 3Q26: retail 9,543.78m (46.72%), poultry 4,699.48m, swine 2,895m, feed 2,883m, total 20,425.67m. — [Kaohoon](https://www.kaohooninternational.com/?p=594480). 1Q26 shares: retail 45.28, poultry 23.29, swine 14.95, feed 14.46, other 2. FY2025 revenue 73,357m, NP 7,440m. — [Thairath](https://en.thairath.co.th/money/investment/stocks/2946959)
- STA FY2025: NR 89,617.9m (1,415,715 t), gloves 23,778.8m, total 113,477.8m. Regions: China 52%, other Asia 13%, domestic 13%, Americas 12%, Europe 8%. — [European Rubber Journal](https://www.european-rubber-journal.com/article/2098971/rubber-volumes-lift-sri-trang-q4-revenue-but-full-year-loss-widens). 3Q26 NR 23,441.9m (79.4%) of 29,519.7m. — [Kaohoon](https://kaohooninternational.com/markets/594409)
- STGT FY2025 revenue 23,890.3m, 37,102m pieces, ASP USD 19.44/1,000. No regional split in the MD&A. — [STGT MD&A FY2025](https://links.sgx.com/1.0.0/corporate-announcements/ZC05QAFQR48KPNGV/875409_E%20STGT%20YE.25%20MDA.pdf). Gloves 99.6% of revenue. — [SET snapshot 3M2025](https://lssmedia.setlink.set.or.th/2025/3M/STGT-3M68-ListedCompanySnapshot-EN.html)

### Inferences
- The CBG Kaohoon figure of "domestic branded 17.89bn" appears to be total domestic revenue, because 17.89 + 4.14 = 22.03 ≈ total. The JSON treats it as geography.
- The TU aggregator segment figures are on a pre-elimination basis. The ambient figure (79bn) is much larger than the sum of the quarterly MD&A category figures (~63bn), so the website should label the basis clearly.

### Gaps
- M brand split (MK, Yayoi, LCS). Needs the 56-1 One Report 2025.
- Tea vs non-tea split for ICHI. OSP baht values by segment for FY2025. TFG and STGT full-year segments and country splits. STA product split (TSR/RSS/latex).
- A complete 9M2026 split for every company.

## Dividend policy and payment frequency

### Takeaway
All ten pay dividends. Stated minimum payouts range from 30% (CPF, BTG) to 60% (OSP). TFG and STA policy text was not found.

### Cited Findings
- CPF: semiannual, not less than 30% of consolidated net profit. FY2025 dividend 1.00 + 0.25 = 1.25. — [CPF deck](https://www.cpfworldwide.com/storage/public_present/pdf_en_CPF_FY2025_Results%20Final_1772705279.pdf)
- TU: payout ratio of at least 50%. FY2025 dividend 0.35 + 0.35 = 0.70, a 57.7% payout. — [Thai Union](https://thaiunion.com/newsroom/business-and-finance-news/thai-unions-gross-profit-margin-for-fy2025-reaches-all-time-high-of-189-with-earnings-per-share-grow)
- CBG: not less than 40% of net profit after tax. FY2025 dividend 0.70 + 0.60. — [Settrade](https://www.settrade.com/th/equities/quote/CBG/company-profile/profile); [Panphol](https://aio.panphol.com/stock/CBG/dividend)
- OSP: at least 60% of consolidated NP. FY2025 dividend 0.40 + 0.40. — [Osotspa](https://osotspa.com/en/investor-relations/shareholder-info/dividend-policy-and-payments); [Naewna](https://www.naewna.com/business/961499)
- M: not less than 50%, mainly on a consolidated basis. FY2025 dividend 0.50 + 0.50 = 1.00, which is above EPS. — [MK IR](https://investor.mkrestaurant.com/en/shareholder-info/dividend-information); [Thansettakij](https://www.thansettakij.com/business/marketing/652502)
- ICHI: not less than 40%. The 2H25 dividend was first proposed at 0.60, then cut to 0.55 and approved at that level. 1H25 dividend 0.55. — [Ichitan policy](https://www.ichitangroup.com/en/investor-relations/shareholder-info/dividend-policy-and-payments); [Kaohoon](https://www.kaohooninternational.com/markets/581567)
- BTG: at least 30% of standalone NP; interim dividends allowed. FY2025 dividend 1.50 paid once. — [One Report](https://btg.listedcompany.com/misc/one-report/2025/20260319-btg-one-report-2025-en.pdf); [Kaohoon](https://www.kaohooninternational.com/markets/577760)
- TFG: for FY2025, three interims (0.075, 0.225, 0.10) plus a final 0.30, total 0.70. 2026 interim 0.10 paid 11 Dec 2026. — [Kaohoon](https://www.kaohooninternational.com/?p=576823); [Kaohoon 3Q26](https://www.kaohooninternational.com/?p=594480)
- STA: 0.50 from retained earnings despite the FY2025 loss; a 1H26 interim of 0.50 was paid in Sep 2026. — [Kaohoon](https://www.kaohooninternational.com/markets/577411); [SGX](https://links.sgx.com/1.0.0/corporate-announcements/TH9NH2JKL64T4FVB/895a32904fd2631a59668493e06a94081faa127dc99ad2a8b6c48b02568666a4)
- STGT: at least 50% of standalone NP. FY2025 dividend 0.50 from retained earnings despite a loss. — [STGT](https://www.sritranggloves.com/en/investor-relations/shareholder-information/dividend-policy-and-payment)

### Inferences
- M, ICHI, STA and STGT paid at or above earnings in FY2025, so cash reserves or retained earnings supported those payouts.

### Gaps
- Policy text for TFG and STA. In the SGX search snippet, the issuer for the 1H26 interim was not clearly shown as STA, so this needs a recheck.

## Revenue and margin drivers

### Takeaway
The protein producers (CPF, BTG, TFG) move with pig and chicken prices and feed costs. The beverage makers (CBG, OSP, ICHI) depend on the 10-baht energy-drink price point and on aluminium, glass, gas and sugar costs. TU depends on tuna and shrimp costs, US tariffs and FX. STA and STGT follow rubber prices, glove ASPs and the baht.

### Cited Findings
- CPF 3Q26 GPM fell to 13.0% from 17.0% on feed costs. Normal profit 3Q26 was 1.2bn (-81% YoY), with weak China pig prices. — [Kaohoon](https://kaohooninternational.com/markets/594586); [InnovestX](https://www.innovestx.co.th/cafeinvest/th/articles/cpf-earnings-20261116)
- CBG 3Q26 GPM 24.2% vs 25.6%, hit by aluminium and gas costs. — [Kaohoon](https://kaohooninternational.com/markets/594736); [KGI via Kaohoon](https://www.kaohooninternational.com/markets/592871)
- OSP GPM above 40% for the first time in 2025; consolidating plants saved about 300m. — [Naewna](https://www.naewna.com/business/949372); [Kaohoon](https://www.kaohooninternational.com/?p=590424)
- STGT ASP rose 6.5% in USD but fell 0.8% in THB as the baht appreciated about 6.9%. — [STGT MD&A](https://links.sgx.com/1.0.0/corporate-announcements/ZC05QAFQR48KPNGV/875409_E%20STGT%20YE.25%20MDA.pdf)
- STA: SICOM TSR20 averaged 228.5 USc/kg in 3Q26, up 34.2% YoY. — [Kaohoon](https://kaohooninternational.com/markets/594409)

### Inferences
- BTG's FY2025 profit (+171%) was driven by a pig-price spike, so it is a high base. 1Q26 profit fell 47%, which supports reading it that way.

### Gaps
- No company-level sensitivity figures (for example, profit per 1 THB/kg change in pig price) were sourced.

## 2026 developments

### Takeaway
2026 split the group. CPF and BTG had soft pig prices. TFG, OSP and STA saw strong profit recoveries. M grew sales with lower margins. STGT turned around after the flood.

### Cited Findings
- CPF 1Q26 NP 4.875bn (-43% YoY); 3Q26 NP 5,227m, helped by about 4.2bn of one-off gains. — [CPF](https://www.cpfworldwide.com/en/media-center/corporate-CPF-Reports-Q1-2026-Net-Profit); [Kaohoon](https://kaohooninternational.com/markets/594669)
- BTG 1Q26 NP -47%; 3Q26 NP 1,300.6m (+11.5%). — [Kaohoon](https://www.kaohooninternational.com/?p=582611); [Kaohoon](https://www.kaohooninternational.com/markets/594339)
- TFG 3Q26 NP 2,024.5m (+18.8%); stores 787. — [Kaohoon](https://www.kaohooninternational.com/?p=594480)
- OSP 3Q26 NP 946m (+35.1%). — [Kaohoon](https://kaohooninternational.com/markets/594494)
- CBG 3Q26 NP 692m (+12%). — [Kaohoon](https://kaohooninternational.com/markets/594736)
- ICHI 3Q26 NP 374.6m (+4.5%); Hon Chuan JV plant started Nov 2026; Rampatec fertilizer JV expected May 2027. — [Kaohoon](https://kaohooninternational.com/markets/594595)
- STA 9M26 NP 2,035.3m vs a loss a year earlier. — [Kaohoon](https://kaohooninternational.com/markets/594409)
- STGT 3Q26 NP 325m, GPM 12.2%. — [Kaohoon](https://www.kaohooninternational.com/markets/594343)
- M 1Q26 NP 163m (-30.1%); 9M26 sales +11.1%. — [Thansettakij](https://www.thansettakij.com/business/658988)

### Inferences
- In this group, 2026 earnings track protein prices and input-cost relief more than sales growth.

### Gaps
- 9M2026 net profit totals for most companies (only quarterly figures were sourced). The SET sector labels for M (Food & Beverage) and STA (Agribusiness) come from prior knowledge and were not checked on set.or.th. STGT was confirmed as Consumer Products / Personal Products & Pharmaceuticals on the SET factsheet.
