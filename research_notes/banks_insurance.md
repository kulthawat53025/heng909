# SET100 banks, financial holding and insurance: BBL, KBANK, KTB, SCB, TTB, KKP, TISCO, TCAP, BLA

JSON files are in `companies/<SYMBOL>.json`. Below are the sourced findings behind them, plus the issues I hit.

## Q1. FY2025 operating income split (NII vs non-II, fee groups, segments)

### Takeaway
At every bank, net interest income was about 66 to 70% of FY2025 operating income, and it fell 7 to 11% after the 2025 rate cuts. Non-interest income (wealth, bancassurance and investment gains) made up the difference. TCAP is mostly equity-accounted TTB profit. BLA's premiums are 89% ordinary life and 52% bancassurance.

### Cited Findings
- BBL FY2025: NII 123,630m (down 7.7%), non-II 54,868m (up 30.9%). Non-II was made up of net fees 27,192m, FVTPL gains 12,647m, investment gains 10,737m, dividends 2,344m and other 1,948m. NIM 2.75%, gross NPL 3.0%, cost-to-income 48.4%, loans down 3.2% — [BBL MD&A FY2025](https://www.bangkokbank.com/en/Investor-Relations/-/media/4d6a429e73fc45279323df3000091d9e.ashx)
- BBL 9M2026: NII 84,785m (down 10.2%), non-II 37,025m (down 14.6%), net fees 20,711m (up 2.4%, from bancassurance, funds and securities), NIM 2.47%, NPL 3.2%, coverage 322.1%, cost-to-income 48.2%, net profit 29,981m (down 21.6%) — [BBL ufr3q 2026](https://www.bangkokbank.com/content/dam/bangkokbank/business-units/investor-relations/financial-results/2026/ufr3q-en2026.pdf)
- BBL describes Permata as one of Indonesia's 10 largest banks. I found no Permata revenue or profit split — [BBL AGM 2026 summary](https://www.bangkokbank.com/-/media/files/investor-relations/agm/2026/agm2026_summaryonerport-en.pdf)
- KBANK FY2025: NII 137,152m (down 7.33%), non-II 57,648m (up 14.75%), total 194,800m. Insurance service result up 17.59%. NIM 3.23%, NPL 3.20%, coverage 162.75%, cost-to-income 43.56%, CAR 20.35% — [Kaohoon Intl](https://www.kaohooninternational.com/?p=574928). Net fees up 5.85% — [Quartr](https://quartr.com/events/kasikornbank-public-company-limited-kbank-q4-2025_F4c1pmbd)
- KTB FY2025: NII 105,781m (down 11.2%), net fees 22,957m (up 3.0%), other operating income 31,890m (up 59.4%), total 160,628m. NIM 2.82%, NPL 2.90%, credit cost 1.14%, cost-to-income 40.3%, coverage 203.6% — [Kaohoon Intl](https://www.kaohooninternational.com/?p=575044)
- SCBX FY2025: NII 119,117m (down 8.0%, after four rate cuts and loans down 2.1%), fee and other income 41,695m (up 2.6%), investment and trading income 10,771m (up 369.8%), net profit 47,488m (up 8.1%). Provisions included a 4,500m overlay, and CardX improved — [SCBX release, reposted](https://vn.linkedin.com/in/tran-huy-95803160)
- TTB FY2025: NII 50,637m (down 10.3%), net fees 10,209m, non-II up 16.2%, NIM 3.04%, net profit 20,639m (down 1.9%) — [Quartr](https://quartr.com/events/tmbthanachart-bank-public-company-limited-ttb-q4-2025_F6zuUCGf); [Kaohoon Intl](https://www.kaohooninternational.com/markets/574853)
- KKP FY2025: consolidated NII 17,257m — [Quartr](https://quartr.com/events/kiatnakin-phatra-bank-pcl-kkp-q4-2025_F9kxWeYv). Non-II 8,217m (up 18.2%, from wealth, Dime! and bancassurance). Loans down 6.7%, retail down 7.4%, hire purchase down 9.3%. Net profit 5,913m (up 17.5%) — [Kaohoon Intl](https://www.kaohooninternational.com/?p=574800)
- TISCO FY2025: NII 13,502.34m (down 0.5%), fee income 5,480.25m less fee expenses 480.49m. Banking fees rose 6.5% (bancassurance) and asset-management fees rose 8.8%. NIM 4.82%, loan spread 5.39%, net profit 6,658.9m (down 3.5%) — [TISCO MD&A 2025](https://www.tisco.co.th/wp-content/uploads/MDA-2025E.pdf); [Kaohoon Intl](https://www.kaohooninternational.com/?p=574307)
- TCAP FY2025: share of profit from associates 5,707m, NII 2,622m, net insurance income 1,118m, dividend income 496m, net fees 317m, other gains and income 875m; net operating income 11,135m. Net profit to the company was 7,750m (up 16.45%). THANI earned 1,148m and TNI 1,077m. TCAP holds 24.93% of TTB and 66.94% of THANI — [TCAP MD&A FY2025](https://tcap.listedcompany.com/misc/mdna/20260220-tcap-mdna-fy2025-en.pdf); [TCAP snapshot FY25](https://www.thanachart.co.th/storage/downloads/company-snapshot/2025/20251231-tcap-company-snapshot-fy25-en.pdf)
- BLA FY2025: total premium 34,486.28m, of which first-year 7,952.43m and renewal 26,533.85m. By product: ordinary regular 30,746.4m, group 2,455.6m, mortgage 1,157.4m, single premium 126.9m. Endowment accounts for about 63% of all premium. By channel (TLAA basis, 34,759m): bancassurance 51.89%, agency 39.06%, other 9.05%. Net investment income 12,470m, ROI 4.36%, investment assets 308,576m, CAR 374%. Net profit 6,968m (up 50.4%) — [BLA One Report 2025](https://exthpl.bangkoklife.com/source/content/files/%5bEN%5d%20BLA%20One%20Report%202025%20-%2017032026%20FINAL.pdf); [BLA 4Q25 presentation](https://www.bangkoklife.com/Upload/InvestorFile/99f60e1d5c6641faa35c899909bf68b6.pdf)

### Inferences
- I calculated the "operating income" shares in the JSON as NII plus the reported non-II lines. The share_pct values are my arithmetic on figures the companies reported.
- KBANK, KTB and SCB leaned most on non-II. BBL leaned on one-off investment gains in 2025, and those gains reversed in 2026.

### Gaps
- Most press releases give no fee breakdown by type (cards, transaction fees, bancassurance, wealth). Bank IR PDFs (One Reports) were not read in full.
- I found no loan book by segment in figures for any bank. KKP's 3Q26 is the only partial exception: corporate loans 66,250m.
- I found no revenue split for SCBX subsidiaries (CardX, AutoX, SCB 10X), KBANK's overseas business or BBL's Permata.
- TTB and TISCO have no total non-II figure, so share_pct is null.

## Q2. Key ratios (FY2025 / 9M2026)

### Takeaway
NIMs fell another 30 to 40 bp in 2026. Asset quality was stable, with NPLs of 2 to 3.4%. Cost-to-income ranges from 38.8% at KTB to 48.2% at BBL.

### Cited Findings
- KBANK 9M26: net profit 40,635m (up 3.43%; 39,311m excluding a one-off compensation of 1,455m), NIM 2.89%, non-II 51,894m (up 21.51%) — [Kaohoon Intl](https://www.kaohooninternational.com/?p=593026). 3Q26 cost-to-income 42% — [Kaohoon/KKPS](https://www.kaohooninternational.com/markets/593108)
- KTB 9M26: net profit 37,145m (down 0.8%), NIM 2.44%, NPL 2.93%, coverage 205.3%, credit cost 0.98%, cost-to-income 38.8%, loans up 10% YoY — [InfoQuest](https://www.infoquest.co.th/?p=667201)
- SCBX 9M26: net profit 31,989m (down 14.3%). 3Q26 NIM 3.07%, group NPL 3.21%, bank NPL 2.95%, credit cost 1.37%, 9M cost-to-income 42.1%, CAR 18.5%. 3Q26 investment and trading income was a 424m loss — [Kaohoon Intl](https://www.kaohooninternational.com/?p=593022)
- TTB 9M26: net profit 16,139m (up 4.8%). 3Q26 NIM 3.09%, cost-to-income 46%, CAR 18.8%, loans down 1.5% YTD — [Kaohoon Intl](https://www.kaohooninternational.com/markets/592934). NPL 2.88% — [Thansettakij](https://www.thansettakij.com/finance/671831)
- KKP 3Q26: net profit 2,388m (up 43%), fees 2,266m (up 46.5%), loan spread 4.7%, NPL 3.4%, credit cost 1.43%, repossessed-car losses down 40.7% — [Kaohoon Intl](https://www.kaohooninternational.com/?p=592913)
- TISCO 3Q26: net profit 1,804.7m (up 4.3%), NIM 5%, NPL 2.01%, coverage 192.5%, cost-to-income 46.8%, ROAE 17% — [Kaohoon Intl](https://www.kaohooninternational.com/?p=592604)
- TCAP 9M26: net profit to company 6,953m (up 18.73%); 3Q26 2,188m — [Mitihoon](https://www.mitihoon.com/?p=694590)
- BLA 9M26: total premium 27,094m (up 3%), insurance service result 3,520m (up 15%), net financial result 2,676m (vs 3,322m), first-year premium 5,518m (vs 6,413m), EPS 2.83 (vs 3.22) — [BLA IR](https://www.bangkoklife.com/en/investor). CAR 477% — [InfoQuest](https://infoquest.co.th/2026/678054). 3Q26 net profit 1.22bn (down 47%) — [InnovestX](https://www.innovestx.co.th/cafeinvest/th/articles/bla-earnings-20261111)

### Inferences
- 2Q26 to 3Q26 looks like the NIM trough for SCB, TTB and BBL, all of which reported a QoQ uptick in NII.

### Gaps
- I have no exact 9M26 totals for KKP, TISCO or BLA net profit (Kaohoon says BLA was about 4.8bn), and no 9M26 NII for KBANK.

## Q3. Dividend policy and frequency

### Takeaway
All eight banks and holding companies pay semiannually (interim plus final). Written minimum policies were found only for KBANK (50% or more, 50 to 60% target), SCBX (30% or more), BLA (25% or more) and KTB (about 40%, broker source). For the rest, only actual practice was found.

### Cited Findings
- KBANK: raised its minimum to 50% of consolidated net profit, target 50 to 60%, and left room for specials or buybacks — [Kaohoon Intl](https://www.kaohooninternational.com/markets/562585). FY25 total 14.00 (2.00 interim + 10.00 + 2.00 special), about 67% payout — [Kaohoon Intl](https://www.kaohooninternational.com/markets/578052); [Posttoday](https://www.posttoday.com/business/stockholder/738576)
- SCBX: policy of at least 30% of consolidated annual net profit — [SCBX IR](https://investor.scbx.com/en/shareholder-info/dividend-policy-and-payments). FY25 interim 2.00 — [Prachachat](https://www.prachachat.net/finance/news-1873573); final 9.28, paid 7 May 2026 — [Kaohoon](https://www.kaohoon.com/news/816420) (search snippet only; the page failed to load)
- BBL: FY25 total 10.00 (2.00 interim + 8.00 final), about 42.45% of net profit — [Simply Wall St, AGM resolution](https://simplywall.st/fr/stocks/th/banks/set-bbl/bangkok-bank-shares/future)
- KTB: FY25 total 2.67 including a 0.60 special. Interim 0.43 paid 27 Nov 2025, remaining 2.24 paid 30 Apr 2026 — [MarketScreener](https://www.marketscreener.com/news/krung-thai-bank-public-company-limited-approves-ordinary-dividend-for-the-year-ended-december-31-20-ce7e50d3d98cf125). Policy about 40% — [Pi Securities](https://api.prod.pi.financial/cms/assets/9b2effb0-c460-47aa-a249-9af77fdf979a)
- TTB: FY25 payout 60%, interim 0.066, final in a 0.068 to 0.071 range — [ttb IR](https://www.ttbbank.com/en/ir/set-and-investor-news/investor-news/ttb-announces-the3rd-round-of-share-buyback-program-with-budget-of-thb9614million)
- KKP: FY25 total 5.70, final payment in May 2026 — [Quartr](https://quartr.com/events/kiatnakin-phatra-bank-pcl-kkp-q4-2025_F9kxWeYv). Interim 1.50 — [Prachachat](https://www.prachachat.net/finance/news-1873573)
- TISCO: FY25 total 7.75 (2.00 interim + 5.75 final, paid 19 May 2026) — [TISCO AGM notice](https://www.tisco.co.th/wp-content/uploads/004-2026-set-call-agm-2026-en.pdf)
- TCAP: FY25 total 3.50 (1.30 + 2.20), 47.36% of EPS 7.39 — [ThaiPR](https://www.thaipr.net/en/business_en/3695304); [TCAP factsheet](https://www.thanachart.co.th/storage/downloads/factsheet/20260305-tcap-factsheet-4q25.pdf)
- BLA: policy is at least 25% of net profit after tax, paid only with no accumulated losses, and interim dividends are possible. FY25 DPS 0.86, payout 21.07% — [BLA One Report 2025](https://exthpl.bangkoklife.com/source/content/files/%5bEN%5d%20BLA%20One%20Report%202025%20-%2017032026%20FINAL.pdf)
- 1H26 interims: BBL, KBANK, SCB and TISCO 2.00 each; KKP 3.25 (payout 70.4%); TCAP 1.50; TTB 0.081 (payout 74%) — [Phillip/POEMS](https://www.poems.com.sg/stock-research/sector-report/bank-sector-signs-of-higher-payout-ratios/)

### Inferences
- BLA's reported 21.07% payout sits below its own 25% minimum. The base is probably defined differently, but the document doesn't explain it. I flagged this in the JSON.

### Gaps
- I found no official minimum-payout wording for BBL, TTB, KKP, TISCO or TCAP. The approved TTB FY25 final DPS (exact figure) and KTB's 1H26 interim were also not found. BLA's payment frequency is unconfirmed, so I recorded it as annual.

## Q4. Notable 2026 developments

### Takeaway
The Bank of Thailand cut the policy rate once more, to 1.00%, in February 2026 and held it there. Banks offset the hit with fee and investment income and returned more capital through higher payouts, specials and TTB's buybacks. Bond-yield rises in 3Q26 hit investment income.

### Cited Findings
- MPC cut 25bp to 1.00% on 25 Feb 2026 (4–2 vote) — [BoT](https://www.bot.or.th/th/news-and-media/news/mpc/news-20260225-5aG7DDZ1.html). Held unanimously at 1.00% on 23 Dec 2026 — [BoT](https://www.bot.or.th/th/news-and-media/news/mpc/news-20261223-cFdhSu6i.html). 2025 had four cuts, from 2.25% to 1.25% — [TCAP MD&A](https://tcap.listedcompany.com/misc/mdna/20260220-tcap-mdna-fy2025-en.pdf)
- TTB: second buyback completed at 6,283m (2.03 baht per share). A third round of 9,614m followed, with a proposal to lift the total programme to 35,000m and extend it to 2028 — [ttb IR](https://www.ttbbank.com/en/ir/set-and-investor-news/investor-news/ttb-has-completed-10-day-second-share-buyback-program); [ttb IR](https://www.ttbbank.com/en/ir/set-and-investor-news/investor-news/ttb-announces-the3rd-round-of-share-buyback-program-with-budget-of-thb9614million). About 2bn of remaining tax benefit is expected to run out by 1Q27, and DBS and Schroders wealth partnerships were announced — [InnovestX](https://www.innovestx.co.th/cafeinvest/th/articles/ttb-earnings-20261021); [Mitihoon](https://www.mitihoon.com/?p=687406)
- KTB: new holding companies (Krungthai Allianz Holding, Krungthai Capital Holding), the PromptFund blockchain fund service, and Fitch and Moody's outlooks moved to stable. Late-September floods triggered relief measures — [InfoQuest](https://www.infoquest.co.th/?p=667201)
- SCBX: Dr. Arak Sutivong becomes CEO from 1 Jan 2027 — [ThaiPR](https://www.thaipr.net/?p=3771376)
- KBANK: a 1,455m one-off compensation from an investment in 1Q26 — [Quartr](https://quartr.com/events/kasikornbank-public-company-limited-kbank-q1-2026_F4c1iVVs)
- TCAP: brokers expect added dividend income from its new TISCO investment — [DAOL](https://www.daolsecurities.co.th/assets/dc52aa96-808b-4e9c-921c-edcebcb51996/TCAP_260223_CR_DAOL.pdf?quality=75). TCAP transferred Thanachart Securities to TTB on 1 Jul 2025 — [TCAP MD&A](https://tcap.listedcompany.com/misc/mdna/20260220-tcap-mdna-fy2025-en.pdf)

### Inferences
- I treated the "You Fight, We Help" debt-relief rate reductions as a continuing NIM drag, because KTB, TTB, TISCO and KKP all cite them.

### Gaps
- I did not find TCAP's stake size in TISCO. I found no bank mergers in 2026 within this group.

## Sources tried and issues
- scb.co.th is blocked by Incapsula, so I used the Kaohoon copy and a reposted SCBX release (LinkedIn repost; the figures match Nation and Thairath).
- The kaohoon.com Thai article 816420 failed to load, so I relied on its search snippet for the BBL 8.00 and SCB 9.28 final dividends.
- I read the BLA One Report from characters 0 to 200k of 500k. The investment portfolio mix is in the unread part.
- The quartr.com and simplywall.st figures are secondary summaries of filings. Where they were used, confidence is medium.
