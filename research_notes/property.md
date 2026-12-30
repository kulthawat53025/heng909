# SET100 Property group: AMATA, AP, AWC, CPN, LH, MBK, SIRI, SPALI, WHA

JSON files are in `companies/<SYMBOL>.json`, and each one lists its own sources. These notes cover how the data was collected, the problems I hit, and the main findings. All nine are classified by SET as Property & Construction / Property Development (PROPCON/PROP). Several SET Listed Company Snapshots show this, e.g. [AMATA 6M2025](https://lssmedia.setlink.set.or.th/2025/6M/AMATA-6M68-ListedCompanySnapshot-EN.html), and Panphol lists MBK under "พัฒนาอสังหาริมทรัพย์" ([Panphol](https://aio.panphol.com/stock/MBK/sholder)).

## FY2025 revenue split and 9M2026

### Takeaway
I found a full FY2025 split in baht from company filings or IR pages for CPN, AMATA, WHA (normalized revenue plus share of profit), LH and AWC. For AP, SIRI, MBK and SPALI I found percentages only, plus one baht anchor for some. None of the nine had a full 9M2026 segment table I could reach, so I used 3Q2026 single-quarter splits where they exist (CPN, AWC).

### Cited Findings
- CPN FY2025 (THB m): rental & services 43,721, hotel 1,962, residential 4,351, others 2,975, total 53,009. 3Q26: 11,882 / 506 / 530 / 481, total 13,399. Source: [CPN IR](https://investor.centralpattana.co.th/en/results-and-reporting/performance-highlights).
- AMATA FY2025: real estate 8,703, utilities 4,545, rental 1,034, total 14,524. Backlog 21,131. Sources: [AMATA MD&A](https://core.shareinvestor.app/storage/downloads/amata/mdna/0617NWS020320262153211400E.pdf); [press release](https://amata.com/news/51-press-releases/1407-amata-posts-record-3-1bn-baht-profit-for-2025-as-investment-surge-continues).
- WHA FY2025 normalized revenue plus share of profit was 18,107.7, split as land 8,909.9, water 3,357.8, rental 2,178.2, sale of investment properties 1,602.0, power 1,385.7, other income 612.8 and mobility 61.2. Source: [WHA MD&A FY2025](https://core.shareinvestor.app/storage/downloads/wha/mdna/1107NWS260220260801344260E.pdf). Consolidated revenue was about 15.2bn ([InnovestX](https://www.innovestx.co.th/cafeinvest/research/company-analysis/earnings/wha-earnings-20260227)).
- LH FY2025: sales 13,131, rental & services 8,090, total revenues 23,200, share of profit from associates 3,201, net profit 3,716. Source: [LH IR](https://investor.lh.co.th/en/investor-info/financial-information/financial-highlights). Low-rise made up 87% of sales ([LH press release](https://investor.lh.co.th/en/updates/press-releases/477/land-and-houses-unveils-2026-business-plan-targeting-thb-15-billion-in-bookings-thb-17-billion-in-property-transfers-and-thb-99-billion-in-rental-property-revenue)).
- AWC FY2025: hospitality 12,813 (55%), commercial 9,602 (45%), total 23,065. The two segments do not add up to the total. Source: [SET snapshot](https://lssmedia.setlink.set.or.th/2025/YE/AWC-YE68-ListedCompanySnapshot-EN.html). 3Q26: hospitality 3,312, commercial 2,184 ([Posttoday](https://www.posttoday.com/smart-city/751969)).
- SPALI FY2025: real estate sales 23,713.62 (about 96% of the 24,772.16 total), of which low-rise about 79% and condo about 21%. JV share of profit 730.40. Source: [SPALI MD&A](https://spali.listedcompany.com/misc/mdna/20260225-spali-mdna-fy2025-en.pdf).
- AP FY2025: real estate 97.15%, services 2.85%, consolidated revenue 37,625.87. Source: [SET snapshot](https://lssmedia.setlink.set.or.th/2025/YE/AP-YE68-ListedCompanySnapshot-EN.html). Backlog: 42,755 total, split low-rise 21,544, JV condo 16,965, AP condo 4,246 ([AP IR](https://investor.apthai.com/en/home-preview)).
- SIRI FY2025: development 85%, services 10%, other 5%. Project sales 29,352, revenue 34,939.87. Source: [SET snapshot](https://lssmedia.setlink.set.or.th/2025/YE/SIRI-YE68-ListedCompanySnapshot-EN.html). Housing about 51% and condo about 49% ([Thairath](https://en.thairath.co.th/money/business_marketing/marketing_trends/2919584)).
- MBK FY2025: shopping center 32%, food 21%, finance 19%, hotel 15%, golf 5%, auction 5%, real estate and other 3%. Revenue 12,444.5, net profit 4,280. Source: [SET snapshot](https://lssmedia.setlink.set.or.th/2025/YE/MBK-YE68-ListedCompanySnapshot-EN.html).

### Inferences
- For WHA I used the company's own normalized "revenue and share of profit" basis because it is the only segment table that reconciles. The JSON says this clearly.
- For LH and AMATA, the "other" line is the arithmetic residual from the reported total, and the JSON notes say so.

### Gaps
- No 9M2026 segment tables for any of the nine.
- The AP 4Q2025 MD&A PDF returned no readable text, so I have no full-year low-rise/condo baht values for AP.
- I have no baht values per segment for MBK or SIRI.
- Fetches of set.or.th factsheets were blocked by bot protection. listedcompany.com IR hosts were blocked by the proxy when I tried curl.

## MBK: sector and businesses

### Takeaway
SET classifies MBK as Property Development. It is really a holding group whose businesses include shopping centers, rice through PRG, finance, hotels, golf and auctions. Much of its profit comes from associates.

### Cited Findings
- MBK's segments are shopping center, hotel & tourism, golf, real estate, food solution, finance, car/motorcycle auction and corporate support. Its index is SET/PROPCON/PROP. Source: [SET snapshot](https://lssmedia.setlink.set.or.th/2025/YE/MBK-YE68-ListedCompanySnapshot-EN.html).
- MBK holds 55% of PRG (Maboonkrong rice) and about 49% of Siam Piwat, which has an IPO under consideration. Source: [มิติหุ้น](https://www.mitihoon.com/?p=598196) (press report, not a filing).
- Major shareholders are PRG with 28.05% and TCAP with 23.01%. Source: [Panphol](https://aio.panphol.com/stock/MBK/sholder).
- In 2026 MBK took a 20.05% stake in VIH, set up a JV with ttb consumer for motorcycle hire purchase, and LLKGC (golf) became a subsidiary. 3Q26 net profit was 1,228 (+21%) and 9M was 3,790 (+19%). Source: [Panphol](https://aio.panphol.com/blog/27998).

### Inferences
- The MBK–PRG cross-holding and the large associate income make it hard to read MBK's core operating performance.

### Gaps
- I could not confirm that MBK holds THANI. THANI's top-10 shareholders as of 4 Mar 2026 are led by Thanachart SPV 1 (56.84%) and TCAP (10.10%), and MBK is not on the list ([Panphol](https://aio.panphol.com/stock/THANI/sholder)). This needs checking against MBK's 56-1.
- I found no numeric MBK dividend policy.

## Dividend policy and frequency

### Takeaway
Most of the nine have a minimum-payout policy of 35–40%. SIRI targets about 50%. AP is the exception, with a cap of no more than 50%. CPN, AWC and AP pay once a year. The other six pay twice.

### Cited Findings
- CPN pays at least about 40% of operating net profit and paid 2.40 for FY2025 ([CPN IR](https://investor.centralpattana.co.th/en/results-and-reporting/performance-highlights)).
- AWC pays at least 40% of consolidated normal net profit ([AWC](https://www.assetworldcorp-th.com/en/investor-relations/shareholder-information/dividend-policy-and-payment)).
- AMATA pays at least 40% of consolidated net profit and paid 0.35 + 0.75 for FY2025 ([AMATA](https://investor.amata.com/en/shareholder-info/dividend-information)).
- WHA pays at least 40% of separate net profit ([WHA FAQ](https://wha.listedcompany.com/faq.html); [SET profile](https://www.set.or.th/en/market/product/stock/quote/WHA/company-profile/information)). The investor.wha-group FAQ shows a 20% figure for subsidiaries.
- AP pays no more than 50% of consolidated net profit ([AGM 2025](https://uk.marketscreener.com/quote/stock/AP-THAILAND-13236729/news/AP-Thailand-Invitation-to-the-2025-Annual-General-Meeting-of-Shareholders-AGM-49393613/)).
- LH pays at least 40% ([LH FAQ](https://investor.lh.co.th/en/investor-info/faqs)).
- SIRI pays about 50% of consolidated net profit ([56-1 2024](https://assets.sansiri.com/o77site/pdf/investor/siri-ar-2024-en.pdf)).
- SPALI pays at least 35% of consolidated net profit ([Supalai IR](https://investor.supalai.com/en/shareholder-information/dividend-policy-payment)).
- Payment frequency and recent amounts come from Panphol's aggregated tables for [AP](https://aio.panphol.com/stock/AP/dividend), [LH](https://aio.panphol.com/stock/LH/dividend), [CPN](https://aio.panphol.com/stock/CPN/dividend), [SIRI](https://aio.panphol.com/stock/SIRI/dividend), [AWC](https://aio.panphol.com/stock/AWC/dividend) and [MBK](https://aio.panphol.com/stock/MBK/dividend).

### Inferences
- LH cut its 2026 interim to 0.08 from 0.13 a year earlier, which matches its weaker profit.

### Gaps
- There is no numeric policy for MBK.
- The AWC SET snapshot says its 0.08 dividend was "+6.7% YoY", but Panphol shows 0.08 in both years.

## 2026 developments

### Takeaway
Residential developers had a weak year. Across 34 listed developers, 9M2026 profit fell 15% while revenue rose 2%, under pressure from tight lending, high household debt and the late-September floods. The BOT extended LTV relaxation to mid-2027. Industrial estates depend on FDI and data-centre demand, but new land sales are behind target. Malls and hotels had a solid year on tourism.

### Cited Findings
- 34 listed developers: 9M2026 revenue +2%, net profit −15%, with launches being cut ([Bangkok Biz News](https://www.bangkokbiznews.com/business/property/1262686)).
- KKPS put 3Q26 presales for 10 developers at 48bn, down 11% YoY ([Kaohoon](https://www.kaohoon.com/news/874107)).
- 3Q26 results: SIRI net profit 1,258 (+25.7%), AP 1,207 (+4.6%), SPALI 833 (−28.7%), LH 818 (+4%). Banks remain strict on lending and floods delayed transfers ([Bangkok Biz News](https://www.bangkokbiznews.com/business/property/1261423)).
- The BOT extended the LTV relaxation by one year to 30 June 2027 ([BOT](https://www.bot.or.th/th/news-and-media/news/news-20260514.html)). The new rules took effect on 1 July 2026 ([BOT notice](https://www.bot.or.th/content/dam/bot/fipcs/documents/FPG/2569/ThaiPDF/25690131.pdf)).
- AMATA's 9M26 land pre-sales were about 605 rai, or 22% of its 2,800-rai target. Some data-centre clients are waiting for regulatory clarity ([InnovestX](https://www.innovestx.co.th/cafeinvest/th/articles/amata-earnings-20261117); [ThaiPR](https://www.thaipr.net/?p=3781741)). All of AMATA's 1Q26 land sales went to data-centre customers ([Kaohoon](https://www.kaohooninternational.com/?p=584470)).
- WHA's 1H26 land sales were about 504 rai (20% of target). 2Q26 profit fell 33% and 3Q26 profit rose 19.1% ([Kaohoon](https://www.kaohooninternational.com/?p=590700); [Kaohoon](https://kaohooninternational.com/markets/594637)).
- CPN's 3Q26 rental income hit a record for the fifth straight quarter at +10%, while residential fell 15% ([Kaohoon](https://www.kaohooninternational.com/markets/594153)). AWC's 3Q26 RevPAR rose 25.4% and it is preparing the AWR REIT ([Posttoday](https://www.posttoday.com/smart-city/751969)).

### Inferences
- Large developers with mostly low-rise portfolios, such as AP and SIRI, held up better than condo-heavy or regional-heavy names like SPALI in 3Q26.

### Gaps
- I found no specific 2026 mortgage rejection rate figure. Sources mention the rejection rate only in general terms ([The Standard](https://thestandard.co/thai-property-market-2026-survival/); [แนวหน้า](https://www.naewna.com/n/?p=163029)).
- I found no 2026 mall footfall figures apart from AWC's Asiatique visitors, which rose 38% over 9M.
