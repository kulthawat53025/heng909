// หน้าลองจัดพอร์ต (#lab) เลือกหุ้นชุดไหนก็ได้ แล้วดูผลย้อนหลัง ปันผลรายเดือน และเรื่องที่ทำให้เจ็บพร้อมกัน
// รายชื่อและจำนวนเงินเก็บในเบราว์เซอร์นี้เท่านั้น คิดทุกอย่างในเครื่อง
const LAB = (() => {
  const KEEP = 0.9, MAX = 12, DAY = 864e5;                             // ปันผลหุ้นไทยและ TDEX หักภาษี ณ ที่จ่าย 10%
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  // ปันผลก้อนเดียวกันที่ Yahoo ส่งซ้ำในไม่กี่วันนับครั้งเดียว
  const dedupe = a => [...a].sort((x, y) => x[0] < y[0] ? -1 : 1).reduce((o, x) => { const l = o[o.length - 1]; if (!(l && Date.parse(x[0]) - Date.parse(l[0]) <= 5 * DAY && Math.abs(l[1] - x[1]) < 1e-6)) o.push(x); return o; }, []);
  // ข้อมูลหุ้นหนึ่งตัวจากไฟล์ fin แท่งที่ไม่มีการซื้อขายใช้ตีมูลค่าได้แต่ซื้อไม่ได้
  function stock(fin, start) {
    const w = fin.priceWeekly.filter(b => b[1] > 0 && (!start || b[0] >= start));
    return {px: new Map(w.map(b => [b[0], b[1]])), live: new Set(w.filter(b => b[5] > 0).map(b => b[0])), first: w.length ? w[0][0] : null, last: w.length ? w[w.length - 1][1] : null, div: dedupe((fin.dividends || []).map(x => [x.date, x.amount]))};
  }
  const divIn = (div, mon) => { const end = plus(mon, 6); let v = 0; for (const [d, a] of div) if (d >= mon && d <= end) v += a; return v; };
  // อัตราต่อปีที่ทำให้เงินที่ใส่แต่ละสัปดาห์โตเป็นมูลค่าสุดท้าย
  function yearly(flows, end) {
    const n = flows.length - 1, f = r => flows.reduce((a, v, i) => a + (v ? v * (1 + r) ** ((n - i) / 52.18) : 0), 0) - end;
    let lo = -0.99, hi = 10; if (!(f(lo) < 0 && f(hi) > 0)) return null;
    for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; f(m) > 0 ? hi = m : lo = m; }
    return (lo + hi) / 2;
  }
  // ซื้อทุกเดือนที่ราคาปิดสัปดาห์แรกของเดือน ปันผลซื้อหุ้นตัวเดิมเพิ่ม ฝั่ง TDEX ใส่เงินเท่ากันในสัปดาห์เดียวกัน
  function run(items, D, tdex, from) {
    const weeks = tdex.weeks.filter(w => w[0] >= from), P = {}, curve = [], flows = [];
    for (const {s} of items) P[s] = {n: 0, put: 0, div: 0, p: null, first: null, skip: 0};
    let tn = 0, put = 0, ia = 1, ib = 1, pa = 0, pb = 0, top = 1, topB = 1, dd = 0, ddB = 0, topAt = null, ddFrom = null, ddAt = null, month = tdex.weeks.filter(w => w[0] < from).map(w => w[0].slice(0, 7)).pop() || '';
    for (const [mon, tp] of weeks) {
      const buy = mon.slice(0, 7) !== month; month = mon.slice(0, 7);
      let flow = 0, held = 0;
      for (const {s, b} of items) {
        const S = D[s], x = P[s]; x.p = S.px.get(mon) ?? x.p;
        if (x.p === null) { if (buy) x.skip++; continue; }
        if (x.n) { const v = x.n * divIn(S.div, mon) * KEEP; x.div += v; x.n += v / x.p; }
        if (buy) { if (S.live.has(mon)) { x.n += b / x.p; x.put += b; flow += b; x.first ||= mon; } else x.skip++; }
        held += x.n * x.p;
      }
      if (tn) tn += tn * divIn(tdex.div, mon) * KEEP / tp;
      tn += flow / tp; put += flow; flows.push(flow);
      const t = tn * tp;
      if (pa > 0) ia *= (held - flow) / pa; if (pb > 0) ib *= (t - flow) / pb;   // ตัดผลของเงินที่เติมออก เพื่อดูว่าเคยลงจากจุดสูงสุดเท่าไร
      pa = held; pb = t;
      if (ia >= top) { top = ia; topAt = mon; } topB = Math.max(topB, ib);
      if (ia / top - 1 < dd) { dd = ia / top - 1; ddFrom = topAt; ddAt = mon; } ddB = Math.min(ddB, ib / topB - 1);
      if (put > 0) curve.push([mon, held, t, put]);
    }
    const a = flows.slice(flows.findIndex(v => v > 0));
    return {put, value: pa, tdex: pb, dd, ddB, ddFrom, ddAt, curve, rate: curve.length > 52 ? yearly(a, pa) : null, rateB: curve.length > 52 ? yearly(a, pb) : null,
      rows: items.map(({s}) => ({s, ...P[s], value: P[s].n * (P[s].p || 0)}))};
  }
  // ปันผล 12 เดือนล่าสุดถ้าลงเงินก้อนนี้ที่ราคาล่าสุด แยกตามเดือนที่ขึ้น XD
  function income(items, D, lump, asOf) {
    const all = items.reduce((a, x) => a + x.b, 0), from = plus(asOf, -365), month = Array(12).fill(0), list = [];
    for (const {s, b} of items) { const S = D[s]; if (!S.last) continue; const n = lump * b / all / S.last; for (const [d, v] of S.div) if (d > from && d <= asOf) { const net = n * v * KEEP; month[+d.slice(5, 7) - 1] += net; list.push({s, d, v, net}); } }
    return {month, list: list.sort((x, y) => x.d < y.d ? -1 : 1), year: month.reduce((a, b) => a + b, 0)};
  }
  // หุ้นที่ขึ้น XD เดือนนี้ครบทั้งสามปีล่าสุด เรียงตามปันผล 12 เดือน
  function monthly(xd, m, SUM, asOf, skip) {
    const in3 = s => new Set(xd[s].filter(x => +x[0].slice(5, 7) === m + 1 && x[0] <= asOf).map(x => x[0].slice(0, 4))).size >= 3;
    return Object.keys(xd).filter(s => !skip.includes(s) && SUM[s] && SUM[s].dividendYield > 0 && in3(s)).sort((a, b) => SUM[b].dividendYield - SUM[a].dividendYield);
  }
  const ret = (px, a, b) => { const x = px.get(a), y = px.get(b); return x > 0 && y > 0 ? y / x - 1 : null; };
  // ความเหมือนกันของราคารายสัปดาห์ 3 ปี และจำนวนหุ้นที่เป็นอิสระต่อกันซึ่งกระจายความเสี่ยงได้เท่ากัน
  function spread(items, D, tdex) {
    const w = tdex.weeks.slice(-157).map(x => x[0]), use = items.filter(({s}) => w.filter(d => D[s].live.has(d)).length >= 60);
    if (use.length < 2) return null;
    const R = w.slice(1).map((d, i) => use.map(({s}) => D[s].live.has(d) && D[s].live.has(w[i]) ? ret(D[s].px, w[i], d) : null)), all = use.reduce((a, x) => a + x.b, 0);
    const stat = (i, j) => { const k = R.filter(r => r[i] !== null && r[j] !== null), a = mean(k.map(r => r[i])), b = mean(k.map(r => r[j])); return {n: k.length, c: mean(k.map(r => (r[i] - a) * (r[j] - b))), va: mean(k.map(r => (r[i] - a) ** 2)), vb: mean(k.map(r => (r[j] - b) ** 2))}; };
    const sd = use.map((_, i) => Math.sqrt(stat(i, i).c)), wt = use.map(x => x.b / all), pairs = [];
    let v = 0;
    use.forEach((x, i) => use.forEach((y, j) => { const q = stat(i, j), c = i === j ? 1 : q.n < 50 ? 0 : q.c / Math.sqrt(q.va * q.vb); v += wt[i] * wt[j] * sd[i] * sd[j] * c; if (i < j && q.n >= 50) pairs.push([x.s, y.s, c]); }));
    return {n: use.length, eff: Math.min(use.length, wt.reduce((a, x, i) => a + x * sd[i], 0) ** 2 / v), pairs: pairs.sort((a, b) => b[2] - a[2]), left: items.filter(x => !use.includes(x)).map(x => x.s)};
  }
  // แต่ละปัจจัยทำให้เงินกี่ส่วนเสียหรือได้ประโยชน์ เลือกทิศที่เจ็บกว่า นับเฉพาะคู่ที่มั่นใจ
  function shocks(items, sens) {
    const all = items.reduce((a, x) => a + x.b, 0), F = {};
    for (const {s, b} of items) for (const p of sens[s] || []) if (p.certain) { const f = F[p.factor] ||= {id: p.factor, pos: [], neg: [], wp: 0, wn: 0}; if (p.direction === 'positive') { f.pos.push(s); f.wp += b / all; } else { f.neg.push(s); f.wn += b / all; } }
    return Object.values(F).map(f => { const up = f.wn >= f.wp; return {id: f.id, up, hurt: up ? f.neg : f.pos, help: up ? f.pos : f.neg, w: up ? f.wn : f.wp, wh: up ? f.wp : f.wn}; }).sort((a, b) => b.w - a.w || b.hurt.length - a.hurt.length);
  }
  // สัปดาห์ที่ปัจจัยขยับแรงสุดหนึ่งในสิบไปทางนั้น พอร์ตนี้ชนะหรือแพ้ตลาดเท่าไร
  function proof(items, D, tdex, pts, up) {
    const T = new Map(tdex.weeks), f = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1][0], b = pts[i][0]; if (plus(a, 7) !== b) continue;
      const t = ret(T, a, b), r = items.map(x => [x.b, ret(D[x.s].px, a, b)]).filter(x => x[1] !== null), w = r.reduce((z, x) => z + x[0], 0);
      if (t === null || r.length < items.length) continue;
      f.push([(pts[i][1] / pts[i - 1][1] - 1) * (up ? 1 : -1), r.reduce((z, x) => z + x[0] * x[1], 0) / w - t]);
    }
    if (f.length < 150) return null;
    const k = f.sort((a, b) => b[0] - a[0]).slice(0, Math.round(f.length / 10)).filter(x => x[0] > 0).map(x => x[1]), rest = mean(f.map(x => x[1]));
    if (k.length < 12) return null;
    const m = mean(k), sd = Math.sqrt(k.reduce((a, x) => a + (x - m) ** 2, 0) / (k.length - 1));
    return {n: k.length, lose: k.filter(x => x < 0).length, avg: m, t: (m - rest) / (sd / Math.sqrt(k.length))};
  }
  const parse = (h, ok) => { const seen = new Set(); return h.split(',').map(x => x.split('.')).map(([s, b]) => ({s: (s || '').toUpperCase(), b: Math.round(+b || 1000)})).filter(x => ok(x.s) && x.b > 0 && x.b <= 1e7 && !seen.has(x.s) && seen.add(x.s)).slice(0, MAX); };
  return {KEEP, MAX, stock, run, income, monthly, spread, shocks, proof, parse, dedupe, yearly, plus};
})();

