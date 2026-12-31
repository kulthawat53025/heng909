"""AI เลือก ETF และสูตรผสม เทียบกับ S&P 500 (ล็อก 31 ธ.ค. 2569 ห้ามแก้หรือฝึกใหม่)
ทุกฟังก์ชันใช้เฉพาะข้อมูลถึงวันที่ให้มา ใช้โค้ดเดียวกันทั้งทดสอบย้อนหลังและใช้จริง"""
import glob, os
import numpy as np, pandas as pd
ETF = ('XLK SMH IGV XLC IYZ XLF KRE KIE XLE OIH XOP XLV IBB IHI IHF PPH XLU XLP XLY XRT ITB XLI ITA IYT XLB GDX VNQ '
       'SPY IWM TLT VGK VPL VWO').split()
MIX = ['SPY', 'QQQ', 'QLD', 'TLT', 'TMF', 'GLD', 'UGL']
MARKET = ['^VIX', '^TNX', '^IRX', 'DX-Y.NYB', 'HYG', 'TLT', 'SPY']
K, KEEP = 5, 10
HERE = os.path.dirname(os.path.abspath(__file__))

def features(px, mk, spy='SPY', bond='TLT', hy='HYG'):
    """px ราคาปิดปรับปันผล (วัน x กองทุน) mk ตัวเลขตลาด คืน (วัน x กองทุน x ตัวเลข)"""
    lp = np.log(px); r = lp.diff(); ms = np.log(mk[spy]); m = ms.diff()
    F = [lp - lp.shift(k) for k in (5, 10, 21, 42, 63, 126, 189, 252, 504, 756)] + [lp.shift(21) - lp.shift(252)]
    F += [r.rolling(k).std() for k in (10, 21, 63, 252)] + [lp - lp.rolling(k).mean() for k in (20, 50, 100, 200)]
    F += [lp - lp.rolling(k).max() for k in (63, 252, 756)] + [lp - lp.rolling(k).min() for k in (63, 252)]
    F += [r.rolling(k).max() for k in (21, 63)] + [r.rolling(k).skew() for k in (63, 252)]
    b = r.rolling(252).cov(m).div(m.rolling(252).var(), axis=0); e = r - b.mul(m, axis=0)
    F += [b, e.rolling(63).sum(), e.rolling(252).sum()]
    F = np.stack([f.rank(axis=1, pct=True).values - .5 for f in F], -1)
    tn, ir = mk['^TNX'], mk['^IRX']
    M = [ms - ms.shift(k) for k in (21, 126, 252)] + [m.rolling(63).std(), mk['^VIX'], tn - ir, tn.diff(63), ir.diff(126),
         np.log(mk['DX-Y.NYB']).diff(63), np.log(mk[bond]).diff(63), np.log(mk[hy]).diff(63)]
    M = np.stack([x.values for x in M], -1)
    return np.concatenate([F, np.repeat(M[:, None], F.shape[1], 1)], -1).astype('f4')

def load_models(folder=HERE):
    import lightgbm as lgb
    return [lgb.Booster(model_file=p) for p in sorted(glob.glob(os.path.join(folder, 'us_model_*.txt')))]

def score(X_day, ready, models):
    s = np.full(len(ready), np.nan); i = np.where(ready)[0]
    if len(i): s[i] = sum(m.predict(X_day[i]) for m in models)
    return s

def pick(s, names, held):
    """held รายชื่อที่ถืออยู่ คืนรายชื่อใหม่ K ตัว ถือเท่ากันตัวละ 1/K"""
    o = [names[i] for i in np.argsort(-np.nan_to_num(s, nan=-1e9), kind='stable') if np.isfinite(s[i])]
    keep = [h for h in held if h in o[:KEEP]][:K]
    return (keep + [n for n in o if n not in keep])[:K]

def mix(px):
    """น้ำหนักสูตรผสมจากราคาปิดล่าสุดใน px (ต้องมี QQQ TLT GLD อย่างน้อย 130 วัน) รวมกันเท่ากับ 1"""
    r = px[['QQQ', 'TLT', 'GLD']].pct_change(fill_method=None)
    iv = 1 / r.rolling(63).std(); w = iv.div(iv.sum(axis=1), axis=0)
    vol = (r * w.shift()).sum(axis=1, min_count=3).rolling(63).std() * 252 ** .5
    lev = float(min(.20 / vol.iloc[-1], 2)); e = w.iloc[-1] * lev          # สัดส่วนที่ต้องการต่อเงินหนึ่งส่วน
    a, b, c = e['QQQ'], e['TLT'], e['GLD']
    # x คือสัดส่วนที่ถือผ่านกองมีตัวคูณ (QLD 2 เท่า TMF 3 เท่า UGL 2 เท่า) น้อยสุดที่ทำให้เงินรวมไม่เกินหนึ่ง
    save = a / 2 + b * 2 / 3 + c / 2; x = min(max((a + b + c - 1) / save, 0), 1)
    h = {'QQQ': a * (1 - x), 'QLD': a * x / 2, 'TLT': b * (1 - x), 'TMF': b * x / 3, 'GLD': c * (1 - x), 'UGL': c * x / 2}
    out = {k: v / 2 for k, v in h.items()}; out['SPY'] = .5; out['CASH'] = max(0., 1 - sum(out.values()))
    return out
