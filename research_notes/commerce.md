# SET100 Commerce group: BJC, COM7, CPALL, CRC, DOHOME, GLOBAL, HMPRO, MEGA, MRDIYT, AURA

JSON files written to `companies/<SYMBOL>.json`. All ten pass a json.load check. Generator script: /home/claude/set100/scripts_tmp/commerce_write.py.

## Revenue split by segment (FY2025, 9M2026 where available)

### Takeaway
Full company-filed segment tables were found for MEGA (One Report 2025) and HMPRO (SET snapshot). CPALL and CRC have usable splits from SET or aggregator data. BJC, COM7, MRDIYT and AURA have only partial splits. GLOBAL and DOHOME have no segment table.

### Cited Findings
- CPALL FY2025: total revenue 1,022,143 MB. Convenience-store revenue 462,854 MB (+5.2%). O2O is about 11% of sales. 15,945 stores. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/577899)
- CPALL FY2025 segment shares: CVS 46%, wholesale 48%, retail 6%. No baht values given. — [SET Snapshot](https://lssmedia.setlink.set.or.th/2025/YE/CPALL-YE68-ListedCompanySnapshot-EN.html)
- CPALL 9M2026: CVS is 53% of pre-elimination revenue and 81% of operating profit. 3Q26 SSSG +2.5%. — [Kaohoon Intl](https://kaohooninternational.com/markets/594474)
- CPAXT FY2025 revenue 520,706 MB; net profit down 11.5%. — [Thairath](https://en.thairath.co.th/money/investment/stocks/2915852)
- CRC FY2025 by segment (S&P data via StockAnalysis): Food 111.77B, Hardlines 74.94B, Fashion 67.91B, inter-segment -25.98B. — [StockAnalysis](https://stockanalysis.com/quote/bkk/CRC/financials/metrics)
- CRC reported total from continuing operations: 253,165 MB. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/578204)
- CRC sales by country: Thailand 80%, Vietnam 20%. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/578967)
- BJC FY2025: Modern Retail 113,299 MB, Consumer 22,557 MB, Packaging -6.7% with no value given, total 166,623 MB. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/577785)
- COM7 9M2025: retail is about 96.5% of revenue. — [ThaiPR](https://www.thaipr.net/?p=3664800)
- MEGA FY2025: Brands 8,728 MB (62%), Maxxcare 5,107 MB (36%), OEM 312 MB (2%). Southeast Asia is 84% of revenue. — [One Report 2025](https://investor.megawecare.com/en/document/viewer/stream/187392/form-56-1-one-report-2025)
- HMPRO FY2025: sales plus home service 65,955.18 MB, rental 1,932.41 MB, other 2,682.18 MB. — [SET Snapshot](https://lssmedia.setlink.set.or.th/2025/YE/HMPRO-YE68-ListedCompanySnapshot-EN.html)
- MRDIYT: standalone stores were 70.4% of 4Q25 sales. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/578037)
- AURA 3Q26: gold-financing interest 381.3 MB, about 3% of revenue (11,438.2 MB) but 29% of gross profit. — [Thansettakij](https://www.thansettakij.com/finance/674932); [Kaohoon](https://www.kaohoon.com/news/880916)
- GLOBAL: house brand was 29% of sales in 3Q26. — [InnovestX](https://www.innovestx.co.th/cafeinvest/th/articles/global-earnings-202601028)

### Inferences
- Shares for BJC and HMPRO, and the residual lines for COM7, MRDIYT, AURA and CPALL 9M2026, were computed by me from the sourced figures. The note_th field in each file says so.

### Gaps
- No segment tables for GLOBAL or DOHOME. Their One Reports (GLOBAL on sustainability.globalhouse.co.th; DOHOME filed with the SEC on 25 Mar 2026) were not read.
- No BJC packaging or healthcare baht values.
- No COM7 channel split (store, online, services).
- No MRDIYT category split.
- No AURA full-year segment split. The Panphol Opp Day page is an AI summary whose figures do not add up, so it was rejected.
- CRC figures come from an aggregator and were not checked against the notes to the financial statements.

## Dividend policy and practice

### Takeaway
A stated policy was found only for MRDIYT (at least 40% of net profit, paid quarterly). The other files give recent practice and mark the policy as not found.

### Cited Findings
- CPALL: 1.65 THB for FY2025, paid 22 May 2026. — [Prachachat](https://www.prachachat.net/finance/news-1997822)
- CRC: 0.53 THB regular plus 0.58 THB special (Rinascente) for FY2025. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/578204)
- BJC: 0.36 THB, XD 29 Apr 2026. — [Kaohoon Intl](https://www.kaohooninternational.com/markets/577785)
- HMPRO: 0.16 THB interim plus 0.22 THB final for FY2025. Buyback of up to 3,000 MB. — [Panphol](https://aio.panphol.com/stock/HMPRO/dividend); [InnovestX](https://www.innovestx.co.th/cafeinvest/research/company-analysis/earnings/hmpro-earnings-20260226)
- MEGA: 0.80 THB plus 0.80 THB for 2025 (semiannual); 0.85 THB interim for 2026. — [MarketScreener](https://ca.marketscreener.com/quote/stock/MEGA-LIFESCIENCES-16085324/graphics-total-return/); [StockEvents](https://stockevents.app/en/stock/MEGA.BK/dividends)
- MRDIYT: policy of at least 40%. Paid 0.06 THB for 4Q25, 0.065 THB for 2Q26 and 0.06 THB for 3Q26; 9M26 total 0.19 THB (53.4% payout). — [ThaiPR](https://www.thaipr.net/?p=3697974); [Kaohoon Intl](https://www.kaohooninternational.com/?p=594401)
- AURA: 0.56 THB for FY2025. — [Share2Trade](https://www.share2trade.com/news/53166/)
- COM7: 0.86 THB for FY2024. The FY2025 amount was not confirmed. — [MarketScreener](https://www.marketscreener.com/quote/stock/COM7-26472964/news/Com7-Public-Company-Limited-Approves-Dividend-for-2024-Payable-on-15-May-2025-49744895/)

### Inferences
- Payment frequency for CPALL, CRC, BJC, COM7 and AURA is set to "annual" because only one payment per year turned up. Treat this as medium certainty.
- GLOBAL and DOHOME have dividend_frequency set to null. No data was found, and I did not want to guess.

### Gaps
- The policy wording for nine companies needs the One Report "นโยบายการจ่ายเงินปันผล" section.

## 2026 developments

### Takeaway
2026 was a profit-recovery year for most of the group: CRC, BJC, COM7, GLOBAL and MRDIYT. HMPRO stayed weak. CPALL booked CPAXT store-closure charges.

### Cited Findings
- 3Q26 results:
  - CPALL: revenue 262,011 MB; adjusted net profit 7,070 MB (+7.2%). — [Kaohoon Intl](https://kaohooninternational.com/markets/594474)
  - CRC: net profit 2,181 MB (+70%). — [Kaohoon Intl](https://kaohooninternational.com/markets/594453)
  - BJC: 1,806 MB (+183.7%), including asset gains; normalized 869 MB. — [Kaohoon Intl](https://kaohooninternational.com/markets/594505)
  - COM7: 1,365 MB (+56.5%). — [InfoQuest](https://infoquest.co.th/2026/679274)
  - HMPRO: 1,321 MB (+1.4%). — [Bangkok Biz News](https://www.bangkokbiznews.com/finance/stock/1258241)
  - DOHOME: 112 MB (+10%). — [Kaohoon](https://www.kaohoon.com/news/879271)
  - MRDIYT: 648 MB (+7.1%). — [Kaohoon Intl](https://kaohooninternational.com/markets/594401)
  - AURA: 339.5 MB (+29.8%). — [Kaohoon](https://www.kaohoon.com/news/880916)
- MEGA 1Q26: revenue +14.4%, net profit +34%. — [Quartr](https://quartr.com/events/mega-lifesciences-pcl-mega-q1-2026_F9VJ8DfZ)
- GLOBAL 2Q26: net profit 946.88 MB (+82%). — [Post Today](https://www.posttoday.com/business/stockholder/746398)

### Gaps
- No 3Q26 detail for GLOBAL (only the InnovestX margin and store notes) or for MEGA.
- Store counts for GLOBAL conflict: 101 per FSS versus 102 permanent stores per InnovestX.

## Source-quality notes
- Panphol "AI summary" pages were rejected for numbers, except the HMPRO dividend table, which matches the press.
- Two parameters need a check against set.or.th: AURA's SET industry, taken from Panphol as Fashion/Consumer Products, and MEGA's sector (Commerce, per the SET factsheet listing in the search result).