// H คือเครื่องมือจาก app.js
async function labPage(h, H) {
  const {app, $, esc, nf, pct, dp, x2, thDate, getJSON, store, multiLine, barChart, LIST, SUM, FAV, SYMS, findStock, factorHref, here} = H;
  const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'], FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const [L, F, hist] = await Promise.all([getJSON('data/lab.json'), getJSON('data/factors.json').catch(() => null), getJSON('data/factor_history.json').catch(() => null)]);
  const info = s => LIST.find(c => c.symbol === s) || {}, by = k => LIST.filter(c => SUM[c.symbol]).sort((a, b) => (SUM[b.symbol][k] || 0) - (SUM[a.symbol][k] || 0)).map(c => c.symbol), flat = a => a.map(s => ({s, b: 1000}));
  const SETS = {fav: ['หุ้นที่ติดตาม', FAV.slice(0, LAB.MAX)], big: ['หุ้นใหญ่ 5 ตัว', by('marketCap').slice(0, 5)], div: ['ปันผลสูง 5 ตัว', by('dividendYield').slice(0, 5)]};
  const saved = store.get('lab', null), okItem = x => x && SYMS.has(x.s) && x.b > 0;
  const link = h.includes('=') ? LAB.parse(h.slice(4), s => SYMS.has(s)) : [];
  let items = saved && Array.isArray(saved.items) ? saved.items.filter(okItem) : [], years = saved && [1, 3, 5, 10].includes(saved.years) ? saved.years : 5, lump = saved && saved.lump > 0 ? saved.lump : 100000, goal = saved && saved.goal > 0 ? saved.goal : 1000, from = '', job = 0;
  const shared = link.length > 0; if (shared) { items = link; from = 'เปิดจากลิงก์ที่ส่งมา ถ้าแก้ไขจะบันทึกแทนพอร์ตที่เคยลองไว้ในเครื่องนี้'; }
  else if (!items.length) { const k = FAV.length ? 'fav' : 'big'; items = flat(SETS[k][1]); from = `ตัวอย่างเริ่มจาก${SETS[k][0]}`; }
  const save = () => { store.set('lab', {items, years, lump, goal}); if (location.hash.startsWith('#lab=')) history.replaceState(null, '', '#lab'); };
  const syms = a => a.map(s => `<a href="#${esc(s)}">${esc(s)}</a>`).join(', ');
  const baht = v => `<span class="${v > 0.5 ? 'up' : v < -0.5 ? 'down' : ''}">${v > 0.5 ? '+' : ''}${nf(v)}</span>`;

  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › ลองจัดพอร์ต</p>
    <h1>ลองจัดพอร์ตก่อนซื้อจริง</h1>
    <p>เลือกหุ้นที่สนใจ แล้วดูว่าถ้าซื้อทุกเดือนที่ผ่านมาจะเหลือเท่าไร ปันผลเข้าเดือนไหน และเรื่องอะไรทำให้เจ็บพร้อมกันทั้งพอร์ต</p>
    <div class="sec"><h2>หุ้นในพอร์ตนี้</h2>
      <div class="tabs" id="lset">${Object.entries(SETS).filter(([, v]) => v[1].length).map(([k, v]) => `<button type="button" data-set="${k}">${esc(v[0])}</button>`).join('')}<button type="button" data-set="none">ล้างทั้งหมด</button></div>
      <p class="small muted" id="lmsg" role="status">${esc(from)}</p>
      <ul class="labin" id="lin"></ul>
      <form class="field" id="ladd"><label for="lq" class="small muted">เพิ่มหุ้น</label><input id="lq" list="symlist" placeholder="เช่น PTT" autocomplete="off"><button>เพิ่ม</button></form>
      <p class="btns"><button type="button" id="lcopy">คัดลอกลิงก์พอร์ตนี้</button></p>
      <p class="note">เก็บไว้ในเบราว์เซอร์นี้เท่านั้น ถ้าส่งลิงก์ให้คนอื่น ในลิงก์จะมีชื่อหุ้นกับจำนวนเงินต่อเดือน</p></div>
    <div id="lout" aria-live="polite"></div></div>`;

  const inputs = () => {
    const all = items.reduce((a, x) => a + x.b, 0);
    $('#lin').innerHTML = items.map(x => `<li><a href="#${esc(x.s)}"><b>${esc(x.s)}</b><span class="small muted">${esc(info(x.s).name_th || '')}</span></a><label><span class="small muted">เดือนละ</span><input type="number" inputmode="numeric" min="1" max="10000000" step="any" value="${x.b}" data-b="${esc(x.s)}" aria-label="ซื้อ ${esc(x.s)} เดือนละกี่บาท"><span class="small muted">บาท</span></label><span class="w" data-w="${esc(x.s)}">${pct(x.b / all, 0)}</span><button type="button" data-rm="${esc(x.s)}" aria-label="เอา ${esc(x.s)} ออก">ออก</button></li>`).join('');
    app.querySelectorAll('[data-b]').forEach(el => el.addEventListener('input', () => {
      const v = +el.value, x = items.find(x => x.s === el.dataset.b); if (!(v > 0 && v <= 1e7)) return;
      x.b = v; save(); const sum = items.reduce((a, x) => a + x.b, 0); items.forEach(y => { const w = app.querySelector(`[data-w="${y.s}"]`); if (w) w.textContent = pct(y.b / sum, 0); });
      clearTimeout(job); job = setTimeout(output, 350);
    }));
    app.querySelectorAll('[data-rm]').forEach(el => el.addEventListener('click', () => { items = items.filter(x => x.s !== el.dataset.rm); change(`เอา ${el.dataset.rm} ออกแล้ว`); }));
  };
  const change = m => { $('#lmsg').textContent = m; save(); inputs(); output(); };
  const add = s => { if (items.some(x => x.s === s)) return change(`${s} อยู่ในพอร์ตแล้ว`); if (items.length >= LAB.MAX) return change(`ใส่ได้ไม่เกิน ${LAB.MAX} ตัว`); items.push({s, b: items.length ? items[items.length - 1].b : 1000}); change(`เพิ่ม ${s} แล้ว`); };

  const D = {}; let seq = 0;
  async function output() {
    const my = ++seq, box = $('#lout'); if (!box) return;
    if (!items.length) { box.innerHTML = '<div class="sec"><p>ยังไม่มีหุ้นในพอร์ต พิมพ์ชื่อหุ้นด้านบน หรือกดเลือกชุดเริ่มต้น</p></div>'; return; }
    const need = items.filter(x => !D[x.s]); if (need.length && !box.innerHTML) box.innerHTML = '<p class="loading">กำลังโหลดราคาย้อนหลัง</p>';
    const fail = [];
    await Promise.all(need.map(async x => { try { const d = LAB.stock(await getJSON(`data/fin/${x.s}.json`), L.start[x.s]); if (!d.last) throw 0; D[x.s] = d; } catch (e) { fail.push(x.s); } }));
    if (my !== seq || !here()) return;
    const A = items.filter(x => D[x.s]).map(x => ({...x}));
    if (!A.length) { box.innerHTML = '<div class="sec"><p class="muted">โหลดราคาไม่สำเร็จ ลองเปิดหน้านี้ใหม่อีกครั้ง</p></div>'; return; }
    past(box, A, fail);
  }

  function past(box, A, fail) {
    const end = L.tdex.weeks[L.tdex.weeks.length - 1][0], first = A.map(x => D[x.s].first).sort()[0], start = LAB.plus(end, -Math.round(years * 365.25)), R = LAB.run(A, D, L.tdex, start > first ? start : first), S = LAB.spread(A, D, L.tdex);
    const late = R.rows.filter(r => r.put && r.skip), none = R.rows.filter(r => !r.put), diff = R.value - R.tdex, all = A.reduce((a, x) => a + x.b, 0), per = {};
    A.forEach(x => { const k = info(x.s).sector_th; per[k] = (per[k] || 0) + x.b / all; });
    const big = Object.entries(per).sort((a, b) => b[1] - a[1])[0], lastPx = L.asOf;
    const mlabel = d => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(0, 4) + 543}`;
    box.innerHTML = `
    <div class="sec"><h2>ถ้าซื้อแบบนี้ทุกเดือนที่ผ่านมา</h2>
      <div class="tabs">${[1, 3, 5, 10].map(y => `<button type="button" data-y="${y}" aria-pressed="${y === years}">${y} ปี</button>`).join('')}</div>
      ${R.put ? `<div class="figs"><div><b>${nf(R.put)}</b><span>เงินที่ใส่ทั้งหมด (บาท)</span></div><div><b>${nf(R.value)}</b><span>มูลค่าตอนนี้ ${dp(R.value / R.put - 1)}</span></div><div><b>${nf(R.tdex)}</b><span>ถ้าซื้อกองทุน TDEX ${dp(R.tdex / R.put - 1)}</span></div><div><b>${pct(-R.dd, 0)}</b><span>เคยลงหนักที่สุด ส่วน TDEX ${pct(-R.ddB, 0)}</span></div></div>
      <p>พอร์ตนี้ได้<b class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? 'มากกว่า' : 'น้อยกว่า'}</b>ซื้อ TDEX ${nf(Math.abs(diff))} บาท${R.rate !== null && R.rateB !== null ? ` คิดเป็นเฉลี่ยปีละ ${pct(R.rate)} เทียบกับ ${pct(R.rateB)}` : ''}${R.ddFrom ? ` ช่วงที่เจ็บที่สุดคือ ${mlabel(R.ddFrom)} ถึง ${mlabel(R.ddAt)}` : ''}</p>
      <p class="legend"><span><i style="background:var(--gold)"></i>พอร์ตนี้</span><span><i style="background:var(--slate)"></i>ซื้อ TDEX</span><span><i style="background:var(--bar)"></i>เงินที่ใส่</span></p>
      <svg class="chart" id="lch" role="img" aria-label="มูลค่าพอร์ตที่ลองจัดเทียบกับ TDEX"></svg>
      <div class="scroll wraps"><table><thead><tr><th>หุ้น</th><th>เงินที่ใส่</th><th>มูลค่าตอนนี้</th><th>กำไรรวมปันผล</th><th>ปันผลที่ได้</th></tr></thead><tbody>${[...R.rows].filter(r => r.put).sort((a, b) => (b.value - b.put) - (a.value - a.put)).map(r => `<tr><td class="name"><a href="#${esc(r.s)}">${esc(r.s)}</a></td><td>${nf(r.put)}</td><td>${nf(r.value)}</td><td>${baht(r.value - r.put)}<br><span class="small">${dp(r.value / r.put - 1, 0)}</span></td><td>${nf(r.div)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">ช่วงนี้ยังไม่มีเดือนที่ซื้อได้ ลองเลือกช่วงที่ยาวขึ้น</p>'}
      ${late.length ? `<p class="small">${late.map(r => `${esc(r.s)} ซื้อได้ไม่ครบทุกเดือน`).join(' ')} เพราะยังไม่เข้าตลาด หยุดซื้อขาย หรือเพิ่งควบรวม เดือนนั้นเงินส่วนนี้ไม่ถูกนับทั้งสองฝั่ง</p>` : ''}${none.length ? `<p class="small">${none.map(r => esc(r.s)).join(', ')} ยังไม่มีราคาในช่วงนี้</p>` : ''}${fail.length ? `<p class="small down">โหลดราคาของ ${fail.map(esc).join(', ')} ไม่สำเร็จ จึงไม่ได้นับ</p>` : ''}
      <p class="note">ซื้อที่ราคาปิดของสัปดาห์แรกในแต่ละเดือน ปันผลหักภาษี 10% แล้วซื้อหุ้นเดิมเพิ่ม ยังไม่หักค่าซื้อขาย เราเลือกหุ้นจากรายชื่อ SET100 วันนี้ ซึ่งเป็นตัวที่รอดและโตมาแล้ว ผลย้อนหลังจึงมักสวยกว่าที่คนในอดีตทำได้จริง และไม่ได้บอกว่าอนาคตจะเป็นแบบนี้</p></div>

    <div class="sec"><h2>ปันผลเข้าเดือนไหนบ้าง</h2><div id="linc"></div></div>

    <div class="sec"><h2>อะไรทำให้เจ็บพร้อมกันทั้งพอร์ต</h2>
      ${S ? `<div class="key"><span class="small">ถือ ${S.n} ตัว แต่กระจายความเสี่ยงได้เท่ากับหุ้นที่ไม่เกี่ยวกันเลยเพียง</span><b>${nf(S.eff, 1)} ตัว</b></div>
      <p>${S.pairs.length ? `คู่ที่ขึ้นลงเหมือนกันที่สุดคือ ${syms(S.pairs[0].slice(0, 2)).replace(', ', ' กับ ')} ${S.pairs[0][2] >= 0.6 ? 'ซึ่งเหมือนกันมาก ถือสองตัวนี้แทบไม่ช่วยกระจายความเสี่ยง' : S.pairs[0][2] >= 0.35 ? 'ซึ่งเหมือนกันปานกลาง' : 'แต่ก็ยังเหมือนกันไม่มาก'} ` : ''}เงินกองใหญ่สุดอยู่ในหมวด${esc(big[0])} ${pct(big[1], 0)}</p>` : `<p>${A.length > 1 ? 'หุ้นชุดนี้มีราคาย้อนหลังสั้นเกินกว่าจะวัดการกระจายความเสี่ยง' : 'มีหุ้นตัวเดียว จึงยังไม่ได้กระจายความเสี่ยง ลองเพิ่มหุ้นจากหมวดอื่น'}</p>`}
      <div id="lfac"></div>
      <p class="note">${S ? `การกระจายความเสี่ยงคิดจากราคารายสัปดาห์ 3 ปีล่าสุด${S.left.length ? ` ไม่รวม ${S.left.map(esc).join(', ')} ที่ราคาย้อนหลังยังสั้น` : ''} ` : ''}ทิศทางของแต่ละเรื่องมาจากการอ่านโครงสร้างรายได้ของบริษัท นับเฉพาะคู่ที่มั่นใจ บริษัทอาจป้องกันความเสี่ยงไว้แล้ว ผลจริงจึงต่างได้</p></div>`;
    box.querySelectorAll('[data-y]').forEach(b => b.addEventListener('click', () => { years = +b.dataset.y; save(); past(box, A, fail); box.querySelector(`[data-y="${years}"]`).focus({preventScroll: true}); }));
    if (R.curve.length > 1) multiLine($('#lch'), R.curve.map(c => c[0]), [{name: 'เงินที่ใส่', values: R.curve.map(c => c[3]), color: 'var(--bar)'}, {name: 'TDEX', values: R.curve.map(c => c[2]), color: 'var(--slate)'}, {name: 'พอร์ตนี้', values: R.curve.map(c => c[1]), color: 'var(--gold)', w: 3}], 'บาท');
    incomeBox(A, lastPx); factorBox(A);
  }

  function incomeBox(A, asOf) {
    $('#linc').innerHTML = `<div class="hold"><label>ถ้าลงเงินก้อนนี้วันนี้ (บาท)<input type="number" id="llump" inputmode="numeric" min="1" step="any" value="${lump}"></label><label>อยากได้ปันผลเฉลี่ยเดือนละ (บาท)<input type="number" id="lgoal" inputmode="numeric" min="1" step="any" value="${goal}"></label></div><div id="lincOut"></div><svg class="chart" id="lmon" role="img" aria-label="ปันผลหลังหักภาษีแยกตามเดือนที่ขึ้น XD"></svg><div id="lmore"></div>`;
    const draw = () => {
      const I = LAB.income(A, D, lump, asOf), y = I.year / lump, none = I.month.map((v, i) => v ? -1 : i).filter(i => i >= 0), on = 12 - none.length;
      $('#lincOut').innerHTML = `<div class="figs"><div><b>${nf(I.year)}</b><span>ปันผลทั้งปีหลังหักภาษี (บาท)</span></div><div><b>${pct(y)}</b><span>ต่อปีของเงินที่ลง</span></div><div><b>${on}</b><span>เดือนที่มีหุ้นขึ้น XD</span></div><div><b>${y > 0 ? nf(Math.ceil(goal * 12 / y / 1000) * 1000) : '–'}</b><span>เงินที่ต้องมีเพื่อได้เฉลี่ยเดือนละ ${nf(goal)} บาท</span></div></div>`;
      $('#lmon').style.display = I.year ? '' : 'none'; if (I.year) barChart($('#lmon'), innerWidth < 600 ? MON.map((_, i) => i + 1) : MON, [{name: 'ปันผลหลังหักภาษี', values: I.month.map(v => v || null), color: 'var(--gold)'}], 1);
      const now = +asOf.slice(5, 7) - 1, coming = [0, 1, 2].map(k => (now + k) % 12), next = I.list.filter(x => coming.includes(+x.d.slice(5, 7) - 1)).sort((p, q) => coming.indexOf(+p.d.slice(5, 7) - 1) - coming.indexOf(+q.d.slice(5, 7) - 1) || (p.d.slice(8) < q.d.slice(8) ? -1 : 1));
      const fill = none.map(m => [m, LAB.monthly(L.xd, m, SUM, asOf, A.map(x => x.s)).slice(0, 3)]).filter(x => x[1].length);
      $('#lmore').innerHTML = `<div class="cols"><div><h3>ที่น่าจะขึ้น XD ภายในสามเดือนนี้</h3>${next.length ? `<div class="scroll wraps slim"><table><thead><tr><th>หุ้น</th><th>XD รอบก่อน</th><th>บาทต่อหุ้น</th><th>ได้ประมาณ</th></tr></thead><tbody>${next.map(x => `<tr><td><b><a href="#${esc(x.s)}">${esc(x.s)}</a></b></td><td>${esc(thDate(x.d))}</td><td>${x2(x.v)}</td><td>${nf(x.net)}</td></tr>`).join('')}</tbody></table></div><p class="note">เดาจากรอบก่อนเท่านั้น วันและจำนวนเงินปีนี้ต้องรอบริษัทประกาศ</p>` : `<p class="muted">รอบก่อนไม่มีหุ้นในพอร์ตขึ้น XD ช่วง${FULL[coming[0]]}ถึง${FULL[coming[2]]}</p>`}</div>
        <div><h3>เดือนที่ยังไม่มีปันผล</h3>${!none.length ? '<p>มีหุ้นขึ้น XD ครบทุกเดือนแล้ว</p>' : fill.length ? `<p>หุ้นเหล่านี้ขึ้น XD ในเดือนนั้นครบทั้งสามปีล่าสุด กดเพื่อลองใส่ในพอร์ต</p><ul class="labfill">${fill.map(([m, a]) => `<li><span>${MON[m]}</span>${a.map(s => `<button type="button" data-add="${esc(s)}">${esc(s)} <span class="muted">${pct(SUM[s].dividendYield)}</span></button>`).join('')}</li>`).join('')}</ul><p class="note">${none.length > fill.length ? `${none.filter(m => !fill.some(x => x[0] === m)).map(m => FULL[m]).join(' และ ')}ไม่มีหุ้น SET100 ที่ขึ้น XD เป็นประจำ ` : ''}ตัวเลขคือปันผล 12 เดือนเทียบราคา ยังไม่หักภาษี ปันผลสูงอาจมาจากครั้งพิเศษหรือราคาที่ลงมาก จึงควรอ่านหน้าหุ้นก่อน</p>` : `<p>${none.map(m => FULL[m]).join(' ')} ไม่มีหุ้น SET100 ตัวไหนขึ้น XD ครบทั้งสามปีล่าสุด ถ้าอยากมีเงินใช้ทุกเดือน ต้องแบ่งเก็บจากเดือนที่ปันผลเข้ามาก</p>`}</div></div>
        <p class="note">${innerWidth < 600 ? 'เลขใต้กราฟคือเดือน 1 ถึง 12 ' : ''}กราฟใช้ปันผลจริง 12 เดือนล่าสุด รวมปันผลพิเศษที่อาจไม่มีอีก วางตามเดือนที่ขึ้น XD เงินมักเข้าบัญชีหลังจากนั้นราวสองถึงสี่สัปดาห์ ต้องถือหุ้นก่อนวัน XD จึงได้ปันผล</p>`;
      app.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => add(b.dataset.add)));
    };
    const num = (id, set) => $(id).addEventListener('input', e => { const v = +e.target.value; if (!(v > 0 && v <= 1e10)) return; set(v); save(); draw(); });
    num('#llump', v => { lump = v; }); num('#lgoal', v => { goal = v; }); draw();
  }

  function factorBox(A) {
    const el = $('#lfac'); if (!F) { el.innerHTML = '<p class="muted">โหลดข้อมูลปัจจัยไม่สำเร็จ</p>'; return; }
    const a = LAB.shocks(A, F.sensitivity).filter(x => A.length < 2 || x.w > x.wh).slice(0, 6), f = id => F.factors.find(x => x.id === id);
    el.innerHTML = a.length ? `<ul class="watch labfac">${a.map(x => { const y = f(x.id), s = hist && hist.series[x.id], p = s && s.freq === 'week' && x.id !== 'stock_market' ? LAB.proof(A, D, L.tdex, s.points, x.up) : null, name = x.up ? y.up_th : y.down_th;
      return `<li><h3><a href="${factorHref(y, x.up)}">${esc(name)}</a><span>${pct(x.w, 0)} ของเงิน</span></h3><span class="track"><i style="width:${(x.w * 100).toFixed(1)}%"></i></span>
      <p>มักเสียประโยชน์ ${syms(x.hurt)}${x.help.length ? ` ส่วนที่มักได้ประโยชน์คือ ${syms(x.help)}` : ''}</p>
      ${p ? `<p class="small muted">ย้อนดู ${p.n} สัปดาห์ที่เรื่องนี้ขยับแรงที่สุดเท่าที่มีข้อมูล พอร์ตนี้แพ้ตลาด ${p.lose} สัปดาห์ เฉลี่ย${Math.abs(p.avg) < 0.0005 ? 'พอ ๆ กับตลาด' : `${p.avg < 0 ? 'แพ้' : 'ชนะ'} ${pct(Math.abs(p.avg))}`} ${Math.abs(p.t) < 2.5 ? 'ยังแยกจากความบังเอิญไม่ได้' : p.t < 0 ? 'ตรงกับที่คาด' : 'ซึ่งสวนทางกับที่คาด'}</p>` : ''}</li>`; }).join('')}</ul>` : '<p class="muted">ไม่มีเรื่องไหนที่เรามั่นใจว่ากระทบหุ้นชุดนี้</p>';
  }

  inputs(); await output();
  if (!$('#lset')) return;
  $('#lset').addEventListener('click', e => { const k = e.target.closest('[data-set]')?.dataset.set; if (!k) return; items = k === 'none' ? [] : flat(SETS[k][1]); change(k === 'none' ? 'ล้างแล้ว' : `ใส่${SETS[k][0]}แล้ว`); });
  $('#ladd').addEventListener('submit', e => { e.preventDefault(); const c = findStock($('#lq').value); if (!c) { $('#lmsg').textContent = 'ไม่พบหุ้นนี้ใน SET100'; return; } $('#lq').value = ''; add(c.symbol); });
  $('#lcopy').addEventListener('click', async e => { if (!items.length) { $('#lmsg').textContent = 'ยังไม่มีหุ้นในพอร์ต'; return; } const u = location.href.split('#')[0] + '#lab=' + items.map(x => x.s + '.' + Math.round(x.b)).join(','); try { await navigator.clipboard.writeText(u); e.target.textContent = 'คัดลอกแล้ว'; } catch (x) { $('#lmsg').textContent = u; } });
  document.title = 'ลองจัดพอร์ต · SET100';
}
if (typeof module !== 'undefined') module.exports = LAB;
