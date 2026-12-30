# SET100 consumer finance, asset management and media: AEONTS, BAM, JMT, KTC, MTC, SAWAD, TIDLOR, PLANB, VGI

JSON profiles are in `companies/<SYMBOL>.json`. All nine pass `json.load`. The notes below record sources, the period each figure covers, and where sources disagree.

## Revenue split (FY2025, with 9M2026 where available)

### Takeaway
Most companies have a usable FY2025 split from press summaries of their filings. The exceptions are MTC (no FY split found, so I used 3Q2026), AEONTS (FY split only partial, so I used 2QFY2025 percentages plus FY hire purchase and other income) and KTC (credit card and personal loan interest are split only for 3Q2026). BAM's split uses cash collections, not P&L revenue. For PLANB, only OOH vs engagement marketing is available; no split by media type was found.

### Cited Findings
- KTC FY2025: total revenue 27,695m, interest income 16,254m, fee income 6,513m, net profit 7,782m, credit cost 5.3% (6.1% in 2024), NPL 1.79% — [Kaohoon Intl](https://www.kaohooninternational.com/markets/574448). 3Q2026 interest: credit card 2,006m, personal loan 2,123m, total 4,142m. Leasing receivables fell 30.6% — [Kaohoon Intl](https://www.kaohooninternational.com/markets/592962)
- TIDLOR FY2025: revenue 23,533.1m, loan interest 18,190m, HP interest 1,140m, fees (insurance brokerage) 4,020m, credit losses 3,030m, NPL 1.5%, premiums 11,247.2m — [Kaohoon Intl](https://www.kaohooninternational.com/?p=577286), [Kaohoon Intl](https://www.kaohooninternational.com/markets/577440)
- MTC FY2025: revenue 30,739m, profit 6,723m, loans 183,222m, branches 8,673 — [ThaiPR](https://www.thaipr.net/?p=3694471). 3Q2026: revenue 8,370m, of which loan and HP interest was 8,188m — [Kaohoon](https://www.kaohoon.com/news/879748)
- SAWAD FY2025: interest and dividend income 16,460m, other revenue 2,835m — [stockanalysis](https://stockanalysis.com/quote/bkk/SAWAD/financials/income-statement/) (aggregator). The SET snapshot for 9M2025 puts interest at 85.17% of revenue — [SET snapshot](https://lssmedia.setlink.set.or.th/2025/9M/SAWAD-9M68-ListedCompanySnapshot-EN.html). Loan mix at 3Q2025: motorcycle HP 31%, car title 25%, land 25% — [Kaohoon column](https://www.kaohoon.com/column/807732)
- AEONTS FY2025 (Mar 2025–Feb 2026): consolidated revenue 21,775m; Thailand 19,822m, Cambodia 1,610m, Laos 151m — [One Report summary](https://investor.aeon.co.th/storage/download/shareholders-meeting/agm-2026/20260522-aeonts-agm-2026-summary-or2025-en.pdf). HP revenue 1,475m, other income 4,188m, Q4 bad debt recovery 677.4m — [Kaohoon search snippet](https://www.kaohoon.com/news/824266). 2QFY2025 revenue mix: personal loan 43.8%, card 31.4%, HP 6.7%, other 18.1% — [Kaohoon column](https://www.kaohoon.com/column/792733)
- BAM FY2025 collections: 17,857m, of which NPL 10,670m and NPA 7,187m — [Posttoday](https://www.posttoday.com/business/stockholder/738612). 9M2026 collections: 10,158m, of which NPL 6,258m and NPA 3,900m — [Posttoday](https://www.posttoday.com/business/751834)
- JMT FY2025: revenue 4,801.7m, of which purchased-receivables interest and gains were 4,270m, debt collection 225.5m and insurance 309.5m; ECL 891.4m — [Kaohoon Intl](https://www.kaohooninternational.com/markets/576817). Pre-elimination segment figures are also available — [stockanalysis](https://stockanalysis.com/quote/bkk/JMT/financials/metrics)
- PLANB FY2025: sales and services revenue 9,528m (total 9,610m), utilization 73.5%, VGI management revenue 50m — [Kaohoon Intl](https://www.kaohooninternational.com/markets/576888). OOH revenue 7,568m — [Panphol snippet](https://aio.panphol.com/stock/PLANB/fin/42568) (AI summary of the MD&A; fetching the page did not show it). 2Q2026 mix: OOH 76%, engagement 24% — [IR newsletter](https://investor.planbmedia.co.th/storage/content/downloads/ir-newsletter/20260818-planb-newsletter-vol02-2026-en.pdf)
- VGI FY2025/26 (Apr 2025–Mar 2026): advertising 1,949m (-19.3%), digital 1,620m (-1.6%), distribution 1,077m (-7.0%), total 4,646m; JMART impairment 1,200m; net loss 1,064m — [Panphol](https://aio.panphol.com/blog/20460), [Share2Trade](https://www.share2trade.com/news/55825/)

### Inferences
- Residual lines are arithmetic on sourced totals and are labelled as such in note_th: KTC "other" 4,928m, TIDLOR "other" 183.1m, MTC "other" 182m, PLANB engagement 1,960m, AEONTS card plus personal loan 16,112m.

### Gaps
- No FY2025 baht split by product for KTC (card vs personal loan) or AEONTS. No split by media type for PLANB. No loan-mix table for MTC or TIDLOR. No 9M2026 revenue split for most companies apart from BAM.
- kaohoon.com pages, hoonvision and the infoquest article pages returned errors, so for those I relied on search snippets.
- The Panphol "fin" pages gave inconsistent data, including negative revenue and wrong years. I did not use those pages, only Panphol blog summaries that matched other sources.

## Dividend policy and practice

### Takeaway
Six companies have a policy or practice I could source. PLANB pays at least 50% of separate net profit. BAM pays at least 40%. KTC's formal policy is about 40%, though management cites about 55%. SAWAD targets 40% per a broker. AEONTS has averaged a 44.6% payout. MTC pays about once a year at a low payout. I found no formal policy for TIDLOR, JMT or VGI.

### Cited Findings
- PLANB policy is at least 50% of separate net profit. It paid 0.2109 baht for FY2025 (interim 0.1674 plus final 0.0435, an 87.7% payout) and 0.0435 interim for 6M2026 — [PLANB IR](https://investor.planbmedia.co.th/en/shareholder-info/dividend-policy-and-payment), [Kaohoon Intl](https://www.kaohooninternational.com/markets/588523)
- BAM policy is at least 40% — [Thansettakij](https://www.thansettakij.com/finance/stockmarket/626018). It paid 0.50 baht for FY2025 (about 90% payout) and is studying two payments a year from 2027 — [InfoQuest](https://www.infoquest.co.th/?p=588157)
- KTC policy is about 40% (adopted 2003) — [KTC FAQ page](https://www.ktc.co.th/en/investor-relations/publications-webcast/faq). Management said it will keep about 55% — [Kaohoon](https://www.kaohoon.com/finance/833361)
- SAWAD paid 0.35 plus 0.35 baht for FY2025, a 23% payout against a 40% target — [InnovestX](https://www.innovestx.co.th/cafeinvest/th/articles/sawad-earnings-20260302)
- AEONTS paid 2.55 plus 2.95 baht for FY2025 (44% payout; 3-year average 44.6%) — [One Report](https://investor.aeon.co.th/storage/download/shareholders-meeting/agm-2026/20260522-aeonts-agm-2026-summary-or2025-en.pdf). It declared a 3.00 baht interim for 1HFY2026 — [Kaohoon snippet](https://www.kaohoon.com/news/870155)
- MTC paid 0.29 baht annually for FY2025 — [Mitihoon](https://www.mitihoon.com/?p=635398). Its FY2020 payout was 15.01% — [Thansettakij](https://www.thansettakij.com/finance/476697)
- TIDLOR paid interims of 0.34 baht (Dec 2025, 93.79% of separate profit) and 0.69 baht (Jun 2026), and announced a buyback of up to 2,400m baht — [Mitihoon](https://www.mitihoon.com/2025/11/26/597553/), [Posttoday](https://www.posttoday.com/business/stockholder/742750)
- JMT paid 0.24 plus 0.43 baht for FY2025 — [ThaiPR](https://www.thaipr.net/?p=3692753)

### Gaps
- No written policy found for TIDLOR, JMT, MTC or VGI. The KTC dividend table is an image, so its payment frequency is unconfirmed. Whether VGI paid a dividend for FY2025/26 is unconfirmed.

## Notable 2026 developments

### Takeaway
The lenders mostly grew profit through 9M2026, helped by lower funding costs: TIDLOR +18.8%, MTC +14.7%, SAWAD +13%, and KTC 9M 6,521m with Q3 +8.9%. Asset quality is the watch point, especially for MTC. AEONTS is the exception, with 1HFY2026 profit down 8.2%. JMT is still weak, with 9M profit down 11.1%. PLANB's big move was buying 11.01% of COM7. VGI has recovered from its FY2025/26 loss.

### Cited Findings
- TIDLOR: 9M 4,635.1m, NPL 1.63%, loans 116,011.2m, cost of funds 2.0%, NIM 16.4% — [Thansettakij](https://www.thansettakij.com/finance/673167), [InfoQuest](https://www.infoquest.co.th/?p=676268)
- MTC: Q3 1,941m, NPL 2.63%, Stage 2 7.85%, credit cost 2.6%; loan growth guidance cut to 7% — [Panphol/ASPS](https://aio.panphol.com/blog/27463), [Kaohoon](https://www.kaohoon.com/news/880487)
- KTC: cash advance fee cut from 3.0% to 2.5% from 1 Jul 2026; cooperation with SAM from 1 Sep 2026; 2027 loan growth target 1–2% — [KTC FAQ](https://www.ktc.co.th/en/investor-relations/publications-webcast/faq)
- SAWAD: 9M attributable profit 4,174m — [Kaohoon](https://www.kaohoon.com/news/881888). Including minorities, 9M profit was 4,592m — [WealthyThai](https://www.wealthythai.com/th/updates/banking/54080). It issued its first 10-year bond — [InfoQuest](https://www.infoquest.co.th/?p=681001)
- BAM: 9M profit 652m, cost of funds 3.03%, social bond of 4,500m, five JV AMCs planned by 2Q2027 — [Kaohoon](https://www.kaohoon.com/news/880074)
- JMT: Q3 profit 231.8m, below consensus — [Kaohoon](https://www.kaohoon.com/news/879753), [Panphol/BLS](https://aio.panphol.com/blog/27442)
- PLANB: COM7 stake for about 7,219m baht; Q3 profit 320m — [Thansettakij](https://www.thansettakij.com/finance/663627), [Kaohoon](https://www.kaohoon.com/news/880634)
- VGI: 6M FY2026/27 attributable profit 389m vs 123m a year earlier — [Settrade F45](https://www.settrade.com/th/news-and-articles/news/107818101?symbol=VGI)

### Inferences
- SAWAD's profit figures differ because some sources report profit including minority interests and others report attributable profit. Both are noted in the JSON.

### Gaps
- I found no reliable 2026 source on VGI's Kerry Express (KEX) exposure.
- AEONTS 3QFY2026 (Sep–Nov 2026) results were not yet published.
