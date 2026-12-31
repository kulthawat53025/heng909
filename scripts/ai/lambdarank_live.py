"""โมเดล LambdaRank ที่ล็อกไว้ 31 ธ.ค. 2569 ห้ามแก้หรือสอนใหม่ เพื่อวัดผลกับข้อมูลใหม่
ใช้: python lambdarank_live.py  -> พิมพ์ JSON อันดับของวันล่าสุด
ต้องมี lightgbm pandas numpy yfinance และไฟล์ model.txt universe.json ในโฟลเดอร์เดียวกัน"""
import json, os, sys
import numpy as np, pandas as pd, lightgbm as lgb
D = os.path.dirname(os.path.abspath(__file__))
def features(C, V):
    """C ราคาปิด (ปรับแตกพาร์ ไม่ปรับปันผล) V ปริมาณ แถวคือวัน คอลัมน์คือหุ้น"""
    r = C.pct_change(fill_method=None); f = {}
    ema = lambda n: C.ewm(span=n, adjust=False, min_periods=n).mean()
    for n in (1, 5, 10, 20, 60, 120, 250): f[f'ret{n}'] = C / C.shift(n) - 1
    f['mom12_1'] = C.shift(20) / C.shift(250) - 1
    for n in (10, 20, 50, 100, 200): f[f'ma{n}'] = C / C.rolling(n).mean() - 1
    sd = r.rolling(20).std(); f['vol20'] = sd; f['vol60'] = r.rolling(60).std(); f['volr'] = sd / r.rolling(120).std()
    f['e12_26'] = ema(12) / ema(26) - 1; f['e50_200'] = ema(50) / ema(200) - 1
    m = ema(12) - ema(26); f['macdh'] = (m - m.ewm(span=9, adjust=False).mean()) / C; d = C.diff()
    for n in (5, 14):
        up = d.clip(lower=0).ewm(alpha=1/n, adjust=False, min_periods=n).mean(); dn = (-d.clip(upper=0)).ewm(alpha=1/n, adjust=False, min_periods=n).mean()
        f[f'rsi{n}'] = 100 - 100 / (1 + up / dn)
    for n in (20, 55, 250): f[f'hi{n}'] = C / C.rolling(n).max() - 1; f[f'lo{n}'] = C / C.rolling(n).min() - 1
    f['bb'] = (C - C.rolling(20).mean()) / (2 * C.rolling(20).std())
    x = np.arange(60) - 29.5; lc = np.log(C.values); w = np.lib.stride_tricks.sliding_window_view(lc, 60, axis=0); b = (w @ x) / (x @ x)
    vv = ((w - w.mean(-1, keepdims=True)) ** 2).sum(-1); s = np.full(lc.shape, np.nan); q = s.copy(); s[59:] = b; q[59:] = b * b * (x @ x) / np.where(vv > 0, vv, np.nan)
    f['slope60'] = pd.DataFrame(s, C.index, C.columns); f['fit60'] = pd.DataFrame(q, C.index, C.columns); tv = V * C
    f['v5_60'] = tv.rolling(5).mean() / tv.rolling(60).mean(); f['v20_120'] = tv.rolling(20).mean() / tv.rolling(120).mean()
    f['updn'] = (V * (r > 0)).rolling(20).sum() / V.rolling(20).sum()
    return f
def rank(C, V, day=-1):
    """คืนอันดับของหุ้นทุกตัวในกลุ่ม สูงสุดก่อน"""
    ok = C.columns[C.iloc[day].notna()]; f = features(C[ok], V[ok])
    X = np.stack([v.iloc[day].replace([np.inf, -np.inf], np.nan).rank(pct=True).fillna(.5).values.astype('f4') for v in f.values()], 1) - .5
    return pd.Series(lgb.Booster(model_file=os.path.join(D, 'model.txt')).predict(X), ok).sort_values(ascending=False, kind='stable')
def choose(order, held=()):
    """ถือ 20 ตัว ตัวเดิมอยู่ต่อถ้ายังติด 40 อันดับแรก"""
    order = list(order); keep = [s for s in order[:40] if s in set(held)][:20]
    return keep + [s for s in order if s not in keep][:20 - len(keep)]
if __name__ == '__main__':
    import yfinance as yf
    U = json.load(open(os.path.join(D, 'universe.json')))['stocks']; C, V = {}, {}
    for s in U:
        h = yf.Ticker(s + '.BK').history(period='3y', auto_adjust=False)
        if len(h): h.index = h.index.tz_localize(None); C[s], V[s] = h.Close, h.Volume
    C, V = pd.DataFrame(C).sort_index(), pd.DataFrame(V).sort_index()
    good = (V > 0).sum(axis=1) >= .3 * len(U); C, V = C[good].ffill(limit=60), V[good].fillna(0); s = rank(C, V)
    print(json.dumps(dict(date=str(C.index[-1].date()), missing=[x for x in U if x not in s.index], order=list(s.index), first20=choose(s.index)), ensure_ascii=False))
