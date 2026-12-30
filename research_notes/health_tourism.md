# SET100 Health Care and Tourism: BCH, BDMS, BH, CHG, PR9, CENTEL, ERW, MINT

JSON files are in `companies/<SYMBOL>.json`. All eight pass json.load.

## Revenue split (FY2025, plus 9M2026 where available)

### Takeaway
PR9 has the fullest split: Thai/international, OPD/IPD and payor, all from its FY2025 MD&A. BCH (general vs social security), CENTEL (hotel vs food), MINT (hotels vs food, including 9M2026 values) and BH (Thai/non-Thai %) have usable splits from the press. BDMS and CHG only give hospital vs other revenue in baht. ERW gives tier shares for 6M2025 only, plus 3Q2026 values.

### Cited Findings
- BDMS FY2025: operating income 113,206m baht, hospital revenue 107,514m. Thai patient revenue +3%, international +5% (+11% excluding Cambodia). 1H2025 mix was Thai 71% / international 29%. — [Kaohoon](https://www.kaohooninternational.com/markets/577916); [Investing.com](https://ng.investing.com/news/company-news/bdms-q2-2025-presentation-revenue-up-4-net-profit-rises-5-amid-international-growth-93CH-2066266)
- BDMS 9M2026: operating income 86,638m (+3%), net profit 11,843m (-3%). — [PPTV](https://www.pptvhd36.com/news/Wealth/287203)
- BH FY2025: total revenue 25,449m, hospital revenue 25,134m. Non-Thai patients were 65.6% of hospital revenue. In 2Q2025 the Middle East was 23% of net patient revenue. — [Kaohoon](https://www.kaohooninternational.com/markets/577281); [Investing.com](https://ng.investing.com/news/company-news/bumrungrad-hospital-q2-2025-slides-record-ebitda-margin-despite-revenue-decline-93CH-2040224)
- BCH FY2025: general patients 7,763.8m (-2.1%), social security 4,149m (+6.7%) at 12,000 baht per RW, total 12,025.4m. — [Kaohoon](https://www.kaohooninternational.com/markets/578050)
- CHG FY2025: hospital revenue 8,346.9m, total 8,417.3m. General patients +4%, SSO -6%, other government schemes +22%. No baht values for these. — [Kaohoon](https://www.kaohooninternational.com/markets/578053)
- PR9 FY2025: medical revenue 5,276.6m.
  - By nationality: Thai 3,916.3m (74%), international 1,360.3m (26%, +73%).
  - By service: OPD 2,862.0m, IPD 2,414.6m.
  - By payor: self-pay 61%, insurance 24%, corporate contract 15%.
  - [PR9 MD&A](https://pr9.listedcompany.com/misc/mdna/20260218-pr9-mdna-fy2025-en.pdf)
- CENTEL FY2025: hotel core revenue 12.02bn baht, food 12.98bn. 3Q2026: hotel 2,822m, food about 3.3bn, total 6,213m. — [Kaohoon](https://www.kaohooninternational.com/markets/577797); [Kaohoon 3Q26](https://www.kaohooninternational.com/markets/594614)
- ERW: 6M2025 shares were luxury 35%, midscale 27%, economy 13%, HOP INN 25%. FY2025 revenue was 7,940m. 3Q2026: luxury/midscale/economy 1,471m, HOP INN 530m. — [SET snapshot](https://lssmedia.setlink.set.or.th/2025/6M/ERW-6M68-ListedCompanySnapshot-EN.html); [Quartr](https://quartr.com/events/the-erawan-group-public-company-limited-erw-q4-2025_FtvaDloI); [Kaohoon](https://kaohooninternational.com/markets/594590)
- MINT FY2025: core revenue 165,513m, split 80% hotels / 20% food. Minor Hotels core revenue was 133.2bn. 9M2026: hotels 101,358m, food 25,749m. — [Quartr Q4](https://quartr.com/events/minor-international-public-company-limited-mint-q4-2025_FtJ6emCz); [Minor Hotels](https://media.minorhotels.com/en-GLO/261504-minor-hotels-delivers-32-profit-growth-in-2025/); [Quartr Q3](https://quartr.com/events/minor-international-public-company-limited-mint-q3-2026_FtJ6emCa)
- Hospital 3Q/9M2026 revenue and profit for BDMS, BH, BCH, CHG and PR9. — [Posttoday](https://www.posttoday.com/business/stockholder/752128)

### Inferences
- Some figures in the JSON are my own arithmetic, and each is flagged in its note_th:
  - "other" lines worked out as a difference (BDMS 5,692m, BCH 112.6m, CHG 70.4m)
  - BH's Thai share (100 - 65.6)
  - share percentages computed from reported values

### Gaps
- Not found:
  - BDMS Thai/international baht values for FY2025
  - BDMS and BH OPD/IPD and payor mix
  - CHG general vs SSO in baht
  - ERW full-year tier split
  - MINT food revenue in baht and revenue by country
- The BDMS 4Q2025 financial-highlights PDF now redirects to page-not-found.
- The SET lssmedia snapshot host is blocked by the network proxy for curl. WebFetch was not tried on those pages.

## Dividend policy and frequency

### Takeaway
Written policies were found for BDMS, PR9, CENTEL, ERW and MINT. No written policy was found for BH, BCH or CHG.

### Cited Findings
- BDMS: at least 50% of consolidated net profit. — [BDMS IR](https://investor.bangkokhospital.com/en/funding-bonds/funding-policy)
  - For 2025 it declared 0.40 plus a 0.25 special, total 0.65 baht. — [Kaohoon](https://www.kaohooninternational.com/markets/577916)
- PR9: at least 40% of net profit after tax and reserves. — [PR9 IR](https://investor.praram9.com/en/shareholder-information/dividend-policy-and-payment)
- CENTEL: at least 60% of separate net profit. — [CENTEL FAQ](https://investor.centarahotelsresorts.com/en/information-inquiry/faq)
  - Pays once a year; 0.67 baht for FY2025. — [Mitihoon](https://www.mitihoon.com/2026/02/24/619920/)
- ERW: about 40% of consolidated net profit, paid annually. — [ERW policy](https://www.theerawan.com/storage/document/corporate-compliance-policy/erw-dividend-policy-en.pdf)
- MINT: at least 30% of core consolidated net profit. — [AGM 2026 invitation](https://www.minor.com/storage/download/shareholder-meeting/agm/2026/20260326-mint-agm2026-invitation-en.pdf)
  - FY2025 total 0.70 baht (0.30 interim + 0.40 final). — [StockAnalysis](https://stockanalysis.com/quote/bkk/MINT/dividend)
- BH: 2025 total 11 baht (2 interim + 3 final + 6 special). The interim was 44% of EPS. — [Kaohoon](https://www.kaohooninternational.com/markets/577281); [BH IR](https://investor.bumrungrad.com/news.html/id/2578219/group/newsroom_press)
- BCH: 0.30 baht final for FY2025, after a 0.15 interim in Sep 2025. — [Kaohoon](https://www.kaohooninternational.com/markets/578050); [Marketlog](https://www.marketlog.com/symbol/bch-xbkk/dividends)
- CHG: 0.05 baht final for FY2025. The company said its 2023 payout of about 74% was in line with its policy. — [Kaohoon](https://www.kaohooninternational.com/markets/578053); [MarketScreener](https://marketscreener.com/quote/stock/CHULARAT-HOSPITAL-22161688/news/Chularat-Hospital-Public-Company-Limited-Proposes-Dividend-for-the-Fiscal-Year-2023-Payable-on-or-B-46016516)

### Gaps
- No written policy text for BH, BCH or CHG. The 56-1 One Report section 4 would have it.

## Notable 2026 developments

### Takeaway
- **Hospitals:**
  - Middle East and Cambodian patient losses held growth back in 1H2026.
  - 3Q2026 recovered, helped by the high season and Middle East patients coming back.
  - BCH made an acquisition (Kasemrad International Ubon).
  - Higher SSO capitation rates are a pending upside.
- **Hotels:**
  - Thailand's international arrivals were weak (-5% in 3Q26 per ERW).
  - Thailand, the Maldives and Europe still had RevPAR growth.
  - MINT's Middle East hotels were soft.

### Cited Findings
- BDMS: July 2026 hospital revenue +8%, occupancy 65%. International bookings above 40,000 by August. — [Quartr](https://quartr.com/events/bangkok-dusit-medical-services-pcl-bdms-q2-2026_FYgLjWdt)
- BCH: 3Q26 net profit 508m (+46.3%), including the Ubon acquisition gain. — [Panphol](https://aio.panphol.com/blog/28091)
- CENTEL: 9M26 net profit 2,708m, including a 1,076m gain on the Japan JV. It also acquired Lucky Suki. — [Kaohoon TH](https://www.kaohoon.com/news/880632); [Kaohoon](https://www.kaohooninternational.com/?p=594614)
- ERW: opened its first HOP INN in Korea (Mar 2026). 2026 revenue growth target cut to 6%. — [Kaohoon](https://kaohooninternational.com/markets/594590)
- MINT: 3Q26 RevPAR +5%, Europe +7%, Middle East down. Signed a franchise deal with CP AXTRA. — [Hospitality ON](https://hospitality-on.com/en/hospitality/minor-hotels-spain-and-thailand-lead-third-quarter-middle-east-declines); [Mitihoon](https://www.mitihoon.com/?p=695298)

### Gaps
- Exact 2026 SSO rate decisions were not confirmed. Only broker commentary about a possible increase was found.
- Full-year 2026 Thailand foreign arrival totals were not collected.
