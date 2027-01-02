{
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isNum = v => typeof v === 'number' && isFinite(v);
const nf = (v, d = 0) => isNum(v) ? (Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toLocaleString('th-TH', {maximumFractionDigits: d, minimumFractionDigits: d}) : '–';
const mil = v => isNum(v) ? nf(v / 1e6, Math.abs(v) < 1e8 ? 1 : 0) : '–';
const pct = (v, d = 1) => isNum(v) ? nf(v * 100, d) + '%' : '–';
const sgn = v => isNum(v) ? (v > 0 ? 'up' : v < 0 ? 'down' : '') : '';
const x2 = v => isNum(v) ? nf(v, 2) : '–';
const slug = s => 'sector-' + String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const yearOf = p => p ? p.slice(0, 4) : '';
const qOf = p => { if (!p) return ''; const m = +p.slice(5, 7); return 'Q' + Math.ceil(m / 3) + '/' + p.slice(2, 4); };
const thDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('th-TH', {day: 'numeric', month: 'short', year: 'numeric'}) : '–';
const median = a => { const b = a.filter(isNum).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const CONF = {high: 'ตัวเลขรายได้แยกธุรกิจมาจากเอกสารของบริษัทเอง', medium: 'ตัวเลขรายได้แยกธุรกิจมาจากข่าวการเงินหรือผู้รวบรวมข้อมูล ยังไม่ได้เทียบกับ One Report ฉบับเต็ม', low: 'ข้อมูลรายได้แยกธุรกิจยังไม่ครบ ใช้ประกอบการอ่านเท่านั้น'};
const FREQ = {annual: 'ปีละครั้ง', semiannual: 'ปีละสองครั้ง (ระหว่างกาลและประจำปี)', quarterly: 'รายไตรมาส', none: 'ไม่ได้จ่ายในช่วงหลัง', irregular: 'ไม่สม่ำเสมอ'};

const RAWDATA = 'https://raw.githubusercontent.com/kulthawat53025/heng909/main/public/data/';
let LIST = [], SUM = {}, META = {}, FAIR = {rows: {}};
// ส่วนต่างระหว่างราคาที่ควรเป็นกับราคาวันนี้ บวกแปลว่าวันนี้ถูกกว่า
const gapHTML = g => isNum(g) ? `<span class="${sgn(g)}">${g > 0 ? '+' : ''}${pct(g, 0)}</span>` : '';
const fairCell = s => { const f = FAIR.rows[s]; return f && isNum(f.v) ? `${x2(f.v)}<br><span class="small">${gapHTML(f.gap)}${f.swing ? ' <span class="muted">กำไรผันผวน</span>' : ''}</span>` : '<span class="muted">คำนวณไม่ได้</span>'; };
// ผลที่มาช้าหลังผู้ใช้เปลี่ยนหน้าไปแล้วจะไม่ถูกส่งต่อ หน้าเก่าจึงเขียนทับหน้าใหม่ไม่ได้
let NAV = 0, cache = {};
const here = p => { const n = NAV; return new Promise((ok, no) => p.then(v => { if (n === NAV) ok(v); }, e => { if (n === NAV) no(e); })); };
const load = async u => { const c = cache; if (c[u]) return c[u]; const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return c[u] = await r.json(); };
const getJSON = u => here(load(u));
// วันที่ในไทยตอนนี้ ไม่ขึ้นกับเขตเวลาของเครื่อง
const today = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
const fullMonth = d => new Date(d.slice(0, 7) + '-01T00:00:00').toLocaleDateString('th-TH', {month: 'long', year: 'numeric'}).replace('พ.ศ. ', '');
const RUN = '<a href="https://github.com/kulthawat53025/heng909/actions/workflows/refresh-data.yml" target="_blank" rel="noopener">หน้างานอัปเดต</a>';

// ---------- charts
const tip = document.body.appendChild(Object.assign(document.createElement('div'), {className: 'tip', hidden: true}));
const showTip = (t, x, y) => { tip.textContent = t; tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px'; tip.style.top = (y > 60 ? y - 44 : y + 20) + 'px'; };
const hideTip = () => { tip.hidden = true; };
const hoverTips = el => { el.addEventListener('pointermove', e => { const m = e.target.closest('[data-tip]'); m ? showTip(m.dataset.tip, e.clientX, e.clientY) : hideTip(); }); el.addEventListener('pointerleave', hideTip); el.addEventListener('focusin', e => { const m = e.target.closest('[data-tip]'); if (m) { const b = m.getBoundingClientRect(); showTip(m.dataset.tip, b.x + b.width / 2, b.y); } }); el.addEventListener('focusout', hideTip); };
const observers = [];
function clearObs() { while (observers.length) observers.pop().disconnect(); }
function barChart(svg, labels, series, unit) {
  const draw = () => {
    const W = svg.clientWidth || 600, H = 230, L = 64, B = 28, T = 10;
    const all = series.flatMap(s => s.values).filter(isNum);
    if (!all.length) { svg.innerHTML = ''; return; }
    let mx = Math.max(0, ...all), mn = Math.min(0, ...all); if (mx === mn) mx = mn + 1;
    const y = v => T + (H - T - B) * (mx - v) / (mx - mn);
    const gw = (W - L) / labels.length, bw = Math.max(4, Math.min(34, gw * 0.7 / series.length));
    let g = '';
    for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4; g += `<line class="ax" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(nf(v / unit, Math.abs(mx - mn) / unit < 10 ? 1 : 0))}</text>`; }
    labels.forEach((lb, i) => {
      const cx = L + gw * i + gw / 2;
      series.forEach((s, j) => { const v = s.values[i]; if (!isNum(v)) return; const x = cx - bw * series.length / 2 + bw * j; const y0 = y(Math.max(v, 0)), h = Math.abs(y(v) - y(0)); g += `<rect x="${x}" y="${y0}" width="${bw - 2}" height="${Math.max(h, 1)}" rx="2" fill="${s.color}" data-tip="${esc(s.name)} ${esc(lb)}  ${esc(nf(v / unit, unit === 1 ? 2 : 0))}"/>`; });
      g += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${esc(lb)}</text>`;
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
  };
  if (!svg.dataset.h) { svg.dataset.h = 1; hoverTips(svg); }
  const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
}
function lineChart(svg, pts, unit = 'บาท') {
  const draw = () => {
    const W = svg.clientWidth || 600, H = 220, L = 52, B = 26, T = 10;
    if (pts.length < 2) { svg.innerHTML = ''; return; }
    const vs = pts.map(p => p[1]); const mx = Math.max(...vs), lo = Math.min(...vs), mn = lo > 0 ? lo * 0.97 : lo;
    const x = i => L + (W - L) * i / (pts.length - 1), y = v => T + (H - T - B) * (mx - v) / ((mx - mn) || 1);
    let g = '';
    for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4; g += `<line class="ax" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(nf(v, mx < 20 ? 2 : mx < 200 ? 1 : 0))}</text>`; }
    let lastY = '', lastX = -99;
    pts.forEach((p, i) => { const yr = p[0].slice(0, 4); if (yr !== lastY && p[0].slice(5, 7) <= '01' && x(i) - lastX > 44) { lastY = yr; lastX = x(i); g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(yr)}</text>`; } });
    g += `<polyline fill="none" stroke="var(--slate)" stroke-width="2" points="${pts.map((p, i) => x(i).toFixed(1) + ',' + y(p[1]).toFixed(1)).join(' ')}"/>`;
    const lp = pts[pts.length - 1]; g += `<circle cx="${x(pts.length - 1)}" cy="${y(lp[1])}" r="4" fill="var(--yel)" stroke="var(--ink)" stroke-width="1.5"/><line class="cross" y1="${T}" y2="${H - B}" stroke="var(--mute)" visibility="hidden"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
    svg.onpointermove = e => { const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - b.left - L) / (W - L) * (pts.length - 1)))), c = svg.querySelector('.cross'); c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('visibility', 'visible'); showTip(thDate(pts[i][0]) + '  ' + x2(pts[i][1]) + ' ' + unit, b.left + x(i), b.top + y(pts[i][1])); };
    svg.onpointerleave = () => { svg.querySelector('.cross')?.setAttribute('visibility', 'hidden'); hideTip(); };
  };
  const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
}
// หลายเส้นบนแกนเดียว days คือวันที่ series คือ [{name, values, color, w}]
function multiLine(svg, days, series, unit) {
  const draw = () => {
    const W = svg.clientWidth || 600, H = 260, L = 60, B = 26, T = 10, n = days.length;
    const vs = series.flatMap(s => s.values), raw = (Math.max(...vs) - Math.min(...vs)) / 4 || 1, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * p10 >= raw) * p10;
    const mn = Math.floor(Math.min(...vs) / step) * step, mx = Math.ceil(Math.max(...vs) / step) * step;
    const x = i => L + (W - L - 6) * i / (n - 1), y = v => T + (H - T - B) * (mx - v) / ((mx - mn) || 1);
    let g = '', lastX = -99, last = '';
    for (let v = mn; v <= mx + step / 2; v += step) g += `<line class="ax" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(nf(v, 0))}</text>`;
    days.forEach((d, i) => { const yr = d.slice(0, 4); if (yr !== last && (i === 0 || d.slice(5, 7) === '01') && x(i) - lastX > 40) { last = yr; lastX = x(i) + (i ? 0 : 16); g += `<text x="${x(i)}" y="${H - 6}" text-anchor="${i ? 'middle' : 'start'}">${+yr + 543}</text>`; } });
    g += series.map(s => `<polyline fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" stroke-linejoin="round" points="${s.values.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}"/>`).join('');
    g += `<line class="cross" y1="${T}" y2="${H - B}" stroke="var(--mute)" visibility="hidden"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
    svg.onpointermove = e => { const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - b.left - L) / (W - L - 6) * (n - 1)))), c = svg.querySelector('.cross'); c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('visibility', 'visible'); showTip(thDate(days[i]) + '\n' + series.map(s => s.name + ' ' + nf(s.values[i], 0) + ' ' + unit).join('\n'), b.left + x(i), b.top + 20); };
    svg.onpointerleave = () => { svg.querySelector('.cross')?.setAttribute('visibility', 'hidden'); hideTip(); };
  };
  const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
}
// หุ้นหนึ่งตัวต่อหนึ่งจุด วางตามค่า RSI จุดที่ค่าใกล้กันซ้อนขึ้นไป
function rsiStrip(svg, items, on) {
  const draw = () => {
    const W = svg.clientWidth || 600, B = 28, L = 8, step = W < 600 ? 10 : 16, r = step / 2 - 1;
    const min = Math.min(20, Math.floor(items[0].rsi / 10) * 10), max = Math.max(80, Math.ceil(items[items.length - 1].rsi / 10) * 10);
    const x = v => L + (W - 2 * L) * (v - min) / (max - min);
    const col = {}; const pos = items.map(c => { const k = Math.round(x(c.rsi) / step); col[k] = (col[k] || 0) + 1; return [k * step, col[k]]; });
    const H = Math.max(...Object.values(col)) * step + B + 36, base = H - B;
    let g = `<rect x="${x(min)}" y="24" width="${x(30) - x(min)}" height="${base - 24}" fill="var(--lo)" opacity=".5"/><rect x="${x(70)}" y="24" width="${x(max) - x(70)}" height="${base - 24}" fill="var(--hi)" opacity=".5"/><line class="ax" x1="${L}" x2="${W - L}" y1="${base}" y2="${base}"/>`;
    g += `<text x="${x(30) - 6}" y="16" text-anchor="end">ต่ำกว่า 30</text><text x="${x(70) + 6}" y="16">สูงกว่า 70</text>`;
    for (let v = min; v <= max; v += 10) g += `<text x="${x(v)}" y="${H - 6}" text-anchor="${v === min ? 'start' : v === max ? 'end' : 'middle'}">${v}</text>`;
    items.forEach((c, i) => { const [cx, n] = pos[i]; g += `<a href="#${esc(c.symbol)}" class="${on(c) ? '' : 'off'}" aria-label="${esc(c.symbol)} RSI ${nf(c.rsi, 1)}" data-tip="${esc(c.symbol)}  RSI ${nf(c.rsi, 1)}"><rect x="${cx - step / 2}" y="${base - n * step}" width="${step}" height="${step}" fill="transparent"/><circle class="dot ${c.rsi < 30 ? 'lo' : c.rsi > 70 ? 'hi' : ''}" cx="${cx}" cy="${base - n * step + step / 2 - 1}" r="${r}"/></a>`; });
    const ends = [0, items.length - 1]; ends.forEach(i => { const [cx] = pos[i], k = Math.round(cx / step), top = base - Math.max(...[-2, -1, 0, 1, 2].map(j => col[k + j] || 0)) * step; g += `<text class="lb" x="${cx}" y="${top - 6}" text-anchor="middle">${esc(items[i].symbol)}</text>`; });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
  };
  if (!svg.dataset.h) { svg.dataset.h = 1; hoverTips(svg); }
  const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
}
// แท่งเทียนรายสัปดาห์ แท่งโปร่งคือปิดสูงกว่าเปิด แท่งทึบคือปิดต่ำกว่าเปิด แถวล่างคือปริมาณซื้อขาย
function candleChart(svg, bars, box) {   // box มีเมื่อเป็นกราฟรายวันที่สูงเท่าที่ว่างของกล่อง
  const draw = () => {
    const W = svg.clientWidth || 600, H = box ? box.clientHeight : W < 600 ? 300 : 380, L = 52, B = 26, T = 10, VH = box ? 36 : 48, P = H - B - VH - 12;
    const mx = Math.max(...bars.map(b => b[3])), mn = Math.min(...bars.map(b => b[4])), vm = Math.max(...bars.map(b => b[5]), 1);
    const step = (W - L) / bars.length, w = Math.max(1, Math.min(14, step * 0.68)), x = i => L + step * (i + 0.5), y = v => T + (P - T) * (mx - v) / ((mx - mn) || 1);
    let g = '', last = '', lx = -99;
    for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4; g += `<line class="ax" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(nf(v, mx < 20 ? 2 : mx < 200 ? 1 : 0))}</text>`; }
    const long = bars.length > 110;
    bars.forEach((b, i) => {
      const t = long ? b[0].slice(0, 4) : b[0].slice(0, 7);
      if (box ? (bars.length - 1 - i) % 5 === 2 : t !== last) { if ((box || last) && x(i) - lx > 56 && x(i) < W - 24) { g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(box ? shortDate(b[0]) : long ? t : new Date(b[0] + 'T00:00:00').toLocaleDateString('th-TH', {month: 'short', year: '2-digit'}))}</text>`; lx = x(i); } last = t; }
      const [, c, o, hi, lo, v] = b, up = c >= o, col = up ? 'var(--up)' : 'var(--down)', top = y(Math.max(o, c)), h = Math.max(1, Math.abs(y(o) - y(c)));
      g += `<path d="M${x(i)} ${y(hi)}V${top}M${x(i)} ${top + h}V${y(lo)}" stroke="${col}"/><rect x="${x(i) - w / 2}" y="${top}" width="${w}" height="${h}" fill="${up && w > 3 ? 'var(--card)' : col}" stroke="${col}"/><rect x="${x(i) - w / 2}" y="${H - B - VH * v / vm}" width="${w}" height="${VH * v / vm}" fill="var(--bar)" opacity=".6"/>`;
    });
    g += `<line class="cross" y1="${T}" y2="${H - B}" stroke="var(--mute)" visibility="hidden"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
    svg.onpointermove = e => { const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(bars.length - 1, Math.floor((e.clientX - r.left - L) / step))), b = bars[i], c = svg.querySelector('.cross');
      c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('visibility', 'visible');
      showTip(`${thDate(b[0])}  เปิด ${x2(b[2])}  สูง ${x2(b[3])}  ต่ำ ${x2(b[4])}  ปิด ${x2(b[1])}`, r.left + x(i), r.top + 40); };
    svg.onpointerleave = () => { svg.querySelector('.cross')?.setAttribute('visibility', 'hidden'); hideTip(); };
  };
  const ro = new ResizeObserver(draw); ro.observe(box || svg); observers.push(ro);
}
const rowsHTML = (items, fmt, hl) => { const mx = Math.max(...items.map(i => Math.abs(i.v || 0)), 1e-9); return `<div class="rows">${items.map((i, k) => `<div class="row"><span>${i.href ? `<a href="#${esc(i.href)}">${esc(i.label)}</a>` : esc(i.label)}</span><span class="track"><span class="fill${hl === k ? ' hl' : ''}" style="width:${(Math.max(i.v || 0, 0) / mx * 100).toFixed(1)}%;display:block"></span></span><span class="v">${esc(fmt(i.v, i))}</span></div>`).join('')}</div>`; };

// ---------- ราคาในวันและหุ้นที่ติดตาม
let DAY = {date: '', times: [], rows: {}};
const store = {get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
let FAV = store.get('fav', []);
if (!Array.isArray(FAV)) FAV = [];
const icon = k => `<svg class="ic" aria-hidden="true"><use href="#i-${k}"/></svg>`;
const chg = s => { const r = DAY.rows[s]; return r ? r.close / r.prev - 1 : null; };
const dp = (v, d = 1) => isNum(v) ? `<span class="${Math.abs(v) < 0.5 / 10 ** (d + 2) ? '' : sgn(v)}">${v > 0.5 / 10 ** (d + 2) ? '+' : ''}${pct(v, d)}</span>` : '–';
const shortDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('th-TH', {day: 'numeric', month: 'short'}) : '';
const dayWhen = () => DAY.date ? `${shortDate(DAY.date)} ถึง ${DAY.at} น.` : '';
// แท่งเทียนในวัน ข้อมูลแท่งละ 15 นาที วันเต็มมี 20 แท่ง รวม k แท่งติดกันเป็นแท่งเดียวเมื่อที่แคบ
const dayBars = (r, k = 1) => { const o = []; r.c.forEach((b, i) => { if (!b) return; const j = Math.floor(i / k), q = o[o.length - 1]; if (q && q[0] === j) { q[2] = Math.max(q[2], b[1]); q[3] = Math.min(q[3], b[2]); q[4] = b[3]; } else o.push([j, ...b]); }); return o; };
const DAYN = 20;
// เขียวคือปิดสูงกว่าหรือเท่ากับเปิด แดงคือปิดต่ำกว่าเปิด เส้นประคือราคาปิดวันก่อน
function candle(b, x, y, w, hollow) {
  const [, o, h, l, c] = b, col = c >= o ? 'var(--up)' : 'var(--down)', top = y(Math.max(o, c)), ht = Math.max(1, Math.abs(y(o) - y(c))), f = z => z.toFixed(1);
  return `<path d="M${f(x)} ${f(y(h))}V${f(top)}M${f(x)} ${f(top + ht)}V${f(Math.max(top + ht, y(l)))}" stroke="${col}"/><rect x="${f(x - w / 2)}" y="${f(top)}" width="${f(w)}" height="${f(ht)}" fill="${hollow && c >= o ? 'var(--card)' : col}"${hollow ? ` stroke="${col}"` : ''}/>`;
}
function spark(r, w, h) {
  const k = w < 90 ? 2 : 1, n = Math.max(DAYN, r.c.length) / k, a = dayBars(r, k), v = [r.prev, ...a.flatMap(b => [b[2], b[3]])], pad = Math.max(0, r.prev * 0.015 - Math.max(...v) + Math.min(...v)) / 2, hi = Math.max(...v) + pad, lo = Math.min(...v) - pad;   // ช่วงอย่างน้อย 1.5% ราคาขยับช่องเดียวจะได้ไม่ดูแรงเกินจริง
  const y = z => 1 + (h - 2) * (hi - z) / ((hi - lo) || 1), s = w / n;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><line x1="0" x2="${w}" y1="${y(r.prev).toFixed(1)}" y2="${y(r.prev).toFixed(1)}"/>${a.map(b => candle(b, s * (b[0] + 0.5), y, s * 0.64)).join('')}</svg>`;
}
const dayTip = s => { const r = DAY.rows[s]; return `${s}  ${x2(r.close)} บาท  ปิดวันก่อน ${x2(r.prev)}  (${dayWhen()})`; };
const dayHTML = (s, w = 72, h = 32) => { const r = DAY.rows[s]; return r ? `<span class="day" data-day="${esc(s)}" data-w="${w}" data-h="${h}" data-tip="${esc(dayTip(s))}">${spark(r, w, h)}<span class="n">${dp(chg(s))}</span></span>` : ''; };
const starHTML = s => `<button type="button" class="star" data-star="${esc(s)}" aria-pressed="${FAV.includes(s)}" aria-label="ติดตาม ${esc(s)}" title="${FAV.includes(s) ? 'เลิกติดตาม' : 'ติดตาม'}">${icon('star')}</button>`;
// ใส่ดาวและกราฟให้ชื่อหุ้นทุกที่ที่เป็นหัวแถว ไม่ว่าหน้าไหนเป็นคนวาด
function dress(root) {
  root.querySelectorAll('td.name:not([data-dr]),td:first-child:not([data-dr]),p.eff:not([data-dr])').forEach(c => {
    c.dataset.dr = 1;
    const a = [...c.querySelectorAll('a[href^="#"]')].filter(x => SYMS.has(x.textContent.trim()));
    if (a.length !== 1 || a[0].getAttribute('href') !== '#' + a[0].textContent.trim()) return;
    const s = a[0].textContent.trim(), at = a[0].parentElement.tagName === 'B' ? a[0].parentElement : a[0];
    c.classList.add('tick'); at.insertAdjacentHTML('beforebegin', starHTML(s));
    if (c.tagName === 'TD') at.insertAdjacentHTML('afterend', dayHTML(s)); else c.insertAdjacentHTML('beforeend', dayHTML(s));
  });
}
let SYMS = new Set();
// Universal ID ใช้ร่วมกับ Neurosob มี ID แล้วรายการนี้จะเก็บบนเซิร์ฟเวอร์ด้วย FMAP จำว่าแต่ละหุ้นกดติดตามหรือเลิกครั้งล่าสุดเมื่อไร สองเครื่องจึงรวมกันได้โดยไม่ทับกัน
const okMap = m => m && typeof m === 'object' && !Array.isArray(m) ? m : {};
let UID = store.get('uid', null), FMAP = okMap(store.get('favMap', {})), SYNC = {state: ''}, syncT = 0, syncJob = null;
if (!UID || !/^[0-9a-f]{32}$/.test(UID.key)) UID = null;
const fmtID = k => k.match(/.{4}/g).join('-');
function markFav(list) {   // บันทึกเฉพาะตัวที่เปลี่ยน เรียงเวลาตามลำดับที่เพิ่ม
  const on = new Set(list); let t = Date.now(), n = 0;
  list.forEach(s => { if (!FMAP[s] || !FMAP[s][0]) { FMAP[s] = [1, Math.max(t + n, FMAP[s] ? FMAP[s][1] + 1 : 0)]; n++; } });
  Object.keys(FMAP).forEach(s => { if (FMAP[s][0] && !on.has(s) && SYMS.has(s)) { FMAP[s] = [0, Math.max(t, FMAP[s][1] + 1)]; n++; } });
  if (n) store.set('favMap', FMAP);
  return n;
}
const mapList = () => Object.keys(FMAP).filter(s => FMAP[s][0]).sort((a, b) => FMAP[a][1] - FMAP[b][1]);
const takeMap = f => { for (const [s, v] of Object.entries(okMap(f))) if (!FMAP[s] || v[1] >= FMAP[s][1]) FMAP[s] = v; store.set('favMap', FMAP); };
const syncSay = (state, err) => { SYNC = {state, err, at: state === 'ok' ? new Date() : SYNC.at}; dispatchEvent(new Event('uid')); };
async function askID(key, make) {
  const r = await fetch('api/fav', {method: 'POST', headers: {'content-type': 'application/json', 'x-key': key}, body: JSON.stringify({f: FMAP, make}), keepalive: true}), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.f) throw new Error(j.error || 'store');
  return j;
}
function syncFav() {   // ทำทีละรอบ ถ้ามีการกดระหว่างรอ จะส่งอีกรอบ
  clearTimeout(syncT); syncT = 0;
  if (!UID) return Promise.resolve(false);
  if (syncJob) return syncJob.then(syncFav);
  const id = UID; syncSay('busy');
  syncJob = askID(id.key, true).then(j => {
    if (!UID || UID.key !== id.key) return false;
    UID.name = j.name; store.set('uid', UID); takeMap(j.f); showFav(mapList()); syncSay('ok'); return true;
  }).catch(() => { syncSay('fail'); return false; }).finally(() => { syncJob = null; });
  return syncJob;
}
const syncSoon = () => { if (UID) { clearTimeout(syncT); syncT = setTimeout(syncFav, 700); } };
document.addEventListener('visibilitychange', () => { if (!UID) return; if (document.hidden) { if (syncT) syncFav(); } else if (SYNC.state !== 'ok' || Date.now() - SYNC.at > 60e3) syncFav(); });
addEventListener('online', () => { if (UID) syncFav(); });
new MutationObserver(() => dress(app)).observe(app, {childList: true, subtree: true});
function setFav(list) { showFav(list); if (markFav(FAV)) syncSoon(); }
function showFav(list) {
  FAV = [...new Set(list)].filter(s => SYMS.has(s)); store.set('fav', FAV);
  document.querySelectorAll('[data-star]').forEach(b => { const on = FAV.includes(b.dataset.star); b.setAttribute('aria-pressed', on); b.title = on ? 'เลิกติดตาม' : 'ติดตาม'; });
  sideFav(); dispatchEvent(new Event('fav'));
}
document.addEventListener('click', e => { const b = e.target.closest('[data-star]'); if (!b) return; e.preventDefault(); const s = b.dataset.star; setFav(FAV.includes(s) ? FAV.filter(x => x !== s) : [...FAV, s]); });
addEventListener('storage', e => { if (e.key === 'uid') { UID = store.get('uid', null); dispatchEvent(new Event('uid')); } else if (e.key === 'favMap') FMAP = okMap(store.get('favMap', {})); else if (e.key === 'fav') { const l = store.get('fav', []); showFav(Array.isArray(l) ? l : []); } });
const sideFav = () => { $('#sidefav').innerHTML = FAV.length ? `<p>ติดตาม</p>${FAV.slice(0, 8).map(s => `<a href="#${esc(s)}"><span>${esc(s)}</span>${dp(chg(s))}</a>`).join('')}${FAV.length > 8 ? `<a href="#watch"><span class="muted">อีก ${FAV.length - 8} ตัว</span></a>` : ''}` : ''; };
// ราคาในวันอัปเดตบน GitHub ทุกชั่วโมงโดยไม่ build เว็บใหม่ เลือกไฟล์ที่ใหม่กว่าระหว่างที่นั่นกับที่ติดมากับเว็บ
async function loadDay() {
  const get = u => fetch(u, {cache: 'no-cache', signal: AbortSignal.timeout(5000)}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const age = d => d.date + d.at;
  const use = d => { if (d && d.at && d.times && (!DAY.date || age(d) > age(DAY))) { DAY = d; return true; } };
  const redraw = () => { app.querySelectorAll('[data-day]').forEach(n => { n.outerHTML = dayHTML(n.dataset.day, +n.dataset.w, +n.dataset.h); }); sideFav(); dispatchEvent(new Event('day')); };
  const far = get(RAWDATA + 'intraday.json').then(d => { if (use(d)) redraw(); }).catch(() => {});
  if (!DAY.date) { try { use(await get('data/intraday.json')); } catch (e) { await far; } } else await far;
}
setInterval(() => { if (!document.hidden) loadDay(); }, 6e5);
// แท่งรายวันย้อนหลัง 30 วันทำการ ไฟล์เปลี่ยนวันละครั้ง แท่งของวันนี้ต่อท้ายจากราคาในวัน
let DAILY = null;
async function loadDaily(done) {
  const get = u => fetch(u, {cache: 'no-cache', signal: AbortSignal.timeout(5000)}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const use = d => { if (d && d.dates && d.dates.length && (!DAILY || d.dates[d.dates.length - 1] > DAILY.dates[DAILY.dates.length - 1])) { DAILY = d; done(); } };
  if (DAILY) done();
  await Promise.all([DAILY ? 0 : get('data/daily.json').then(use), get(RAWDATA + 'daily.json').then(use)].map(p => Promise.resolve(p).catch(() => {})));
}
const dailyBars = s => { const a = DAILY && DAILY.rows[s] ? DAILY.dates.map((d, i) => [d, DAILY.rows[s][i]]) : [], r = DAY.rows[s]; if (r && r.day && !(DAILY && DAILY.dates.includes(DAY.date))) a.push([DAY.date, r.day]); return a.filter(x => x[1]).sort((x, y) => x[0] < y[0] ? -1 : 1).slice(-30).map(([d, [o, h, l, c, v]]) => [d, c, o, h, l, v]); };
function daily30(s) {
  const show = () => {
    const el = $('#d30'), b = dailyBars(s), r = DAY.rows[s]; if (!el || el.dataset.sym !== s) return;
    if (b.length < 2) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<h3>ราคารายวัน ${b.length} วันทำการ${r && r.close !== (SUM[s] || {}).price ? `<span class="move">ตอนนี้ ${x2(r.close)} บาท ${dp(chg(s))}</span>` : ''}</h3><div class="box"><svg class="chart" role="img" aria-label="แท่งเทียนรายวัน ${esc(s)}"></svg></div><p class="note">หนึ่งแท่งคือหนึ่งวัน แถวล่างคือปริมาณซื้อขาย ถึงวันที่ ${shortDate(b[b.length - 1][0])}</p>`;
    candleChart(el.querySelector('svg'), b, el.querySelector('.box'));
  };
  $('#d30').dataset.sym = s; on('day', show); loadDaily(show);
}
// แท่งเทียนใหญ่ของวัน แท่งโปร่งแท่งทึบแบบเดียวกับกราฟรายสัปดาห์
function dayChart(svg, r) {
  const draw = () => {
    const W = svg.clientWidth || 600, H = W < 520 ? 220 : 280, R = 56, B = 28, T = 12, a = dayBars(r), n = Math.max(DAYN, r.c.length); if (!a.length) { svg.innerHTML = ''; return; }
    const v = [r.prev, ...a.flatMap(b => [b[2], b[3]])], raw = (Math.max(...v) - Math.min(...v)) / 3 || 1, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * p10 >= raw) * p10;
    const mn = Math.floor(Math.min(...v) / step) * step, mx = Math.ceil(Math.max(...v) / step) * step, s = (W - R) / n, x = i => s * (i + 0.5), y = z => T + (H - T - B) * (mx - z) / ((mx - mn) || 1), w = Math.min(16, s * 0.6);
    let g = ''; for (let z = mn; z <= mx + step / 2; z += step) g += `<line class="ax" x1="0" x2="${W - R}" y1="${y(z)}" y2="${y(z)}"/>${Math.abs(y(z) - y(r.prev)) > 14 ? `<text x="${W - R + 8}" y="${y(z) + 4}">${esc(nf(z, step < 1 ? 1 : 0))}</text>` : ''}`;
    let lx = -99; DAY.times.forEach((t, i) => { if (/:00$/.test(t) && x(i) - lx > 48) { lx = x(i); g += `<text x="${i ? x(i) : 0}" y="${H - 6}" text-anchor="${i ? 'middle' : 'start'}">${t}</text>`; } });
    g += `<line class="prev" x1="0" x2="${W - R}" y1="${y(r.prev)}" y2="${y(r.prev)}"/><text class="lb" x="${W - R + 8}" y="${y(r.prev) + 4}">${esc(nf(r.prev, r.prev < 1000 ? 2 : 0))}</text><line class="cross" y1="${T}" y2="${H - B}" stroke="var(--mute)" visibility="hidden"/>${a.map(b => candle(b, x(b[0]), y, w, w > 4)).join('')}`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
    svg.onpointermove = e => { const b = svg.getBoundingClientRect(), i = (e.clientX - b.left) / s - 0.5, q = a.reduce((m, z) => Math.abs(z[0] - i) < Math.abs(m[0] - i) ? z : m), c = svg.querySelector('.cross'); c.setAttribute('x1', x(q[0])); c.setAttribute('x2', x(q[0])); c.setAttribute('visibility', 'visible'); showTip(`${DAY.times[q[0]]} น.  เปิด ${x2(q[1])}  สูง ${x2(q[2])}  ต่ำ ${x2(q[3])}  ปิด ${x2(q[4])}`, b.left + x(q[0]), b.top + y(q[2])); };
    svg.onpointerleave = () => { svg.querySelector('.cross')?.setAttribute('visibility', 'hidden'); hideTip(); };
  };
  const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
}
// รายการหุ้นแบบแถวสั้น ใช้บนหน้าแรก
const tickers = a => `<ul class="ticks">${a.map(s => `<li>${starHTML(s)}<a href="#${esc(s)}"><b>${esc(s)}</b><span class="small muted">${esc((LIST.find(c => c.symbol === s) || {}).name_th || '')}</span></a>${dayHTML(s)}<span class="px">${x2((DAY.rows[s] || SUM[s] || {}).close ?? (SUM[s] || {}).price)}</span></li>`).join('')}</ul>`;

// แผนที่ตลาด ขนาดช่องตามมูลค่าตลาด สีตามราคาเทียบวันก่อน เข้มสุดที่ 3%
const wide = t => t.replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, '').length * 7.6;   // สระบนล่างและวรรณยุกต์ไม่กินที่
const fitName = (t, w) => { if (wide(t) <= w) return t; let c = t.split('และ')[0]; if (wide(c) <= w) return c; while (c && wide(c + '…') > w) c = c.slice(0, -1); return c + '…'; };
function squarify(items, x, y, w, h) {   // items เรียงจากใหญ่ไปเล็ก คืน [item, x, y, w, h]
  const out = []; let a = items.filter(i => i.v > 0), left = a.reduce((s, i) => s + i.v, 0);
  while (a.length && w > 0 && h > 0) {
    const side = Math.min(w, h), k = w * h / left, worst = (n, sum) => Math.max(side * side * a[0].v * k / (sum * sum), sum * sum / (side * side * a[n - 1].v * k));
    let n = 1, sum = a[0].v * k;
    while (n < a.length && worst(n + 1, sum + a[n].v * k) <= worst(n, sum)) sum += a[n++].v * k;
    const t = sum / side; let p = 0;
    a.slice(0, n).forEach(i => { const d = i.v * k / t; out.push(w >= h ? [i, x, y + p, t, d] : [i, x + p, y, d, t]); p += d; left -= i.v; });
    if (w >= h) { x += t; w -= t; } else { y += t; h -= t; }
    a = a.slice(n);
  }
  return out;
}
const heat = v => !isNum(v) ? 'var(--h0)' : `color-mix(in oklab,var(--h${v < 0 ? 'dn' : 'up'}) ${Math.round(Math.sqrt(Math.min(1, Math.abs(v) / 0.03)) * 100)}%,var(--h0))`;
function marketMap(svg, groups, tall) {   // tall คือความสูงที่กำหนดเอง ใช้กับแผนที่ของหมวดเดียว
  const draw = () => {
    const W = svg.clientWidth || 600, H = tall || (W < 600 ? 620 : 460), f = z => z.toFixed(1); let g = '';
    const secs = groups.map(s => ({s, v: s.mcap})).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    for (const [{s}, x, y, w, h] of squarify(secs, 0, 0, W + 4, H + 4)) {
      const iw = w - 4, ih = h - 4, top = !tall && iw > 64 && ih > 52 ? 20 : 0;
      if (top) g += `<svg x="${f(x)}" y="${f(y)}" width="${f(iw)}" height="20"><text class="sn" x="1" y="14">${esc(fitName(s.th, iw))}</text></svg>`;
      const list = s.items.map(c => ({c, v: c.marketCap || 0})).sort((a, b) => b.v - a.v);
      for (const [{c}, a, b, cw, ch] of squarify(list, x, y + top, iw, ih - top)) {
        const d = chg(c.symbol), n = c.symbol.length, fs = Math.min(24, (cw - 8) / (n * 0.66), ch * 0.42), two = fs >= 12 && ch > fs * 2.3;
        g += `<a href="#${esc(c.symbol)}" tabindex="-1" data-tip="${esc(`${c.symbol}  ${c.name_th || ''}\n${isNum(d) ? `${d > 0 ? '+' : ''}${pct(d)} เทียบวันก่อน  ` : ''}มูลค่าตลาด ${nf(c.marketCap / 1e9, 0)} พันล้านบาท`)}"><rect x="${f(a)}" y="${f(b)}" width="${f(Math.max(cw - 2, 1))}" height="${f(Math.max(ch - 2, 1))}" rx="${Math.min(cw, ch) > 24 ? 4 : 2}" fill="${heat(d)}"/>`;
        if (fs >= 9) g += `<text x="${f(a + cw / 2 - 1)}" y="${f(b + ch / 2 - 1 + (two ? -fs * 0.1 : fs * 0.36))}" style="font-size:${f(fs)}px">${esc(c.symbol)}</text>${two ? `<text class="pc" x="${f(a + cw / 2 - 1)}" y="${f(b + ch / 2 + fs * 0.9)}" style="font-size:${f(Math.max(10, Math.min(15, fs * 0.68)))}px">${isNum(d) ? `${d > 0 ? '+' : ''}${pct(d)}` : ''}</text>` : ''}`;
        g += '</a>';
      }
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
  };
  hoverTips(svg);
  const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
}

// ---------- home
function sectorGroups() {
  const g = {};
  LIST.forEach(c => { (g[c.sector] ||= {name: c.sector, th: c.sector_th, items: []}).items.push({...c, ...(SUM[c.symbol] || {})}); });
  return Object.values(g).map(s => ({...s, mcap: s.items.reduce((a, c) => a + (c.marketCap || 0), 0)})).sort((a, b) => b.mcap - a.mcap);
}
function companyTable(items, sortKey) {
  const it = [...items].sort((a, b) => (b[sortKey] ?? -1e18) - (a[sortKey] ?? -1e18));
  return `<div class="scroll"><table><thead><tr><th>หุ้น</th><th>ราคาปิด</th><th>ราคาที่ควรเป็น</th><th>มูลค่าตลาด (ลบ.)</th><th>P/E</th><th>P/BV</th><th>ปันผล 12 เดือน</th><th>รายได้ปีล่าสุด (ลบ.)</th><th>รายได้โต</th><th>กำไรสุทธิ (ลบ.)</th><th>กำไรโต</th><th>อัตรากำไรสุทธิ</th><th>ROE</th></tr></thead><tbody>${it.map(c => `<tr><td class="name"><a href="#${esc(c.symbol)}">${esc(c.symbol)}</a><br><span class="small muted">${esc(c.name_th || c.name_en || '')}</span></td><td>${x2(c.price)}</td><td>${fairCell(c.symbol)}</td><td>${mil(c.marketCap)}</td><td>${x2(c.pe)}</td><td>${x2(c.pb)}</td><td>${pct(c.dividendYield)}</td><td>${mil(c.revenue)}${c.fcur && c.fcur !== 'THB' ? ' <span class="small muted">' + esc(c.fcur) + '</span>' : ''}</td><td class="${sgn(c.revenueGrowth)}">${pct(c.revenueGrowth)}</td><td>${mil(c.netIncome)}${c.fcur && c.fcur !== 'THB' ? ' <span class="small muted">' + esc(c.fcur) + '</span>' : ''}</td><td class="${sgn(c.profitGrowth)}">${pct(c.profitGrowth)}</td><td>${pct(c.netMargin)}</td><td>${pct(c.roe)}</td></tr>`).join('')}</tbody></table></div>`;
}
function home() {
  const groups = sectorGroups();
  const rows = LIST.map(c => ({...c, ...(SUM[c.symbol] || {})}));
  groups.forEach(g => g.items.forEach(c => { c.gap = (FAIR.rows[c.symbol] || {}).gap; c.day = chg(c.symbol); }));
  const total = rows.reduce((a, c) => a + (c.marketCap || 0), 0);
  const payers = rows.filter(c => (c.dividendYield || 0) > 0).length;
  const topYield = [...rows].filter(c => isNum(c.dividendYield)).sort((a, b) => b.dividendYield - a.dividendYield).slice(0, 10);
  app.innerHTML = `<div class="wrap">
  <h1>ภาพรวมวันนี้<span class="full" id="hwhen"></span></h1>
  <div class="grid">
    <section class="sec board g12" id="hset"></section>
    <section class="sec g12" id="hmap"></section>
    <section class="sec g4" id="hfav"></section>
    <section class="sec g4" id="hup"></section>
    <section class="sec g4" id="hdn"></section>
    <section class="sec g5" id="hplan"><h2>แผนซื้อต้นเดือน</h2><p class="loading">กำลังโหลด</p></section>
    <section class="sec g7"><h2>ทั้ง 100 บริษัท</h2>
      <div class="key"><span class="small">มูลค่าตลาดรวม</span><b>${esc(nf(total / 1e12, 2))} ล้านล้านบาท</b></div>
      <div class="figs"><div><b>${x2(median(rows.map(r => r.pe)))}</b><span>P/E มัธยฐาน</span></div><div><b>${pct(median(rows.map(r => r.dividendYield)))}</b><span>ปันผลมัธยฐาน</span></div><div><b>${payers}</b><span>บริษัทที่จ่ายปันผลใน 12 เดือน</span></div></div></section>
    <section class="sec g7" id="hnews"><h2>ข่าวที่กระทบหุ้น</h2><p class="loading">กำลังโหลด</p></section>
    <section class="sec g5" id="hsec"></section>
    <section class="sec g12"><h2>ปันผลสูงสุด 10 อันดับ</h2><p class="small muted">เงินปันผลที่จ่ายใน 12 เดือน หารด้วยราคาล่าสุด</p>
      ${rowsHTML(topYield.map(c => ({label: c.symbol + ' · ' + c.sector_th, v: c.dividendYield, href: c.symbol})), v => pct(v), 0)}
      <p class="note">ปันผลสูงอาจมาจากปันผลพิเศษครั้งเดียว หรือราคาหุ้นที่ลดลงมาก เปิดหน้าบริษัทเพื่อดูประวัติการจ่ายก่อนสรุป</p></section>
  </div>
  <div class="sec"><h2>รายชื่อตามหมวด</h2>
    <div class="chips">${groups.map(g => `<a href="#${slug(g.name)}">${esc(g.th)} ${g.items.length}</a>`).join('')}</div>
    <p class="field"><label for="sort" class="small muted">เรียงตาม</label><select id="sort"><option value="marketCap">มูลค่าตลาด</option><option value="day">ราคาขึ้นวันนี้</option><option value="gap">ถูกกว่าราคาที่ควรเป็น</option><option value="dividendYield">อัตราปันผล</option><option value="roe">ROE</option><option value="netMargin">อัตรากำไรสุทธิ</option><option value="revenueGrowth">รายได้โต</option><option value="profitGrowth">กำไรโต</option></select></p>
    <p class="small muted">ราคาที่ควรเป็นคำนวณจากมูลค่าทางบัญชีและกำไร ตัวเลขสีเขียวแปลว่าวันนี้ถูกกว่าที่สูตรบอก เป็นค่าประมาณ ไม่ใช่ราคาเป้าหมาย <a href="#dividend-how">ดูวิธีคิดและผลทดสอบ</a></p><div id="secs"></div>
  </div></div>`;
  const live = () => {
    if (!$('#hset')) return;
    const c = LIST.map(x => [x.symbol, chg(x.symbol)]).filter(x => isNum(x[1])).sort((a, b) => b[1] - a[1]), I = DAY.rows.SET, up = c.filter(x => x[1] > 0).length, dn = c.filter(x => x[1] < 0).length;
    $('#hwhen').textContent = DAY.date ? `ราคาวันที่ ${dayWhen()} อัปเดตทุกชั่วโมงช่วงตลาดเปิด` : 'ยังไม่มีราคาในวัน';
    $('#hset').innerHTML = I ? `<div class="lead"><div class="key"><span class="small">ดัชนี SET</span><b>${nf(I.close, 2)}</b><span class="move"><span class="pill">${dp(chg('SET'), 2)}</span> ${I.close >= I.prev ? '+' : ''}${nf(I.close - I.prev, 2)} จุด</span></div>
      <div class="ud"><div class="udbar" aria-hidden="true"><i class="u" style="flex-grow:${up}"></i><i style="flex-grow:${c.length - up - dn}"></i><i class="d" style="flex-grow:${dn}"></i></div><p><span><b class="up">${up}</b> ขึ้น</span><span><b>${c.length - up - dn}</b> เท่าเดิม</span><span><b class="down">${dn}</b> ลง</span></p><p class="note">จำนวนหุ้นขึ้นลงนับเฉพาะ SET100</p></div></div>
      <div><svg class="chart" id="chSet" role="img" aria-label="ดัชนี SET ระหว่างวัน"></svg><p class="note">แท่งละ 15 นาที เขียวคือปิดสูงกว่าเปิด แดงคือปิดต่ำกว่าเปิด เส้นประคือระดับปิดวันก่อน</p></div>` : '<h2>ดัชนี SET</h2><p class="muted">ยังไม่มีราคาในวันของรอบล่าสุด</p>';
    if (I) dayChart($('#chSet'), I);
    $('#hmap').hidden = !c.length;
    if (c.length) { $('#hmap').innerHTML = `<div class="split"><h2>แผนที่ตลาดวันนี้</h2><p class="scale" aria-hidden="true"><span>−3%</span><i></i><span>+3%</span></p></div><svg class="chart map" role="img" aria-label="แผนที่หุ้น SET100 หุ้นขึ้น ${up} ตัว ลง ${dn} ตัว รายละเอียดทุกตัวอยู่ในตารางด้านล่าง"></svg><p class="note">ช่องใหญ่คือบริษัทใหญ่ สีบอกว่าราคาขึ้นหรือลงจากวันก่อนแค่ไหน กดที่ช่องเพื่อเปิดหน้าหุ้น</p>`; marketMap($('#hmap svg'), groups); }
    $('#hup').innerHTML = `<h2>ขึ้นมากที่สุด</h2>${tickers(c.filter(x => x[1] > 0).slice(0, 5).map(x => x[0]))}`;
    $('#hdn').innerHTML = `<h2>ลงมากที่สุด</h2>${tickers(c.filter(x => x[1] < 0).slice(-5).reverse().map(x => x[0]))}`;
    $('#hsec').innerHTML = `<h2>หมวดไหนขึ้นหรือลง</h2><p class="small muted">ค่ากลางของหุ้นในหมวดเทียบวันก่อน ตัวเลขท้ายคือมูลค่าตลาด (ล้านล้านบาท)</p><ul class="secs">${groups.map(g => { const m = median(g.items.map(x => chg(x.symbol))); return [m ?? -9, `<li><a href="#${slug(g.name)}">${esc(g.th)}</a>${dp(m)}<span class="muted">${nf(g.mcap / 1e12, 2)}</span></li>`]; }).sort((a, b) => b[0] - a[0]).map(x => x[1]).join('')}</ul>`;
    favs();
  };
  const favs = () => { if ($('#hfav')) $('#hfav').innerHTML = `<h2><a href="#watch">หุ้นที่ติดตาม</a></h2>${FAV.length ? tickers(FAV.slice(0, 7)) + (FAV.length > 7 ? `<p class="note"><a href="#watch">ดูทั้งหมด ${FAV.length} ตัว</a></p>` : '') : `<p>กดดาวข้างชื่อหุ้นตัวไหนก็ได้ หุ้นนั้นจะมาอยู่ตรงนี้</p><p class="small muted">หรือเริ่มจากหุ้นใหญ่สุดในตลาด</p>${tickers([...rows].sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0)).slice(0, 4).map(c => c.symbol))}`}`; };
  live(); on('day', live); on('fav', favs);
  getJSON('data/us.json').then(A => { const M = mixPlan(A), el = $('#hplan'); if (el) el.innerHTML = M.stale ? `<h2><a href="#plan">แผนซื้อต้นเดือน</a></h2><p><b class="down">ยังไม่มีสัดส่วนของเดือน${esc(fullMonth(today()))}</b> อย่าเพิ่งซื้อตามตัวเลขเดิม</p>` : `<h2><a href="#plan">แผนซื้อต้นเดือน</a></h2><p>${M.done ? 'เดือนนี้ซื้อตั้งแต่' : 'ซื้อ'}วันที่ ${esc(thDate(M.day))} ${inView(M.day) ? 'มี S&amp;P 500 กองหุ้นปันผล หุ้นพลังงาน หุ้นยา หุ้นแร่หายาก' : 'มี S&amp;P 500'} ทอง และ Nasdaq 100</p><p class="small tags">${M.list.map(x => `<a href="#plan">${esc(REAL[x.symbol] || x.symbol)} ${pct(x.weight, 0)}</a>`).join('')}</p><p class="note">${M.sure ? '' : 'สัดส่วนยังเป็นเบื้องต้น '}<a href="#plan">ดูว่าต้องซื้อกองละกี่บาท</a></p>`; }).catch(() => $('#hplan')?.remove());
  loadNews().then(n => { const el = $('#hnews'), a = n.stories.filter(s => s.factors.some(x => x.dir) || s.stocks.length).slice(0, 5); if (el) el.innerHTML = `<h2><a href="#news">ข่าวที่กระทบหุ้น</a></h2><ul class="heads">${a.map(s => `<li><a href="${esc(safeURL(s.url))}" target="_blank" rel="noopener">${esc(s.title)}</a><span class="small muted">${esc(s.source)} ${esc(ago(s.time))}</span></li>`).join('')}</ul>`; }).catch(() => $('#hnews')?.remove());
  const sel = $('#sort');
  try { sel.value = localStorage.getItem('sort') || 'marketCap'; } catch (e) {}
  const draw = () => { $('#secs').innerHTML = groups.map(g => `<h3 id="h-${slug(g.name)}"><a href="#${slug(g.name)}">${esc(g.th)}</a> <span class="muted small">${esc(g.name)} · ${g.items.length} บริษัท · ${nf(g.mcap / 1e9, 0)} พันล้านบาท</span></h3>${companyTable(g.items, sel.value)}`).join(''); };
  sel.addEventListener('change', () => { try { localStorage.setItem('sort', sel.value); } catch (e) {} draw(); });
  draw();
  document.title = 'SET100 ภาพรวมวันนี้';
}

// ---------- หุ้นที่ติดตาม
function watchPage(h) {
  const shared = h.includes('=') ? [...new Set(h.split('=')[1].toUpperCase().split(','))].filter(s => SYMS.has(s)) : [], more = shared.filter(s => !FAV.includes(s));
  const draw = () => {
    const a = FAV.map(s => ({...LIST.find(c => c.symbol === s), ...(SUM[s] || {}), ord: -FAV.indexOf(s), day: chg(s), gap: (FAIR.rows[s] || {}).gap})), up = a.filter(c => c.day > 0).length, dn = a.filter(c => c.day < 0).length, by = $('#wsort')?.value || 'ord';
    app.innerHTML = `<div class="wrap"><h1>หุ้นที่ติดตาม<span class="full">${a.length ? `${a.length} ตัว ราคาวันที่ ${dayWhen()}` : 'ยังไม่ได้เลือกหุ้น'}</span></h1>
      ${more.length ? `<div class="sec"><h2>รายชื่อจากลิงก์</h2><p>ลิงก์นี้มีหุ้น ${shared.length} ตัวคือ ${shared.map(esc).join(', ')}</p><p><button id="wadd" class="main">เพิ่ม ${more.length} ตัวเข้ารายการของเครื่องนี้</button></p></div>` : ''}
      <div class="sec"><form class="field" id="wform"><label for="wq" class="small muted">เพิ่มหุ้น</label><input id="wq" list="symlist" placeholder="เช่น PTT" autocomplete="off"><button>เพิ่ม</button></form><p class="small muted" id="wmsg" role="status"></p>
      ${a.length ? `<div class="figs"><div><b class="up">${up}</b><span>ขึ้น</span></div><div><b class="down">${dn}</b><span>ลง</span></div><div><b>${dp(median(a.map(c => c.day)))}</b><span>ค่ากลางวันนี้</span></div><div><b>${dp(chg('SET'))}</b><span>ดัชนี SET วันนี้</span></div></div>
        <p class="field"><label for="wsort" class="small muted">เรียงตาม</label><select id="wsort"><option value="ord">ลำดับที่เพิ่ม</option><option value="day">ราคาขึ้นวันนี้</option><option value="gap">ถูกกว่าราคาที่ควรเป็น</option><option value="dividendYield">อัตราปันผล</option><option value="marketCap">มูลค่าตลาด</option></select></p>
        ${companyTable(a, by)}` : '<p>พิมพ์ชื่อหุ้นด้านบน หรือกดดาวข้างชื่อหุ้นในหน้าไหนก็ได้</p>'}</div>
      ${a.length ? `<div class="sec"><h2>เปิดบนเครื่องอื่นหรือส่งต่อ</h2><p>${UID ? 'รายชื่อนี้เก็บไว้กับ <a href="#id">Universal ID</a> ของคุณ ใส่ ID เดียวกันที่เครื่องไหนก็จะเห็นรายการเดียวกัน' : 'รายชื่อนี้เก็บอยู่ในเบราว์เซอร์ของเครื่องนี้เท่านั้น ถ้าอยากให้จำข้ามเครื่อง ให้ใช้ <a href="#id">Universal ID</a>'}</p><p>ถ้าอยากส่งรายชื่อให้คนอื่น คัดลอกลิงก์นี้ได้ ในลิงก์มีแค่ชื่อหุ้น ไม่มี ID ของคุณ</p><p><button id="wcopy">คัดลอกลิงก์</button></p></div>` : ''}</div>`;
    if ($('#wsort')) { $('#wsort').value = by; $('#wsort').addEventListener('change', draw); }
    $('#wadd')?.addEventListener('click', () => { const l = [...FAV, ...more]; more.length = 0; history.replaceState(null, '', '#watch'); setFav(l); });
    $('#wform').addEventListener('submit', e => { e.preventDefault(); const c = findStock($('#wq').value); if (!c) { $('#wmsg').textContent = 'ไม่พบหุ้นนี้ใน SET100'; return; } if (FAV.includes(c.symbol)) { $('#wmsg').textContent = `${c.symbol} อยู่ในรายการแล้ว`; return; } setFav([...FAV, c.symbol]); $('#wq').focus(); });
    $('#wcopy')?.addEventListener('click', async e => { const u = location.href.split('#')[0] + '#watch=' + FAV.join(','); try { await navigator.clipboard.writeText(u); e.target.textContent = 'คัดลอกแล้ว'; } catch (x) { e.target.outerHTML = `<input readonly value="${esc(u)}" aria-label="ลิงก์รายชื่อหุ้น">`; } });
  };
  draw(); on('fav', draw); on('day', draw);
  document.title = 'หุ้นที่ติดตาม · SET100';
}

// ---------- Universal ID
function idPage() {
  let open = false, fresh = false;
  const NS = '<a href="https://neurosob.pages.dev" target="_blank" rel="noopener">Neurosob</a>';
  const state = () => SYNC.state === 'busy' ? 'กำลังบันทึก' : SYNC.state === 'fail' ? 'บันทึกขึ้นเซิร์ฟเวอร์ไม่สำเร็จ รายการยังอยู่ในเครื่องนี้และจะลองใหม่เอง' : SYNC.state === 'ok' ? `บันทึกล่าสุด ${SYNC.at.toLocaleTimeString('th-TH', {hour: '2-digit', minute: '2-digit'})} น.` : 'ยังไม่ได้บันทึกรอบนี้';
  const who = () => UID.name ? `ใช้อยู่ในชื่อ <b>${esc(UID.name)}</b> ` : '';
  const say = t => { $('#idmsg').textContent = t; };
  const enter = async (key, make, btn) => {
    btn.disabled = true; say('กำลังเชื่อมต่อ');
    try {
      const j = await askID(key, make);
      UID = {key, name: j.name}; store.set('uid', UID); takeMap(j.f); showFav(mapList()); fresh = open = make; syncSay('ok');
    } catch (e) { btn.disabled = false; say(e.message === 'unknown' ? 'ไม่พบ ID นี้ ลองตรวจว่าคัดลอกมาครบทุกตัว' : 'เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง'); }
  };
  const draw = () => {
    app.innerHTML = `<div class="wrap"><h1>Universal ID</h1>
      ${UID ? `<p><span id="idname">${who()}</span>จำหุ้นที่ติดตามไว้ <span id="idn">${FAV.length}</span> ตัว ID นี้ใช้กับ${NS}ได้ด้วย</p>
      <p class="small muted" id="idstate" role="status">${state()}</p>
      <div class="sec"><h2>ID ของคุณ</h2>${fresh ? '<p><b>เก็บ ID นี้ไว้ก่อนปิดหน้า</b> ถ้าหายจะเอารายการกลับมาไม่ได้</p>' : ''}
        <p><code class="uid">${open ? fmtID(UID.key) : '••••-••••-••••-••••-••••-••••-••••-••••'}</code></p>
        <p class="acts"><button id="idcopy" class="main">คัดลอก ID</button> <button id="idshow">${open ? 'ซ่อน' : 'แสดง ID'}</button></p>
        <p class="small muted" id="idmsg" role="status"></p>
        <p>ใครมี ID นี้จะเห็นและแก้ข้อมูลของคุณได้ทั้งสองเว็บ จึงไม่ควรส่งให้คนอื่น และยังไม่มีระบบขอ ID คืนถ้าลืม ให้จดหรือเก็บไว้ในที่ที่หาเจอ</p></div>
      <div class="sec"><h2>เลิกใช้ ID บนเครื่องนี้</h2><p>รายการหุ้นจะหายจากเครื่องนี้ แต่ยังเก็บอยู่กับ ID ใส่ ID เดิมเมื่อไรก็กลับมา</p><p><button id="idout">ออกจาก ID</button></p></div>`
      : `<p>ID เดียวจำหุ้นที่คุณติดตามไว้ให้ เปิดเว็บจากมือถือหรือคอมเครื่องไหนก็เห็นรายการเดียวกัน และเป็น ID เดียวกับ${NS}</p>
      <p class="small muted" id="idmsg" role="status"></p>
      <div class="sec"><div class="cols"><div><h2>มี ID แล้ว</h2><p>ใน Neurosob กดลิงก์ใต้กระดานคะแนนเพื่อดู ID แล้วคัดลอกมาวางที่นี่</p><form class="field" id="idform"><input id="idin" aria-label="Universal ID" placeholder="1a2b-3c4d-…" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="main">ใช้ ID นี้</button></form></div>
      <div><h2>ยังไม่มี ID</h2><p>สร้างใหม่ได้เลย ไม่ต้องใช้ชื่อหรืออีเมล</p><p><button id="idnew">สร้าง ID ใหม่</button></p></div></div>
      ${FAV.length ? `<p class="note">หุ้น ${FAV.length} ตัวที่ติดตามอยู่ในเครื่องนี้จะถูกรวมเข้ากับ ID ที่เลือก</p>` : ''}</div>`}
      <p class="note">ID เก็บเฉพาะรายชื่อหุ้นที่ติดตาม ส่วนจำนวนเงินที่กรอกในหน้าแผนซื้อยังอยู่ในเครื่องของคุณเท่านั้น</p></div>`;
    $('#idform')?.addEventListener('submit', e => { e.preventDefault(); const k = $('#idin').value.toLowerCase().replace(/[\s\u2010-\u2015-]/g, ''); if (!/^[0-9a-f]{32}$/.test(k)) { say('ID ต้องมี 32 ตัว ใช้เลข 0 ถึง 9 และตัวอักษร a ถึง f'); return; } enter(k, false, e.target.querySelector('button')); });
    $('#idnew')?.addEventListener('click', e => enter([...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''), true, e.target));
    $('#idshow')?.addEventListener('click', () => { open = !open; draw(); $('#idshow').focus(); });
    $('#idcopy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(fmtID(UID.key)); say('คัดลอกแล้ว'); } catch (e) { open = true; draw(); say('คัดลอกเองจากช่องด้านบนได้เลย'); } });
    $('#idout')?.addEventListener('click', async e => { e.target.disabled = true; if (!await syncFav()) { e.target.disabled = false; say('ยังออกไม่ได้ เพราะบันทึกรายการล่าสุดไม่สำเร็จ ลองใหม่เมื่อเน็ตกลับมา'); return; } UID = null; FMAP = {}; store.set('uid', null); store.set('favMap', FMAP); SYNC = {state: ''}; open = fresh = false; showFav([]); draw(); });
  };
  // ระหว่างบันทึกอัปเดตแค่บรรทัดสถานะ จะได้ไม่รบกวนตอนกำลังพิมพ์หรือกดปุ่ม
  let had = UID && UID.key; draw();
  on('uid', () => { const k = UID && UID.key; if (k !== had) { had = k; draw(); } else if ($('#idstate')) { $('#idstate').textContent = state(); $('#idname').innerHTML = who(); } });
  on('fav', () => { if ($('#idn')) $('#idn').textContent = FAV.length; });
  document.title = 'Universal ID · SET100';
}


// ---------- sector
async function sector(sl) {
  const g = sectorGroups().find(x => slug(x.name) === sl);
  if (!g) return notFound();
  app.innerHTML = `<div class="wrap"><p class="loading">กำลังโหลดหมวด ${esc(g.th)}</p></div>`;
  const res = await Promise.all(g.items.map(c => getJSON(`data/research/${c.symbol}.json`).catch(() => null)));
  const items = g.items.map((c, i) => ({...c, r: res[i]}));
  const biggest = [...items].sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0))[0];
  const bars = (key, title, fmt) => { const s = items.filter(c => isNum(c[key])).sort((a, b) => b[key] - a[key]); return s.length ? `<div><h3>${title}</h3>${rowsHTML(s.map(c => ({label: c.symbol, v: c[key], href: c.symbol})), fmt, 0)}</div>` : ''; };
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › ${esc(g.th)}</p>
    <div class="hero"><div>
      <h1>${esc(g.th)}<span class="full">${items.length} บริษัท ${esc(biggest.symbol)} ใหญ่ที่สุด</span></h1>
      <div class="key"><span class="small">มูลค่าตลาดรวมของหมวด</span><b>${esc(nf(g.mcap / 1e9, 0))} พันล้านบาท</b></div>
      <div class="figs"><div><b>${x2(median(items.map(c => c.pe)))}</b><span>P/E มัธยฐาน</span></div><div><b>${pct(median(items.map(c => c.dividendYield)))}</b><span>ปันผลมัธยฐาน</span></div><div><b>${pct(median(items.map(c => c.roe)))}</b><span>ROE มัธยฐาน</span></div></div>
      ${items.some(c => isNum(chg(c.symbol))) ? `<h3>ราคาวันนี้</h3><svg class="chart map" id="secMap" role="img" aria-label="แผนที่หุ้นในหมวด สีตามราคาเทียบวันก่อน"></svg><p class="note">ช่องใหญ่คือบริษัทใหญ่ เขียวคือขึ้น แดงคือลงจากวันก่อน</p>` : ''}
    </div><div>${bars('marketCap', 'มูลค่าตลาด (พันล้านบาท)', v => nf(v / 1e9, 0))}</div></div>
    <div class="sec"><h2>เทียบกันในหมวด</h2><div class="cols">${bars('dividendYield', 'อัตราปันผล 12 เดือน', v => pct(v))}${bars('roe', 'ROE ปีล่าสุด', v => pct(v))}${bars('netMargin', 'อัตรากำไรสุทธิ', v => pct(v))}${bars('revenueGrowth', 'รายได้โตจากปีก่อน', v => pct(v))}</div></div>
    <div class="sec"><h2>ตัวเลขสำคัญ</h2>${companyTable(items, 'marketCap')}</div>
    <div class="sec"><h2>แต่ละบริษัททำอะไร</h2><div class="cards">${items.map(c => `<a class="card" href="#${esc(c.symbol)}"><b>${esc(c.symbol)}</b> <span class="small muted">${esc(c.name_th || '')}</span><p class="small">${esc((c.r && c.r.business_th || '').slice(0, 220))}${c.r && (c.r.business_th || '').length > 220 ? '…' : ''}</p></a>`).join('')}</div></div>
  </div>`;
  const map = () => { if ($('#secMap')) marketMap($('#secMap'), [g], 280); };
  map(); on('day', map);
  document.title = g.th + ' · SET100';
}

// ---------- RSI ranking
const rsiCls = v => isNum(v) ? (v < 30 ? 'rlo' : v > 70 ? 'rhi' : '') : '';
function rsiPage() {
  const all = LIST.map(c => ({...c, ...(SUM[c.symbol] || {})}));
  const has = all.filter(c => isNum(c.rsi)).sort((a, b) => a.rsi - b.rsi);
  const none = all.filter(c => !isNum(c.rsi));
  if (!has.length) { app.innerHTML = '<div class="wrap"><h1>จัดอันดับ RSI</h1><p class="muted">ยังไม่มีข้อมูล RSI ในรอบล่าสุด</p></div>'; return; }
  const latest = has.reduce((m, c) => c.rsiDate > m ? c.rsiDate : m, '');
  const lo = has.filter(c => c.rsi < 30).length, hi = has.filter(c => c.rsi > 70).length;
  const secs = sectorGroups().sort((a, b) => a.th.localeCompare(b.th, 'th'));
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › จัดอันดับ RSI</p>
    <div class="hero"><div>
      <h1>จัดอันดับ RSI<span class="full">${esc(has[0].symbol)} ต่ำที่สุดใน SET100</span></h1>
      <p>เรียงจากหุ้นที่ RSI 14 วันต่ำที่สุดไปสูงที่สุด คำนวณจากราคาปิดวันที่ ${esc(thDate(latest))}</p>
      <div class="key"><span class="small">RSI ของ ${esc(has[0].symbol)}</span><b>${nf(has[0].rsi, 1)}</b></div>
      <div class="figs"><div><b>${lo}</b><span>หุ้นที่ RSI ต่ำกว่า 30</span></div><div><b>${hi}</b><span>หุ้นที่ RSI สูงกว่า 70</span></div><div><b>${nf(median(has.map(c => c.rsi)), 1)}</b><span>RSI มัธยฐาน</span></div></div>
    </div><div>
      <h3>RSI ต่ำแปลว่าอะไร</h3>
      <p>RSI ต่ำหมายถึงราคาลงมาแรงในช่วงสั้น ไม่ได้แปลว่าหุ้นถูก และไม่ได้แปลว่าราคาจะเด้งกลับ หุ้นที่มีข่าวร้ายหรือกำไรแย่ลงอาจมี RSI ต่ำอยู่ได้นาน ส่วน RSI สูงก็หมายถึงราคาขึ้นมาแรงในช่วงสั้น ไม่ได้แปลว่าต้องลง</p>
      <p>ตัวเลขนี้เทียบขนาดของวันที่ราคาขึ้นกับวันที่ราคาลงในช่วงประมาณ 14 วันทำการ มีค่าตั้งแต่ 0 ถึง 100 เส้นแบ่งที่นิยมใช้คือ 30 กับ 70 ควรเปิดหน้าบริษัทดูผลประกอบการประกอบด้วยเสมอ</p>
    </div></div>
    <div class="sec"><h2>RSI ของทั้งตลาด</h2>
      <p class="field"><label for="rsec" class="small muted">หมวด</label><select id="rsec"><option value="">ทุกหมวด</option>${secs.map(g => `<option value="${esc(g.name)}">${esc(g.th)} (${g.items.length})</option>`).join('')}</select></p>
      <p class="small muted">หนึ่งจุดคือหุ้นหนึ่งตัว วางตามค่า RSI แตะหรือชี้เพื่อดูชื่อ</p>
      <svg class="chart" id="rsiCh" role="group" aria-label="การกระจายของ RSI ทุกหุ้น"></svg>
      <h3>อันดับจากต่ำไปสูง</h3>
      <p class="legend"><span><i class="rlo"></i>RSI ต่ำกว่า 30</span><span><i class="rhi"></i>RSI สูงกว่า 70</span></p>
      <div id="rsiBox"></div>
      <p class="note">ราคาในตารางเป็นราคาปิดที่ใช้คำนวณ RSI จึงอาจไม่ตรงกับราคาล่าสุดในหน้าอื่น คอลัมน์ 5 วันก่อนนับเป็นวันทำการ จุดสูงสุด 52 สัปดาห์นับจากราคาสูงสุดระหว่างวัน ราคาไม่ได้ปรับเงินปันผล ในวันขึ้นเครื่องหมาย XD ค่า RSI จึงอาจลดลงตามราคาที่หักปันผล</p>
    </div></div>`;
  const sel = $('#rsec');
  const draw = () => {
    clearObs();
    const ok = c => !sel.value || c.sector === sel.value;
    const row = c => `<tr><td class="name"><a href="#${esc(c.symbol)}">${esc(c.symbol)}</a><br><span class="small muted">${esc(c.name_th || c.name_en || '')}</span><span class="small muted narrow">${esc(c.sector_th)}</span></td><td class="l">${esc(c.sector_th)}</td><td>${x2(c.rsiClose)}</td><td>${fairCell(c.symbol)}</td><td class="${rsiCls(c.rsi)}">${isNum(c.rsi) ? `<b>${nf(c.rsi, 1)}</b>` : 'รอข้อมูล'}${isNum(c.rsi) && c.rsiDate !== latest ? `<br><span class="small muted">ณ ${esc(thDate(c.rsiDate))}</span>` : ''}</td><td class="${rsiCls(c.rsiPrev)}">${nf(c.rsiPrev, 1)}</td><td>${pct(c.fromHigh52)}</td></tr>`;
    const a = has.filter(ok), b = none.filter(ok);
    rsiStrip($('#rsiCh'), has, ok);
    $('#rsiBox').innerHTML = `<div class="scroll"><table><thead><tr><th>หุ้น</th><th class="l">หมวด</th><th>ราคาปิด</th><th>ราคาที่ควรเป็น</th><th>RSI วันนี้</th><th>RSI 5 วันก่อน</th><th>เทียบจุดสูงสุด 52 สัปดาห์</th></tr></thead><tbody>${a.map(row).join('')}${b.map(row).join('')}</tbody></table></div>${b.length ? `<p class="note">${b.map(c => esc(c.symbol)).join(', ')} ยังมีราคารายวันต่อเนื่องไม่ถึง 15 วัน เช่น เพิ่งเข้าหรือเพิ่งกลับมาซื้อขาย จึงยังไม่จัดอันดับ</p>` : ''}`;
  };
  sel.addEventListener('change', draw); draw();
  document.title = 'จัดอันดับ RSI · SET100';
}

// ---------- stage
const STG = {1: ['สร้างฐาน', 'หยุดลงแล้วแต่ยังไม่ขึ้น'], 2: ['ขาขึ้น', 'ทำจุดสูงใหม่แล้วยังไม่หลุดเส้น'], 3: ['ทำยอด', 'แรงขึ้นเริ่มหมด'], 4: ['ขาลง', 'ทำจุดต่ำใหม่แล้วยังไม่ผ่านเส้น']};
const stgHTML = k => STG[k] ? `<span class="stg s${k}"><b>${k}</b> ${STG[k][0]}</span>` : '<span class="muted">จัดไม่ได้</span>';
const stgCount = a => [1, 2, 3, 4].map(k => a.filter(r => r.stage === k).length);
const STGWHY = {short: 'ราคาย้อนหลังไม่พอ', idle: 'ไม่มีการซื้อขายเกิน 30 วัน'};
const stgBar = (name, a) => { const n = stgCount(a), all = n.reduce((x, y) => x + y, 0) || 1; return `<div class="mixrow"><p><b>${name}</b> <span class="small muted">${nf(all)} ตัว</span></p><div class="mixbar" role="img" aria-label="${name} ${n.map((v, i) => `stage ${i + 1} ${v} ตัว`).join(' ')}">${n.map((v, i) => v ? `<span class="s${i + 1}" style="flex-grow:${v}" data-tip="stage ${i + 1} ${STG[i + 1][0]}  ${v} ตัว  ${pct(v / all, 0)}">${v / all > 0.06 ? v : ''}</span>` : '').join('')}</div></div>`; };
const stgLegend = `<p class="legend">${[1, 2, 3, 4].map(k => `<span><i class="s${k}"></i>${k} ${STG[k][0]}</span>`).join('')}<span><i class="ln"></i>ราคาปิดรายสัปดาห์</span><span><i class="ln avg"></i>ค่าเฉลี่ย 30 สัปดาห์</span></p>`;
// แถบสีคือ stage ของแต่ละสัปดาห์ h คือข้อมูลของหุ้นหนึ่งตัวใน stage_chart.json สัปดาห์สุดท้ายคือ week แกนเวลายาวเท่ากันทุกตัว
const STGN = 208;
function stageChart(svg, h, week, H) {
  const n = h.c.length, off = STGN - n, day = i => { const d = new Date(week + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 7 * (STGN - 1 - i)); return d.toISOString().slice(0, 10); };
  const draw = () => {
    const W = svg.clientWidth || 600, L = 46, B = 24, T = 4, vs = [...h.c, ...h.m].filter(isNum), hi = Math.max(...vs), lo = Math.min(...vs), pad = (hi - lo) * 0.06 || 1;
    const raw = (hi - lo) / 3 || 1, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * p10 >= raw) * p10, dec = step >= 1 && step % 1 === 0 ? 0 : step * 10 % 1 < 1e-9 ? 1 : 2;
    const s = (W - L) / STGN, x = i => L + s * (i + 0.5), y = v => T + (H - T - B) * (hi + pad - v) / (hi - lo + 2 * pad), f = v => v.toFixed(1);
    let g = '';
    for (let a = 0; a < n;) { let b = a; while (b < n && h.s[b] === h.s[a]) b++; const k = h.s[a], x0 = L + s * (a + off), w = s * (b - a); if (STG[k]) g += `<rect class="b${k}" x="${f(x0)}" y="${T}" width="${f(Math.max(w - 1, 0.5))}" height="${H - T - B}"/>${w > 18 ? `<text class="k" x="${f(x0 + w / 2)}" y="${T + 15}" text-anchor="middle">${k}</text>` : ''}`; a = b; }
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) g += `<line class="ax" x1="${L}" x2="${W}" y1="${f(y(v))}" y2="${f(y(v))}"/><text x="${L - 6}" y="${f(y(v) + 4)}" text-anchor="end">${nf(v, dec)}</text>`;
    for (let i = 1; i < STGN; i++) if (day(i).slice(0, 4) !== day(i - 1).slice(0, 4) && x(i) < W - 16) g += `<text x="${f(x(i))}" y="${H - 6}" text-anchor="middle">${+day(i).slice(0, 4) + 543}</text>`;
    // เส้นบนพื้นสีกับเส้นนอกพื้นสีคนละสีกันในโหมดมืด จุดแรกบนพื้นสีอยู่ทั้งสองเส้นเพื่อให้ต่อกัน
    const line = (a, c) => [true, false].map(band => { let d = '', on = false; a.forEach((v, i) => { const mine = !!STG[h.s[i]] === band || (!band && i && !STG[h.s[i - 1]]); if (!isNum(v) || !mine) { on = false; return; } d += `${on ? 'L' : 'M'}${f(x(i + off))} ${f(y(v))}`; on = true; }); return d ? `<path class="${c}${band ? ' in' : ''}" d="${d}"/>` : ''; }).join('');
    g += line(h.m, 'avg') + line(h.c, 'px') + `<line class="cross" y1="${T}" y2="${H - B}" stroke="var(--ink)" visibility="hidden"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
    svg.onpointermove = e => { const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - L) / s) - off)), c = svg.querySelector('.cross'), k = h.s[i]; c.setAttribute('x1', x(i + off)); c.setAttribute('x2', x(i + off)); c.setAttribute('visibility', 'visible');
      showTip(`${thDate(day(i + off))}  ${x2(h.c[i])} บาท\n${STG[k] ? `stage ${k} ${STG[k][0]}` : 'ยังจัด stage ไม่ได้'}`, r.left + x(i + off), r.top + 8); };
    svg.onpointerleave = () => { svg.querySelector('.cross')?.setAttribute('visibility', 'hidden'); hideTip(); };
  };
  const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
}
const stgAria = (s, r) => `กราฟราคา 4 ปีของ ${esc(s)} พร้อมแถบสี stage ตอนนี้ stage ${r.stage} ${STG[r.stage][0]}`;
async function stagePage() {
  const [d, hist, T] = await Promise.all([getJSON('data/stages.json'), getJSON('data/stage_chart.json').catch(() => null), getTypes()]);
  const all = Object.entries(d.rows).map(([s, r]) => { const c = LIST.find(c => c.symbol === s); return {s, ...r, set100: !!c, title: c ? c.name_th || c.name_en : r.name, sec: c ? c.sector_th : SECT[r.sector] || ''}; });
  const main = all.filter(r => r.set100), n = stgCount(all), done = n.reduce((a, b) => a + b, 0), top = n.indexOf(Math.max(...n)) + 1;
  const moved = main.filter(r => r.stage && r.prev && r.prev !== r.stage);
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › Stage ของหุ้น</p>
    <div class="hero"><div>
      <h1>Stage ของหุ้นไทย<span class="full">ตอนนี้หุ้นอยู่ช่วง${STG[top][0]}มากที่สุด</span></h1>
      <p>จัดหุ้นไทย ${nf(done)} ตัวว่าอยู่ช่วงไหนของรอบ ใช้ราคาปิดวันที่ ${esc(thDate(d.date))} และคิดใหม่ทุกสัปดาห์หลังตลาดปิดวันศุกร์</p>
      <p class="legend">${[1, 2, 3, 4].map(k => `<span><i class="s${k}"></i>${k} ${STG[k][0]}</span>`).join('')}</p>
      <div id="stgBars">${stgBar('หุ้นไทยทั้งหมด', all)}${stgBar('เฉพาะ SET100', main)}</div>
    </div><div>
      <h3>อ่าน stage อย่างไร</h3>
      <p>Stage บอกว่าราคาอยู่ช่วงไหนแล้ว ไม่ได้บอกว่าจะไปทางไหนต่อ แนวคิดมาจาก Stan Weinstein ส่วนเกณฑ์ตัดเราปรับเองเพื่อให้ stage ไม่เปลี่ยนไปมาบ่อย</p>
      <p>หุ้นเข้า stage 2 เมื่อราคาปิดสูงสุดในรอบ 39 สัปดาห์ และเข้า stage 4 เมื่อปิดต่ำสุดในรอบ 39 สัปดาห์ ถ้าขาขึ้นหลุดใต้ค่าเฉลี่ย 30 สัปดาห์ชัดเจนจะเป็น stage 3 ถ้าขาลงกลับขึ้นเหนือเส้นชัดเจนจะเป็น stage 1</p>
      <p>เราลองย้อนดูตั้งแต่ปี 2551 หุ้น stage 4 ทำได้แย่กว่าหุ้นเฉลี่ยราว 1 ถึง 1.6% ใน 13 สัปดาห์ถัดมา ส่วน stage 2 ดีกว่าราว 1 ถึง 1.5% ส่วนต่างนี้ใกล้เคียงค่าซื้อขายไปกลับ จึงควรใช้เตือนให้ระวังมากกว่าใช้เป็นสัญญาณซื้อ</p>
    </div></div>
    <div class="sec"><h2>หุ้น SET100 ที่เปลี่ยน stage สัปดาห์นี้</h2>
      ${moved.length ? `<div class="scroll"><table class="stgmv"><thead><tr><th>หุ้น</th><th class="l">สัปดาห์ก่อน</th><th class="l">สัปดาห์นี้</th></tr></thead><tbody>${moved.sort((a, b) => a.stage - b.stage || a.s.localeCompare(b.s)).map(r => `<tr><td class="name"><a href="#${esc(r.s)}">${esc(r.s)}</a></td><td class="l">${stgHTML(r.prev)}</td><td class="l">${stgHTML(r.stage)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">สัปดาห์นี้ไม่มีหุ้นตัวไหนเปลี่ยน</p>'}
    </div>
    <div class="sec"><h2>หาหุ้นตาม stage</h2>
      <div class="tabs" id="stgV" role="group" aria-label="รูปแบบ"${hist ? '' : ' hidden'}><button data-v="1" aria-pressed="true">กราฟ</button><button data-v="" aria-pressed="false">ตาราง</button></div>
      <div class="tabs" id="stgSet" role="group" aria-label="กลุ่มหุ้น"><button data-v="1" aria-pressed="true">SET100</button><button data-v="" aria-pressed="false">หุ้นไทยทั้งหมด</button></div>
      <div class="tabs" id="stgK" role="group" aria-label="เลือก stage"><button data-v="" aria-pressed="true">ทุก stage</button>${[1, 2, 3, 4].map(k => `<button data-v="${k}" aria-pressed="false">${k} ${STG[k][0]}</button>`).join('')}</div>
      ${T ? `<div class="tabs" id="stgT" role="group" aria-label="เลือกประเภท"><button data-v="" aria-pressed="true">ทุกประเภท</button>${T.groups.map(g => `<button data-v="${g.id}" aria-pressed="false">${esc(g.name)}</button>`).join('')}</div>` : ''}
      <p class="field"><label for="stgQ" class="small muted">ค้นหา</label><input id="stgQ" type="search" placeholder="ชื่อหุ้นหรือชื่อบริษัท" autocomplete="off"></p>
      <p class="small muted" id="stgN" aria-live="polite"></p>
      <div id="stgLg">${stgLegend}</div>
      <div id="stgBox"></div>
      <p class="note">คำว่าก้ำกึ่งแปลว่าถ้าใช้รอบ 26 หรือ 52 สัปดาห์แทน 39 สัปดาห์ stage จะเปลี่ยน ส่วนคำว่าชัดเจนคือราคาห่างจากเส้นเกินกว่าที่หุ้นตัวนั้นขยับตามปกติในหนึ่งสัปดาห์ ผลย้อนหลังยังไม่หักค่าซื้อขายและไม่รวมหุ้นที่ออกจากตลาดไปแล้ว ราคาในตารางเป็นราคาปิดของสัปดาห์นั้น จึงอาจไม่ตรงกับราคาล่าสุดในหน้าอื่น</p>
    </div></div>`;
  hoverTips($('#stgBars'));
  const pick = {stgSet: '1', stgK: '', stgT: '', stgV: hist ? '1' : ''}, STEP = {1: 20, '': 100}, base = observers.length; let show = STEP[pick.stgV];
  const draw = () => {
    observers.splice(base).forEach(o => o.disconnect());
    const q = $('#stgQ').value.trim().toUpperCase(), G = pick.stgV;
    $('#stgSet').hidden = !!G; $('#stgLg').hidden = !G; $('#stgBox').className = G ? 'stgrid' : '';
    const a = all.filter(r => (!(G || pick.stgSet) || r.set100) && (!pick.stgK || r.stage === +pick.stgK) && (!pick.stgT || (T.rows[r.s] || [])[0] === pick.stgT) && (!q || r.s.includes(q) || (r.title + ' ' + r.name).toUpperCase().includes(q)))
      .sort((x, y) => (x.stage || 9) - (y.stage || 9) || x.s.localeCompare(y.s));
    $('#stgN').textContent = a.length ? `พบ ${nf(a.length)} ตัว` : 'ไม่พบหุ้นที่ตรงกับที่เลือก';
    if (G) {
      const b = a.slice(0, show);
      $('#stgBox').innerHTML = b.map(r => `<div class="stgc"><p><a href="#${esc(r.s)}">${esc(r.s)}</a>${stgHTML(r.stage)}<span class="small muted">${r.stage ? `${nf(r.weeks)} สัปดาห์${r.clear ? '' : ' ก้ำกึ่ง'}` : STGWHY[r.why] || ''}</span></p>${hist.rows[r.s] ? `<svg class="chart stgch" data-s="${esc(r.s)}" role="img" aria-label="${stgAria(r.s, r)}"></svg>` : '<p class="small muted">ยังไม่มีกราฟ</p>'}</div>`).join('') + (a.length > show ? `<p class="more"><button id="stgMore">ดูเพิ่มอีก ${nf(Math.min(STEP[1], a.length - show))} ตัว</button></p>` : '');
      $('#stgBox').querySelectorAll('svg[data-s]').forEach(v => stageChart(v, hist.rows[v.dataset.s], hist.week, 190));
    } else $('#stgBox').innerHTML = a.length ? `<div class="scroll"><table><thead><tr><th>หุ้น</th><th class="l">Stage</th><th class="l">ความชัด</th><th>อยู่มาแล้ว</th><th>ราคาปิด</th><th>ค่าเฉลี่ย 30 สัปดาห์</th><th>ราคาห่างจากเส้น</th><th>ซื้อขายต่อวัน (ลบ.)</th></tr></thead><tbody>${a.slice(0, show).map(r => `<tr><td class="name">${r.set100 ? `<a href="#${esc(r.s)}">${esc(r.s)}</a>` : `<b>${esc(r.s)}</b>`}<br><span class="small muted">${esc(r.title)}</span></td><td class="l">${stgHTML(r.stage)}</td><td class="l">${r.stage ? (r.clear ? 'ชัด' : '<span class="muted">ก้ำกึ่ง</span>') : `<span class="small muted">${STGWHY[r.why] || ''}</span>`}</td><td>${r.stage ? nf(r.weeks) + ' สัปดาห์' : '–'}</td><td>${r.stage ? x2(r.close) : "–"}</td><td>${r.stage ? x2(r.ma) : "–"}</td><td>${r.stage ? dp(r.dist) : "–"}</td><td>${nf(r.value, 1)}</td></tr>`).join('')}</tbody></table></div>${a.length > show ? `<p><button type="button" id="stgMore">ดูเพิ่มอีก ${Math.min(100, a.length - show)} ตัว</button></p>` : ''}` : '';
    if ($('#stgMore')) $('#stgMore').onclick = () => { show += STEP[pick.stgV]; draw(); };
  };
  for (const id of ['stgSet', 'stgK', 'stgV', ...(T ? ['stgT'] : [])]) $('#' + id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; pick[id] = b.dataset.v; show = STEP[pick.stgV]; $('#' + id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  $('#stgQ').addEventListener('input', () => { show = STEP[pick.stgV]; draw(); });
  draw();
  document.title = 'Stage ของหุ้นไทย · SET100';
}
const stageLine = (s, d) => { const r = d && d.rows[s]; return !r ? '' : `<p class="stgline"><a href="#stages">Stage</a> ${r.stage ? `${stgHTML(r.stage)} <span class="small muted">มาแล้ว ${nf(r.weeks)} สัปดาห์${r.clear ? '' : ' และยังก้ำกึ่ง'}</span>` : `<span class="small muted">จัดไม่ได้ เพราะ${STGWHY[r.why] || 'ข้อมูลไม่พอ'}</span>`}</p>`; };

// ---------- ประเภทหุ้น จัดด้วยมือใน stock_types.json แถวคือ [ประเภท, กำไรขึ้นกับอะไร, กำไรเหวี่ยง, beta]
const getTypes = () => getJSON('data/stock_types.json').catch(() => null);
const typeLine = (s, T) => { const x = T && T.rows[s], g = x && T.groups.find(g => g.id === x[0]); return g ? `<p class="stgline"><a href="#types-${g.id}">ประเภท</a> ${esc(g.name)} <span class="small muted">กำไรขึ้นกับ${esc(x[1])}</span></p>` : ''; };
async function typesPage(h) {
  const [T, stg] = await Promise.all([getJSON('data/stock_types.json'), getJSON('data/stages.json').catch(() => null)]);
  const id = h.slice(6), G = T.groups.find(g => g.id === id), all = LIST.filter(c => T.rows[c.symbol]).map(c => { const [k, why, swing, beta] = T.rows[c.symbol]; return {...c, ...(SUM[c.symbol] || {}), k, why, swing, beta, stage: stg && stg.rows[c.symbol] ? stg.rows[c.symbol].stage : 0}; });
  if (id && !G) return notFound();
  const gname = G && (G.id === 'def' ? 'หุ้นที่ไม่ใช่วัฏจักร' : G.id === 'fin' ? 'หุ้นกลุ่มการเงิน' : 'หุ้น' + G.name);
  const of = k => all.filter(r => r.k === k), none = LIST.filter(c => !T.rows[c.symbol]).map(c => c.symbol), sw = (a, v) => a.filter(r => r.swing === v).length;
  const tabs = `<nav class="tabs" aria-label="ประเภทหุ้น"><a class="tab" href="#types"${id ? '' : ' aria-current="page"'}>ภาพรวม</a>${T.groups.map(g => `<a class="tab" href="#types-${g.id}"${g.id === id ? ' aria-current="page"' : ''}>${esc(g.name)} ${of(g.id).length}</a>`).join('')}</nav>`;
  const a = G ? of(id).sort((x, y) => (y.marketCap || 0) - (x.marketCap || 0)) : [];
  app.innerHTML = `<div class="wrap"><p class="crumb"><a href="#">SET100</a> › ${G ? `<a href="#types">ประเภทของหุ้น</a> › ${esc(G.name)}` : 'ประเภทของหุ้น'}</p>${tabs}${G ? `
    <div class="hero"><div>
      <h1>${esc(gname)}<span class="full">${a.length} ตัวใน SET100</span></h1>
      <p>${esc(G.what)}</p>
      <div class="figs"><div><b>${G.covid > 0 ? '+' : ''}${pct(G.covid, 0)}</b><span>กำไรปี 2563 เทียบปี 2562 (ค่ากลาง)</span></div><div><b>${x2(median(a.map(r => r.beta)))}</b><span>แรงเทียบตลาด (ค่ากลาง)</span></div><div><b>${x2(median(a.map(r => r.pe)))}</b><span>P/E (ค่ากลาง)</span></div></div>
    </div><div>
      <h3>ดูหุ้นกลุ่มนี้อย่างไร</h3><p>${esc(G.how)}</p>
      <div id="tyBar">${stg ? stgBar('Stage ตอนนี้', a) : ''}</div>
    </div></div>
    <div class="sec"><h2>รายชื่อหุ้น</h2><div class="scroll"><table><thead><tr><th>หุ้น</th><th class="l">กำไรขึ้นกับอะไร</th><th class="l">กำไรเหวี่ยง</th><th>แรงเทียบตลาด</th><th>P/E</th><th class="l">Stage</th></tr></thead><tbody>${a.map(r => `<tr><td class="name"><a href="#${esc(r.symbol)}">${esc(r.symbol)}</a><br><span class="small muted">${esc(r.sector_th)}</span></td><td class="l why">${esc(r.why)}</td><td class="l">${r.swing ? esc(r.swing) : '<span class="muted">ข้อมูลสั้น</span>'}</td><td>${x2(r.beta)}</td><td>${x2(r.pe)}</td><td class="l">${stgHTML(r.stage)}</td></tr>`).join('')}</tbody></table></div>
    ` : `
    <div class="hero"><div>
      <h1>ประเภทของหุ้น<span class="full">แบ่งตามสิ่งที่ทำให้กำไรขึ้นลง</span></h1>
      <p>หุ้นวัฏจักร (cyclical) คือหุ้นที่กำไรขึ้นลงเป็นรอบตามเศรษฐกิจหรือราคาสินค้า ส่วนหุ้นที่ไม่ใช่วัฏจักร (non-cyclical) ขายของที่คนต้องใช้อยู่ดี กำไรจึงควรนิ่งกว่า</p>
      <p>เราแยกหุ้นวัฏจักรออกเป็นสามกลุ่ม คือ ตามราคาสินค้า ตามเศรษฐกิจ และการเงิน เพราะแต่ละกลุ่มขึ้นลงคนละจังหวะและต้องดูตัวเลขคนละอย่าง</p>
    </div><div>
      <h3>แบ่งแล้วต่างกันจริงไหม</h3>
      <p>ปี 2563 ที่มีโควิดเป็นบททดสอบที่ชัด กำไรค่ากลางของกลุ่มวัฏจักรสินค้าลดลง ${pct(-T.groups[0].covid, 0)} วัฏจักรเศรษฐกิจลดลง ${pct(-T.groups[1].covid, 0)} การเงินลดลง ${pct(-T.groups[2].covid, 0)} แต่กลุ่มไม่ใช่วัฏจักรลดลงแค่ ${pct(-T.groups[3].covid, 0)}</p>
      <p>แต่ประเภทบอกได้แค่ธุรกิจ ไม่ได้บอกว่าหุ้นปลอดภัย หุ้นที่ไม่ใช่วัฏจักร ${sw(of('def'), 'มาก')} จาก ${of('def').length} ตัวมีกำไรเหวี่ยงมาก เช่น ${of('def').filter(r => r.swing === 'มาก').slice(0, 4).map(r => esc(r.symbol)).join(' ')}</p>
    </div></div>
    <div class="sec"><h2>เทียบทั้งสี่ประเภท</h2><div class="scroll"><table><thead><tr><th>ประเภท</th><th>จำนวนหุ้น</th><th>กำไรปี 2563</th><th>แรงเทียบตลาด</th><th>กำไรเหวี่ยงน้อย</th><th>ปานกลาง</th><th>มาก</th><th>P/E</th><th>ปันผล</th></tr></thead><tbody>${T.groups.map(g => { const b = of(g.id); return `<tr><td class="name"><a href="#types-${g.id}">${esc(g.name)}</a></td><td>${b.length}</td><td>${dp(g.covid, 0)}</td><td>${x2(median(b.map(r => r.beta)))}</td><td>${sw(b, 'น้อย')}</td><td>${sw(b, 'ปานกลาง')}</td><td>${sw(b, 'มาก')}</td><td>${x2(median(b.map(r => r.pe)))}</td><td>${pct(median(b.map(r => r.dividendYield)))}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="note">กำไรปี 2563 แรงเทียบตลาด P/E และปันผลเป็นค่ากลางของกลุ่ม</p></div>
    <div class="sec"><h2>แต่ละประเภทมีตัวไหนบ้าง</h2><div class="cols">${T.groups.map(g => `<div><h3><a href="#types-${g.id}">${esc(g.name)}</a></h3><p class="small">${esc(g.what)}</p><p class="syms">${of(g.id).sort((x, y) => (y.marketCap || 0) - (x.marketCap || 0)).map(r => `<a href="#${esc(r.symbol)}">${esc(r.symbol)}</a>`).join(' ')}</p></div>`).join('')}</div>`}
      ${none.length ? `<p class="note">ยังไม่ได้จัดประเภท ${none.map(esc).join(' ')}</p>` : ''}
      <p class="note">เราจัดประเภทเองจากธุรกิจหลัก บริษัทที่มีหลายธุรกิจอาจอยู่ได้มากกว่าหนึ่งประเภท กำไรเหวี่ยงเทียบกับเส้นแนวโน้มของตัวเองจากกำไรรายปีตั้งแต่ปี 2553 แล้วแบ่ง SET100 เป็นสามส่วนเท่ากัน แรงเทียบตลาด 1 คือขยับเท่ากองทุนดัชนี SET50 คิดจากราคารายสัปดาห์ตั้งแต่ปี 2565 ถึง ${esc(thDate(T.asof))}</p></div></div>`;
  if ($('#tyBar')) hoverTips($('#tyBar'));
  document.title = (G ? gname : 'ประเภทของหุ้น') + ' · SET100';
}

// ---------- company
const fairKey = s => { const f = FAIR.rows[s]; return f && isNum(f.v) ? `<div class="key"><span class="small">ราคาที่ควรเป็น</span><b>${x2(f.v)} บาท</b><span class="small">${f.gap > 0 ? 'สูงกว่า' : 'ต่ำกว่า'}ราคาปิดล่าสุด ${pct(Math.abs(f.gap), 0)}</span></div>` : ''; };
function fairHTML(s) {
  const f = FAIR.rows[s], r = FAIR.rate; if (!f || !r) return '';
  return `<div class="sec" id="s-fair"><h2>ราคาที่ควรเป็น</h2>${isNum(f.v) ? `
    <p>สูตรให้ ${x2(f.v)} บาท ถ้าผู้ถือหุ้นควรได้ผลตอบแทน ${pct(r.r)} ต่อปี ช่วงที่เป็นไปได้คือ ${x2(f.lo)} ถึง ${x2(f.hi)} บาท เมื่อขยับผลตอบแทนที่ควรได้ขึ้นลงหนึ่งจุด</p>
    <div class="figs"><div><b>${x2(f.b)}</b><span>มูลค่าทางบัญชีต่อหุ้น (บาท)</span></div><div><b>${x2(f.e)}</b><span>กำไรต่อหุ้นที่ใช้ (บาท)</span></div><div><b>${pct(f.e / f.b)}</b><span>กำไรต่อทุน</span></div><div><b>${pct(f.pay, 0)}</b><span>สัดส่วนกำไรที่จ่ายปันผล</span></div></div>
    <p>${f.e / f.b > r.r ? 'บริษัททำกำไรต่อทุนได้มากกว่าที่ผู้ถือหุ้นควรได้ ราคาที่ควรเป็นจึงสูงกว่ามูลค่าทางบัญชี' : 'บริษัททำกำไรต่อทุนได้น้อยกว่าที่ผู้ถือหุ้นควรได้ ราคาที่ควรเป็นจึงต่ำกว่ามูลค่าทางบัญชี'}${f.swing ? ' <b class="down">กำไรของบริษัทนี้ผันผวนมาก ตัวเลขนี้จึงเชื่อได้น้อยกว่าตัวอื่น</b>' : ''}</p>` : '<p>คำนวณไม่ได้ เพราะกำไรที่ใช้ติดลบหรือมีน้อยเกินไป สูตรนี้ใช้กับบริษัทที่มีกำไรเท่านั้น</p>'}
    <p class="note">สูตรนี้มองกำไรที่ทำได้แล้ว จึงมักให้ค่าต่ำกับหุ้นที่ตลาดคาดว่าจะโตเร็ว <a href="#dividend-how">ดูวิธีคิดและผลทดสอบ</a></p></div>`;
}
const rangeHTML = q => { if (![q.low52, q.high52, q.price].every(isNum) || q.high52 <= q.low52) return ''; const p = Math.max(0, Math.min(1, (q.price - q.low52) / (q.high52 - q.low52))); return `<div class="range"><div class="ends"><span>ต่ำสุด 52 สัปดาห์</span><span>สูงสุด 52 สัปดาห์</span></div><div class="rail"><span class="pin" style="left:${(p * 100).toFixed(1)}%"></span></div><div class="ends"><b>${x2(q.low52)}</b><b>${x2(q.high52)}</b></div></div>`; };
const pickRow = (t, k, i) => { const r = (t.rows || []).find(r => r.key === k); return r ? r.values[i] : null; };
// ไตรมาสที่ออกหลังงบปีล่าสุด ไม่เกินสี่ไตรมาส ถ้ายังไม่มีให้ใช้ไตรมาสล่าสุด เรียงจากเก่าไปใหม่ คอลัมน์จึงเลื่อนเองเมื่องบใหม่ออก
const newQ = (A, Q) => { const q = Q.income.periods || [], fy = (A.income.periods || [])[0] || '', a = q.filter(p => p > fy); return (a.length ? a.slice(0, 4) : q.slice(0, 1)).reverse(); };
// ต่อไตรมาสเก่าที่ Yahoo ตัดออกแล้วแต่เราเก็บไว้
function joinQ(q, old) {
  const out = {};
  for (const k of ['income', 'balance', 'cashflow']) {
    const a = q[k] || {periods: [], rows: []}, b = old && old[k]; if (!b || !b.periods.length || !a.periods.length) { out[k] = a; continue; }
    const more = b.periods.filter(p => p < a.periods[a.periods.length - 1]);
    out[k] = {periods: [...a.periods, ...more], rows: a.rows.map(r => { const o = b.rows.find(x => x.key === r.key); return {...r, values: [...r.values, ...more.map(p => o ? o.values[b.periods.indexOf(p)] : null)]}; })};
  }
  return out;
}
const dayGap = (a, b) => (new Date(a) - new Date(b)) / 864e5;
const qAgo = (per, p, d) => per.findIndex(x => Math.abs(dayGap(p, x) - d) < 16);   // งวดที่ห่างจาก p ราว d วัน
const growHTML = (a, b) => !isNum(a) || !isNum(b) || !b ? '–' : b > 0 && a >= 0 ? dp(a / b - 1) : a > 0 ? '<span class="up">พลิกเป็นกำไร</span>' : b > 0 ? '<span class="down">พลิกเป็นขาดทุน</span>' : a > b ? '<span class="up">ขาดทุนลดลง</span>' : a < b ? '<span class="down">ขาดทุนเพิ่มขึ้น</span>' : 'เท่าเดิม';
function stmtTable(t, quarterly, unit, ex) {   // ex คืองบไตรมาสที่ต่อท้ายตารางรายปี
  if (!t || !t.periods || !t.periods.length) return '<p class="muted">Yahoo Finance ไม่มีข้อมูลส่วนนี้ของบริษัทนี้</p>';
  const per = [...t.periods].reverse(); const idx = per.map(p => t.periods.indexOf(p));
  const eq = ex ? ex.per.map(p => [p, (ex.t.periods || []).indexOf(p)]) : [];
  const isRaw = k => k === 'Basic EPS';
  const isShares = k => k === 'Ordinary Shares Number';
  const cell = (k, v, c = '') => `<td class="${v < 0 ? 'down' : ''}${c}">${isRaw(k) ? x2(v) : isShares(k) ? (isNum(v) ? nf(v / 1e6, 0) + ' ล้านหุ้น' : '–') : mil(v)}</td>`;
  return `<div class="scroll"><table><thead><tr><th>รายการ (${unit})</th>${per.map(p => `<th>${quarterly ? qOf(p) : 'ปี ' + yearOf(p)}</th>`).join('')}${eq.map(([p], i) => `<th${i ? '' : ' class="qs"'}>${qOf(p)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr><td class="name">${esc(r.th)}</td>${idx.map(i => cell(r.key, r.values[i])).join('')}${eq.map(([, j], i) => cell(r.key, j < 0 ? null : pickRow(ex.t, r.key, j), i ? '' : ' qs')).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function segTable(s) {
  if (!s || !s.items || !s.items.length) return '';
  const unitTh = (s.unit || '').replace('THB million', 'ล้านบาท').replace('USD million', 'ล้านดอลลาร์สหรัฐ');
  const hasPct = s.items.some(i => isNum(i.share_pct));   // แท่งต้องใช้หน่วยเดียวกันทั้งตาราง
  const items = s.items.map(i => ({label: i.name_th || i.name_en, v: hasPct ? i.share_pct : i.value, raw: i}));
  return `<p class="small muted">งวด ${esc(s.period)} · ${esc(s.basis === 'revenue' ? 'รายได้' : s.basis || '')}${unitTh ? ' · หน่วย ' + esc(unitTh) : ''}</p>${rowsHTML(items, (v, i) => (isNum(i.raw.value) ? nf(i.raw.value, 0) : '') + (isNum(i.raw.share_pct) ? (isNum(i.raw.value) ? '  ·  ' : '') + nf(i.raw.share_pct, 1) + '%' : ''), items.reduce((m, x, k) => (x.v || 0) > (items[m].v || 0) ? k : m, 0))}${s.note_th ? `<p class="note">${esc(s.note_th)}</p>` : ''}`;
}
async function company(sym) {
  const c = LIST.find(x => x.symbol === sym);
  if (!c) return notFound();
  app.innerHTML = `<div class="wrap"><p class="loading">กำลังโหลด ${esc(sym)}</p></div>`;
  const [fin, r, fac, stg, hist, typ, story] = await Promise.all([getJSON(`data/fin/${sym}.json`).catch(() => null), getJSON(`data/research/${sym}.json`).catch(() => null), getJSON('data/factors.json').catch(() => null), getJSON('data/stages.json').catch(() => null), getJSON('data/stage_chart.json').catch(() => null), getTypes(), getJSON(`data/story/${sym}.json`).catch(() => null)]);
  const sh = hist && stg && stg.rows[sym] && hist.rows[sym];
  const q = fin ? fin.quote : {};
  const A = fin ? fin.annual : {income: {}, balance: {}, cashflow: {}};
  const Q = fin ? joinQ(fin.quarterly, fin.quarterlyOlder) : {income: {}, balance: {}, cashflow: {}};
  const ratios = fin ? fin.ratios : [];
  const dby = fin ? fin.dividendsByYear : {};
  const divYears = Object.keys(dby).sort().slice(-12);
  const seg = r && r.segments;
  const bars = (fin ? fin.priceWeekly : []).map(p => p.length > 2 ? p : [p[0], p[1], p[1], p[1], p[1], 0]);
  const rv = (t, i) => pickRow(t, 'Total Revenue', i) ?? pickRow(t, 'Operating Revenue', i);
  const ni = (t, i) => pickRow(t, 'Net Income Common Stockholders', i) ?? pickRow(t, 'Net Income', i);
  const sec = c.sector;
  const FC = (q.financialCurrency || 'THB'), UNIT = FC === 'THB' ? 'ล้านบาท' : 'ล้าน ' + FC;
  app.innerHTML = `<div class="wrap">
  <p class="crumb"><a href="#">SET100</a> › <a href="#${slug(sec)}">${esc(c.sector_th)}</a> › ${esc(sym)}</p>
  <div class="board co"><div>
    <div class="title"><h1>${esc(sym)}</h1>${starHTML(sym)}</div><p class="full">${esc(c.name_th || c.name_en || '')}</p>
    <p class="small muted">${esc(c.name_en || '')} · ${esc(c.sector)}</p>
    <div class="key"><span class="small">ราคาปิดล่าสุด</span><b>${x2(q.price)} <small>บาท</small></b>${DAY.rows[sym] && DAY.rows[sym].close === q.price ? `<span class="move"><span class="pill">${dp(chg(sym))}</span> เทียบวันก่อน</span>` : ''}</div>
    ${rangeHTML(q)}
    ${typeLine(sym, typ)}${stageLine(sym, stg)}
  </div><div class="d30" id="d30"></div></div>
  <div class="strip">
    ${fairKey(sym)}
    <div class="key"><span class="small">มูลค่าตลาด</span><b>${mil(q.marketCap)}</b><span class="small">ล้านบาท</span></div>
    <div class="key"><span class="small">P/E</span><b>${x2(q.pe)}</b><span class="small">ราคาเทียบกำไร</span></div>
    <div class="key"><span class="small">P/BV</span><b>${x2(q.pb)}</b><span class="small">ราคาเทียบมูลค่าบัญชี</span></div>
    <div class="key"><span class="small">ปันผล 12 เดือน</span><b>${pct(q.dividendYield)}</b><span class="small">${x2(q.dividend12m)} บาทต่อหุ้น</span></div>
  </div>
  <div class="hero duo">${r ? `<div><h3>ทำธุรกิจอะไร</h3><p class="biz">${esc(r.business_th)}</p></div>` : ''}<div>
    <h3>รายได้มาจากไหน</h3>
    ${seg ? segTable(seg) : `<p class="muted">ยังหาตัวเลขรายได้แยกธุรกิจที่เชื่อถือได้ไม่เจอ${r && r.gaps ? ' ' + esc(r.gaps) : ''}</p>`}
  </div></div>
  <div class="chips jump"><a href="#${esc(sym)}" data-go="s-an">บทวิเคราะห์</a>${story ? `<a href="#${esc(sym)}" data-go="s-num">ตัวเลขบอกอะไร</a><a href="#${esc(sym)}" data-go="s-six">เทียบกับหุ้นอื่น</a>` : ''}${sh ? `<a href="#${esc(sym)}" data-go="s-stg">Stage</a>` : ''}<a href="#${esc(sym)}" data-go="s-rev">รายได้</a><a href="#${esc(sym)}" data-go="s-fac">ปัจจัยที่ต้องจับตา</a><a href="#${esc(sym)}" data-go="s-fair">ราคาที่ควรเป็น</a><a href="#${esc(sym)}" data-go="s-div">ปันผล</a><a href="#${esc(sym)}" data-go="s-perf">ผลประกอบการ</a><a href="#${esc(sym)}" data-go="s-fs">งบการเงิน</a><a href="#${esc(sym)}" data-go="s-px">ราคา</a><a href="#${esc(sym)}" data-go="s-src">แหล่งที่มา</a></div>

  ${story ? storyHTML(story, r, {esc, nf, pct, x2, isNum, thDate, sgn}) : `<div class="sec" id="s-an"><h2>อ่านธุรกิจนี้อย่างไร</h2>${r ? `<p>${esc(r.analysis_th || '')}</p>${r.recent_th ? `<h3>ความเคลื่อนไหวปี 2569</h3><p>${esc(r.recent_th)}</p>` : ''}` : '<p class="muted">ยังไม่มีบทวิเคราะห์</p>'}</div>`}

  ${sh ? `<div class="sec" id="s-stg"><h2>Stage ย้อนหลัง 4 ปี</h2>${stgLegend}
    <svg class="chart stgch" id="chStg" role="img" aria-label="${stgAria(sym, stg.rows[sym])}"></svg>
    <p class="note">สีพื้นบอกว่าสัปดาห์นั้นหุ้นอยู่ stage ไหน ช่วงที่ไม่มีสีคือราคาย้อนหลังยังไม่พอหรือหุ้นหยุดซื้อขาย Stage บอกช่วงที่ผ่านมา ไม่ได้บอกว่าราคาจะไปทางไหนต่อ <a href="#stages">ดูวิธีจัด stage และหุ้นตัวอื่น</a></p></div>` : ''}

  <div class="sec" id="s-rev"><h2>โครงสร้างรายได้</h2>
    ${r ? `<p>${esc(r.revenue_drivers_th || '')}</p>` : ''}
    <div class="cols">
      ${r && r.segments_extra ? `<div><h3>อีกมุมหนึ่งของรายได้</h3>${segTable(r.segments_extra)}</div>` : ''}
      ${r && r.geography ? `<div><h3>รายได้ตามประเทศหรือภูมิภาค</h3>${segTable(r.geography)}</div>` : ''}
    </div>
  </div>

  <div class="sec" id="s-fac"><h2>ปัจจัยที่ต้องจับตา</h2>
    ${watchHTML(sym, fac)}
    <p class="note">ผลที่เขียนไว้เป็นแนวโน้มเมื่อปัจจัยอื่นไม่เปลี่ยน ถ้าปัจจัยลง ผลมักกลับด้าน กดชื่อปัจจัยเพื่อดูหุ้นอื่นที่ได้รับผลเดียวกัน</p>
  </div>

  ${fairHTML(sym)}

  <div class="sec" id="s-div"><h2>ปันผล</h2>
    <div class="cols"><div>
      <h3>นโยบาย</h3><p>${esc(r ? r.dividend_policy_th : '–')}</p>
      <p class="small muted">ความถี่ในการจ่าย: ${esc(r ? (FREQ[r.dividend_frequency] || r.dividend_frequency || 'ไม่ทราบ') : 'ไม่ทราบ')}</p>
      ${r && r.dividend_notes_th ? `<p>${esc(r.dividend_notes_th)}</p>` : ''}
    </div><div>
      <h3>เงินปันผลต่อหุ้นที่จ่ายในแต่ละปี (บาท)</h3>
      ${divYears.length ? '<svg class="chart" id="chDiv"></svg><p class="note">นับตามปีที่จ่ายเงินจริง ปันผลของผลงานปีหนึ่งมักจ่ายในเดือนเมษายนถึงพฤษภาคมของปีถัดไป ตัวเลขปรับตามการแตกพาร์และหุ้นปันผลแล้ว</p>' + (c.since ? `<p class="note">แสดงเฉพาะปันผลหลังเริ่มซื้อขายเป็นบริษัทใหม่เมื่อ ${esc(thDate(c.since))}</p>` : '') : '<p class="muted">ไม่พบประวัติการจ่ายปันผลใน Yahoo Finance</p>'}
    </div></div>
    ${fin && fin.dividends.length ? `<details><summary>รายการจ่ายปันผล ${Math.min(fin.dividends.length, 20)} ครั้งล่าสุด</summary><div class="scroll"><table><thead><tr><th>วันขึ้นเครื่องหมาย XD</th><th>บาทต่อหุ้น</th></tr></thead><tbody>${fin.dividends.slice(-20).reverse().map(d => `<tr><td>${esc(d.date)}</td><td>${nf(d.amount, 4)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
  </div>

  <div class="sec" id="s-perf"><h2>ผลประกอบการ</h2>
    <div class="tabs"><button id="pa" aria-pressed="true">รายปี</button><button id="pq" aria-pressed="false">รายไตรมาส</button></div>
    <p class="legend"><span><i style="background:var(--bar)"></i>รายได้</span><span><i style="background:var(--gold)"></i>กำไรสุทธิ</span><span class="muted">หน่วย${UNIT}</span></p>${FC !== 'THB' ? '<p class="note">บริษัทนี้รายงานงบการเงินเป็นสกุล ' + esc(FC) + ' ตัวเลขในงบจึงเป็นหน่วยล้าน ' + esc(FC) + ' ส่วนราคาหุ้นและปันผลเป็นบาท</p>' : ''}
    <svg class="chart" id="chPerf"></svg>
    <div id="perfBox"></div>
  </div>

  <div class="sec" id="s-fs"><h2>งบการเงิน</h2>
    <div class="tabs"><button id="fi" aria-pressed="true">งบกำไรขาดทุน</button><button id="fb" aria-pressed="false">งบแสดงฐานะการเงิน</button><button id="fc" aria-pressed="false">งบกระแสเงินสด</button><button id="fq" aria-pressed="false">ดูรายไตรมาส</button></div>
    <div id="fsBox"></div>
    <p class="note">งบรวม ตัวเลขตามที่ Yahoo Finance จัดหมวดไว้ บางบรรทัดอาจรวมหรือแยกต่างจากงบที่บริษัทยื่นต่อตลาดหลักทรัพย์ ธนาคารและบริษัทการเงินจะไม่มีต้นทุนขายหรือกำไรขั้นต้น</p>
  </div>

  <div class="sec" id="s-px"><h2>กราฟแท่งเทียนรายสัปดาห์</h2>${bars.length > 1 ? `<div class="tabs" role="group" aria-label="ช่วงเวลา">${[['6 เดือน', 26], ['1 ปี', 52], ['3 ปี', 156], ['5 ปี', 260], ['10 ปี', 520]].filter(([, n], i, a) => !i || bars.length > a[i - 1][1]).map(([t, n]) => `<button data-w="${n}" aria-pressed="${n === 52}">${t}</button>`).join('')}</div>
    <p class="legend"><span><i class="cup"></i>ปิดสูงกว่าเปิด</span><span><i class="cdn"></i>ปิดต่ำกว่าเปิด</span><span><i style="background:var(--bar)"></i>ปริมาณซื้อขาย</span></p>
    <svg class="chart" id="chPx" role="img" aria-label="กราฟแท่งเทียนรายสัปดาห์ของ ${esc(sym)}"></svg>
    <h3>ตารางราคารายสัปดาห์</h3><div class="scroll"><table><thead><tr><th>สัปดาห์ที่เริ่ม</th><th>เปิด</th><th>สูงสุด</th><th>ต่ำสุด</th><th>ปิด</th><th>เปลี่ยนแปลง</th><th>ปริมาณ (ล้านหุ้น)</th></tr></thead><tbody>${bars.slice(-12).reverse().map((b, i) => { const p = bars[bars.length - 2 - i], ch = p ? b[1] / p[1] - 1 : null; return `<tr><td>${esc(thDate(b[0]))}</td><td>${x2(b[2])}</td><td>${x2(b[3])}</td><td>${x2(b[4])}</td><td>${x2(b[1])}</td><td class="${sgn(ch)}">${pct(ch)}</td><td>${nf(b[5] / 1e6, 1)}</td></tr>`; }).join('')}</tbody></table></div>
    ${c.since ? `<p class="note">หุ้นนี้เป็นบริษัทใหม่จากการควบรวม เริ่มซื้อขายวันที่ ${esc(thDate(c.since))} กราฟจึงเริ่มที่สัปดาห์นั้น แท่งที่ห่างกันหลายสัปดาห์คือช่วงที่ Yahoo Finance ไม่มีราคา</p>` : ''}
    <p class="note">หนึ่งแท่งคือหนึ่งสัปดาห์ แท่งล่าสุดอาจยังไม่จบสัปดาห์ ราคาเป็นบาทและยังไม่ปรับเงินปันผล ตารางแสดง 12 สัปดาห์ล่าสุด</p>` : '<p class="muted">ไม่มีข้อมูลราคาย้อนหลัง</p>'}</div>

  <div class="sec" id="s-src"><h2>แหล่งที่มา</h2>
    ${r ? `<p class="small">${esc(CONF[r.confidence] || '')}${r.gaps ? ' ' + esc(r.gaps) : ''}</p><ul class="src">${(r.sources || []).map(s => `<li><a href="${esc(/^https?:\/\//.test(s.url || '') ? s.url : '#')}" rel="noopener" target="_blank">${esc(s.title)}</a> <span class="muted">${esc(s.date || '')}</span></li>`).join('')}</ul>` : ''}
    <p class="small muted">ตัวเลขงบการเงิน ราคา และปันผลจาก Yahoo Finance อัปเดตล่าสุด ${esc(fin ? fin.updatedAt.replace('T', ' ').replace('Z', ' UTC') : '–')}</p>
  </div></div>`;
  document.title = sym + ' ' + (c.name_th || '') + ' · SET100';
  app.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); const to = document.getElementById(a.dataset.go) || document.getElementById('s-an'); if (to.tagName === 'DETAILS') to.open = true; to.scrollIntoView({behavior: 'smooth'}); }));
  if (divYears.length) barChart($('#chDiv'), divYears, [{name: 'ปันผล', values: divYears.map(y => dby[y]), color: 'var(--bar)'}], 1);
  daily30(sym);
  if (sh) stageChart($('#chStg'), sh, hist.week, innerWidth < 600 ? 240 : 300);
  if (bars.length > 1) {
    let ro = null; const show = n => { if (ro) observers.splice(observers.indexOf(ro), 1)[0].disconnect(); candleChart($('#chPx'), bars.slice(-n)); ro = observers[observers.length - 1]; app.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.w === n)); };
    app.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => show(+b.dataset.w))); show(app.querySelector('[data-w="52"]') ? 52 : 26);
  }
  // เมนูลัดบอกส่วนที่กำลังอ่าน
  const jump = [...app.querySelectorAll('.jump [data-go]')], io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    jump.forEach(a => { const hit = a.dataset.go === e.target.id; hit ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); if (hit) a.parentElement.scrollTo({left: a.offsetLeft - 16}); });
  }), {rootMargin: '-120px 0px -65% 0px'});
  jump.forEach(a => { const x = document.getElementById(a.dataset.go); if (x) io.observe(x); }); observers.push(io);
  // อัตราส่วนรายปีต่อด้วยไตรมาสล่าสุด และตารางการเติบโตรายไตรมาส
  const nq = newQ(A, Q), qp = Q.income.periods || [], oddFY = A.income.periods && A.income.periods[0] && A.income.periods[0].slice(5, 7) !== '12';
  const qRatio = p => {
    const i = qp.indexOf(p), y = qAgo(qp, p, 365), at = (t, k) => { const j = (t.periods || []).indexOf(p); return j < 0 ? null : pickRow(t, k, j); }, div = (a, b) => isNum(a) && isNum(b) && b ? a / b : null;
    const R = rv(Q.income, i), N = ni(Q.income, i), E = at(Q.balance, 'Stockholders Equity'), four = [0, 91, 182, 274].map(d => d ? qAgo(qp, p, d) : i), year = four.every(j => j >= 0 && isNum(ni(Q.income, j))) ? four.reduce((s, j) => s + ni(Q.income, j), 0) : null;
    return {revenueGrowth: growHTML(R, y < 0 ? null : rv(Q.income, y)), profitGrowth: growHTML(N, y < 0 ? null : ni(Q.income, y)), grossMargin: div(at(Q.income, 'Gross Profit'), R), operatingMargin: div(at(Q.income, 'Operating Income'), R), netMargin: div(N, R), roe: div(year, E), roa: div(year, at(Q.balance, 'Total Assets')),
      debtToEquity: div(at(Q.balance, 'Total Debt'), E), liabilitiesToEquity: div(at(Q.balance, 'Total Liabilities Net Minority Interest'), E), currentRatio: div(at(Q.balance, 'Current Assets'), at(Q.balance, 'Current Liabilities')), eps: at(Q.income, 'Basic EPS'), freeCashFlow: at(Q.cashflow, 'Free Cash Flow')};
  };
  const yearNote = oddFY ? ' ปีบัญชีของบริษัทนี้ไม่ได้จบเดือนธันวาคม ชื่อไตรมาสในตารางนับตามปฏิทิน' : '';
  const RATIO = [['รายได้โต', 'revenueGrowth', pct], ['กำไรโต', 'profitGrowth', pct], ['อัตรากำไรขั้นต้น', 'grossMargin', pct], ['อัตรากำไรจากการดำเนินงาน', 'operatingMargin', pct], ['อัตรากำไรสุทธิ', 'netMargin', pct], ['ROE', 'roe', pct], ['ROA', 'roa', pct], ['หนี้ที่มีดอกเบี้ยต่อทุน (เท่า)', 'debtToEquity', x2], ['หนี้สินรวมต่อทุน (เท่า)', 'liabilitiesToEquity', x2], ['สภาพคล่อง (เท่า)', 'currentRatio', x2], ['กำไรต่อหุ้น (' + (FC === 'THB' ? 'บาท' : FC) + ')', 'eps', x2], ['ปันผลที่จ่ายในปี (บาท)', 'dps', x2], ['ปันผลที่จ่ายในปีต่อกำไรปีเดียวกัน', 'payout', pct], ['กระแสเงินสดอิสระ (' + UNIT + ')', 'freeCashFlow', mil]];
  const yearTable = () => {
    const col = nq.map(qRatio), yr = [...ratios].reverse();
    return `<h3>อัตราส่วนสำคัญรายปีและไตรมาสล่าสุด</h3>${ratios.length ? `<div class="scroll"><table><thead><tr><th>อัตราส่วน</th>${yr.map(x => `<th>ปี ${yearOf(x.period)}</th>`).join('')}${nq.map((p, i) => `<th${i ? '' : ' class="qs"'}>${qOf(p)}</th>`).join('')}</tr></thead><tbody>${RATIO.filter(([, k]) => ratios.some(x => isNum(x[k])) && !(FC !== 'THB' && k === 'payout')).map(([th, k, f]) => `<tr><td class="name">${th}</td>${yr.map(x => `<td class="${k.includes('Growth') ? sgn(x[k]) : ''}">${f(x[k])}</td>`).join('')}${col.map((x, i) => `<td${i ? '' : ' class="qs"'}>${typeof x[k] === 'string' ? x[k] : f(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${nq.length ? `<p class="note">คอลัมน์ไตรมาสเทียบการเติบโตกับไตรมาสเดียวกันของปีก่อน ROE และ ROA ใช้กำไรสี่ไตรมาสล่าสุดรวมกัน ส่วนกำไรต่อหุ้นและกระแสเงินสดเป็นของไตรมาสนั้นไตรมาสเดียว${yearNote}</p>` : ''}` : '<p class="muted">ไม่มีข้อมูล</p>'}`;
  };
  const quarterTable = () => {
    const per = [...qp].reverse(); if (!per.length) return '<p class="muted">Yahoo Finance ไม่มีงบรายไตรมาสของบริษัทนี้</p>';
    const val = (fn, p, d) => { const j = d ? qAgo(qp, p, d) : qp.indexOf(p); return j < 0 ? null : fn(Q.income, j); }, g = (fn, p, d) => growHTML(val(fn, p, 0), val(fn, p, d)), L = [...per].reverse().find(p => isNum(val(ni, p, 0)));
    const say = (d, t) => { const a = val(ni, L, 0), b = val(ni, L, d); return !isNum(b) || !b ? '' : b > 0 && a >= 0 ? `${a >= b ? 'เพิ่มขึ้น' : 'ลดลง'} ${pct(Math.abs(a / b - 1))} จาก${t}` : a > 0 ? `พลิกเป็นกำไรจากที่ขาดทุนใน${t}` : b > 0 ? `พลิกเป็นขาดทุนจากที่มีกำไรใน${t}` : `ขาดทุน${a > b ? 'ลดลง' : 'เพิ่มขึ้น'}จาก${t}`; }, s = L ? [say(365, 'ไตรมาสเดียวกันของปีก่อน'), say(91, 'ไตรมาสก่อนหน้า')].filter(Boolean) : [];
    const rows = [['รายได้', p => mil(val(rv, p, 0))], ['รายได้เทียบไตรมาสก่อน', p => g(rv, p, 91)], ['รายได้เทียบปีก่อน', p => g(rv, p, 365)], ['กำไรสุทธิ', p => mil(val(ni, p, 0))], ['กำไรเทียบไตรมาสก่อน', p => g(ni, p, 91)], ['กำไรเทียบปีก่อน', p => g(ni, p, 365)], ['อัตรากำไรสุทธิ', p => { const a = val(ni, p, 0), b = val(rv, p, 0); return isNum(a) && b ? pct(a / b) : '–'; }], ['กำไรต่อหุ้น (บาท)', p => x2(pickRow(Q.income, 'Basic EPS', qp.indexOf(p)))]];
    return `<h3>การเติบโตรายไตรมาส</h3>${L ? `<p>${qOf(L)} มี${val(ni, L, 0) < 0 ? 'ผลขาดทุน' : 'กำไรสุทธิ'} ${mil(Math.abs(val(ni, L, 0)))} ${UNIT} ${s.join(' และ')}</p>` : ''}<div class="scroll"><table><thead><tr><th>รายการ (${UNIT})</th>${per.map(p => `<th>${qOf(p)}</th>`).join('')}</tr></thead><tbody>${rows.map(([th, f]) => `<tr><td class="name">${th.includes('กำไรเทียบ') ? `<b>${th}</b>` : th}</td>${per.map(p => `<td>${f(p)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">เทียบปีก่อนคือเทียบกับไตรมาสเดียวกันของปีก่อน เหมาะกับธุรกิจที่มีฤดูกาล Yahoo Finance ให้ย้อนหลังราวห้าไตรมาส ช่องแรก ๆ จึงยังไม่มีตัวเทียบ เราเก็บไตรมาสเก่าไว้ ตัวเทียบจึงจะเพิ่มขึ้นเมื่องบใหม่ออก${yearNote}</p>`;
  };
  const newest = q => { const b = $(q + ' .scroll'); if (b) b.scrollLeft = b.scrollWidth; };   // จอแคบให้เห็นงวดล่าสุดก่อน
  // performance chart
  const perf = qtr => { const t = qtr ? Q.income : A.income; const per = [...(t.periods || [])].reverse(); const ix = per.map(p => t.periods.indexOf(p));
    $('#chPerf').innerHTML = ''; barChart($('#chPerf'), per.map(p => qtr ? qOf(p) : yearOf(p)), [{name: 'รายได้', values: ix.map(i => rv(t, i)), color: 'var(--bar)'}, {name: 'กำไรสุทธิ', values: ix.map(i => ni(t, i)), color: 'var(--gold)'}], 1e6);
    $('#perfBox').innerHTML = qtr ? quarterTable() : yearTable(); newest('#perfBox');
    $('#pa').setAttribute('aria-pressed', !qtr); $('#pq').setAttribute('aria-pressed', qtr); };
  $('#pa').addEventListener('click', () => perf(false)); $('#pq').addEventListener('click', () => perf(true)); perf(false);
  // statements
  let st = 'income', qtr = false;
  const fs = () => { $('#fsBox').innerHTML = stmtTable((qtr ? Q : A)[st], qtr, UNIT, qtr ? null : {t: Q[st], per: nq}); newest('#fsBox'); [['fi', 'income'], ['fb', 'balance'], ['fc', 'cashflow']].forEach(([id, k]) => $('#' + id).setAttribute('aria-pressed', st === k)); $('#fq').setAttribute('aria-pressed', qtr); $('#fq').textContent = qtr ? 'ดูรายปี' : 'ดูรายไตรมาส'; };
  $('#fi').addEventListener('click', () => { st = 'income'; fs(); }); $('#fb').addEventListener('click', () => { st = 'balance'; fs(); }); $('#fc').addEventListener('click', () => { st = 'cashflow'; fs(); }); $('#fq').addEventListener('click', () => { qtr = !qtr; fs(); }); fs();
}
// ---------- ปัจจัย
const STR = {high: ['ผลแรง', 3], medium: ['ผลปานกลาง', 2], low: ['ผลน้อย', 1]};
const FIELD = {revenue_drivers_th: ['โครงสร้างรายได้', 's-rev'], analysis_th: ['สรุปจากเอกสารบริษัท', 's-doc'], recent_th: ['ความเคลื่อนไหวปี 2569', 's-rec'], business_th: ['ลักษณะธุรกิจ', 's-rev']};
const byStrength = (a, b) => STR[b.strength][1] - STR[a.strength][1];
// ทิศทางในไฟล์บอกผลเมื่อปัจจัยขึ้น เมื่อปัจจัยลงให้กลับด้าน
const gains = (p, up) => (p.direction === 'positive') === up;
const factorHref = (f, up) => '#factor-' + f.id + (up ? '' : '-down');
function watchHTML(sym, d) {
  const ps = d && d.sensitivity[sym]; if (!ps) return '<p class="muted">โหลดข้อมูลปัจจัยไม่สำเร็จ</p>';
  const row = p => { const f = d.factors.find(x => x.id === p.factor), good = gains(p, true), [name, id] = FIELD[p.source.field];
    return `<li><h3><a href="${factorHref(f, true)}">${esc(f.name_th)}</a></h3>
      <p class="eff">ถ้า${esc(f.up_th)} ${esc(sym)} มัก<b class="${good ? 'up' : 'down'}">${good ? 'ได้ประโยชน์' : 'เสียประโยชน์'}</b> <span class="muted">${STR[p.strength][0]}</span>${p.certain ? '' : ' <span class="unsure">ไม่แน่ใจ</span>'}</p>
      <p>${esc(p.reason_th)}</p>
      <p class="small muted">อ้างอิงข้อความ “${esc(p.source.quote)}” ในส่วน <a href="#${esc(sym)}" data-go="${id}">${name}</a></p></li>`; };
  return `<ul class="watch">${[...ps].sort((a, b) => b.certain - a.certain || byStrength(a, b)).map(row).join('')}</ul>`;
}
const SRC = {yahoo: ['Yahoo Finance', c => 'https://finance.yahoo.com/quote/' + encodeURIComponent(c)], crack: ['คำนวณจากราคาบน Yahoo Finance', () => 'https://finance.yahoo.com/quote/RB=F'], fred: ['FRED ธนาคารกลางสหรัฐ สาขาเซนต์หลุยส์', c => 'https://fred.stlouisfed.org/series/' + encodeURIComponent(c)], bis: ['ธนาคารเพื่อการชำระหนี้ระหว่างประเทศ (BIS)', () => 'https://data.bis.org/topics/CBPOL']};
const FREQF = {week: 'รายสัปดาห์', month: 'รายเดือน', quarter: 'รายไตรมาส'};
function factorChartHTML(f, s) {
  if (!s || !f.chart) return `<p class="muted">ปัจจัยนี้ไม่มีตัวเลขย้อนหลังที่ดึงฟรีได้ จึงไม่มีกราฟ และติดตามจากข่าวแทน</p>`;
  const [name, url] = SRC[s.source], last = s.points[s.points.length - 1];
  return `<h3>${esc(f.chart.name_th)}</h3><p class="muted small">${esc(f.chart.unit_th)} ข้อมูล${FREQF[s.freq]} ล่าสุด ${x2(last[1])} ณ ${esc(thDate(last[0]))}</p>
    <svg class="chart" id="chF" role="img" aria-label="กราฟ${esc(f.chart.name_th)}"></svg>
    <p class="note">${f.chart.note_th ? esc(f.chart.note_th) + ' ' : ''}ที่มา <a href="${esc(url(s.code))}" target="_blank" rel="noopener">${name}</a></p>`;
}
const VERDICT = {follows: 'ราคาจริงขยับตามที่คาด', unclear: 'ราคาจริงยังไม่เห็นผลชัด', against: 'ราคาจริงเคยขยับสวนทาง'};
const PER = {week: 'สัปดาห์', month: 'เดือน'};
const proofHTML = (v, s) => v ? `<p class="small proof ${v.verdict}"><b>${VERDICT[v.verdict]}</b> ใน ${v.big} ${PER[s.freq]}ที่ปัจจัยขยับแรงที่สุด หุ้นไปทางที่คาด ${v.hit} ครั้ง</p>` : '';
function studyHTML(d, hist) {
  const all = Object.entries(hist.study).flatMap(([id, x]) => Object.entries(x).map(([sym, v]) => ({f: d.factors.find(y => y.id === id), sym, freq: hist.series[id].freq, ...v}))).filter(v => v.f);
  if (!all.length) return '';
  const n = k => all.filter(v => v.verdict === k).length;
  const tbl = k => `<div class="scroll"><table><thead><tr><th>คู่ที่ทดสอบ</th><th>ไปทางที่คาด</th><th>ขนาดผลต่อหุ้น</th></tr></thead><tbody>${all.filter(v => v.verdict === k).sort((a, b) => Math.abs(b.t) - Math.abs(a.t)).slice(0, 12).map(v => `<tr><td class="name"><a href="${factorHref(v.f, true)}">${esc(v.f.name_th)}</a> กับ <a href="#${esc(v.sym)}">${esc(v.sym)}</a></td><td>${v.hit} จาก ${v.big} ${PER[v.freq]}</td><td class="${sgn(v.move)}">${v.move > 0 ? '+' : ''}${nf(v.move, 1)}%</td></tr>`).join('')}</tbody></table></div>`;
  return `<div class="sec" id="study"><h2>ราคาหุ้นขยับตามปัจจัยจริงไหม</h2>
    <p>เราเอาราคาปัจจัยย้อนหลังมาเทียบกับราคาหุ้นจริง โดยหักส่วนที่หุ้นขยับตามตลาดรวมออกก่อน จาก ${all.length} คู่ที่มีข้อมูลพอ พบว่า ${n('follows')} คู่ขยับตามที่คาดอย่างชัดเจน ${n('unclear')} คู่ยังไม่เห็นผลชัด และ ${n('against')} คู่ขยับสวนทาง</p>
    <div class="cols"><div><h3>คู่ที่ราคาจริงขยับตามชัดที่สุด</h3>${tbl('follows')}</div><div><h3>คู่ที่ราคาจริงขยับสวนทาง</h3>${n('against') ? tbl('against') : '<p class="muted">ไม่มี</p>'}</div></div>
    <p class="note">ไปทางที่คาด นับเฉพาะช่วงที่ปัจจัยขยับแรงที่สุดราวหนึ่งในสิบของข้อมูล ขนาดผลคือหุ้นขยับกี่เปอร์เซ็นต์เทียบตลาด เมื่อปัจจัยขึ้นเท่ากับการแกว่งปกติของช่วงนั้น ถ้าดูแบบสุ่มล้วน ๆ ก็ยังมีราว ${Math.round(all.length * 0.023)} คู่ที่ดูเหมือนขยับตามได้โดยบังเอิญ ไม่เห็นผลชัดไม่ได้แปลว่าไม่มีผล อาจเป็นเพราะผลมาช้า บริษัทป้องกันความเสี่ยงไว้ หรือข้อมูลที่ใช้แทนยังไม่ตรงตัว และผลในอดีตไม่ได้รับรองอนาคต</p></div>`;
}
const sp = v => `<b class="${sgn(v)}">${v > 0 ? '+' : ''}${nf(v, 1)}%</b>`;
const newsLine = r => `ในรอบปีที่ผ่านมามี ${r.days} วันที่ข่าวไปทางนี้ชัดเจน ในวันข่าว${r.gain.length && r.lose.length ? 'หุ้นที่คาดว่าได้ประโยชน์ทำได้ต่างจากหุ้นที่คาดว่าเสีย' : r.gain.length ? 'หุ้นที่คาดว่าได้ประโยชน์ทำได้ต่างจากตลาด' : 'ผลไปทางที่คาดเทียบกับตลาด'}เฉลี่ย ${sp(r.day.avg)} และเป็นไปตามคาด ${r.day.hit} จาก ${r.day.n} วัน ${r.day.t >= 2 ? 'ถือว่าขยับตามข่าวจริง' : r.day.t <= -2 ? 'ถือว่าสวนทางกับที่คาด' : 'ยังแยกจากความบังเอิญไม่ได้'}`;
function newsStudyHTML(d, ns) {
  if (!ns) return '';
  const a = ns.all, name = r => { const f = d.factors.find(x => x.id === r.factor); return f && `<a href="${factorHref(f, r.dir === 'up')}">${esc(r.dir === 'up' ? f.up_th : f.down_th)}</a>`; };
  const cell = x => `<td>${sp(x.avg)}<br><span class="small muted">${x.hit} จาก ${x.n} วัน</span></td>`;
  return `<div class="sec" id="nstudy"><h2>พอมีข่าวแล้ว หุ้นขยับจริงไหม</h2>
    <p>เราเก็บพาดหัวข่าวไทยย้อนหลังหนึ่งปี ${nf(ns.headlines, 0)} หัวข้อ แล้วดูราคาหุ้นรอบวันที่มีข่าวไปทางเดียวกันชัดเจน รวม ${ns.events} ครั้ง ในวันข่าวหุ้นขยับไปทางที่คาดเฉลี่ยเพียง ${sp(a.day.avg)} และถูกทาง ${a.day.hit} จาก ${a.day.n} ครั้ง ส่วนห้าวันทำการหลังข่าวเฉลี่ย ${sp(a.after.avg)} แปลว่าโดยรวมข่าวสะท้อนในราคาไปแล้วตั้งแต่วันนั้นหรือก่อนหน้า การซื้อตามข่าวจึงยังไม่เห็นหลักฐานว่าได้เปรียบ</p>
    <div class="scroll"><table><thead><tr><th>ข่าวที่เกิดขึ้น</th><th>วันที่มีข่าว</th><th>5 วันก่อนข่าว</th><th>วันข่าว</th><th>5 วันหลังข่าว</th></tr></thead><tbody>${ns.rows.filter(name).map(r => `<tr><td class="name">${name(r)}</td><td>${r.days}</td>${cell(r.before)}${cell(r.day)}${cell(r.after)}</tr>`).join('')}</tbody></table></div>
    <p class="note">ตัวเลขบวกแปลว่าหุ้นไปทางที่คาด โดยหักการขยับของตลาดรวมแล้ว บรรทัดเล็กคือจำนวนวันที่ไปถูกทาง พาดหัวมาจาก Google News ซึ่งเป็นเพียงบางส่วนของข่าวทั้งหมด ข้อมูล ${esc(thDate(ns.from))} ถึง ${esc(thDate(ns.to))} วันข่าวมักอยู่ติดกันเป็นช่วง จำนวนเหตุการณ์ที่เป็นอิสระจริงจึงน้อยกว่าที่เห็น และเมื่อทดสอบ ${ns.rows.length} แบบพร้อมกัน บางแบบอาจดูเด่นได้โดยบังเอิญ</p></div>`;
}
function scanHTML(d, sc) {
  if (!sc) return '';
  const nm = id => d.factors.find(x => x.id === id), fresh = sc.same.found.filter(x => !x.paired && nm(x.factor));
  const n = sc.news, g = n && n.grid.find(x => x.filter === 0.05 && x.days === 5);
  const odd = n ? [...new Set(n.grid.flatMap(x => x.confirmed).filter(c => nm(c.factor)).map(c => `${esc(c.dir === 'up' ? nm(c.factor).up_th : nm(c.factor).down_th)}กับ ${esc(c.symbol)}`))].join(', ') : '';
  const row = x => `<tr><td class="name"><a href="${factorHref(nm(x.factor), x.r > 0)}">${esc(nm(x.factor).name_th)}</a> กับ <a href="#${esc(x.symbol)}">${esc(x.symbol)}</a></td><td class="${sgn(x.r)}">${x.r > 0 ? 'ไปทางเดียวกัน' : 'สวนทางกัน'} ${nf(x.r, 2)}</td><td>${x.hit} จาก ${x.big} ${PER[x.freq]}</td></tr>`;
  return `<div class="sec" id="scan"><h2>สแกนทุกปัจจัยกับหุ้นทุกตัว ไม่จำกัดหมวด</h2>
    <p>เราจับคู่ราคาปัจจัย ${sc.factors} ตัวกับหุ้นทั้ง 100 ตัว รวม ${nf(sc.same.tests, 0)} คู่ หลังหักส่วนที่ขยับตามตลาดและคัดผลบังเอิญออก เหลือ ${sc.same.found.length} คู่ที่ขยับด้วยกันจริงในช่วงเวลาเดียวกัน ในนั้นมี ${fresh.length} คู่ที่ไม่ได้อยู่ในการจับคู่เดิมของเรา</p>
    <div class="scroll"><table><thead><tr><th>คู่ใหม่ที่พบ</th><th>ความสัมพันธ์</th><th>ช่วงที่ปัจจัยขยับแรงและหุ้นไปตามนี้</th></tr></thead><tbody>${fresh.map(row).join('')}</tbody></table></div>
    <h3>แล้วใช้ทำนายล่วงหน้าได้ไหม</h3>
    <p>${sc.next.found.length ? `พบ ${sc.next.found.length} คู่ที่ปัจจัยขยับแล้วหุ้นขยับตามในงวดถัดไป` : `ยังไม่ได้ เราดูว่าปัจจัยขยับงวดนี้แล้วหุ้นงวดหน้าเป็นอย่างไร ${nf(sc.next.tests, 0)} คู่ โดยตัดงวดที่หุ้นวิ่งไปก่อนแล้วออก ไม่มีคู่ไหนผ่านเกณฑ์เลย`}</p>
    ${g ? `<h3>หลังมีข่าว หุ้นตัวไหนขยับต่อ</h3>
    <p>เราเก็บพาดหัวข่าวไทย ${nf(n.headlines, 0)} หัวข้อ ได้ข่าวที่บอกทิศทางชัด ${n.events} ระลอก จาก ${n.factors} ปัจจัยที่มีข่าวมากพอ แล้ววัดหุ้นทุกตัวหลังวันข่าว โดยไม่นับครั้งที่หุ้นขยับไปเกิน 5% ใน 5 วันก่อนข่าว ผลที่ดูแรงมี ${g.strong} คู่ ขณะที่สุ่มวันข่าวมั่ว ๆ ก็ได้เฉลี่ย ${nf(g.random, 0)} คู่ ${g.strong > g.random95 ? 'มากกว่าที่ความบังเอิญอธิบายได้' : 'จึงยังไม่ต่างจากความบังเอิญ'}</p>
    <div class="scroll"><table><thead><tr><th>ตัดครั้งที่หุ้นวิ่งก่อนข่าวเกิน</th><th>ดูผลหลังข่าว</th><th>คู่ที่ผลดูแรง</th><th>สุ่มวันได้เฉลี่ย</th><th>พบในช่วงแรก</th><th>ปีล่าสุดยังไปทางเดิม</th><th>ปีล่าสุดยืนยันชัด</th></tr></thead><tbody>${n.grid.map(x => `<tr><td>${x.filter ? nf(x.filter * 100, 0) + '%' : 'ไม่ตัดออก'}</td><td>${x.days} วัน</td><td>${x.strong}</td><td>${nf(x.random, 1)}</td><td>${x.found}</td><td>${x.same}</td><td>${x.confirmed.length}</td></tr>`).join('')}</tbody></table></div>${odd ? `<p class="small muted">คู่ที่ยืนยันได้คือ ${odd} ซึ่งจำนวนน้อยขนาดนี้เกิดจากความบังเอิญได้เมื่อทดสอบหลายพันคู่ จึงไม่ควรใช้ตัดสินใจ</p>` : ''}` : ''}
    <p class="note">ความสัมพันธ์มีค่าจาก -1 ถึง 1 ยิ่งห่างจากศูนย์ยิ่งขยับด้วยกันมาก การขยับด้วยกันไม่ได้แปลว่าปัจจัยเป็นสาเหตุ คู่ข้ามหมวดหลายคู่น่าจะมาจากการที่เงินย้ายเข้าออกกลุ่มพลังงานพร้อมกัน เพราะกลุ่มนี้มีน้ำหนักมากในตลาด${n ? ` ข่าวช่วง ${esc(thDate(n.from))} ถึง ${esc(thDate(n.to))} หาผลจากข่าวก่อน ${esc(thDate(n.split))} แล้วตรวจซ้ำกับข่าวหลังจากนั้น` : ''}</p></div>`;
}
async function factorPage(h) {
  const [d, hist, ns, sc] = await Promise.all([getJSON('data/factors.json'), getJSON('data/factor_history.json').catch(() => ({series: {}, study: {}})), getJSON('data/news_study.json').catch(() => null), getJSON('data/scan.json').catch(() => null)]);
  const down = h.endsWith('-down'), id = h === 'factors' ? null : h.slice(7, down ? -5 : undefined);
  let f = d.factors.find(x => x.id === id), up = !down;
  if (id && !f) return notFound();
  const cats = [...new Set(d.factors.map(x => x.category))];
  const hits = fid => LIST.flatMap(c => (d.sensitivity[c.symbol] || []).filter(p => p.factor === fid).map(p => ({...c, ...(SUM[c.symbol] || {}), ...p})));
  const count = Object.fromEntries(d.factors.map(x => { const a = hits(x.id); return [x.id, [a.filter(p => gains(p, true)).length, a.filter(p => !gains(p, true)).length]]; }));
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › มุมมองปัจจัย</p>
    <h1>ปัจจัยไหนกระทบหุ้นตัวไหน</h1>
    <p>มี ${d.factors.length} ปัจจัยให้เลือก ตั้งแต่ค่าเงินและดอกเบี้ยไปจนถึงนักท่องเที่ยวและชิป AI กดปัจจัยที่สนใจแล้วเลือกทิศทาง หน้านี้จะแยกให้ว่าหุ้นไหนใน SET100 มักได้ประโยชน์ และหุ้นไหนมักเสียประโยชน์</p>
    <div class="fpick">${cats.map(k => `<h2>${esc(k)}</h2><div class="opts">${d.factors.filter(x => x.category === k).map(x => `<button data-f="${esc(x.id)}">${esc(x.name_th)} <span>${count[x.id][0] + count[x.id][1]}</span></button>`).join('')}</div>`).join('')}</div>
    <p class="note">ตัวเลขท้ายชื่อคือจำนวนหุ้นที่จับคู่กับปัจจัยนั้น</p>
    <div class="sec" id="fsec"><h2 id="fname"></h2>
      <div id="fchart"></div>
      <div class="tabs" role="group" aria-label="ทิศทางของปัจจัย"><button id="fup"></button><button id="fdn"></button></div>
      <div id="fbox"></div></div>
    ${studyHTML(d, hist)}
    ${newsStudyHTML(d, ns)}
    ${scanHTML(d, sc)}
    <div class="sec"><h2>ที่มาของการจับคู่</h2>
      <p>แต่ละบริษัทจับคู่กับปัจจัย 3 ถึง 6 ตัว โดยอ่านจากโครงสร้างรายได้และบทวิเคราะห์ในหน้าบริษัท ทุกคู่มีข้อความอ้างอิงให้ตรวจได้ในหน้านั้น คู่ที่ข้อมูลไม่ได้บอกชัดจะเขียนกำกับว่าไม่แน่ใจ</p>
      <p>เหตุผลทุกข้อเขียนจากมุมที่ปัจจัยขึ้น เมื่อเลือกทิศทางลง หน้านี้เพียงกลับฝั่งให้ ในชีวิตจริงผลขาขึ้นกับขาลงอาจไม่เท่ากัน และราคาหุ้นยังขึ้นกับเรื่องอื่นอีกมาก ข้อมูลนี้จึงไม่ใช่คำแนะนำการลงทุน</p></div>
  </div>`;
  const draw = () => {
    const all = hits(f.id).sort((a, b) => byStrength(a, b) || (b.marketCap || 0) - (a.marketCap || 0));
    const li = p => `<li><p class="eff"><a href="#${esc(p.symbol)}"><b>${esc(p.symbol)}</b></a> <span class="muted">${esc(p.sector_th)}</span> <span class="str">${STR[p.strength][0]}</span></p><p>${esc(p.reason_th)}</p>${proofHTML((hist.study[f.id] || {})[p.symbol], hist.series[f.id])}</li>`;
    const side = (good, title) => { const a = all.filter(p => gains(p, up) === good), s = a.filter(p => p.certain), u = a.filter(p => !p.certain);
      return `<div><h3 class="side ${good ? 'up' : 'down'}">${title} ${a.length} ตัว</h3>${a.length ? '' : '<p class="muted">ยังไม่มีหุ้นที่จับคู่ไว้ในฝั่งนี้</p>'}${s.length ? `<ul class="watch">${s.map(li).join('')}</ul>` : ''}${u.length ? `<h3><span class="unsure">ไม่แน่ใจ</span> อีก ${u.length} ตัว</h3><ul class="watch">${u.map(li).join('')}</ul>` : ''}</div>`; };
    const chain = up ? f.leads_to.map(x => { const t = d.factors.find(y => y.id === x.factor); return `<a href="${factorHref(t, x.direction === 'up')}">${esc(x.direction === 'up' ? t.up_th : t.down_th)}</a>`; }) : [];
    $('#fsec').hidden = false; $('#fname').textContent = f.name_th;
    app.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f.id));
    [['#fup', f.up_th, up], ['#fdn', f.down_th, !up]].forEach(([q, t, on]) => { $(q).textContent = t; $(q).setAttribute('aria-pressed', on); });
    clearObs();
    $('#fchart').innerHTML = factorChartHTML(f, hist.series[f.id]);
    if (hist.series[f.id]) lineChart($('#chF'), hist.series[f.id].points, f.chart.unit_th);
    const nr = ns && ns.rows.find(r => r.factor === f.id && r.dir === (up ? 'up' : 'down'));
    $('#fbox').innerHTML = `${nr ? `<p>${newsLine(nr)} <a data-go="nstudy" href="#factors">ดูวิธีวัด</a></p>` : ''}${chain.length ? `<p>เรื่องนี้อาจพาให้เกิดผลต่อเนื่อง ดูต่อได้ที่ ${chain.join(', ')}</p>` : ''}<div class="cols">${side(true, 'มักได้ประโยชน์')}${side(false, 'มักเสียประโยชน์')}</div>`;
    history.replaceState(null, '', factorHref(f, up));
    document.title = 'ถ้า' + (up ? f.up_th : f.down_th) + ' หุ้นไหนได้หุ้นไหนเสีย · SET100';
  };
  const show = () => $('#fsec').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  app.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { f = d.factors.find(x => x.id === b.dataset.f); up = true; draw(); show(); }));
  $('#fbox').addEventListener('click', e => { const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); document.getElementById(a.dataset.go)?.scrollIntoView({behavior: 'smooth'}); } });
  $('#fup').addEventListener('click', () => { up = true; draw(); });
  $('#fdn').addEventListener('click', () => { up = false; draw(); });
  if (f) { draw(); return 'fsec'; }
  $('#fsec').hidden = true;
  document.title = 'มุมมองปัจจัย · SET100';
}
// ---------- ข่าว
const ago = t => { const m = Math.max(0, Math.round((Date.now() - new Date(t.replace('Z', ':00Z'))) / 6e4)); return m < 60 ? m + ' นาทีก่อน' : m < 1440 ? Math.floor(m / 60) + ' ชั่วโมงก่อน' : Math.floor(m / 1440) + ' วันก่อน'; };
const safeURL = u => /^https?:\/\//.test(u) ? u : '#news';
// ข่าวอัปเดตทุกชั่วโมงบน GitHub โดยไม่ build เว็บใหม่ จึงอ่านจากที่นั่นก่อน ถ้าไม่ได้ใช้ไฟล์ที่ติดมากับเว็บ
async function fetchNews() {
  const get = u => fetch(u, {cache: 'no-cache', signal: AbortSignal.timeout(6000)}).then(r => { if (!r.ok) throw new Error('ข่าว ' + r.status); return r.json(); });
  const [a, b] = await Promise.allSettled([get(RAWDATA + 'news.json'), get('data/news.json')]);
  const ok = [a, b].filter(x => x.status === 'fulfilled').map(x => x.value).sort((x, y) => x.updatedAt < y.updatedAt ? 1 : -1);
  if (!ok.length) throw new Error('ยังไม่มีไฟล์ข่าว');
  return ok[0];
}
const loadNews = () => here(fetchNews());
async function newsPage() {
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข่าว</p></div>';
  const [n, d] = await Promise.all([loadNews(), getJSON('data/factors.json')]);
  const F = Object.fromEntries(d.factors.map(f => [f.id, f])), known = s => s.factors.filter(x => F[x.id]);
  const used = d.factors.filter(f => n.stories.some(s => s.factors.some(x => x.id === f.id)));
  const label = x => esc(x.dir ? (x.dir === 'up' ? F[x.id].up_th : F[x.id].down_th) : F[x.id].name_th);
  const list = a => a.slice(0, 10).map(s => `<a href="#${esc(s)}">${esc(s)}</a>`).join(', ') + (a.length > 10 ? ` และอีก ${a.length - 10} ตัว` : '');
  const sides = x => { const [g, b] = (n.impact || {})[x.id + ':' + x.dir] || [[], []]; return (g.length ? `<p class="small"><b class="up">มักได้ประโยชน์</b> ${list(g)}</p>` : '') + (b.length ? `<p class="small"><b class="down">มักเสียประโยชน์</b> ${list(b)}</p>` : ''); };
  const story = s => { const k = known(s), w = k.filter(x => x.dir);
    return `<li><h3><a href="${esc(safeURL(s.url))}" target="_blank" rel="noopener">${esc(s.title)}</a></h3>
      ${s.summary_th ? `<p>${esc(s.summary_th)}</p>` : ''}
      <p class="small muted">${esc(s.source)}${s.also.length ? ` และอีก ${s.also.length} แหล่ง` : ''} ${esc(ago(s.time))}</p>
      ${k.length ? `<p class="small tags">${k.map(x => `<a href="${factorHref(F[x.id], x.dir !== 'down')}">${label(x)}</a>`).join('')}</p>` : ''}
      ${s.stocks.length ? `<p class="small">ข่าวพูดถึง ${list(s.stocks)}</p>` : ''}
      ${w.slice(0, 2).map(x => (w.length > 1 ? `<p class="small muted">เมื่อ${label(x)}</p>` : '') + sides(x)).join('')}</li>`; };
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › ข่าว</p>
    <h1>ข่าวล่าสุดที่กระทบหุ้น</h1>
    <p>รวมข่าวไทยและอังกฤษจากหลายแหล่ง แล้วจับคู่กับปัจจัยและหุ้นใน SET100 ให้อัตโนมัติ อัปเดตล่าสุด ${esc(ago(n.updatedAt))}</p>
    ${n.moves.length ? `<div class="sec"><h2>ราคาปัจจัยเทียบวันก่อน</h2><div class="moves">${n.moves.filter(m => F[m.id]).map(m => `<a href="${factorHref(F[m.id], m.pct >= 0)}"><span>${esc(F[m.id].name_th)}</span><b>${x2(m.price)}</b><span class="${sgn(m.pct)}">${m.pct > 0 ? '+' : ''}${nf(m.pct, 1)}%</span>${m.alert ? '<span class="unsure">ขยับแรงผิดปกติ</span>' : ''}</a>`).join('')}</div></div>` : ''}
    <div class="sec"><h2>ข่าว</h2>
      <p class="field"><label for="nf" class="small muted">แสดง</label><select id="nf"><option value="dir">ข่าวที่บอกทิศทางชัด</option><option value="">ข่าวของวันทั้งหมด</option><option value="co">ข่าวที่พูดถึงบริษัทโดยตรง</option>${used.map(f => `<option value="${esc(f.id)}">${esc(f.name_th)}</option>`).join('')}<option value="wide">ภาพรวมย้อนหลังและคาดการณ์</option></select></p>
      <div id="nbox"></div>
      <p class="note">หน้านี้แสดงเฉพาะเรื่องที่เกิดในวันนั้น ข่าวที่สรุปทั้งปี ไตรมาส หรือคาดการณ์ข้างหน้าแยกไว้ในตัวเลือกสุดท้ายและไม่ใช้บอกทิศทาง ระบบอ่านจากพาดหัวเป็นหลัก และอ่านต้นเรื่องเมื่อสำนักข่าวส่งมาให้ จึงอาจตีความผิดได้ รายชื่อหุ้นนับเฉพาะคู่ที่มั่นใจ และตัดคู่ที่ราคาจริงเคยขยับสวนทางออก หุ้นที่ราคาจริงเคยขยับตามอยู่หน้าสุด นี่เป็นการจับคู่อัตโนมัติ ไม่ใช่คำแนะนำการลงทุน</p>
    </div></div>`;
  let max = 30; const sel = $('#nf');
  const draw = () => { const v = sel.value, wide = s => s.scope === 'past' || s.scope === 'outlook', a = n.stories.filter(s => wide(s) === (v === 'wide')).filter(s => !v || v === 'wide' || (v === 'dir' ? known(s).some(x => x.dir) : v === 'co' ? s.stocks.length : s.factors.some(x => x.id === v)));
    $('#nbox').innerHTML = a.length ? `<ul class="watch news">${a.slice(0, max).map(story).join('')}</ul>${a.length > max ? `<button id="more">ดูเพิ่มอีก ${Math.min(30, a.length - max)} ข่าว</button>` : ''}` : '<p class="muted">ยังไม่มีข่าวในกลุ่มนี้</p>';
    $('#more')?.addEventListener('click', () => { max += 30; draw(); }); };
  sel.addEventListener('change', () => { max = 30; draw(); }); draw();
  document.title = 'ข่าวล่าสุดที่กระทบหุ้น · SET100';
}
// ---------- หุ้นประจำสัปดาห์
const SIDE = {quality: 'คุณภาพ', value: 'ความถูก', earnings: 'กำไรโต', momentum: 'แรงส่งราคา'};
// ---------- ผลทดสอบช่วงยาวที่ใช้งบเก่าจาก ก.ล.ต.
const since = d => 'ตั้งแต่ ' + thDate(d.slice(0, 7) + '-01').replace(/^\D*\d+\s*/, '');
const LONGNOTE = L => `งบเก่าจาก ก.ล.ต. มีเพียง ${L.sec} ตัวของหุ้นที่เราใช้ สองปีแรกจึงมีหุ้นให้เลือกน้อย ราวครึ่งหนึ่งของสัปดาห์มีไม่เกิน ${L.stocks[1]} ตัวจาก 100 และหุ้นที่หลุดจาก SET100 ระหว่างปี 2565 ไม่อยู่ในการทดสอบ ผลช่วงยาวจึงต่างจากผลข้างบนทั้งเพราะเวลาที่เพิ่มและเพราะงบที่ครบขึ้น`;
async function picksPage() {
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const [d, t, e, L] = await Promise.all([getJSON('data/picks.json'), getJSON('data/backtest.json').catch(() => null), getJSON('data/tests.json').catch(() => null), getJSON('data/long_tests.json').catch(() => null)]), nm = s => LIST.find(c => c.symbol === s) || {};
  const sp1 = v => isNum(v) ? `<span class="${sgn(v)}">${v > 0 ? '+' : ''}${pct(v)}</span>` : '–';
  const link = s => `<a href="#${esc(s)}">${esc(s)}</a>`;
  const card = p => `<li><p class="eff"><a href="#${esc(p.symbol)}"><b>${esc(p.symbol)}</b></a> <span class="muted">${esc(nm(p.symbol).name_th || '')}</span> ${p.new ? '<span class="str">เข้าใหม่</span>' : ''}</p>
      <p class="small muted">${esc(nm(p.symbol).sector_th || '')} ราคาตอนเลือก ${x2(p.entry)} บาท ล่าสุด ${x2(d.now[p.symbol])} บาท ${sp1(d.now[p.symbol] / p.entry - 1)}${isNum((FAIR.rows[p.symbol] || {}).v) ? ` ราคาที่ควรเป็น ${x2(FAIR.rows[p.symbol].v)} บาท ${gapHTML(FAIR.rows[p.symbol].gap)}${FAIR.rows[p.symbol].swing ? ' กำไรผันผวน' : ''}` : ''}</p>
      <dl class="sides"><div><dt>คะแนนรวม</dt><dd><b>${nf(p.score, 0)}</b></dd></div>${Object.entries(SIDE).map(([k, t]) => `<div><dt>${t}</dt><dd>${nf(p.sides[k], 0)}<i style="--v:${p.sides[k]}%"></i></dd></div>`).join('')}</dl>
      <p><b class="up">ทำไมถึงเลือก</b> ${p.why.map(esc).join(' และ')}</p>
      ${p.flags.length ? `<p><b class="down">สิ่งที่พบในงบ</b> ${p.flags.map(esc).join(' และ')}</p>` : '<p><b>สิ่งที่พบในงบ</b> ไม่พบสัญญาณเตือนจากรายการที่ตรวจ</p>'}
      ${p.risk ? `<p><b class="down">ต้องระวัง</b> ${esc(p.risk)}</p>` : ''}</li>`;
  const list = a => `<ul class="watch">${a.map(x => `<li><p class="eff"><b>${link(x.symbol)}</b> <span class="muted">${esc(nm(x.symbol).sector_th || '')}</span></p><p>${x.flags.map(esc).join(' และ')}</p></li>`).join('')}</ul>`;
  const yr = t ? Object.entries(t.years) : [];
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › หุ้นประจำสัปดาห์</p>
    <h1>หุ้นน่าสนใจประจำสัปดาห์</h1>
    <p>รายชื่อสำหรับสัปดาห์ที่เริ่ม ${esc(thDate(d.week))} เลือกจากราคาปิดวันที่ ${esc(thDate(d.asOf))} เราตรวจงบการเงินของทั้ง ${d.counts.all} บริษัทก่อนแบบผู้สอบบัญชี เหลือ ${d.counts.passed} บริษัทที่ผ่าน แล้วให้คะแนนคุณภาพ ความถูก กำไรที่โต และแรงส่งของราคา เลือก ${d.picks.length} ตัวแรกโดยไม่เกินสองตัวต่อหมวด</p>
    ${L && L.picks.pick < L.picks.tdex ? `<p><b class="down">ยังไม่มีหลักฐานว่าวิธีนี้ชนะตลาด</b> ทดสอบ${since(L.picks.from)} ได้ ${sp1(L.picks.pick)} ตลาดได้ ${sp1(L.picks.tdex)} ใช้เป็นรายชื่อตั้งต้นสำหรับศึกษาต่อได้ แต่ไม่ควรซื้อตามอย่างเดียว</p>` : ''}
    <div class="figs"><div><b>${sp1(d.result.ret)}</b><span>ผลตอบแทนเฉลี่ยตั้งแต่เลือก</span></div><div><b>${sp1(d.result.market)}</b><span>ตลาดในช่วงเดียวกัน (TDEX)</span></div></div>
    <div class="sec"><h2>รายชื่อ ${d.picks.length} ตัว</h2><ul class="watch picks">${d.picks.map(card).join('')}</ul></div>
    ${t ? `<div class="sec" id="backtest"><h2>ถ้าทำตามวิธีนี้ทุกสัปดาห์ จะได้เท่าไร</h2>
      <p>เงิน 100,000 บาทเมื่อ ${esc(thDate(t.from))} จะกลายเป็น ${nf(1e5 * (1 + t.pick), 0)} บาทใน ${t.weeks} สัปดาห์ ทุกสัปดาห์เราเลือกจากข้อมูลที่มีถึงสัปดาห์ก่อนหน้าเท่านั้น ซื้อที่ราคาเปิดต้นสัปดาห์ แล้วเลือกใหม่ในสัปดาห์ถัดไป ทำซ้ำไปเรื่อย ๆ</p>
      <div class="figs"><div><b>${sp1(t.pick)}</b><span>รายชื่อที่เลือก (ราว ${pct(t.perYear.pick, 0)} ต่อปี)</span></div><div><b>${sp1(t.tdex)}</b><span>ตลาด (TDEX)</span></div><div><b>${sp1(t.all)}</b><span>ถือทั้ง SET100 เท่ากันทุกตัว</span></div><div><b>${sp1(t.drop.pick)}</b><span>ช่วงที่ขาดทุนหนักที่สุดจากจุดสูงสุด</span></div></div>
      <p class="legend"><span><i style="background:var(--gold)"></i>รายชื่อที่เลือก</span><span><i style="background:var(--slate)"></i>ตลาด (TDEX)</span><span><i style="background:var(--bar)"></i>ทั้ง SET100 เท่ากัน</span></p>
      <svg class="chart" id="chTest" role="img" aria-label="มูลค่าเงิน 100,000 บาทเมื่อทำตามรายชื่อ เทียบกับตลาด"></svg>
      <div class="scroll"><table><thead><tr><th>ปี</th><th>รายชื่อที่เลือก</th><th>ตลาด (TDEX)</th><th>เฉลี่ยทั้ง SET100</th></tr></thead><tbody>${yr.map(([y, g]) => `<tr><td>${+y + 543}</td>${['pick', 'tdex', 'all'].map(k => `<td>${sp1(g[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      ${L ? `<h3 id="picks-long">ทดสอบยาวขึ้น${since(L.picks.from)}</h3>
      <p>${L.picks.pick < L.picks.tdex ? `<b class="down">วิธีนี้แพ้ตลาดเมื่อทดสอบยาวขึ้น</b> ` : ''}ใน ${L.picks.weeks} สัปดาห์ รายชื่อที่เลือกได้ ${sp1(L.picks.pick)} ตลาดได้ ${sp1(L.picks.tdex)} และเคยขาดทุนจากจุดสูงสุดถึง ${pct(-L.picks.drop.pick, 0)} กติกาเหมือนข้างบน แต่เติมงบปี 2562 ถึง 2564 จาก ก.ล.ต. ให้หุ้นที่มีข้อมูล</p>
      <div class="scroll"><table><thead><tr><th></th><th>ผลรวม ${L.picks.weeks} สัปดาห์</th><th>ขาดทุนหนักที่สุดจากจุดสูงสุด</th>${Object.keys(L.picks.years).map(y => `<th>${+y + 543}</th>`).join('')}</tr></thead><tbody>${[['pick', 'รายชื่อที่เลือก'], ['tdex', 'ตลาด (TDEX)'], ['all', 'เฉลี่ยทั้ง SET100']].map(([k, n]) => `<tr><td class="name">${n}</td><td><b>${sp1(L.picks[k])}</b></td><td>${sp1(L.picks.drop[k])}</td>${Object.values(L.picks.years).map(v => `<td>${sp1(v[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="note">${LONGNOTE(L)}</p>` : ''}
      <h3>เชื่อผลนี้ได้แค่ไหน</h3>
      <p>รายชื่อชนะตลาด ${nf(t.win * 100, 0)}% ของสัปดาห์ และแพ้ตลาด ${yr.filter(([, g]) => g.pick < g.tdex).length} จาก ${yr.length} ปี ${Math.abs(t.t) < 2 ? 'ความต่างจากตลาดจึงยังแยกจากความบังเอิญไม่ได้' : 'ความต่างจากตลาดเห็นชัดทางสถิติ'} เมื่อเทียบกับการสุ่มหยิบ 8 ตัวจากหุ้นชุดเดียวกัน 5,000 แบบ วิธีนี้ดีกว่า ${nf(t.luck.beat * 100, 0)}% ของการสุ่ม หุ้นที่ช่วยมากที่สุดคือ ${t.best.slice(0, 2).map(x => link(x.symbol)).join(' และ ')} ส่วนที่ฉุดมากที่สุดคือ ${link(t.worst[0].symbol)}</p>
      <details><summary>ดูรายชื่อและผลทีละสัปดาห์ ${t.weeks} สัปดาห์</summary><div class="scroll"><table><thead><tr><th>สัปดาห์ที่เริ่ม</th><th>รายชื่อ</th><th>ผลตอบแทน</th><th>ตลาด</th></tr></thead><tbody>${[...t.list].reverse().map(x => `<tr><td>${esc(thDate(x[0]))}</td><td class="name">${x[4].map(link).join(', ')}</td><td>${sp1(x[1])}</td><td>${sp1(x[2])}</td></tr>`).join('')}</tbody></table></div></details>
      <p class="note">รวมปันผล หักค่าซื้อขาย 0.25% ต่อครั้ง ไม่มีงบไตรมาสย้อนหลัง จึงใช้เฉพาะงบปีที่ออกแล้วในวันนั้น รายชื่อในอดีตจึงต่างจากที่กฎปัจจุบันจะเลือกได้ หุ้นที่เลือกได้ในแต่ละสัปดาห์มาจากรายชื่อ SET100 และค่าเงินของตอนนั้น รวมหุ้นที่ออกจาก SET100 ไปแล้ว ยกเว้น INTUCH BSRC และ THCOM ที่ Yahoo ไม่มีข้อมูลเหลือ สัปดาห์สุดท้ายคิดถึงราคาปิดล่าสุด</p></div>` : ''}
    ${e ? `<div class="sec" id="top"><h2>ถ้าซื้อแค่ตัวที่คะแนนสูงสุด</h2>
      <p>ใช้วิธีและช่วงเวลาเดียวกับข้างบน แต่ซื้อแค่หนึ่งหรือสองตัวแรก และลองตั้งขายไว้ที่กำไร 1% ถ้าราคาระหว่างสัปดาห์ถึงจุดนั้นก็ขาย แล้วถือเงินสดรอสัปดาห์ถัดไป</p>
      <div class="scroll"><table><thead><tr><th>ซื้อสัปดาห์ละ</th><th>ไม่ตั้งขาย</th><th>ตั้งขายที่กำไร 1%</th><th>ขาดทุนหนักที่สุดถ้าไม่ตั้งขาย</th><th>ดีกว่าการสุ่มหยิบ</th>${L ? `<th>${since(L.picks.from)} ไม่ตั้งขาย</th><th>ตั้งขายที่กำไร 1%</th><th>ขาดทุนหนักที่สุด</th>` : ''}</tr></thead><tbody>${[1, 2, 8].map(n => `<tr><td>${n} ตัว</td><td><b>${sp1(e.score[n].ret)}</b></td><td>${sp1(e.score[n + 'goal'].ret)}</td><td>${sp1(e.score[n].drop)}</td><td>${nf(e.score[n].luck * 100, 0)}% ของการสุ่ม</td>${L ? `<td><b>${sp1(L.score[n].ret)}</b></td><td>${sp1(L.score[n + 'goal'].ret)}</td><td>${sp1(L.score[n].drop)}</td>` : ''}</tr>`).join('')}<tr><td>ตลาด (TDEX)</td><td>${sp1(e.tdex)}</td><td>–</td><td>${sp1(t.drop.tdex)}</td><td>–</td>${L ? `<td>${sp1(L.picks.tdex)}</td><td>–</td><td>${sp1(L.picks.drop.tdex)}</td>` : ''}</tr></tbody></table></div>
      <h3>ทำไมตั้งขาย 1% แล้วแย่ลง</h3>
      <p>แบบซื้อตัวเดียวขายได้ตามเป้า ${nf(e.score['1goal'].hit * 100, 0)}% ของสัปดาห์ แต่ทุกครั้งที่ขายได้กำไรถูกจำกัดไว้ราว 1% และค่าซื้อกับค่าขายกินไปอีก 0.5% ส่วนสัปดาห์ที่ราคาลงยังขาดทุนเต็มจำนวน กำไรเล็ก ๆ หลายครั้งจึงไม่พอชดเชย</p>
      <h3>ซื้อหนึ่งหรือสองตัวดีไหม</h3>
      <p>ในช่วงนี้ตัวเดียวได้ ${sp1(e.score[1].ret)} และสองตัวได้ ${sp1(e.score[2].ret)} แต่กำไรมาจากปี 2569 เกือบทั้งหมด ปีนั้นตัวเดียวได้ ${sp1(e.score[1].years['2026'])} ขณะที่ปี 2567 ได้ ${sp1(e.score[1].years['2024'])} และผลพึ่งหุ้นไม่กี่ตัว ${link(Object.keys(e.score.often)[0])} เป็นอันดับหนึ่งถึง ${Object.values(e.score.often)[0]} จาก ${e.weeks} สัปดาห์${L ? ` เมื่อทดสอบ${since(L.picks.from)} ตัวเดียวได้ ${sp1(L.score[1].ret)} สองตัวได้ ${sp1(L.score[2].ret)} และแปดตัวได้ ${sp1(L.score[8].ret)} จึงยังไม่ใช่หลักฐานว่าซื้อน้อยตัวดีกว่า` : ' จึงยังไม่ใช่หลักฐานว่าซื้อน้อยตัวดีกว่า'}</p>
      <p class="note">คิดว่าขายได้ทันทีที่ราคาสูงสุดของสัปดาห์แตะราคาที่ตั้งไว้ ซึ่งเป็นกรณีที่ดีที่สุด ราคาที่ตั้งปัดขึ้นตามช่องราคาของตลาด ถ้าขายไปแล้วไม่นับปันผลของสัปดาห์นั้น</p></div>` : ''}
    ${d.history.length ? `<div class="sec"><h2>ผลจริงของสัปดาห์ก่อน ๆ</h2><div class="scroll"><table><thead><tr><th>สัปดาห์ที่เริ่ม</th><th>รายชื่อ</th><th>ผลตอบแทน</th><th>ตลาด</th></tr></thead><tbody>${d.history.map(x => `<tr><td>${esc(thDate(x.week))}</td><td class="name">${x.picks.map(p => link(p.symbol)).join(', ')}</td><td>${sp1(x.ret)}</td><td>${sp1(x.market)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
    <div class="sec"><h2>หุ้นที่ไม่เข้ารอบ</h2><div class="cols">
      <div><h3>กำไรอาจอยู่จุดสูงสุดของรอบ ${d.peak.length} ตัว</h3><p class="small muted">ดูถูกเพราะกำไรปีนี้สูงผิดปกติ ถ้ากำไรกลับสู่ระดับเดิม หุ้นอาจไม่ถูกอย่างที่เห็น</p>${list(d.peak)}</div>
      <div><h3>ติดสัญญาณร้ายแรงในงบ ${d.hard.length} ตัว</h3><p class="small muted">เช่น ขาดทุน เงินสดจากการดำเนินงานติดลบ หรือกำไรไม่พอจ่ายดอกเบี้ย</p>${list(d.hard)}</div></div></div>
    <div class="sec"><h2>ตรวจอะไรบ้าง</h2>
      <p>ดูว่ากำไรกลายเป็นเงินสดจริงไหม พึ่งรายการพิเศษหรือไม่ หนี้และดอกเบี้ยหนักแค่ไหน สินค้าคงเหลือโตเร็วกว่ายอดขายหรือเปล่า มีการเพิ่มทุนบ่อยไหม และจ่ายปันผลเกินเงินสดที่หาได้หรือไม่ ธนาคารและการเงินดูที่ทุนและกำไรแทน เพราะงบต่างจากธุรกิจทั่วไป ส่วนราคาต่อกำไรคิดจากตัวที่ต่ำกว่าระหว่างกำไรสี่ไตรมาสล่าสุดกับค่าเฉลี่ยหลายปี กันหุ้นที่ดูถูกเพราะกำไรพุ่งชั่วคราว</p>
      <p>เราเห็นเฉพาะตัวเลขในงบจาก Yahoo Finance ไม่ได้อ่านหมายเหตุประกอบงบ ความเห็นของผู้สอบบัญชี หรือรายการระหว่างบริษัทที่เกี่ยวข้องกัน ซึ่งต้องเปิดอ่านเองก่อนตัดสินใจ</p>
      <p class="note">รายชื่อนี้คัดด้วยกฎเดียวกันทุกสัปดาห์ ไม่รู้จักฐานะการเงินหรือเป้าหมายของคุณ จึงไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคล</p></div></div>`;
  if (t) { const run = k => { let v = 1e5; return [v, ...t.list.map(x => v *= 1 + x[k])]; }, end = t.list.map(x => x[0]); multiLine($('#chTest'), [...end, d.priceDate], [{name: 'ทั้ง SET100', values: run(3), color: 'var(--bar)'}, {name: 'ตลาด', values: run(2), color: 'var(--slate)'}, {name: 'รายชื่อที่เลือก', values: run(1), color: 'var(--gold)', w: 3}], 'บาท'); }
  document.title = 'หุ้นน่าสนใจประจำสัปดาห์ · SET100';
}
// ---------- แผนซื้อต้นเดือน สูตรผสมกองทุนสหรัฐ
const REAL = {SPY: 'VOO', CASH: 'เงินสด'}, MIXED = ['SPY', 'SCHD', 'GEV', 'BE', 'VIST', 'MRK', 'AZN', 'RVMD', 'RTX', 'MP', 'USAR', 'GLD', 'QQQ', 'QLD'];
// ส่วนที่เลือกเองเฉพาะปี 2570 ไม่ได้มาจากสูตร: แบ่งส่วน S&P 500 เป็น SCHD 3 ส่วน VOO 7 ส่วน แล้วใส่หุ้นรายตัวตาม w โดยลดทุกกองด้วย % เท่ากัน พ้นเดือนใน until แล้วหยุดซื้อเองจนกว่าจะทบทวน ส่วนหน้าทดลอง #ai-us ยังใช้สูตรเดิม
const VIEW = {until: '2027-12', w: {GEV: 2 / 30, BE: 1 / 30, VIST: 1 / 30, MRK: 1 / 30, AZN: 0.5 / 30, RVMD: 0.5 / 30, RTX: 1 / 30, MP: 0.7 / 30, USAR: 0.3 / 30}, schd: 3 / 10, gold: 1 / 20, name: {SCHD: 'หุ้นปันผลสหรัฐราว 100 ตัว', GEV: 'ผู้ผลิตกังหันและอุปกรณ์ไฟฟ้า', BE: 'ผู้ผลิตเซลล์เชื้อเพลิง', VIST: 'Vista Energy ผู้ผลิตน้ำมันในอาร์เจนตินา', MRK: 'Merck บริษัทยา มีวัคซีนรักษามะเร็งที่รอ FDA ตัดสิน', AZN: 'AstraZeneca บริษัทยาอังกฤษ มียามะเร็งหลายตัว', RVMD: 'Revolution Medicines ผู้ผลิตยามะเร็งตับอ่อน', RTX: 'ผู้ผลิตขีปนาวุธและเครื่องยนต์เครื่องบิน', MP: 'MP Materials เหมืองแร่หายากและแม่เหล็กในสหรัฐ', USAR: 'USA Rare Earth แร่หายากและแม่เหล็ก ยังเพิ่งเริ่มมีรายได้'}}, inView = day => day.slice(0, 7) <= VIEW.until;
// ไม่ซื้อพันธบัตร (TLT TMF) และทองแบบ 2 เท่า (UGL) ถือทองกองเดียวคือ GLD เท่ากับ VIEW.gold ของทั้งแผน ที่เหลือแบ่งให้กองหุ้นตามสัดส่วนในสูตร ทำทุกเดือนรวมถึงหลังปี 2570
const withView = (all, day) => {
  const view = inView(day), one = view ? Object.entries(VIEW.w).map(([symbol, weight]) => ({symbol, weight})) : [], sum = a => a.reduce((t, x) => t + x.weight, 0);
  const list = all.filter(x => !['TLT', 'TMF', 'GLD', 'UGL'].includes(x.symbol)), keep = (1 - VIEW.gold - sum(one)) / sum(list);
  return [...list.map(x => ({...x, weight: x.weight * keep})).flatMap(x => view && x.symbol === 'SPY' ? [{...x, weight: x.weight * (1 - VIEW.schd)}, {symbol: 'SCHD', weight: x.weight * VIEW.schd}, ...one] : [x]), {symbol: 'GLD', weight: VIEW.gold}];
};
// วันหยุดตลาดสหรัฐที่อาจตกตอนสิ้นเดือนหรือต้นเดือน
const usShut = d => { const m = d.getMonth(), n = d.getDate(), w = d.getDay(); return !w || w === 6 || (!m && (n === 1 || (n === 2 && w === 1))) || (m === 4 && w === 1 && n > 24) || (m === 8 && w === 1 && n < 8); };
const usNext = s => { const d = new Date(s + 'T00:00:00'); do d.setDate(d.getDate() + 1); while (usShut(d)); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
const usOpen = day => new Date(day + 'T14:30:00Z').toLocaleTimeString('en-GB', {timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit'}) === '09:30' ? '21:30' : '20:30';
// สัดส่วนของรอบที่ต้องซื้อ ถ้ายังไม่ถึงราคาปิดสิ้นเดือนถือเป็นตัวเลขเบื้องต้น
function mixPlan(A) {
  const M = mixRound(A), now = today();
  // เก่าเมื่อขึ้นเดือนใหม่แล้ว หรือถึงวันซื้อแล้วแต่ยังเป็นตัวเลขเบื้องต้น ห้ามให้ซื้อตามตัวเลขนี้
  return {...M, stale: now.slice(0, 7) > M.day.slice(0, 7) || (!M.sure && now >= M.day)};
}
function mixRound(A) {
  const N = A.preview, R = A.rounds[A.rounds.length - 1]; let last = N.date, day = usNext(last);
  const sure = day.slice(0, 7) !== last.slice(0, 7);
  if (!sure && R) return {list: withView(R.mix.picks, R.date), signal: R.signal, day: R.date, sure: true, done: true};
  while (day.slice(0, 7) === last.slice(0, 7)) { last = day; day = usNext(day); }
  return {list: withView(N.mix, day), signal: N.date, end: last, day, sure};
}
// กองทุน: เงินใหม่ไปหากองที่ต่ำกว่าสัดส่วนก่อน ถ้ายังมีกองที่ห่างเกิน 5 จุดจึงขายปรับ
// SCHD เป็นกองทุน ใช้กติกากองทุนในช่วงของ VIEW พ้นช่วงแล้วไม่ซื้อไม่ขายเหมือนหุ้นรายตัว
// หุ้นรายตัว: ซื้อเท่าเดิมทุกเดือน ไม่เติมเพิ่มเมื่อราคาลง ขายส่วนเกินเมื่อโตเกินสัดส่วน 5 จุด พ้นปีแล้วไม่ซื้อไม่ขายจนกว่าจะทบทวน
function mixOrders(list, held, add) {
  const sum = a => a.reduce((x, y) => x + y, 0), w = Object.fromEntries(list.map(x => [x.symbol, x.weight])), one = MIXED.map(s => s in VIEW.w || (s === 'SCHD' && !w[s])), t = MIXED.map(s => w[s] || 0), had = MIXED.map(s => held[s] || 0), all = add + sum(had);
  const own = MIXED.map((s, i) => !one[i] || !t[i] ? 0 : had[i] + t[i] * add > (t[i] + 0.05) * all ? t[i] * all - had[i] : t[i] * add), cash = add - sum(own), rest = cash + sum(had.filter((_, i) => !one[i])), part = 1 - sum(t.filter((_, i) => one[i]));
  const gap = MIXED.map((s, i) => one[i] ? 0 : t[i] / part * rest - had[i]), up = gap.map(g => Math.max(g, 0)), need = sum(up), k = need ? Math.min(cash, need) / need : 0;
  const sell = all > 0 && gap.some((g, i) => Math.abs(g - up[i] * k) / all > 0.05), raw = (sell ? gap : up.map(g => g * k)).map((v, i) => v + own[i]);
  // ปัดเป็นหลักร้อยโดยให้ผลรวมเท่ากับเงินใหม่พอดี
  const out = raw.map(v => Math.floor(v / 100 + 1e-6) * 100), order = raw.map((v, i) => [Math.round(v - out[i]), i]).sort((x, y) => y[0] - x[0]);
  let left = Math.round(sum(raw)) - sum(out);
  for (const [, i] of order) if (left >= 100) { out[i] += 100; left -= 100; }
  if (left) out[raw.indexOf(Math.max(...raw))] += left;
  return {all, rows: MIXED.map((s, i) => ({symbol: s, weight: w[s] || 0, had: had[i], move: out[i]}))};
}
// กลุ่มในกราฟวงแหวนของหน้าแผน ชื่อที่ไม่อยู่ในกลุ่มไหนไปรวมที่อื่น ๆ
const RING = [['c1', 'หุ้นใหญ่และปันผลสหรัฐ', ['SPY', 'SCHD']], ['c2', 'หุ้นพลังงาน', ['GEV', 'BE', 'VIST']], ['c3', 'หุ้นยา', ['MRK', 'AZN', 'RVMD']], ['c4', 'ป้องกันประเทศและแร่หายาก', ['RTX', 'MP', 'USAR']], ['c5', 'ทองคำ', ['GLD']], ['c6', 'Nasdaq 100', ['QQQ', 'QLD']]];
// ขนาดชิ้นคือสัดส่วนเป้าหมายตัวเดียวกับในตาราง ยอดบาทมาจากตารางและแสดงเฉพาะตอนที่ยังไม่มีของเดิม
function planRing(el, items, total) {
  const known = RING.flatMap(g => g[2]), sum = a => a.reduce((t, x) => t + x.weight, 0), whole = sum(items), name = s => REAL[s] || s;
  const groups = [...RING, ['c0', 'อื่น ๆ', items.map(x => x.symbol).filter(s => !known.includes(s))]].map(([c, label, syms]) => ({c, label, list: syms.map(s => items.find(x => x.symbol === s)).filter(Boolean)})).filter(g => g.list.length);
  const baht = a => total ? `${nf(a.reduce((t, x) => t + x.move, 0))} บาท` : '', at = (r, a) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  let a = 0;
  const arcs = groups.flatMap((g, gi) => g.list.map(x => { const b = a, w = x.weight / whole; a += Math.min(w, 0.9999) * 2 * Math.PI; const big = a - b > Math.PI ? 1 : 0, [tx, ty] = at(117, (a + b) / 2).split(' '); return `<g class="${g.c}" data-s="${esc(x.symbol)}" data-g="${gi}"><path d="M${at(145, b)}A145 145 0 ${big} 1 ${at(145, a)}L${at(89, a)}A89 89 0 ${big} 0 ${at(89, b)}Z"/>${w >= 0.045 ? `<text x="${tx}" y="${ty}">${esc(name(x.symbol))}</text>` : ''}</g>`; })).join('');
  el.innerHTML = `<div class="ringbox"><div class="ring"><svg viewBox="-150 -150 300 300" aria-hidden="true">${arcs}</svg><p></p></div><p class="note" aria-live="polite"></p></div>
    <ul class="ringkey">${groups.map((g, gi) => `<li class="${g.c}"><button data-g="${gi}" aria-pressed="false"><i></i><b>${esc(g.label)}</b><span>${baht(g.list)}</span><b>${pct(sum(g.list), 1)}</b></button><div>${g.list.map(x => `<button data-s="${esc(x.symbol)}" aria-pressed="false"><b>${esc(name(x.symbol))}</b> ${total ? nf(x.move) : pct(x.weight, 1)}</button>`).join('')}</div></li>`).join('')}</ul>`;
  const mid = el.querySelector('.ring p'), say = el.querySelector('.note'), all = [...el.querySelectorAll('[data-s],[data-g]')]; let pin = null;
  const key = n => n && (n.dataset.s ? 's' + n.dataset.s : 'g' + n.dataset.g);
  const show = k => {
    const g = k && (k[0] === 'g' ? groups[+k.slice(1)] : groups.find(g => g.list.some(x => x.symbol === k.slice(1)))), list = !k ? items : k[0] === 'g' ? g.list : g.list.filter(x => x.symbol === k.slice(1));
    mid.innerHTML = k ? `<span>${esc(k[0] === 'g' ? g.label : name(k.slice(1)))}</span><b>${pct(sum(list), 1)}</b><span>${baht(list)}</span>` : total ? `<span>เงินใหม่เดือนนี้</span><b>${nf(total)}</b><span>บาท</span>` : `<span>สัดส่วนเป้าหมาย</span><b>${items.length}</b><span>รายการ</span>`;
    say.textContent = !k ? 'แตะหรือชี้ที่ชิ้นในวงหรือชื่อ เพื่อดูว่าคืออะไร' : k[0] === 'g' ? `มี ${list.map(x => name(x.symbol)).join(' ')}` : VIEW.name[k.slice(1)] || FUND[k.slice(1)] || '';
    el.classList.toggle('on', !!k);
    for (const n of all) { n.classList.toggle('hit', !!k && (n.dataset.s ? list.some(x => x.symbol === n.dataset.s) : k === key(n))); if (n.tagName === 'BUTTON') n.setAttribute('aria-pressed', String(!!pin && key(n) === pin)); }
  };
  for (const n of all) {
    n.addEventListener('click', () => { pin = pin === key(n) ? null : key(n); show(pin); });
    n.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(key(n)); });
    n.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(pin); });
  }
  show(null);
}
async function planPage() {
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const [A, T] = await Promise.all([getJSON('data/us.json'), getJSON('data/plan_test.json')]), M = mixPlan(A), t = T.rows[0], view = inView(M.day);
  const full = new Date(M.day + 'T00:00:00').toLocaleDateString('th-TH', {month: 'long', year: 'numeric'}).replace('พ.ศ. ', ''), long = d => new Date(d + 'T00:00:00').toLocaleDateString('th-TH', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  const month = d => new Date(d + '-01T00:00:00').toLocaleDateString('th-TH', {month: 'short', year: 'numeric'}), cash = M.list.find(x => x.symbol === 'CASH');
  let held = store.get('mixHeld', {}), add = store.get('mixBudget', 30000);
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › แผนซื้อต้นเดือน</p>
    <h1>แผนซื้อเดือน${esc(M.stale ? fullMonth(today()) : full)}</h1>
    ${M.stale ? `<div class="warn" role="alert"><p><b>ยังไม่มีสัดส่วนของเดือน${esc(fullMonth(today()))} อย่าเพิ่งซื้อ</b></p><p>ตัวเลขล่าสุดที่เว็บมีคิดจากราคาปิดวันที่ ${esc(thDate(M.signal))} จึงซ่อนยอดซื้อไว้ก่อน สัดส่วนใหม่มักขึ้นหลัง 19:00 น. ของวันทำการแรกของเดือน ถ้าเลยเวลานั้นแล้วยังเห็นข้อความนี้ ให้กด Run workflow ที่${RUN} แล้วรอราว 20 นาที ถ้ายังไม่ขึ้นให้เลื่อนไปซื้อวันถัดไป</p></div>` : ''}
    <p>${view ? 'หุ้นรายตัวได้เงินก่อนราว 27% คือหุ้นพลังงาน GEV BE VIST หุ้นยา MRK AZN RVMD หุ้นป้องกันประเทศ RTX และหุ้นแร่หายาก MP กับ USAR ทองได้ 5% เงินที่เหลือแบ่งตามสูตรผสม ส่วนใหญ่เป็น VOO 7 ส่วนกับ SCHD 3 ส่วน' : 'ทองได้ 5% เงินที่เหลือแบ่งตามสูตรผสม ส่วนใหญ่ซื้อ S&amp;P 500'} อีกส่วนเป็น Nasdaq 100 ${M.stale ? '' : M.done ? `รอบนี้ซื้อได้ตั้งแต่${esc(long(M.day))}` : `ซื้อใน${esc(long(M.day))} ตลาดสหรัฐเปิด ${usOpen(M.day)} น. เวลาไทย`}</p>
    ${M.stale ? '' : `<p>${M.sure ? `สัดส่วนนี้คิดจากราคาปิดวันที่ ${esc(thDate(M.signal))} และใช้ได้ทั้งเดือน` : `<b>สัดส่วนนี้ยังเป็นเบื้องต้น</b> คิดจากราคาปิดวันที่ ${esc(thDate(M.signal))} ตัวเลขจริงต้องรอราคาปิดวันที่ ${esc(thDate(M.end))}`}</p>`}
    ${M.stale ? '' : `<div class="sec board ringsec"><h2>เงินแบ่งไปไหนบ้าง</h2><div id="ring"></div></div>
    <div class="sec"><h2>ซื้ออะไร เท่าไร</h2>
      <p class="field"><label for="mixAdd">เงินใหม่เดือนนี้ (บาท)</label> <input id="mixAdd" type="number" inputmode="numeric" min="0" step="1000" value="${Number(add) || 0}"></p>
      <details${Object.values(held).some(v => v > 0) ? ' open' : ''}><summary>มีกองเหล่านี้อยู่แล้ว ใส่มูลค่าวันนี้</summary><div class="hold">${MIXED.map(s => `<label>${esc(REAL[s] || s)} (บาท)<input type="number" inputmode="numeric" min="0" step="100" data-held="${s}" value="${Number(held[s]) || ''}"></label>`).join('')}</div><p class="note">ใส่แล้วตารางจะบอกว่าต้องซื้อหรือขายกองไหน ตัวเลขเก็บไว้ในเครื่องนี้เท่านั้น ไม่ส่งไปที่อื่น</p></details>
      <div id="orders"></div>
      <h3>ลำดับการซื้อใน Dime</h3>
      <ol><li>ซื้อ VOO เป็นรายการแรกของเดือน เพราะเป็นยอดใหญ่สุด และ Dime ให้ฟรีค่าคอมรายการแรกของทุกเดือน สิทธิ์นี้นับรวมหุ้นไทยด้วย จึงอย่าเพิ่งซื้อขายอย่างอื่นใน Dime ก่อน</li><li>ซื้อรายการที่เหลือต่อในคืนเดียวกัน หลัง ${usOpen(M.day) === '21:30' ? '22:30' : '21:30'} น. ราคาจะแกว่งน้อยกว่าตอนเปิดตลาด</li><li>ไม่ต้องรอโปร Mid-month หรือ Payday ค่าคอมทั้งเดือนราว 50 บาท ส่วนการรอทำให้เงินเข้าตลาดช้าลง</li></ol>
      <p class="note">เงื่อนไขของ Dime มาจากแหล่งอื่น ไม่ใช่เว็บของ Dime โดยตรง จึงควรดูค่าคอมในหน้ายืนยันคำสั่งก่อนกดซื้อทุกครั้ง ถ้าวันซื้อตรงกับวันโปรพอดี ให้ซื้อในช่วงเวลาที่ Dime ประกาศ</p>
      <p class="note">ในสูตรใช้ SPY แต่ในตารางให้ซื้อ VOO เพราะตามดัชนีเดียวกันและค่าธรรมเนียมกองถูกกว่า${cash ? ` เดือนนี้สูตรให้เก็บเงินสด ${pct(cash.weight, 1)}` : ''}</p></div>`}
    <div class="sec"><h2>ทำอะไรทุกเดือน</h2><div class="cols">
      <div><h3>ต้นเดือน</h3><p>เปิดหน้านี้หลังตลาดสหรัฐปิดวันสุดท้ายของเดือน สัดส่วนใหม่จะขึ้นในรอบอัปเดตเย็นของวันทำการถัดไป ใส่มูลค่าที่ถืออยู่กับเงินใหม่ แล้วซื้อตามตารางในคืนวันทำการแรก</p></div>
      <div><h3>เมื่อไรต้องขายกองทุน</h3><p>เงินใหม่จะไปซื้อกองที่ต่ำกว่าสัดส่วนก่อน ถ้าทำแล้วยังมีกองไหนห่างจากสัดส่วนเกิน 5 จุด ตารางจะบอกให้ขายกองที่เกินมาซื้อกองที่ขาด ที่ผ่านมาเกิดราวปีละ ${nf(t.sellMonths, 0)} เดือน</p></div>
      <div><h3>หุ้นรายตัวใช้กติกาต่างกัน</h3><p>${view ? 'GEV BE VIST MRK AZN RVMD RTX MP และ USAR ซื้อจำนวนเท่าเดิมทุกเดือน ไม่ซื้อเพิ่มเมื่อราคาลง เพราะหุ้นตัวเดียวอาจไม่กลับมา จะขายเฉพาะส่วนเกินเมื่อตัวไหนโตเกินสัดส่วนของมัน 5 จุด' : 'หมดช่วงที่ตั้งใจถือแล้ว ตารางจึงไม่ซื้อและไม่ขายหุ้นรายตัวจนกว่าจะทบทวน'}</p></div></div></div>
    <div class="sec"><h2>ผลย้อนหลังถ้าซื้อทุกเดือน</h2>
      <p><b>สูตรนี้ได้กำไรน้อยกว่าซื้อ S&amp;P 500 อย่างเดียว ทุกช่วงในตาราง</b> แต่ในช่วงยาวเคยลงจากจุดสูงสุดน้อยกว่า ข้อดีนี้มาจากพันธบัตรส่วนหนึ่ง ซึ่งแผนนี้ตัดออกแล้ว</p>
      <div class="scroll wraps"><table><thead><tr><th>เริ่มซื้อ</th><th>สูตรผสม</th><th>S&amp;P 500</th></tr></thead><tbody>${T.rows.map(r => `<tr><td class="name">${esc(month(r.start))}</td>${[['mix', 'mixDrop'], ['spy', 'spyDrop']].map(([a, b]) => `<td><b>${dp(r[a], 0)}</b><br><span class="small muted">เคยลง ${pct(-r[b], 0)}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="note">ตารางนี้เป็นผลของสูตรเดิมที่ยังมีพันธบัตร ไม่ใช่แผนที่ซื้อจริง และยังไม่มี SCHD และหุ้นรายตัว โดย GEV เพิ่งเข้าตลาดปี 2567 จึงทดสอบย้อนหลังยาวไม่ได้ ส่วน SCHD ดูผลแยกไว้ข้างล่าง ใส่เงินเท่ากันทุกต้นเดือนถึง ${esc(thDate(T.asOf))} กำไรเทียบกับเงินที่ใส่ทั้งหมด คิดเป็นบาท รวมปันผล หักค่าซื้อขายข้างละ 0.2% ยังไม่หักค่าแลกเงินและภาษีปันผลของสหรัฐ ผลจริงของรอบต่อไปดูได้ที่<a href="#ai-us">หน้าติดตามสูตรผสม</a></p></div>
    <div class="sec"><h2>เรื่องที่ควรรู้ก่อนซื้อ</h2><div class="cols">
      <div><h3>สูตรนี้ยังไม่พิสูจน์</h3><p>เราคิดส่วนผสมนี้หลังจากเห็นผลย้อนหลังแล้ว ตัวเลขข้างบนจึงน่าจะดูดีกว่าที่จะได้จริง และในวิกฤตหุ้น แผนนี้อาจลงหนักกว่าตัวเลขในตาราง</p></div>
      <div><h3>แผนนี้ไม่มีพันธบัตร</h3><p>สูตรเดิมมี TLT กับ TMF แต่แผนนี้ตัดออกแล้วแบ่งเงินส่วนนั้นให้ VOO SCHD QQQ และ QLD และลดทองเหลือ 5% ทดสอบซื้อทุกเดือนตั้งแต่ปี 2546 ได้กำไรปีละ 12.2% เทียบกับ 11.8% ตอนที่ยังมีพันธบัตร แต่ความต่างนี้ยังไม่ชัดทางสถิติ ข้อเสียคือวิกฤตแบบปี 2551 กองทุนในแผนอาจลงราว 50% แทนที่จะลง 30% ถ้ารวมหุ้นรายตัวที่แย่สุดพร้อมกัน ทั้งแผนอาจลงราว 56%</p></div>
      <div><h3>GEV กับ BE เป็นมุมมองของปี 2570</h3><p>ใส่เพราะคาดว่า AI จะทำให้สหรัฐใช้ไฟมากขึ้น ไม่ได้มาจากสูตร หุ้นตัวเดียวลงได้หนักกว่ากองทุนมาก BE เคยลง 93% ถ้าสองตัวนี้แย่สุดพร้อมกัน ทั้งแผนจะเสียราว 8% สิ้นปี 2570 ให้ทบทวนว่าจะถือต่อหรือเลิก</p></div>
      <div><h3>VIST ขึ้นลงตามน้ำมันและการเมืองอาร์เจนตินา</h3><p>VIST เป็นผู้ผลิตน้ำมันที่มีกำไรจริงและตั้งเป้าผลิตเพิ่มในปี 2570 แต่รายได้ขึ้นกับราคาน้ำมันโลก และอาร์เจนตินาเลือกตั้งใหญ่วันที่ 24 ตุลาคม 2570 ซึ่งอาจทำให้หุ้นแกว่งแรง VIST เคยลง 81% ช่วงโควิด สิ้นปี 2570 ให้ทบทวนว่าจะถือต่อหรือเลิก</p></div>
      <div><h3>ทองถือกองเดียว</h3><p>เดิมมี GLD กับ UGL ตอนนี้เหลือ GLD เท่ากับ 5% ของแผน ทดสอบแล้วผลของทั้งแผนแทบไม่ต่าง แต่ GLD ไม่มีตัวคูณ จึงลงเบากว่ามาก จากจุดสูงสุด GLD เคยลง 46% ส่วน UGL เคยลง 76%</p></div>
      <div><h3>หุ้นยาเป็นการลุ้นผลทดลอง</h3><p>MRK รอ FDA ตัดสินวัคซีนรักษามะเร็งผิวหนังในเดือนมิถุนายน 2570 AZN มีผลทดลองขั้นสุดท้ายหลายรายการ ส่วน RVMD รอผลมะเร็งปอด ไม่มีใครรู้ผลล่วงหน้า และผลที่ดีก็ไม่ได้แปลว่าหุ้นจะขึ้น RVMD ยังขาดทุนและเคยลงวันเดียว 34% สิ้นปี 2570 ให้ทบทวนว่าจะถือต่อหรือเลิก</p></div>
      <div><h3>MP กับ USAR เป็นการลุ้นเรื่องเดียวกัน</h3><p>ทั้งคู่ได้ประโยชน์เมื่อสหรัฐลดการพึ่งแร่หายากจากจีน ราคาจึงมักขึ้นลงพร้อมกัน MP มีรัฐบาลสหรัฐรับประกันราคาขั้นต่ำ แต่ไตรมาสล่าสุดยังขาดทุน USAR เพิ่งเริ่มมีรายได้ เพิ่มทุนในเดือนธันวาคม 2569 และเงินช่วยจากรัฐยังไม่แน่นอน จึงใส่น้อยที่สุด MP เคยลง 82% ส่วน USAR เคยลง 88% สิ้นปี 2570 ให้ทบทวนว่าจะถือต่อหรือเลิก</p></div>
      <div><h3>RTX ไม่ใช่หุ้นแร่หายาก</h3><p>RTX เป็นบริษัทป้องกันประเทศและเครื่องยนต์เครื่องบิน มีกำไรและมีงานรอส่งมอบ 340,000 ล้านดอลลาร์ จึงได้น้ำหนักมากที่สุดในกลุ่มนี้ ราคาหุ้นรับข่าวดีไปมากแล้ว และรายได้ส่วนหนึ่งขึ้นกับงบกลาโหมที่สภาต้องอนุมัติ</p></div>
      <div><h3>SCHD ใส่เพื่อกระจาย ไม่ใช่เพิ่มกำไร</h3><p>${view ? 'แบ่ง 3 ใน 10 ของส่วน S&amp;P 500 มาซื้อหุ้นปันผลที่มีหุ้นเทคน้อยกว่า ' : 'หมดช่วงที่ตั้งใจซื้อแล้ว ตารางจึงไม่ซื้อและไม่ขายจนกว่าจะทบทวน '}ทดสอบแบ่งหนึ่งในสี่ตั้งแต่ปี 2554 เงินปลายทางแทบไม่ต่าง ส่วนช่วงลงหนักสุดเบาลงราว 1.5 จุด โดยช่วยในปี 2565 เป็นหลัก ตอนโควิดแทบไม่ช่วย</p></div>
      <div><h3>กองที่คูณ 2 เท่า</h3><p>QLD ขยับแรงกว่า Nasdaq 100 ราว 2 เท่าทุกวัน จึงควรถือตามสัดส่วนในตารางเท่านั้น ไม่ควรซื้อเพิ่มเพราะเห็นว่าราคาถูก</p></div></div>
      <p>กำไรจากการขายกองทุนต่างประเทศต้องนำมาคิดภาษีเมื่อโอนเงินกลับเข้าไทย จึงควรเก็บประวัติซื้อขายไว้ อ่าน<a href="https://www.rd.go.th/fileadmin/user_upload/porphor/PIT_Sec41_Paragraph2_QnA.pdf" target="_blank" rel="noopener">คำตอบของกรมสรรพากร</a></p></div>
    <p class="note">ถ้าสนใจหุ้นไทยที่จ่ายปันผล ดู<a href="#dividend-plan">รายการหุ้นปันผลของเดือนนี้</a> ซึ่งเป็นอีกวิธีหนึ่ง ตัวเลขทั้งหมดคัดด้วยกฎ ไม่รู้จักฐานะการเงินหรือเป้าหมายของคุณ จึงไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคล</p></div>`;
  document.title = `แผนซื้อเดือน${M.stale ? fullMonth(today()) : full} · SET100`;
  if (M.stale) return;
  const draw = () => {
    const o = mixOrders(M.list, held, add), own = o.all > add, act = v => v > 0 ? `ซื้อ ${nf(v)}` : v < 0 ? `<span class="down">ขาย ${nf(-v)}</span>` : 'ไม่ต้องทำ', sold = o.rows.reduce((a, r) => a + Math.max(-r.move, 0), 0);
    planRing($('#ring'), [...o.rows.filter(r => r.weight > 0), ...(cash && cash.weight > 0 ? [{...cash, move: 0}] : [])], own || cash ? 0 : add);
    $('#orders').innerHTML = `${own ? `<p>${sold ? `เดือนนี้มีรายการที่ห่างจากสัดส่วนเกิน 5 จุด ให้ขายรวม ${nf(sold)} บาท แล้วซื้อส่วนที่ขาด` : 'เดือนนี้ใช้เงินใหม่อย่างเดียว ไม่ต้องขาย'}</p>` : ''}
      <div class="scroll"><table><thead><tr><th>รายการ</th><th>${own ? 'ต้องทำ (บาท)' : 'ซื้อ (บาท)'}</th><th>สัดส่วน</th></tr></thead><tbody>${o.rows.filter(r => r.weight || r.had).map(r => `<tr><td class="name"><b>${esc(REAL[r.symbol] || r.symbol)}</b><br><span class="small muted">${esc(VIEW.name[r.symbol] || FUND[r.symbol] || '')}</span></td><td><b>${own ? act(r.move) : nf(r.move)}</b></td><td>${pct(r.weight, 1)}</td></tr>`).join('')}</tbody></table></div>`;
  };
  $('#mixAdd').addEventListener('input', e => { add = Math.max(0, +e.target.value || 0); store.set('mixBudget', add); draw(); });
  document.querySelectorAll('[data-held]').forEach(x => x.addEventListener('input', () => { held[x.dataset.held] = Math.max(0, +x.value || 0); store.set('mixHeld', held); draw(); }));
  draw();
}
// ---------- ซื้อหุ้นปันผลทั้งชุดทุกต้นเดือน
async function dividendPlanPage() {
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const [P, N, S, L] = await Promise.all([getJSON('data/plan.json'), getJSON('data/plan_notes.json').catch(() => ({})), getJSON('data/dividend_test.json').catch(() => null), getJSON('data/long_tests.json').catch(() => null)]);
  const nm = s => LIST.find(c => c.symbol === s) || {}, link = s => `<a href="#${esc(s)}">${esc(s)}</a>`, sp1 = v => isNum(v) ? `<span class="${sgn(v)}">${v > 0 ? '+' : ''}${pct(v)}</span>` : '–';
  const keys = Object.keys(P.months), full = k => new Date(k + '-01T00:00:00').toLocaleDateString('th-TH', {month: 'long', year: 'numeric'}).replace('พ.ศ. ', ''), long = d => new Date(d + 'T00:00:00').toLocaleDateString('th-TH', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  const FIN = ['Banking', 'Finance & Securities', 'Insurance'], late = d => (new Date(FAIR.asOf) - new Date(d)) / 864e5 > 10, first = keys.find(k => !late(P.months[k].day)) || keys[keys.length - 1];
  const s = S && S.plans, l = L && L.monthly.plans, ROW = [['fit', 'ซื้อทุกตัวที่ผ่านเกณฑ์เท่ากัน (แผนนี้)'], ['five', 'ไม่เกินห้าตัวต่างหมวด'], ['month', 'ตัวคะแนนสูงสุดตัวเดียว'], ['tdex', 'ตลาด (TDEX)']];
  const draw = key => {
    const m = P.months[key], old = key === keys[keys.length - 1] && key < today().slice(0, 7), n = m.picks.length, fin = m.picks.filter(p => FIN.includes(p.sector)), note = N[key], open = FAIR.asOf < m.day, tight = m.picks.filter(p => p.gap < 0.1);
    const avg = m.picks.reduce((a, p) => a + p.yield, 0) / n;
    app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › <a href="#dividend">หุ้นปันผล</a> › ซื้อทั้งชุด</p>
    <h1>หุ้นปันผลเดือน${esc(full(key))}</h1>
    <p class="small muted">หน้านี้เป็นอีกวิธีหนึ่ง <a href="#plan">แผนซื้อต้นเดือน</a>ของเว็บใช้สูตรผสมกองทุนสหรัฐ</p>
    ${old ? `<div class="warn" role="alert"><p><b>ยังไม่มีรายชื่อของเดือน${esc(fullMonth(today()))} อย่าเพิ่งซื้อ</b></p><p>ข้างล่างคือรายชื่อของเดือน${esc(full(key))} จึงซ่อนจำนวนหุ้นไว้ก่อน ถ้าพ้นเย็นวันนี้แล้วยังเห็นข้อความนี้ ให้กด Run workflow ที่${RUN}</p></div>` : ''}
    <p>ซื้อหุ้นปันผลที่ราคายังต่ำกว่าที่ควรเป็นทั้ง ${n} ตัว ใส่เงินเท่ากันทุกตัว ใน${m.sure ? esc(long(m.day)) + ' ซึ่งเป็นวันทำการแรกของเดือน' : 'วันทำการแรกของเดือน'} แล้วถือยาว รายชื่อคิดจากราคาปิด ${esc(thDate(m.asOf))}</p>
    ${keys.length > 1 ? `<p><label for="planMonth">ดูเดือน</label> <select id="planMonth">${keys.map(k => `<option value="${k}"${k === key ? ' selected' : ''}>${esc(full(k))}</option>`).join('')}</select></p>` : ''}
    ${s && l ? `<div class="figs"><div><b>${sp1(l.fit.gain)}</b><span>ถ้าทำแบบนี้ทุกเดือน${since(L.monthly.from)}</span></div><div><b>${sp1(l.tdex.gain)}</b><span>ถ้าซื้อตลาด (TDEX) แทน</span></div><div><b>${sp1(l.fit.drop)}</b><span>ช่วงที่ขาดทุนหนักที่สุดจากจุดสูงสุด</span></div></div>` : ''}
    ${old ? `<div class="sec"><h2>รายชื่อของเดือน${esc(full(key))}</h2><p>${m.picks.map(p => link(p.symbol)).join(' ')}</p></div>` : `<div class="sec"><h2>ซื้ออะไร ตัวละเท่าไร</h2>
      <p class="field"><label for="budget">เงินที่จะซื้อเดือนนี้ (บาท)</label> <input id="budget" type="number" inputmode="numeric" min="0" step="1000" value="${localBudget()}"></p>
      <div id="orders"></div>
      <p class="note">จำนวนหุ้นคิดจากราคาปิดล่าสุดและปัดลง ราคาวันซื้อจริงจะต่างไป หุ้นที่ไม่ครบ 100 หุ้นต้องซื้อในกระดานหุ้นเศษ ซึ่งมีคนซื้อขายน้อยและอาจได้ไม่ครบในวันเดียว บางโบรกเกอร์คิดค่าธรรมเนียมขั้นต่ำต่อวัน ควรถามก่อน เพราะการทดสอบคิดค่าซื้อไว้ 0.25%</p></div>`}
    <div class="sec"><h2>กติกาตอนซื้อ</h2><div class="cols">
      <div><h3>ตั้งราคาอย่างไร</h3><p>ตั้งซื้อใกล้ราคาตลาด แต่ไม่เกินราคาที่ควรเป็นในตาราง ถ้าราคาเปิดสูงกว่านั้นให้ข้ามตัวนั้น แล้วเอาเงินไปเฉลี่ยให้ตัวที่เหลือ${tight.length ? ` ตัวที่ใกล้เพดานที่สุดคือ ${tight.map(p => link(p.symbol)).join(' ')}` : ''}</p></div>
      <div><h3>หลังซื้อแล้วทำอะไร</h3><p>ถือต่อ เอาปันผลที่ได้ไปรวมกับเงินซื้อเดือนถัดไป ต้นเดือนหน้าดูรายชื่อใหม่ในหน้านี้ ตัวที่หลุดจากรายชื่อไม่ต้องขาย แค่ไม่ซื้อเพิ่ม เพราะนี่คือวิธีที่เราทดสอบ</p></div></div></div>
    <div class="sec"><h2>เรื่องที่ควรรู้ก่อนซื้อ</h2>
      <p>${fin.length} จาก ${n} ตัวเป็นธนาคาร การเงิน และประกัน หรือ ${pct(fin.length / n, 0)} ของเงิน${note && note.share ? ` ${esc(note.share)}` : ''} ถ้าหนี้เสียของประเทศเพิ่มขึ้น หุ้นกลุ่มนี้มักลงพร้อมกัน</p>
      ${note ? `<ul class="watch">${note.news.map(x => `<li><p class="eff"><b>${link(x.symbol)}</b> <span class="muted">${esc(nm(x.symbol).sector_th || '')}</span></p><p>${esc(x.text)} <a class="small" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.src)}</a></p></li>`).join('')}</ul><p class="note">อ่านข่าวถึง ${esc(thDate(note.checked))} เรายังเก็บตัวเหล่านี้ไว้ในแผน เพราะวิธีที่ทดสอบซื้อทุกตัวที่ผ่านเกณฑ์โดยไม่ตัดออกตามข่าว</p>` : ''}</div>
    ${s && l ? `<div class="sec"><h2>ทำไมเลือกวิธีนี้</h2>
      <p>ในบรรดาวิธีซื้อหุ้นปันผลที่เราทดสอบ วิธีนี้ให้ผลใกล้กันที่สุดเมื่อเปลี่ยนช่วงเวลา และตอนที่แย่ที่สุดก็ลงน้อยกว่าวิธีอื่นในตาราง การซื้อน้อยตัวเคยได้กำไรมากในบางช่วง แต่ผลเปลี่ยนมากเมื่อเลื่อนช่วงทดสอบ${s.graham && l.graham ? ` ส่วน<a href="#dividend-graham">สูตรของ Graham</a> ที่ซื้อเดือนละตัวได้ ${sp1(s.graham.gain)} กับ ${sp1(l.graham.gain)} แต่เงินเกินครึ่งอยู่ในหุ้นสองตัวคือ TISCO กับ PTTEP จึงบอกไม่ได้ว่าเก่งเพราะวิธีหรือเพราะหุ้นสองตัวนั้น` : ''}</p>
      <div class="scroll wraps"><table><thead><tr><th>ซื้อทุกต้นเดือน</th><th>${since(S.from)}</th><th>ขาดทุนหนักที่สุด</th><th>${since(L.monthly.from)}</th><th>ขาดทุนหนักที่สุด</th></tr></thead><tbody>${ROW.map(([k, t]) => `<tr><td class="name">${k === 'fit' ? `<b>${t}</b>` : t}</td><td>${sp1(s[k].gain)}</td><td>${sp1(s[k].drop)}</td><td>${sp1(l[k].gain)}</td><td>${sp1(l[k].drop)}</td></tr>`).join('')}</tbody></table></div>
      <h3>เชื่อได้แค่ไหน</h3>
      <p>ผลที่มากกว่าตลาดยังพิสูจน์ทางสถิติไม่ได้ ช่วงทดสอบยาวเพียงสี่ปีครึ่งและไม่มีวิกฤตใหญ่แบบปี 2551 หรือ 2563 ถ้าเกิดขึ้นอีก พอร์ตอาจลงเกิน 35% ได้ การทดสอบใช้งบประจำปีเท่านั้น เพราะงบไตรมาสเก่าหาไม่ได้ ส่วนรายชื่อเดือนนี้ใช้งบไตรมาสล่าสุดด้วย จึงไม่ใช่กติกาชุดเดียวกันทั้งหมด</p>
      <p><a href="#dividend-test">ดูผลทดสอบทุกวิธี</a> และ<a href="#dividend-how">วิธีคิดราคาที่ควรเป็น</a></p></div>` : ''}
    <p class="note">${open ? 'รายชื่อปรับตามราคาและงบล่าสุดได้จนถึงวันก่อนซื้อ หลังจากนั้นจะล็อกและไม่แก้ย้อนหลัง ' : 'รายชื่อของเดือนนี้ล็อกแล้วและจะไม่แก้ย้อนหลัง '}ตัวเลขทั้งหมดคัดด้วยกฎ ไม่รู้จักฐานะการเงินหรือเป้าหมายของคุณ จึงไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคล</p></div>`;
    const box = $('#budget'), orders = () => {
      const each = Math.max(0, +box.value || 0) / n, q = m.picks.map(p => Math.floor(each / p.price)), used = m.picks.reduce((a, p, i) => a + q[i] * p.price, 0);
      $('#orders').innerHTML = `<p>ตัวละ ${nf(each, 0)} บาท ใช้จริงราว ${nf(used, 0)} บาท ปันผลเฉลี่ยของทั้งชุด ${pct(avg)} ต่อปีถ้าบริษัทจ่ายเท่ากับ 12 เดือนที่ผ่านมา${q.some(x => !x) ? ' <b class="down">เงินน้อยเกินไปสำหรับบางตัว</b>' : ''}</p>
      <div class="scroll"><table><thead><tr><th>หุ้น</th><th>ราคาล่าสุด</th><th>ซื้อไม่เกิน</th><th>จำนวนหุ้น</th><th>ใช้เงิน</th><th>ปันผล 12 เดือน</th></tr></thead><tbody>${m.picks.map((p, i) => `<tr><td class="name">${link(p.symbol)}<br><span class="small muted">${esc(nm(p.symbol).sector_th || '')}${p.swing ? ' กำไรผันผวน' : ''}</span></td><td>${x2(p.price)}</td><td><b>${x2(p.fair)}</b><br><span class="small">${gapHTML(p.gap)}</span></td><td><b>${nf(q[i], 0)}</b></td><td>${nf(q[i] * p.price, 0)}</td><td>${pct(p.yield)}</td></tr>`).join('')}</tbody></table></div>`;
    };
    if (box) { box.addEventListener('input', () => { try { localStorage.setItem('budget', box.value); } catch (e) {} orders(); }); orders(); }
    const sel = $('#planMonth'); if (sel) sel.addEventListener('change', () => draw(sel.value));
    document.title = `หุ้นปันผลเดือน${full(key)} · SET100`;
  };
  draw(first);
}
const localBudget = () => { try { return Math.max(0, +localStorage.getItem('budget')) || 10000; } catch (e) { return 10000; } };
// ---------- หุ้นปันผลหนึ่งตัว และวิธีคิดราคาที่ควรเป็น
async function dividendPage(h) {
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const D = FAIR.dividend, R = FAIR.rate, T = FAIR.test;
  if (!R) throw new Error('data/fair.json');
  const nm = s => LIST.find(c => c.symbol === s) || {}, link = s => `<a href="#${esc(s)}">${esc(s)}</a>`;
  const [res, E, S, V, L] = await Promise.all([D ? getJSON(`data/research/${D.symbol}.json`).catch(() => null) : null, getJSON('data/tests.json').catch(() => null), getJSON('data/dividend_test.json').catch(() => null), getJSON('data/value_test.json').catch(() => null), getJSON('data/long_tests.json').catch(() => null)]), sp1 = v => isNum(v) ? `<span class="${sgn(v)}">${v > 0 ? '+' : ''}${pct(v)}</span>` : '–';
  const PART = {gap: ['ถูกกว่าราคาที่ควรเป็น', 30], yield: ['ปันผลที่ยั่งยืน', 30], safe: ['ความมั่นคงของปันผล', 30], set50: ['อยู่ใน SET50', 10]};
  const yrs = D ? Object.keys(D.years) : [], cv = D && D.cover, other = D && D.next.find(z => z.symbol !== D.symbol && nm(z.symbol).sector !== nm(D.symbol).sector && z.set50 && !z.swing && z.steadyYield >= 0.03);
  const SP = S && S.plans, LP = L && SP && SP.fit && L.monthly.plans, PLAN = [['support', 'ทุกเดือน ตัวแรกที่มีข่าวหรือปัจจัยหนุน'], ['month', 'ทุกเดือน ตัวคะแนนสูงสุด'], ['keep', 'ทุกเดือน แต่เปลี่ยนเมื่อตัวเดิมหลุดสามอันดับแรก'], ['week', 'ทุกสัปดาห์ แบ่งเงินซื้อเท่ากัน'], ['quarter', 'ทุกสามเดือน'], ['half', 'ทุกหกเดือน'], ['year', 'ทุกปี ต้นเดือนพฤษภาคม']];
  const bt = v => `<span class="${sgn(v)}">${v > 0 ? '+' : ''}${nf(v, 0)}</span>`, mon = d => thDate(d.slice(0, 7) + '-01').replace(/^\D*\d+\s*/, ''), bought = S ? S.buys.filter(b => b.symbol) : [], idle = S ? S.buys.filter(b => !b.symbol) : [];
  const byYear = (l, f) => Object.entries(l.reduce((o, v) => ((o[f(v).slice(0, 4)] ||= []).push(v), o), {})).sort((a, b) => b[0] - a[0]);
  const move = f => `${esc(f.name)}${/[A-Za-z)]$/.test(f.name) ? ' ' : ''}${f.ch > 0 ? 'เพิ่มขึ้น' : 'ลดลง'} ${f.points ? nf(Math.abs(f.ch), 2) + ' จุด' : pct(Math.abs(f.ch), 0)}`;
  const why = b => { const w = b.why, up = w ? w.factors.filter(f => f.push > 0) : [], dn = w ? w.factors.filter(f => f.push < 0) : []; return `<li><p class="eff"><b>${mon(b.date)}</b> ${b.symbol ? `ซื้อ ${link(b.symbol)} <span class="muted">ที่ ${x2(b.price)} บาท ถึงวันนี้รวมปันผล</span> ${sp1(b.ret)}` : 'ไม่ซื้อ เก็บเงินไว้'}</p>${w ? `
      <p>ราคาที่ควรเป็นตอนนั้น ${x2(b.fair)} บาท ปันผล 12 เดือน ${pct(b.yield)} อยู่อันดับ ${b.rank} จาก ${b.count} ตัวที่ผ่านเกณฑ์${b.skip.length ? ` ข้าม ${b.skip.map(z => link(z.symbol)).join(' ')} เพราะไม่มีแรงหนุน` : ''}</p>
      <p>${up.length ? `<b class="up">ปัจจัยหนุน</b> ${up.map(move).join(' และ')}` : 'ไม่มีปัจจัยที่หนุน'}${dn.length ? ` <b class="down">ปัจจัยกดดัน</b> ${dn.map(move).join(' และ')}` : ''}</p>
      ${w.heads.length ? w.heads.map(h => `<p class="small"><a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.t)}</a> <span class="muted">${esc(h.src)} ${esc(thDate(h.date))}${h.tone > 0 ? ' ข่าวบวก' : h.tone < 0 ? ' ข่าวลบ' : ' ไม่บอกทิศทาง'}</span></p>`).join('') : `<p class="small muted">${w.count ? `พบ ${w.count} พาดหัว แต่ไม่ใช่ข่าวธุรกิจหรือหุ้น` : 'ไม่พบข่าวของหุ้นนี้ในสามสิบวันก่อนหน้า'}</p>`}` : `<p>${b.skip.map(z => link(z.symbol)).join(' ')} ไม่มีข่าวหรือปัจจัยหนุนมากกว่าที่กดดัน</p>`}</li>`; };
  const risk = res && (res.analysis_th || '').match(/ความเสี่ยงคือ.*/);
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › หุ้นปันผล</p>
    ${D ? `<div class="hero"><div>
      <div class="title"><h1>หุ้นปันผลที่เลือก ${esc(D.symbol)}</h1>${starHTML(D.symbol)}${dayHTML(D.symbol, 96, 36)}</div><p class="full">${esc(nm(D.symbol).name_th || '')}</p>
      <div class="pair"><div class="key"><span class="small">ราคา ณ ${esc(thDate(FAIR.asOf))}</span><b>${x2(D.price)} บาท</b></div><div class="key"><span class="small">ราคาที่ควรเป็น</span><b>${x2(D.fair)} บาท</b><span class="small">ช่วง ${x2(D.lo)} ถึง ${x2(D.hi)}</span></div></div>
      <p>ได้ ${nf(D.score, 0)} คะแนนจาก 100 สูงที่สุดใน ${D.count} ตัวที่ผ่านเกณฑ์ เงิน 100,000 บาทจะได้ปันผลราว ${nf(1e5 * D.yield, 0)} บาทต่อปี หรือ ${nf(9e4 * D.yield, 0)} บาทหลังหักภาษี 10% ถ้าบริษัทจ่ายเท่ากับ 12 เดือนที่ผ่านมา</p>
      <p><a href="#${esc(D.symbol)}">เปิดหน้าบริษัท</a></p>
      <p>ถ้าจะซื้อเดือนนี้ ดู<a href="#dividend-plan">รายการซื้อทั้งชุด</a> ซึ่งซื้อทุกตัวที่ผ่านเกณฑ์แทนที่จะซื้อตัวเดียว</p>
      <p>ถ้าไม่อยากพึ่งหุ้นตัวเดียว ดู<a href="#basket">พอร์ตหุ้นปันผล 20 ตัว</a> ซึ่งทดสอบย้อนไปถึงปี 2551</p>
    </div><div><h3>คะแนนแต่ละข้อ</h3>
      <div class="rows">${Object.entries(PART).map(([k, [t, m]]) => `<div class="row"><span>${t}</span><div class="track"><div class="fill" style="width:${(100 * D.part[k] / m).toFixed(0)}%"></div></div><span class="v">${nf(D.part[k], 0)} จาก ${m}</span></div>`).join('')}</div>
      <p class="note">ลองสุ่มน้ำหนักของสี่ข้อนี้ 5,000 แบบ ${esc(D.symbol)} ยังได้ที่หนึ่ง ${nf(D.robust * 100, 0)}% ของทั้งหมด</p></div></div>
    <div class="sec"><h2>ทำไมถึงเลือกตัวนี้</h2><div class="cols"><div>
      <h3>ราคายังต่ำกว่าที่ควรเป็น</h3><p>ราคาวันนี้ต่ำกว่าสูตร ${pct(1 - D.price / D.fair, 0)} กำไรต่อหุ้นลดจาก ${x2(D.eps)} เหลือ ${x2(D.need)} บาท หรือลดลง ${pct(1 - D.need / D.eps, 0)} สูตรถึงจะได้เท่ากับราคาวันนี้ และถ้าคิดแบบระวังมากว่ากำไรส่วนเกินหมดไปหลังปีที่ 7 สูตรยังให้ ${x2(D.short)} บาท</p>
      <h3>ปันผลมาจากกำไรจริง</h3><p>ปันผล 12 เดือนล่าสุด ${x2(D.dps)} บาท คิดเป็น ${pct(D.yield)} ของราคา ใช้กำไรไป ${pct(D.payout, 0)}${cv && isNum(cv.ttm) ? ` เงินสดอิสระสี่ไตรมาสล่าสุดเป็น ${nf(cv.ttm, 1)} เท่าของปันผลที่จ่าย${isNum(cv.year) && cv.year < 1 ? ` แต่ทั้งปี ${+cv.fy + 543} ได้เพียง ${nf(cv.year, 1)} เท่า เพราะลงทุนมาก` : ''}` : ''}</p>
      <p>${D.flags.length ? '<b class="down">สิ่งที่พบในงบ</b> ' + D.flags.map(esc).join(' และ ') : 'การตรวจงบไม่พบสัญญาณเตือนจากรายการที่ตรวจ'}</p>
    </div><div><h3>ปันผลต่อหุ้นห้าปีล่าสุด (บาท)</h3><svg class="chart" id="chD5"></svg><p class="note">${D.cuts ? `มี ${D.cuts} ปีที่ลดปันผลลงเกิน 5% จากปีก่อน` : 'ไม่มีปีไหนลดปันผลเกิน 5% จากปีก่อน'} นับตามวันที่ขึ้น XD</p></div></div></div>
    <div class="sec"><h2>อะไรทำให้คำตอบนี้ผิดได้</h2>
      ${risk ? `<p>${esc(risk[0])}</p>` : ''}
      <p>ราคาที่ควรเป็นมาจากกำไรในอดีต ถ้ากำไรลดลงถาวร ราคาที่ควรเป็นจะลดตาม และปันผลอาจถูกลดได้ทุกปี การถือหุ้นตัวเดียวเสี่ยงกว่าการกระจายหลายตัว${other ? ` ถ้าไม่อยากพึ่งธุรกิจกลุ่มเดียวกับ ${esc(D.symbol)} ตัวที่ได้คะแนนรองลงมาใน SET50 จากหมวดอื่นคือ ${link(other.symbol)}` : ''}</p></div>
    <div class="sec"><h2>เทียบกับตัวอื่นที่ผ่านเกณฑ์</h2><div class="scroll"><table><thead><tr><th>หุ้น</th><th>คะแนน</th><th>ราคา</th><th>ราคาที่ควรเป็น</th><th>ปันผล 12 เดือน</th><th>ปันผลที่ใช้ให้คะแนน</th><th>จ่ายจากกำไร</th><th>SET50</th></tr></thead><tbody>${D.next.map(z => `<tr><td class="name">${link(z.symbol)}<br><span class="small muted">${esc(nm(z.symbol).sector_th || '')}</span></td><td><b>${nf(z.score, 0)}</b></td><td>${x2(z.price)}</td><td>${x2(z.fair)}<br><span class="small">${gapHTML(z.gap)}${z.swing ? ' <span class="muted">กำไรผันผวน</span>' : ''}</span></td><td>${pct(z.yield)}</td><td>${pct(z.steadyYield)}</td><td>${pct(z.payout, 0)}</td><td>${z.set50 ? 'อยู่' : 'ไม่อยู่'}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">ต้องผ่านก่อนถึงจะได้คะแนน คือราคาต่ำกว่าที่ควรเป็น งบไม่มีสัญญาณร้ายแรง จ่ายปันผลครบห้าปีติดต่อกัน และจ่ายไม่เกินกำไร ปันผลที่ใช้ให้คะแนนคือค่าที่ต่ำกว่าระหว่าง 12 เดือนล่าสุดกับค่ากลางสามปี เพื่อตัดปันผลพิเศษออก ตัวที่เลือกจะเปลี่ยนเมื่อหลุดจากสามอันดับแรกหรือไม่ผ่านเกณฑ์ ไม่เปลี่ยนตามคะแนนที่ขยับเล็กน้อยรายวัน</p></div>
    ${D.past.length ? `<div class="sec"><h2>ตัวที่เคยเลือก</h2><div class="scroll"><table><thead><tr><th>หุ้น</th><th>เริ่ม</th><th>ราคาเริ่ม</th><th>สิ้นสุด</th><th>ราคาสิ้นสุด</th></tr></thead><tbody>${D.past.map(z => `<tr><td>${link(z.symbol)}</td><td>${esc(thDate(z.since))}</td><td>${x2(z.entry)}</td><td>${esc(thDate(z.to))}</td><td>${x2(z.exit)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}` : '<h1>หุ้นปันผล</h1><p>วันนี้ไม่มีหุ้นที่ผ่านเกณฑ์ทุกข้อ</p>'}
    ${S ? `<div class="sec" id="dividend-test"><h2>ถ้าซื้อหุ้นปันผลทุกต้นเดือนตั้งแต่ปี 2566</h2>
      <p>ใส่เงินเดือนละ ${nf(S.monthly, 0)} บาทตั้งแต่พฤษภาคม 2566 รวม ${nf(SP.support.paid, 0)} บาท ทุกต้นเดือนเรียงหุ้นใหม่ตามคะแนนหุ้นปันผล แล้วซื้อตัวแรกที่มีข่าวหรือปัจจัยสนับสนุนในตอนนั้น หุ้นที่ซื้อแล้วถือต่อทั้งหมด และเอาปันผลไปซื้อเพิ่ม ทุกการตัดสินใจใช้เฉพาะงบ ราคา ดอกเบี้ย ค่าเงิน รายชื่อ SET100 ปัจจัย และข่าวที่ออกแล้วก่อนตลาดเปิดในวันที่ซื้อ</p>
      <div class="figs"><div><b>${bt(SP.support.value - SP.support.paid)}</b><span>กำไรรวมปันผลถึงวันนี้ คิดเป็น ${sp1(SP.support.gain)}</span></div><div><b>${bt(SP.tdex.value - SP.tdex.paid)}</b><span>ถ้าซื้อตลาด (TDEX) แทน คิดเป็น ${sp1(SP.tdex.gain)}</span></div><div><b>${nf(SP.support.dividends, 0)} บาท</b><span>ปันผลที่ได้หลังหักภาษี เทียบกับตลาด ${nf(SP.tdex.dividends, 0)} บาท</span></div></div>
      <h3>เลือกใหม่บ่อยแค่ไหนดี</h3>
      <div class="scroll wraps"><table><thead><tr><th>วิธีเลือกหุ้น</th><th>${since(S.from)}</th>${LP ? `<th>${since(L.monthly.from)}</th>` : ''}<th>ขาดทุนหนักที่สุด</th><th>กำไร${since(S.from)}</th><th>ปันผลที่ได้</th></tr></thead><tbody>${[...PLAN, ...(SP.fit ? [['fit', 'ทุกเดือน ซื้อทุกตัวที่ผ่านเกณฑ์เท่ากัน'], ['five', 'ทุกเดือน ไม่เกินห้าตัวต่างหมวด']] : []), ['tdex', 'ซื้อตลาด (TDEX)'], ['all', 'ซื้อทั้ง SET100 เท่ากันทุกตัว']].map(([k, n]) => `<tr><td class="name">${k === 'support' ? `<b>${n}</b>` : n}</td><td>${sp1(SP[k].gain)}</td>${LP ? `<td><b>${sp1(LP[k].gain)}</b></td>` : ''}<td>${sp1((LP || SP)[k].drop)}</td><td>${bt(SP[k].value - SP[k].paid)} บาท</td><td>${nf(SP[k].dividends, 0)} บาท</td></tr>`).join('')}</tbody></table></div>
      <p>การรอให้มีข่าวหรือปัจจัยสนับสนุนไม่ได้ทำให้กำไรเพิ่มในช่วงนี้ ซื้อตัวคะแนนสูงสุดทุกเดือนโดยไม่ดูข่าวได้ ${sp1(SP.month.gain)} ส่วนการเปลี่ยนตัวช้าลงโดยถือตัวเดิมจนหลุดสามอันดับแรกได้ ${sp1(SP.keep.gain)}</p>
      ${LP ? `<p><b class="down">การซื้อเดือนละตัวพึ่งไม่ได้</b> เมื่อทดสอบ${since(L.monthly.from)} ด้วยกติกาเดิม ซื้อตัวคะแนนสูงสุดเหลือ ${sp1(LP.month.gain)} และแบบถือจนหลุดสามอันดับแรกเหลือ ${sp1(LP.keep.gain)} ตลาดได้ ${sp1(LP.tdex.gain)} แบบที่ผลแทบไม่เปลี่ยนคือซื้อทุกตัวที่ผ่านเกณฑ์ ได้ ${sp1(SP.fit.gain)} กับ ${sp1(LP.fit.gain)} และขาดทุนจากจุดสูงสุดน้อยกว่าตลาดทั้งสองช่วง</p>` : ''}
      <h3>กำไรรวมของทุกเดือน</h3>
      <p><label for="planSel">วิธีเลือกหุ้น</label> <select id="planSel">${PLAN.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></p>
      <p class="legend"><span><i style="background:var(--gold)"></i>กำไรรวมปันผลของวิธีที่เลือก</span><span><i style="background:var(--slate)"></i>ตลาด (TDEX)</span></p>
      <svg class="chart" id="chSave" role="img" aria-label="กำไรรวมปันผลสะสมของแต่ละเดือน เทียบกับตลาด"></svg>
      <div id="planTable"></div>
      <p class="note">กำไรรวมคือมูลค่าหุ้นและเงินสดสิ้นเดือนลบด้วยเงินที่ใส่ไปทั้งหมด ปันผลที่เอาไปซื้อหุ้นเพิ่มจึงอยู่ในนี้แล้ว ปันผลหักภาษี 10% และหักค่าซื้อ 0.25% เดือนล่าสุดคิดถึงราคาปิดวันที่ ${esc(thDate(S.to))}</p>
      <h3 id="dividend-why">แต่ละเดือนซื้ออะไร เพราะอะไร</h3>
      <p>จาก ${S.buys.length} เดือน ซื้อได้ ${bought.length} เดือน มีปัจจัยช่วยหนุน ${bought.filter(b => b.why.factor > 0).length} ครั้ง และมีพาดหัวข่าวที่บอกทิศทางเป็นบวก ${bought.filter(b => b.why.news > 0).length} ครั้ง${idle.length ? ` ส่วน ${idle.map(b => mon(b.date)).join(' และ ')} ไม่มีตัวไหนในห้าอันดับแรกที่มีแรงหนุน จึงเก็บเงินไว้ซื้อเดือนถัดไป` : ''} ปัจจัยคือตัวเลขล่าสุดที่ประกาศแล้วตอนนั้นเทียบกับสามเดือนก่อนหน้า ข่าวเก่าที่ค้นได้ฟรีมีน้อย เดือนที่ไม่พบเราเขียนบอกไว้ ไม่ได้เติมเอง</p>
      ${byYear(S.buys, b => b.date).map(([y, l], i) => `<details${i ? '' : ' open'}><summary>ปี ${+y + 543}</summary><ul class="watch">${l.reverse().map(why).join('')}</ul></details>`).join('')}
      <h3>เชื่อผลนี้ได้แค่ไหน</h3>
      <p>ถ้าสุ่มหุ้นเดือนละตัวจาก SET100 ผลกลางคือ ${sp1(S.luck.mid)} วิธีนี้ดีกว่า ${nf(S.luck.beat.support * 100, 0)}% ของการสุ่ม แต่ถ้าสุ่มเฉพาะหุ้นที่ผ่านเกณฑ์หุ้นปันผลในเดือนนั้น ผลกลางคือ ${sp1(S.luck.fit)} ซึ่งมากกว่าการเลือกตัวคะแนนสูงสุด เกณฑ์คัดหุ้นจึงช่วยได้จริงในช่วงนี้ แต่การเรียงคะแนนและการดูข่าวยังไม่ช่วยให้เลือกได้ดีขึ้น</p>
      <p class="note">ช่วงทดสอบสั้นเพราะงบฟรีย้อนหลังมีถึงปี 2565 และหลายวิธีได้ผลต่างกันเพราะหุ้นไม่กี่ตัว เช่น TOP กับ PTTEP จึงยังไม่ควรสรุปว่าวิธีไหนดีที่สุด ความเห็นว่าปัจจัยไหนดีหรือร้ายกับหุ้นตัวไหนเขียนขึ้นวันนี้ แต่ราคาปัจจัยที่ใช้เป็นของตอนนั้น ตัวเลขในงบเป็นฉบับที่ Yahoo ให้วันนี้ รายชื่อ SET100 ครึ่งหลังปี 2566 และครึ่งแรกปี 2567 ยืนยันได้ 87 และ 93 ตัว และหุ้นหกตัวที่เคยอยู่ใน SET100 เช่น INTUCH กับ BSRC ไม่มีข้อมูลเหลือใน Yahoo ถ้าหาดอกเบี้ยของไตรมาสไหนไม่ได้จะใช้ไตรมาสก่อนหน้า ขาดทุนหนักที่สุดวัดจากจุดสูงสุดเป็นรายสัปดาห์${LP ? 'ของช่วงที่ยาวกว่า' : ''} ไม่นับเงินที่ใส่เพิ่ม${LP ? ` ช่วงที่ยาวขึ้นใส่เงินรวม ${nf(LP.tdex.paid, 0)} บาทใน ${L.monthly.months} เดือน ${LONGNOTE(L)}` : ''}</p></div>` : ''}
    <div class="sec" id="dividend-how"><h2>ราคาที่ควรเป็นคิดอย่างไร</h2>
      <p>เริ่มจากมูลค่าทางบัญชีต่อหุ้น แล้วบวกกำไรส่วนที่เกินผลตอบแทนที่ผู้ถือหุ้นควรได้ ถ้าบริษัททำกำไรต่อทุนได้มากกว่านั้น หุ้นควรมีราคาสูงกว่าบัญชี ถ้าทำได้น้อยกว่าก็ควรต่ำกว่า สูตรนี้เรียกว่า residual income แบบสามช่วงของ Frankel และ Lee งานวิจัยของ Francis, Olsson และ Oswald ที่เทียบสามวิธีกับหุ้นสหรัฐพบว่าวิธีนี้ใกล้ราคาตลาดกว่าการคิดลดปันผลและกระแสเงินสดอิสระ</p>
      <p>ผลตอบแทนที่ควรได้คือ ${pct(R.r)} ต่อปี มาจากพันธบัตรรัฐบาลไทย 10 ปี ${pct(R.rf, 2)} บวกค่าความเสี่ยงของหุ้นไทย ${pct(R.erp, 2)} ใช้อัตราเดียวกันทุกบริษัท กำไรที่ใช้คือค่ากลางระหว่างสี่ไตรมาสล่าสุด ปีล่าสุด และค่าเฉลี่ยหลายปี เพื่อไม่ให้ปีที่กำไรพุ่งหรือทรุดชั่วคราวบิดผล</p>
      <h3>สูตรนี้ใช้ได้จริงแค่ไหน</h3>
      <p>คำนวณได้ ${FAIR.count} จาก ${LIST.length} ตัว มี ${FAIR.cheap} ตัวที่ราคาวันนี้ต่ำกว่าสูตร โดยทั่วไปสูตรต่างจากราคาตลาดราว ${pct(FAIR.miss, 0)} จึงเป็นค่าประมาณกว้าง ๆ ${T ? `เราย้อนดูทุกสี่สัปดาห์ตั้งแต่กลางปี 2567 หุ้นหนึ่งในห้าที่ถูกที่สุดตามสูตรให้ผลตอบแทนเฉลี่ย ${pct(T['26'].cheap)} ในครึ่งปีถัดมา กลุ่มที่แพงที่สุดได้ ${pct(T['26'].rich)} และกลุ่มถูกชนะ ${nf(T['26'].win * 100, 0)}% ของช่วงที่ทดสอบ${L ? ` เมื่อทดสอบ${since(L.picks.from)} กลุ่มถูกได้ ${pct(L.sort.ri['26'].cheap)} กลุ่มแพงได้ ${pct(L.sort.ri['26'].rich)} และกลุ่มถูกชนะ ${nf(L.sort.ri['26'].win * 100, 0)}% ของช่วง` : ''}` : ''}</p>
      ${T ? `<p class="note">ผลทดสอบเป็นสัญญาณที่ดีแต่ยังไม่ใช่ข้อพิสูจน์ เพราะช่วงเวลาซ้อนกัน นับเป็นช่วงที่แยกกันจริงได้เพียงราว ${nf(T['26'].separate, 0)} ช่วง ใช้ดอกเบี้ย ค่าเงิน และรายชื่อ SET100 ของแต่ละช่วงเวลา` : '<p class="note">'} สูตรไม่เห็นการเติบโตในอนาคต ทรัพย์สินที่ไม่อยู่ในบัญชี หรือเรื่องที่เพิ่งเกิด หุ้นที่ตลาดคาดหวังสูงจึงมักดูแพงเสมอ ที่มาของอัตราคือ <a href="https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/ctryprem.html" target="_blank" rel="noopener">Damodaran</a> และ <a href="https://tradingeconomics.com/thailand/government-bond-yield" target="_blank" rel="noopener">Trading Economics</a> ณ ${esc(thDate(R.date))} ส่วนผลวิจัยอ่านได้ที่ <a href="https://rpc.cfainstitute.org/research/cfa-digest/2001/02/comparing-the-accuracy-and-explainability-of-dividend-free-cash-flow-and-abnormal-earnings-eq" target="_blank" rel="noopener">CFA Institute</a></p>
      ${E ? `<h3 id="dividend-graham">เทียบกับสูตรของ Graham</h3>
      <p>สูตรของ Benjamin Graham คือ V = EPS × (8.5 + 2g) × 4.4 / Y เราใช้กำไรต่อหุ้นตัวเดียวกับข้างบน ให้ g เป็นอัตราที่บริษัทโตได้จากกำไรที่เก็บไว้ ไม่เกิน 15% ต่อปี และให้ Y เป็นดอกเบี้ยหุ้นกู้ AAA ของไทยอายุ 5 ปี ซึ่งตอนนี้ ${pct(E.now.aaa, 2)}</p>
      <div class="scroll wraps"><table><thead><tr><th></th><th>สูตรที่ใช้อยู่</th><th>สูตรของ Graham</th></tr></thead><tbody>
        <tr><td class="name">หุ้นที่สูตรบอกว่าถูกในวันนี้</td><td>${FAIR.cheap} จาก ${FAIR.count} ตัว</td><td>${E.now.cheap} จาก ${E.now.count} ตัว</td></tr>
        <tr><td class="name">กลุ่มถูกชนะกลุ่มแพงในครึ่งปีถัดมา</td>${['ri', 'graham'].map(k => `<td>${nf(E.sort[k]['26'].win * 100, 0)}% ของช่วง${L ? `<br><span class="small">${since(L.picks.from)} ${nf(L.sort[k]['26'].win * 100, 0)}%</span>` : ''}</td>`).join('')}</tr>
        <tr><td class="name">กลุ่มถูกได้มากกว่ากลุ่มแพงกี่จุด</td>${['ri', 'graham'].map(k => `<td>${nf((E.sort[k]['26'].cheap - E.sort[k]['26'].rich) * 100, 1)} จุด${L ? `<br><span class="small">${since(L.picks.from)} ${nf((L.sort[k]['26'].cheap - L.sort[k]['26'].rich) * 100, 1)} จุด</span>` : ''}</td>`).join('')}</tr>
        ${[1, 2, 8].map(n => `<tr><td class="name">ซื้อ ${n} ตัวที่ถูกที่สุดทุกสัปดาห์${V && n === 2 ? '<br><span class="small"><b class="down">ผลนี้พึ่งไม่ได้</b> <a href="#dividend-long">ดูผลที่ทดสอบยาวขึ้น</a></span>' : ''}</td>${['ri', 'graham'].map(k => `<td>${sp1(E[k][n].ret)}<br><span class="small">ตั้งขาย 1% ได้ ${sp1(E[k][n + 'goal'].ret)}</span>${L ? `<br><span class="small">${since(L.picks.from)} <b>${sp1(L[k][n].ret)}</b> ตั้งขาย 1% ได้ ${sp1(L[k][n + 'goal'].ret)}</span>` : ''}</td>`).join('')}</tr>`).join('')}
        ${S ? [['month', 'graham', 'เลือกหุ้นปันผลใหม่ทุกเดือน'], ['year', 'grahamYear', 'เลือกหุ้นปันผลใหม่ทุกปี']].map(([p, q, n]) => `<tr><td class="name">${n}ตั้งแต่ปี 2566</td>${[p, q].map(k => `<td>${sp1(SP[k].gain)}<br><span class="small">${[...new Set(SP[k].buy)].map(link).join(', ')}</span>${LP ? `<br><span class="small">${since(L.monthly.from)} <b>${sp1(LP[k].gain)}</b></span>` : ''}</td>`).join('')}</tr>`).join('') : ''}</tbody></table></div>
      <p>เราจึงยังใช้สูตรเดิม เพราะแยกหุ้นถูกกับหุ้นแพงได้ดีกว่า ค่า 4.4 ในสูตรของ Graham มาจากดอกเบี้ยสหรัฐในปี 2505 ดอกเบี้ยไทยวันนี้ต่ำกว่านั้นราวครึ่งหนึ่ง ราคาจึงถูกคูณขึ้นกว่าสองเท่า เช่น PTTEP ได้ ${x2(E.now.sample.PTTEP[1])} บาท ทั้งที่ราคาจริง ${x2(E.now.sample.PTTEP[0])} บาท</p>
      ${S ? `<p>สูตรของ Graham ได้ผลดีกว่าในข้อหุ้นปันผล แต่ถ้าไม่คูณด้วย 4.4 / Y การเลือกทุกเดือนจะได้ ${sp1(SP.flat.gain)} ใกล้เคียงกับสูตรเดิม ผลที่ดีกว่าจึงมาจากการเลือกค่า Y มากกว่าตัวสูตร</p>` : ''}
      <p class="note">ทั้งสองสูตรเลือกหุ้นตัวเดียวกันเป็นอันดับหนึ่งเกือบตลอดในการซื้อสัปดาห์ละตัว คือ ${link(Object.keys(E.ri.often)[0])} ${Object.values(E.ri.often)[0]} จาก ${E.weeks} สัปดาห์ ผลของแถวนั้นจึงเป็นเรื่องของหุ้นตัวเดียว ไม่ใช่ของสูตร Graham เองเตือนว่าอัตราเติบโตที่คาดไว้เชื่อถือได้น้อย ดอกเบี้ยหุ้นกู้มาจากสรุปรายไตรมาสของ ThaiBMA ซึ่งเผยแพร่เฉพาะอายุ 5 ปี</p>` : ''}
      ${E && V ? `<h3 id="dividend-long">ซื้อตัวที่ถูกที่สุดทุกสัปดาห์ เชื่อได้แค่ไหน</h3>
      <p><b class="down">ผลของการซื้อ 2 ตัวพึ่งไม่ได้</b> ตารางข้างบนบอกว่าได้ ${sp1(V.before[2].ret)} ใน ${E.weeks} สัปดาห์ แต่เมื่อเติมงบปี 2562 ถึง 2564 จาก ก.ล.ต. ให้หุ้นที่มีข้อมูล ช่วงเวลาเดียวกันเหลือ ${sp1(V.late[2].ret)} เพราะอันดับสองของหลายสัปดาห์เปลี่ยนตัว ${link('EA')} เข้ามาแทนในบางช่วงและขาดทุนรวม ${pct(-V.held.EA, 0)} ระหว่างที่ถือ ส่วนการซื้อ 8 ตัวเปลี่ยนจาก ${sp1(V.before[8].ret)} เป็น ${sp1(V.late[8].ret)} ซึ่งยังชนะตลาดทั้งสองแบบ</p>
      <p>งบที่เติมเข้ามาทำให้เริ่มทดสอบได้ตั้งแต่ ${esc(thDate(V.all.from))} รวม ${V.all.weeks} สัปดาห์ โดยไม่เปลี่ยนกติกา</p>
      <div class="scroll"><table><thead><tr><th>ซื้อตัวที่ถูกที่สุดสัปดาห์ละ</th><th>ผลรวม ${V.all.weeks} สัปดาห์</th><th>ขาดทุนหนักที่สุดจากจุดสูงสุด</th>${Object.keys(V.all.tdex.years).map(y => `<th>${+y + 543}</th>`).join('')}</tr></thead><tbody>${[['2 ตัว', V.all[2]], ['8 ตัว', V.all[8]], ['ตลาด (TDEX)', V.all.tdex]].map(([n, z]) => `<tr><td class="name">${n}</td><td><b>${sp1(z.ret)}</b></td><td>${sp1(z.drop)}</td>${Object.values(z.years).map(v => `<td>${sp1(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p style="margin-top:20px">${Object.keys(V.all.tdex.years).every(y => V.all[8].years[y] > V.all.tdex.years[y]) ? `8 ตัวชนะตลาดทุกปี` : '8 ตัวไม่ได้ชนะตลาดทุกปี'} ${Math.abs(V.all[8].t) < 2 ? 'แต่ความต่างยังแยกจากความบังเอิญไม่ได้' : 'และความต่างเห็นชัดทางสถิติ'} ถ้าจะใช้วิธีนี้ การกระจายหลายตัวจึงมีหลักฐานรองรับมากกว่าการซื้อสองตัว</p>
      <p class="note">ปี ${+V.all.from.slice(0, 4) + 543} เริ่มนับเดือนพฤษภาคม ก.ล.ต. เปิดข้อมูลงบปี 2562 ถึง 2564 ให้เพียง ${V.sec} ตัวของหุ้นที่เราใช้ สองปีแรกจึงมีหุ้นให้เลือกน้อย ครึ่งหนึ่งของสัปดาห์มีไม่เกิน ${V.early.stocks[1]} ตัวจาก 100 และน้อยที่สุดคือ ${V.early.stocks[0]} ตัว งบชุดนั้นไม่มีสินค้าคงเหลือ ค่าความนิยม และรายการพิเศษ จึงตรวจได้ไม่ครบทุกข้อ และหุ้นที่หลุดจาก SET100 ระหว่างปี 2565 ไม่อยู่ในการทดสอบ รวมปันผลและหักค่าซื้อขาย 0.25% ต่อครั้ง ที่มาของงบเก่าคือ SEC Open Data ของสำนักงาน ก.ล.ต.</p>` : ''}
      <p class="note">ข้อมูลนี้คัดด้วยกฎ ไม่รู้จักฐานะการเงินหรือเป้าหมายของคุณ จึงไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคล</p></div></div>`;
  if (S) {
    const gain = k => SP[k].months.map(m => m[1] - m[0]), days = S.months.map((m, i) => S.months[i + 1] ? m + '-28' : S.to);
    const show = k => {
      const g = gain(k), tm = gain('tdex'), M = SP[k].months;
      const rows = M.map((m, i) => ({m: S.months[i], h: `<tr><td class="name">${mon(S.months[i])}</td><td class="name">${[].concat(SP[k].buy[i] || []).map(link).join(' ') || 'ไม่ซื้อ'}</td><td>${nf(m[0], 0)}</td><td>${nf(m[1], 0)}</td><td>${nf(m[2] - (i ? M[i - 1][2] : 0), 0)}</td><td>${nf(m[2], 0)}</td><td><b>${bt(g[i])}</b></td><td>${sp1(g[i] / m[0])}</td><td>${bt(g[i] - (i ? g[i - 1] : 0))}</td><td>${bt(tm[i])}</td></tr>`}));
      $('#planTable').innerHTML = byYear(rows, r => r.m).map(([y, l], i) => { const e = S.months.lastIndexOf(l[l.length - 1].m); return `<details${i ? '' : ' open'}><summary>ปี ${+y + 543} กำไรรวมสะสมสิ้นงวด ${bt(g[e])} บาท</summary><div class="scroll"><table><thead><tr><th>เดือน</th><th>ซื้อ</th><th>เงินที่ใส่สะสม</th><th>มูลค่าสิ้นเดือน</th><th>ปันผลเดือนนี้</th><th>ปันผลสะสม</th><th>กำไรรวมปันผล</th><th>คิดเป็น</th><th>เปลี่ยนจากเดือนก่อน</th><th>กำไรถ้าซื้อตลาด</th></tr></thead><tbody>${l.reverse().map(r => r.h).join('')}</tbody></table></div></details>`; }).join('');
      multiLine($('#chSave'), days, [{name: 'ตลาด', values: tm, color: 'var(--slate)'}, {name: 'วิธีที่เลือก', values: g, color: 'var(--gold)', w: 3}], 'บาท');
    };
    $('#planSel').addEventListener('change', e => show(e.target.value));
    show('support');
  }
  if (D) barChart($('#chD5'), yrs.map(y => String(+y + 543)), [{name: 'ปันผล', values: yrs.map(y => D.years[y]), color: 'var(--bar)'}], 1);
  document.title = 'หุ้นปันผล · SET100';
  return h.startsWith('dividend-') ? h : null;
}
const SECT = {'Energy': 'พลังงาน', 'Financials': 'การเงิน', 'Real Estate': 'อสังหาริมทรัพย์', 'Materials': 'วัสดุ', 'Industrials': 'อุตสาหกรรมและขนส่ง', 'Consumer Discretionary': 'สินค้าและบริการ', 'Consumer Staples': 'อาหารและของใช้', 'Health Care': 'สุขภาพ', 'Information Technology': 'เทคโนโลยี', 'Communication Services': 'สื่อและสื่อสาร', 'Utilities': 'สาธารณูปโภค'};
// ---------- โมเดล AI ที่ติดตามโดยไม่ใช้เงินจริง
const aiTabs = on => `<nav class="chips two" aria-label="ชุดทดลอง">${[['ai', 'หุ้นไทย'], ['ai-us', 'กองทุนสหรัฐ']].map(([h, n]) => `<a href="#${h}"${h === on ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
const FUND = {SPY: 'หุ้นใหญ่สหรัฐ 500 ตัว (S&P 500)', QQQ: 'หุ้นใหญ่ Nasdaq 100', QLD: 'Nasdaq 100 แบบ 2 เท่าต่อวัน', TLT: 'พันธบัตรรัฐบาลสหรัฐระยะยาว', TMF: 'พันธบัตรสหรัฐระยะยาวแบบ 3 เท่าต่อวัน', GLD: 'ทองคำ', UGL: 'ทองคำแบบ 2 เท่าต่อวัน', CASH: 'เงินสดที่เหลือ', IWM: 'หุ้นเล็กสหรัฐ', VGK: 'หุ้นยุโรป', VPL: 'หุ้นญี่ปุ่น ออสเตรเลีย และแถบแปซิฟิก', VWO: 'หุ้นตลาดเกิดใหม่',
  XLK: 'เทคโนโลยี', SMH: 'ผู้ผลิตชิป', IGV: 'ซอฟต์แวร์', XLC: 'สื่อและสื่อสาร', IYZ: 'โทรคมนาคม', XLF: 'การเงิน', KRE: 'ธนาคารท้องถิ่น', KIE: 'ประกัน', XLE: 'พลังงาน', OIH: 'บริการขุดเจาะน้ำมัน', XOP: 'สำรวจและผลิตน้ำมัน', XLV: 'สุขภาพ', IBB: 'ไบโอเทค', IHI: 'เครื่องมือแพทย์', IHF: 'โรงพยาบาลและประกันสุขภาพ', PPH: 'ยา', XLU: 'ไฟฟ้าและประปา', XLP: 'สินค้าจำเป็น', XLY: 'สินค้าฟุ่มเฟือย', XRT: 'ค้าปลีก', ITB: 'สร้างบ้าน', XLI: 'อุตสาหกรรม', ITA: 'การบินและป้องกันประเทศ', IYT: 'ขนส่ง', XLB: 'วัสดุ', GDX: 'เหมืองทอง', VNQ: 'อสังหาริมทรัพย์'};
async function usPage() {
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const [A, B] = await Promise.all([getJSON('data/us.json'), getJSON('data/us_backtest.json')]);
  const R = A.rounds[A.rounds.length - 1], N = A.preview, C = A.curve, end = C[C.length - 1], V = A.verdict, set = N.date === A.start;
  const says = {wait: 'ยังเร็วเกินไปที่จะสรุป', unsure: 'ยังสรุปไม่ได้ ตรวจอีกครั้งสิ้นปี 2574', pass: 'สำเร็จตามเกณฑ์', miss: 'ไม่สำเร็จตามเกณฑ์', fail: 'ล้มเหลวก่อนกำหนด'};
  const name = s => `<td class="name"><b>${s === 'CASH' ? 'เงินสด' : esc(s)}</b><br><span class="small muted">${esc(FUND[s] || '')}</span></td>`;
  const table = (l, k, now) => `<div class="scroll"><table><thead><tr><th>กองทุน</th>${now ? '<th>กำไร</th>' : ''}<th>${k === 'mix' ? 'ต่อ 100,000 บาท' : 'อันดับ'}</th><th>${now ? 'ราคาที่ซื้อ' : 'ราคาล่าสุด'}</th></tr></thead><tbody>${l.map(x => `<tr>${name(x.symbol)}${now ? `<td>${dp(now[x.symbol])}</td>` : ''}<td>${k === 'mix' ? nf(x.weight * 1e5, 0) : x.rank}</td><td>${x2(now ? x.open : x.price)}</td></tr>`).join('')}</tbody></table></div>`;
  const row = (n, i, v) => `<tr><td class="name">${n}<br><span class="small muted">${v ? says[v.result] : 'ตัวเทียบ'}</span></td><td>${dp(end[i] * end[4] / 1e5 - 1)}</td><td>${dp(end[i] / A.usd - 1)}</td><td>${nf(end[i] * end[4], 0)}</td></tr>`;
  const sold = k => R[k].out.length ? ` เดือนนี้ขาย ${R[k].out.map(s => s === 'CASH' ? 'เงินสด' : esc(s)).join(' ')}` : '';
  const when = R ? `ซื้อที่ราคาเปิดวันที่ ${esc(thDate(R.date))} จากราคาปิดวันที่ ${esc(thDate(R.signal))} และจะปรับอีกครั้งต้นเดือนหน้า` : set ? `คิดจากราคาปิดวันที่ ${esc(thDate(N.date))} พอร์ตสมมติจะซื้อที่ราคาเปิดวันที่ ${esc(thDate('2027-01-04'))}` : `ตัวอย่างจากราคาปิดวันที่ ${esc(thDate(N.date))} รายการจริงจะคิดจากราคาปิดวันที่ ${esc(thDate(A.start))} แล้วซื้อที่ราคาเปิดวันที่ ${esc(thDate('2027-01-04'))}`;
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › ทดลอง AI</p>
    ${aiTabs('ai-us')}<h1>กองทุนสหรัฐ แบบไม่ใช้เงินจริง</h1>
    <p>สูตรหนึ่งให้ AI เลือกกองทุน อีกสูตรผสมหุ้น พันธบัตร และทองตามสัดส่วนที่คำนวณไว้ หน้านี้จดผลว่าถ้าซื้อตามจริงจะชนะการซื้อ S&amp;P 500 แล้วถือเฉย ๆ ไหม</p>
    <div class="sec"><h2>ทั้งสองสูตรยังไม่ผ่านการทดสอบ</h2>
      <p>ผลย้อนหลังของ AI แพ้ S&amp;P 500 จึงใส่ไว้ให้ดูเท่านั้น ส่วนสูตรผสมชนะเพียงเล็กน้อย ซึ่งยังแยกจากโชคไม่ได้ และแพ้ในช่วงปี 2565 ถึง 2569 <a href="#plan">แผนซื้อต้นเดือน</a>ใช้สูตรผสมนี้ จึงควรรู้ว่ามันอาจไม่ชนะ S&amp;P 500</p>
      <p>สูตรผสมใช้กองทุนที่ขยับแรงเป็น 2 ถึง 3 เท่าของปกติในแต่ละวัน กองแบบนี้ลงหนักได้ในเวลาสั้น ๆ</p></div>
    ${R ? `<div class="sec"><h2>ผลตั้งแต่เริ่ม ${esc(thDate(A.rounds[0].date))}</h2>
      <div class="scroll"><table><thead><tr><th>วิธี</th><th>กำไร (บาท)</th><th>กำไร (ดอลลาร์)</th><th>เงินรวม</th></tr></thead><tbody>${row('S&amp;P 500 ถือเฉย ๆ', 3)}${row('สูตรผสม', 2, V.mix)}${row('AI เลือกกองทุน', 1, V.ai)}</tbody></table></div>
      ${C.length > 1 ? `<div class="tabs" role="group" aria-label="สกุลเงินของกราฟ" style="margin-top:20px"><button data-cur="thb">บาท</button><button data-cur="usd">ดอลลาร์</button></div><p class="legend"><span><i style="background:var(--slate)"></i>S&amp;P 500</span><span><i style="background:var(--gold)"></i>สูตรผสม</span><span><i style="background:var(--bar)"></i>AI เลือก</span></p><div id="chUs"></div>` : ''}
      <p class="note">เงินสมมติเริ่มที่ 100,000 บาท ผลถึง ${esc(thDate(end[0]))} ผ่านมา ${V.months} เดือนเต็ม กำไรเป็นบาทรวมผลของค่าเงิน วันนั้น 1 ดอลลาร์เท่ากับ ${x2(end[4])} บาท</p></div>` : ''}
    <div class="sec"><h2>${R ? 'สูตรผสมถืออะไรอยู่' : 'สูตรผสมจะซื้ออะไร'}</h2><p>${when}${R ? sold('mix') : ''} ราคาในตารางเป็นดอลลาร์</p>${table(R ? R.mix.picks : N.mix, 'mix', R && R.mix.now)}</div>
    <div class="sec"><h2>${R ? 'AI ถือกองทุนไหนอยู่' : 'AI จะซื้อกองทุนไหน'}</h2><p>AI จัดอันดับกองทุน 33 กอง แล้วซื้อ 5 กอง เงินเท่ากัน ใช้วันเดียวกับสูตรผสม${R ? sold('ai') : ''}</p>${table(R ? R.ai.picks : N.ai, 'ai', R && R.ai.now)}</div>
    <div class="sec"><h2>ผลย้อนหลัง</h2>
      <p>ถ้าเริ่มด้วยเงิน 100 ดอลลาร์เมื่อสิ้นเดือนเมษายน 2553 แล้วทำตามสูตรถึง 30 ธันวาคม 2569 หลังหักค่าซื้อขาย</p>
      <p class="legend"><span><i style="background:var(--slate)"></i>S&amp;P 500</span><span><i style="background:var(--gold)"></i>สูตรผสม</span><span><i style="background:var(--bar)"></i>AI เลือก</span></p><svg class="chart" id="chUsOld" role="img" aria-label="ผลย้อนหลังของเงิน 100 ดอลลาร์ ตั้งแต่เมษายน 2553 S&amp;P 500 เป็น ${nf(B.sp500.at(-1) * 100, 0)} สูตรผสมเป็น ${nf(B.mix.at(-1) * 100, 0)} AI เป็น ${nf(B.ai.at(-1) * 100, 0)}"></svg>
      <div class="scroll" style="margin-top:20px"><table><thead><tr><th>วิธี</th><th>ต่อปี</th><th>ลงหนักที่สุด</th></tr></thead><tbody><tr><td class="name">S&amp;P 500 ถือเฉย ๆ</td><td>${dp(0.135)}</td><td>${dp(-0.34, 0)}</td></tr><tr><td class="name">สูตรผสม</td><td>${dp(0.14)}</td><td>${dp(-0.32, 0)}</td></tr><tr><td class="name">AI เลือกกองทุน</td><td>${dp(0.106)}</td><td>${dp(-0.53, 0)}</td></tr></tbody></table></div>
      <p>ช่วงปี 2565 ถึง 2569 สูตรผสมได้ 8.0% ต่อปี ส่วน S&amp;P 500 ได้ 10.3% กองทุนที่ใช้ทดสอบเลือกจากกองที่ยังมีอยู่วันนี้ ผลจริงจึงอาจแย่กว่านี้</p></div>
    <div class="sec"><h2>เมื่อไรถึงจะรู้ว่าใช้ได้</h2>
      <p>จะตัดสินทีละสูตรเมื่อครบ 36 เดือนในสิ้นปี 2572 โดยคิดเป็นดอลลาร์หลังหักค่าซื้อขาย ถือว่าสำเร็จเมื่อครบสามข้อ คือกำไรรวมมากกว่า S&amp;P 500 เคยลงหนักสุดไม่เกิน 35% และไม่แย่กว่า S&amp;P 500 เกิน 5 จุด และค่าความน่าเชื่อถือ (ค่า t) ถึง 2.3</p>
      <p>ถ้าผ่านสองข้อแรกแต่ค่า t ไม่ถึง จะติดตามต่อแล้วตัดสินครั้งสุดท้ายในสิ้นปี 2574 ถ้าสูตรไหนตามหลัง S&amp;P 500 เกิน 25 จุดของเงินต้นในวันใดก็ตาม จะถือว่าล้มเหลวทันที เกณฑ์นี้เขียนไว้ก่อนมีข้อมูลใหม่</p></div>
    <div class="sec"><h2>กติกาที่ล็อกไว้</h2>
      <p>สูตรล็อกเมื่อ ${esc(thDate(A.locked))} จะไม่แก้ย้อนหลัง ทุกสิ้นเดือนคำนวณจากราคาปิดวันสุดท้ายของตลาดสหรัฐ แล้วซื้อขายที่ราคาเปิดวันทำการแรกของเดือนถัดไป ระหว่างเดือนไม่ปรับอะไร</p>
      <p>AI ถือกองเดิมต่อถ้ายังติด 10 อันดับแรก สูตรผสมถือ S&amp;P 500 ครึ่งหนึ่ง อีกครึ่งแบ่งให้ Nasdaq 100 พันธบัตร และทอง โดยกองที่แกว่งน้อยได้เงินมากกว่า</p>
      <p>หักค่าซื้อขายข้างละ 0.2% และนำปันผลลงทุนต่อทั้งหมด ยังไม่หักค่าแลกเงินและภาษีปันผลของสหรัฐ ซึ่งเหมือนกันทั้งสามวิธี</p>
      ${A.rounds.length > 1 ? `<details><summary>ดูผลทีละเดือน เป็นดอลลาร์</summary><div class="scroll"><table><thead><tr><th>ซื้อ</th><th>สูตรผสม</th><th>AI เลือก</th></tr></thead><tbody>${A.rounds.slice(0, -1).map((r, i) => `<tr><td>${esc(thDate(r.date))}</td>${['mix', 'ai'].map(k => `<td>${dp(r[k].end / (i ? A.rounds[i - 1][k].end : A.usd) - 1)}</td>`).join('')}</tr>`).reverse().join('')}</tbody></table></div></details>` : ''}
      <p class="note">หน้านี้เป็นการทดลอง ไม่ใช่คำแนะนำให้ซื้อหรือขาย เงินในหน้านี้เป็นเงินสมมติ ส่วนจำนวนที่ต้องซื้อจริงดูที่<a href="#plan">แผนซื้อต้นเดือน</a></p></div></div>`;
  const lines = (a, m, x) => [{name: 'AI เลือก', values: a, color: 'var(--bar)'}, {name: 'S&P 500', values: x, color: 'var(--slate)'}, {name: 'สูตรผสม', values: m, color: 'var(--gold)', w: 3}];
  const draw = cur => {
    document.querySelectorAll('[data-cur]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cur === cur));
    $('#chUs').innerHTML = `<svg class="chart" role="img" aria-label="มูลค่าเงินสมมติของสามวิธี เป็น${cur === 'thb' ? 'บาท' : 'ดอลลาร์'}"></svg>`;
    const v = i => C.map(c => c[i] * (cur === 'thb' ? c[4] : 1));
    multiLine($('#chUs svg'), C.map(c => c[0]), lines(v(1), v(2), v(3)), cur === 'thb' ? 'บาท' : 'ดอลลาร์');
  };
  if (R && C.length > 1) { document.querySelectorAll('[data-cur]').forEach(b => b.addEventListener('click', () => draw(b.dataset.cur))); draw('thb'); }
  const x100 = l => l.map(v => v * 100);
  multiLine($('#chUsOld'), B.months.map(m => m + '-28'), lines(x100(B.ai), x100(B.mix), x100(B.sp500)), 'ดอลลาร์');
  document.title = 'กองทุนสหรัฐ · SET100';
}
async function aiPage() {
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const A = await getJSON('data/ai.json');
  const known = s => LIST.find(c => c.symbol === s), link = s => known(s) ? `<a href="#${esc(s)}">${esc(s)}</a>` : `<b>${esc(s)}</b>`;
  const R = A.rounds[A.rounds.length - 1], N = A.next, end = A.curve[A.curve.length - 1], V = A.verdict, gain = i => end[i] / 1e5 - 1;
  const list = (l, now) => `<div class="scroll"><table><thead><tr><th>หุ้น</th>${now ? '<th>กำไร</th>' : ''}<th>อันดับ</th><th>${now ? 'ราคาที่ซื้อ' : 'ราคาล่าสุด'}</th><th>หมวด</th></tr></thead><tbody>${l.map(p => `<tr><td class="name">${link(p.symbol)}<br><span class="small muted">${esc(known(p.symbol) ? known(p.symbol).name_th || p.name : p.name)}</span></td>${now ? `<td>${dp(now[p.symbol])}</td>` : ''}<td>${p.rank}</td><td>${x2(now ? p.open : p.price)}</td><td>${esc((known(p.symbol) || {}).sector_th || SECT[p.sector] || '–')}</td></tr>`).join('')}</tbody></table></div>`;
  const says = {wait: 'ยังเร็วเกินไปที่จะสรุป', unsure: 'ยังสรุปไม่ได้', pass: 'ผ่านเกณฑ์กับข้อมูลใหม่', fail: 'ไม่ผ่านเกณฑ์กับข้อมูลใหม่'}[V.result];
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › ทดลอง AI</p>
    ${aiTabs('ai')}<h1>AI เลือกหุ้น แบบไม่ใช้เงินจริง</h1>
    <p>โมเดลชื่อ LambdaRank ดูราคาและปริมาณซื้อขายย้อนหลัง แล้วเลือก 20 ตัวจากหุ้นไทยที่ซื้อขายมากที่สุด 100 ตัว หน้านี้จดผลว่าถ้าซื้อตามจริงจะชนะตลาดไหม</p>
    <div class="sec"><h2>โมเดลนี้ยังไม่ผ่านการทดสอบ อย่าซื้อตาม</h2>
      <p>มันถูกเลือกมาจาก 80 โมเดล การลองมากขนาดนั้นย่อมเจอตัวที่ดูดีเพราะโชคได้ ค่าความน่าเชื่อถือ (ค่า t) ได้ 1.76 ต่ำกว่าเกณฑ์ 2 ที่ตั้งไว้ก่อนเห็นผล และข้อมูลที่ใช้ทดสอบไม่มีหุ้นที่ออกจากตลาดไปแล้ว ผลจริงจึงน่าจะแย่กว่าตัวเลขย้อนหลัง</p></div>
    ${R ? `<div class="sec"><h2>ผลตั้งแต่เริ่ม ${esc(thDate(A.rounds[0].date))}</h2>
      <div class="figs"><div><b>${dp(gain(1))}</b><span>AI เลือก 20 ตัว</span></div><div><b>${dp(gain(2))}</b><span>กองทุน TDEX</span></div><div><b>${dp(gain(3))}</b><span>ถือทั้ง 100 ตัวเท่ากัน</span></div><div><b>${says}</b><span>ผ่านมา ${V.months} เดือนเต็ม</span></div></div>
      ${A.curve.length > 1 ? `<p class="legend"><span><i style="background:var(--gold)"></i>AI เลือก</span><span><i style="background:var(--slate)"></i>TDEX</span><span><i style="background:var(--bar)"></i>ถือทั้ง 100 ตัว</span></p><svg class="chart" id="chAi" role="img" aria-label="มูลค่าเงินสมมติ 100,000 บาทของ AI เทียบกับ TDEX และการถือทั้ง 100 ตัว"></svg>` : ''}
      <p class="note">เงินสมมติเริ่มที่ 100,000 บาท ผลถึง ${esc(thDate(end[0]))} หักค่าซื้อขายและภาษีปันผลแล้ว ${V.result === 'wait' ? 'จะสรุปครั้งแรกเมื่อครบ 36 เดือน' : `ตรวจล่าสุดถึง ${esc(thDate(V.checked))}`}</p></div>
    <div class="sec"><h2>หุ้นที่ AI ถืออยู่ในพอร์ตสมมติ</h2>
      <p>ซื้อที่ราคาเปิดวันที่ ${esc(thDate(R.date))} จากข้อมูลถึง ${esc(thDate(R.signal))} ${N ? 'ถึงรอบเลือกใหม่แล้ว รายชื่ออยู่ด้านล่าง' : `จะเลือกใหม่ในอีก ${A.left} วันทำการ`}${R.out.length ? ` รอบนี้ขาย ${R.out.map(link).join(' ')}` : ''}${R.late ? ' รอบนี้คำนวณย้อนให้ทีหลัง เพราะงานอัตโนมัติไม่ได้รันในวันนั้น แต่ใช้ข้อมูลถึงวันเลือกเท่านั้น' : ''}</p>${list(R.picks, R.now)}<p class="note">กำไรนับตั้งแต่ซื้อรอบนี้ รวมปันผลหลังหักภาษี</p></div>` : ''}
    ${N ? `<div class="sec"><h2>${R ? 'รายชื่อรอบถัดไป' : 'รายชื่อรอบแรก'}</h2><p>เลือกจากราคาปิดวันที่ ${esc(thDate(N.signal))} พอร์ตสมมติจะซื้อที่ราคาเปิดของ${R ? 'วันทำการถัดไป' : 'วันที่ ' + esc(thDate('2027-01-04')) + ' ผลจะเริ่มนับจากวันนั้น'}</p>${list(N.picks)}</div>` : ''}
    <div class="sec"><h2>ผลย้อนหลังที่ทำให้เลือกโมเดลนี้</h2>
      <p>ผลปี 2562 ถึง 2569 หลังหักค่าซื้อขาย เป็นช่วงที่ไม่ได้ใช้ตอนเลือกโมเดล</p>
      <div class="scroll"><table><thead><tr><th>วิธี</th><th>ต่อปี</th><th>ลงหนักที่สุด</th></tr></thead><tbody><tr><td class="name">AI เลือก 20 ตัว</td><td>${dp(0.064)}</td><td>${dp(-0.41, 0)}</td></tr><tr><td class="name">กองทุน TDEX</td><td>${dp(0.02)}</td><td>–</td></tr><tr><td class="name">ถือทั้ง 100 ตัวเท่ากัน</td><td>${dp(-0.004)}</td><td>${dp(-0.54, 0)}</td></tr></tbody></table></div>
      <p>ตัวเลข 6.4% เป็นค่าเฉลี่ยของการเริ่มซื้อต่างวันกันสี่แบบ แต่ละแบบได้ 5.3% ถึง 7.1% ต่อปี พอร์ตในหน้านี้มีแบบเดียวจึงแกว่งกว่านั้น</p></div>
    <div class="sec"><h2>เมื่อไรถึงจะรู้ว่าใช้ได้</h2>
      <p>เกณฑ์นี้เขียนไว้ก่อนมีข้อมูลใหม่ จะตรวจครั้งแรกเมื่อครบ 36 เดือนในสิ้นปี 2572 แล้วตรวจซ้ำทุกปีจนครบ 10 ปี ถือว่าผ่านเมื่อชนะทั้ง TDEX และการถือทั้ง 100 ตัว และค่า t ถึง 2 ถือว่าไม่ผ่านเมื่อแพ้การถือทั้ง 100 ตัว หรือเมื่อตามหลัง TDEX เกิน 30 จุดไม่ว่าเมื่อไร</p>
      <p>ผลต่างจากกลุ่มแกว่งราว 12% ต่อปี สามปีแรกจึงบอกได้แค่ว่าพังหรือไม่พัง ถ้าฝีมือดีเท่าผลย้อนหลังจริง ก็ยังต้องรอราว 15 ปีกว่าจะแยกจากโชคได้ชัด</p></div>
    <div class="sec"><h2>กติกาที่ล็อกไว้</h2>
      <p>โมเดลหยุดเรียนรู้แล้วและกติกาล็อกเมื่อ ${esc(thDate(A.locked))} จะไม่แก้ย้อนหลัง ทุก 20 วันทำการโมเดลจัดอันดับหุ้นใหม่จากราคาปิด แล้วซื้อขายที่ราคาเปิดวันทำการถัดไป ถือ 20 ตัว เงินเท่ากัน ตัวเดิมอยู่ต่อถ้ายังติด 40 อันดับแรก กลุ่ม 100 ตัวคัดใหม่ทุกต้นมกราคมและกรกฎาคม</p>
      <p>หักค่าซื้อขายข้างละ 0.17% บวกครึ่งช่องราคา และหักภาษีปันผล 10% ปันผลที่เหลือลงทุนต่อ TDEX และการถือทั้ง 100 ตัวคิดปันผลแบบเดียวกัน</p>
      ${A.rounds.length > 1 ? `<details><summary>ดูผลทีละรอบ</summary><div class="scroll"><table><thead><tr><th>ซื้อ</th><th>AI เลือก</th><th>TDEX</th><th>ทั้ง 100 ตัว</th></tr></thead><tbody>${A.rounds.slice(0, -1).map((r, i) => { const a = i ? A.rounds[i - 1].end : {value: 1e5, tdex: 1e5, group: 1e5}; return `<tr><td>${esc(thDate(r.date))}</td><td>${dp(r.end.value / a.value - 1)}</td><td>${dp(r.end.tdex / a.tdex - 1)}</td><td>${dp(r.end.group / a.group - 1)}</td></tr>`; }).reverse().join('')}</tbody></table></div></details>` : ''}
      <p class="note">หน้านี้เป็นการทดลอง ไม่ใช่คำแนะนำให้ซื้อหรือขาย และไม่เกี่ยวกับ<a href="#plan">แผนซื้อต้นเดือน</a></p></div></div>`;
  if (R && A.curve.length > 1) multiLine($('#chAi'), A.curve.map(c => c[0]), [{name: 'ทั้ง 100 ตัว', values: A.curve.map(c => c[3]), color: 'var(--bar)'}, {name: 'TDEX', values: A.curve.map(c => c[2]), color: 'var(--slate)'}, {name: 'AI เลือก', values: A.curve.map(c => c[1]), color: 'var(--gold)', w: 3}], 'บาท');
  document.title = 'ทดลอง AI · SET100';
}
async function basketPage() {
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const [B, T] = await Promise.all([getJSON('data/basket.json'), getJSON('data/basket_test.json').catch(() => null)]);
  const known = s => LIST.find(c => c.symbol === s), link = s => known(s) ? `<a href="#${esc(s)}">${esc(s)}</a>` : `<b>${esc(s)}</b>`;
  const sp1 = v => isNum(v) ? `<span class="${sgn(v)}">${v > 0 ? '+' : ''}${pct(v)}</span>` : '–', bt = v => `<span class="${sgn(v)}">${v > 0 ? '+' : ''}${nf(v, 0)}</span>`;
  const R = B.rounds[B.rounds.length - 1], N = B.next, end = B.curve[B.curve.length - 1], ym = d => `${+d.slice(5, 7) === 1 ? 'มกราคม' : 'กรกฎาคม'} ${+d.slice(0, 4) + 543}`;
  const who = p => `<td class="name">${link(p.symbol)}<br><span class="small muted">${esc(known(p.symbol) ? known(p.symbol).name_th || p.name : p.name)}</span></td><td>${esc((known(p.symbol) || {}).sector_th || SECT[p.sector] || '–')}</td>`;
  const picks = (l, now) => `<div class="scroll"><table><thead><tr><th>หุ้น</th><th>หมวด</th><th>อันดับ</th><th>${now ? 'ราคาที่ซื้อ' : 'ราคาล่าสุด'}</th><th>ปันผลที่ยั่งยืนต่อหุ้น</th><th>คิดเป็นต่อราคา</th>${now ? '<th>ผลรวมปันผลถึงวันนี้</th>' : ''}</tr></thead><tbody>${l.map(p => `<tr>${who(p)}<td>${p.rank}</td><td>${x2(now ? p.open : p.price)}</td><td>${x2(p.steady)}</td><td>${pct(p.yield)}</td>${now ? `<td>${sp1(now[p.symbol])}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  const C = T && T.check.steady, F = T && T.full, S = T && T.stress, yrs = F ? Object.entries(F.years) : [], tail = yrs.filter(([y]) => +y >= 2017), lost = yrs.filter(([, v]) => v[0] < v[1]);
  app.innerHTML = `<div class="wrap">
    <p class="crumb"><a href="#">SET100</a> › พอร์ตปันผล</p>
    <h1>พอร์ตหุ้นปันผล ${B.size} ตัว</h1>
    <p>ถือหุ้นที่จ่ายปันผลสูงและสม่ำเสมอ ${B.size} ตัว เงินเท่ากันทุกตัว ทบทวนรายชื่อทุกต้นมกราคมและกรกฎาคม กติกาถูกล็อกเมื่อ ${esc(thDate(B.locked))} และจะไม่แก้ย้อนหลัง หน้านี้จดผลจริงหลังจากวันนั้นเทียบกับตลาด ไม่ว่าจะชนะหรือแพ้</p>
    ${R ? `<div class="figs"><div><b>${sp1(end[1] / 1e5 - 1)}</b><span>พอร์ตนี้ตั้งแต่ ${esc(thDate(B.rounds[0].date))}</span></div><div><b>${sp1(end[2] / 1e5 - 1)}</b><span>ตลาด (TDEX) ในช่วงเดียวกัน</span></div><div><b>${nf(end[1], 0)} บาท</b><span>จากเงินเริ่มต้น 100,000 บาท ณ ${esc(thDate(end[0]))}</span></div></div>
      ${B.curve.length > 1 ? `<p class="legend"><span><i style="background:var(--gold)"></i>พอร์ตนี้</span><span><i style="background:var(--slate)"></i>ตลาด (TDEX)</span></p><svg class="chart" id="chLive" role="img" aria-label="มูลค่าพอร์ตจริงเทียบกับตลาด"></svg>` : ''}
      <p class="note">ช่วงสั้น ๆ ยังบอกอะไรไม่ได้ พอร์ตนี้อาจแพ้ตลาดติดกันหลายปีแม้วิธีจะดีจริง</p>
      <div class="sec"><h2>หุ้นที่ถืออยู่</h2><p>ซื้อที่ราคาเปิดวันที่ ${esc(thDate(R.date))} เลือกจากข้อมูลถึง ${esc(thDate(R.decided))}${R.late ? ' รอบนี้เลือกหลังตลาดเปิดแล้ว จึงไม่ควรนับเป็นหลักฐาน' : ''}</p>${picks(R.picks, R.now || {})}</div>` : ''}
    ${N ? `<div class="sec"><h2>${R ? 'รายชื่อรอบถัดไป' : 'รายชื่อรอบแรก'}</h2><p>จะซื้อที่ราคาเปิดของวันทำการแรกในเดือน${esc(ym(N.for))} รายชื่อนี้ใช้ข้อมูลถึง ${esc(thDate(N.asOf))} มีหุ้นผ่านเกณฑ์ ${N.passed} ตัว และอาจเปลี่ยนได้จนถึงวันก่อนตลาดเปิด${R ? '' : ' ผลจริงจะเริ่มนับจากวันนั้น'}</p>${picks(N.picks)}</div>` : ''}
    ${T ? `<div class="sec" id="basket-test"><h2>ย้อนหลังเป็นอย่างไร</h2>
      <p>เราทดสอบกับหุ้นไทย ${nf(T.stocks, 0)} ตัวที่ Yahoo ยังมีข้อมูล ไม่ได้ใช้แค่หุ้นที่อยู่ใน SET100 วันนี้ ทุกครั้งที่เลือกใช้เฉพาะราคาและปันผลที่รู้แล้วในวันนั้น เงิน 100,000 บาทเมื่อต้นปี 2551 จะเป็น ${nf(1e5 * F.grow, 0)} บาท ถ้าอยู่ในตลาดจะเป็น ${nf(1e5 * F.growTdex, 0)} บาท</p>
      <div class="figs"><div><b>${sp1(C.ret)}</b><span>ต่อปี ช่วงปี 2560 ถึง 2569</span></div><div><b>${sp1(C.tdex)}</b><span>ตลาด (TDEX) ต่อปี ช่วงเดียวกัน</span></div><div><b>${tail.filter(([, v]) => v[0] > v[1]).length} จาก ${tail.length} ปี</b><span>ที่ชนะตลาดในช่วงนั้น</span></div><div><b>${sp1(C.drop)}</b><span>ขาดทุนหนักที่สุดจากจุดสูงสุด ตลาด ${sp1(C.dropTdex)}</span></div></div>
      <p class="legend"><span><i style="background:var(--gold)"></i>หุ้นปันผล ${B.size} ตัว</span><span><i style="background:var(--slate)"></i>ตลาด (TDEX)</span></p>
      <svg class="chart" id="chPast" role="img" aria-label="มูลค่าเงิน 100,000 บาทตั้งแต่ปี 2551 เทียบกับตลาด"></svg>
      <p>จาก ${yrs.length} ปี พอร์ตนี้แพ้ตลาด ${lost.length} ปี คือ ${lost.map(([y, v]) => `${+y + 543} (${sp1(v[0])} ตลาด ${sp1(v[1])})`).join(' ')} ปี 2551 เงินหายไปเกือบครึ่งพร้อมกับตลาด</p>
      <details><summary>ดูผลทีละปี</summary><div class="scroll"><table><thead><tr><th>ปี</th><th>พอร์ตนี้</th><th>ตลาด (TDEX)</th></tr></thead><tbody>${[...yrs].reverse().map(([y, v]) => `<tr><td>${+y + 543}</td><td>${sp1(v[0])}</td><td>${sp1(v[1])}</td></tr>`).join('')}</tbody></table></div></details></div>
    <div class="sec"><h2>เชื่อผลนี้ได้แค่ไหน</h2>
      <p>เชื่อได้ปานกลาง ไม่ใช่สูง ก่อนทดสอบเราเขียนกติกาไว้สี่แบบ แล้วใช้ปี 2551 ถึง 2559 เลือกแบบที่ดีที่สุด ซึ่งได้หุ้นปันผลที่ราคาแกว่งน้อย ช่วงนั้นได้ปีละ ${sp1(T.design.calm.ret)} เทียบกับตลาด ${sp1(T.design.calm.tdex)} แต่พอตรวจกับปี 2560 ถึง 2569 กลับได้ ${sp1(T.check.calm.ret)} แทบเท่าตลาดที่ ${sp1(T.check.calm.tdex)} แบบที่ใช้ในหน้านี้ชนะตลาดทั้งสองช่วง แต่เรารู้หลังเห็นผลแล้ว จึงต้องรอผลจริงมายืนยัน</p>
      <div class="scroll wraps"><table><thead><tr><th>ลองเปลี่ยนเงื่อนไข ปี 2560 ถึง 2569</th><th>ต่อปี</th></tr></thead><tbody>${[['ถือ 10 ตัว', S.n10], ['ถือ 30 ตัว', S.n30], ['ทบทวนคนละเดือน ผลต่ำสุดจากห้าแบบ', ['m2', 'm3', 'm4', 'm5', 'm6'].map(k => S[k]).sort((a, b) => a.ret - b.ret)[0]], ['ค่าซื้อขายเป็นสองเท่า', S.fee], ['หักปีละ 1% เผื่อหุ้นที่ข้อมูลหายไป', S.cut], ['ค่าซื้อขายสองเท่าและหักปีละ 1%', S.all]].map(([n, v]) => `<tr><td class="name">${n}</td><td>${sp1(v.ret)}</td></tr>`).join('')}<tr><td class="name">ตลาด (TDEX)</td><td>${sp1(C.tdex)}</td></tr></tbody></table></div>
      <p>ทุกแบบยังชนะตลาดในช่วงนั้น และกองทุนหุ้นปันผลจริง 1DIV ก็ได้ปีละ ${sp1(T.fund.ret)} เทียบกับ TDEX ${sp1(T.fund.tdex)} ตั้งแต่ปี 2556 แต่ส่วนต่างรายเดือนแกว่งมาก จึงยังแยกจากความบังเอิญไม่ได้</p>
      <p class="note">ผลทุกตัวหักค่าซื้อขาย 0.25% ต่อข้างและภาษีปันผล 10% หุ้นหลายตัวที่ออกจากตลาดไปแล้ว เช่น INTUCH และ ESSO ไม่มีข้อมูลใน Yahoo ผลจริงในอดีตจึงอาจแย่กว่านี้ ก่อนปี 2556 Yahoo ไม่มีบันทึกปันผลของ TDEX เราจึงเติมให้ตลาดปีละ 4%</p></div>` : ''}
    <div class="sec"><h2>กติกาที่ล็อกไว้</h2>
      <p>เริ่มจากหุ้นไทยที่มีราคาอย่างน้อยสามปี เอา 100 ตัวที่มีการซื้อขายมากที่สุดในหนึ่งปีก่อนหน้า ตัดตัวที่ไม่ได้จ่ายปันผลครบทุกปีในห้าปีล่าสุด แล้วเรียงตามปันผลที่ยั่งยืนเทียบกับราคา ปันผลที่ยั่งยืนคือค่าที่ต่ำกว่าระหว่างปันผล 12 เดือนล่าสุดกับค่ากลางสามปี เพื่อไม่ให้ปันผลพิเศษก้อนเดียวดันอันดับ</p>
      <p>หุ้นที่ถืออยู่จะอยู่ต่อถ้ายังติด 30 อันดับแรก เพื่อไม่ให้ซื้อขายบ่อยเกินไป ทุกรอบปรับเงินกลับมาเท่ากัน ปันผลที่ได้ซื้อหุ้นตัวเดิมเพิ่ม กติกานี้ไม่ได้ตรวจงบการเงิน จึงอาจมีหุ้นที่ปันผลสูงเพราะราคาตกจากปัญหาของบริษัท การถือ ${B.size} ตัวช่วยลดผลจากตัวที่พลาด</p>
      ${B.rounds.length > 1 ? `<h3>รอบที่ผ่านมา</h3><div class="scroll"><table><thead><tr><th>เริ่ม</th><th>จบ</th><th>พอร์ตนี้</th><th>ตลาด</th><th>หุ้นที่ออก</th></tr></thead><tbody>${B.rounds.slice(0, -1).map((r, i) => { const a = i ? B.rounds[i - 1].end : {value: 1e5, tdex: 1e5}; return `<tr><td>${esc(thDate(r.date))}</td><td>${esc(thDate(r.end.date))}</td><td>${sp1(r.end.value / a.value - 1)}</td><td>${sp1(r.end.tdex / a.tdex - 1)}</td><td class="name">${B.rounds[i + 1].out.map(link).join(' ') || '–'}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
      <p class="note">รายชื่อนี้คัดด้วยกฎ ไม่รู้จักฐานะการเงินหรือเป้าหมายของคุณ จึงไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคล</p></div></div>`;
  if (R && B.curve.length > 1) multiLine($('#chLive'), B.curve.map(c => c[0]), [{name: 'ตลาด', values: B.curve.map(c => c[2]), color: 'var(--slate)'}, {name: 'พอร์ตนี้', values: B.curve.map(c => c[1]), color: 'var(--gold)', w: 3}], 'บาท');
  if (F) multiLine($('#chPast'), F.curve.map(c => c[0] + '-28'), [{name: 'ตลาด', values: F.curve.map(c => c[2] * 1e5), color: 'var(--slate)'}, {name: 'พอร์ตนี้', values: F.curve.map(c => c[1] * 1e5), color: 'var(--gold)', w: 3}], 'บาท');
  document.title = 'พอร์ตหุ้นปันผล · SET100';
}
function notFound() { app.innerHTML = `<div class="wrap"><h1>ไม่พบหน้านี้</h1><p><a href="#">กลับหน้าแรก</a></p></div>`; }

// ---------- router
const pageEv = [], on = (k, f) => { addEventListener(k, f); pageEv.push([k, f]); };
async function route(keep) {
  NAV++; keep = keep === true; const y = scrollY; oldNote();
  clearObs(); hideTip(); while (pageEv.length) removeEventListener(...pageEv.pop()); menu(false); let to;
  const h = decodeURIComponent(location.hash.slice(1));
  try {
    document.querySelectorAll('.side nav a,.side a.quiet,.tabbar a').forEach(a => a.getAttribute('href') === (h.startsWith('factor') ? '#factors' : h.startsWith('types') ? '#types' : h.startsWith('dividend') ? '#dividend' : h.startsWith('watch') ? '#watch' : h.startsWith('lab=') ? '#lab' : h === 'ai-us' ? '#ai' : '#' + h) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (!h) home();
    else if (h === 'watch' || h.startsWith('watch=')) watchPage(h);
    else if (h === 'id') idPage();
    else if (h === 'rsi') rsiPage();
    else if (h === 'stages') await stagePage();
    else if (h === 'types' || h.startsWith('types-')) await typesPage(h);
    else if (h === 'news') await newsPage();
    else if (h === 'picks') await picksPage();
    else if (h === 'basket') await basketPage();
    else if (h === 'ai') await aiPage();
    else if (h === 'ai-us') await usPage();
    else if (h === 'plan') await planPage();
    else if (h === 'port') await portPage({app, $, esc, nf, pct, dp, thDate, getJSON, store, multiLine, FUND, VIEW, here: () => location.hash === '#port'});
    else if (h === 'lab' || h.startsWith('lab=')) await labPage(h, {app, $, esc, nf, pct, dp, x2, thDate, getJSON, store, multiLine, barChart, LIST, SUM, FAV, SYMS, findStock, factorHref, here: () => location.hash.startsWith('#lab')});
    else if (h === 'dividend-plan') await dividendPlanPage();
    else if (h.startsWith('dividend')) to = await dividendPage(h);
    else if (h === 'factors' || h.startsWith('factor-')) to = await factorPage(h);
    else if (h.startsWith('sector-')) await sector(h);
    else await company(h.toUpperCase());
  } catch (e) { app.innerHTML = `<div class="wrap"><h1>โหลดข้อมูลไม่สำเร็จ</h1><p class="muted">${esc(e.message)}</p></div>`; }
  window.scrollTo(0, keep ? y : 0);
  if (to && !keep) document.getElementById(to)?.scrollIntoView();
}
const findStock = x => { const v = x.trim().toUpperCase(); return v ? LIST.find(c => c.symbol === v) || LIST.find(c => c.symbol.startsWith(v)) || LIST.find(c => (c.name_th || '').includes(x.trim()) || (c.name_en || '').toUpperCase().includes(v)) : null; };
// เมนูเลื่อนออกบนจอเล็ก และสลับโทนสี
const small = matchMedia('(max-width:960px)');
function menu(open) { document.body.classList.toggle('menu', open); $('#mmenu').setAttribute('aria-expanded', open); $('#side').inert = small.matches && !open; }
small.addEventListener('change', () => menu(false));
$('#mmenu').addEventListener('click', () => menu(!document.body.classList.contains('menu')));
$('#shade').addEventListener('click', () => menu(false));
$('#msearch').addEventListener('click', () => { menu(true); $('#q').focus(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu')) { menu(false); $('#mmenu').focus(); } });
const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')) === 'dark';
const themeText = () => { $('#theme span').textContent = dark() ? 'ใช้โทนสว่าง' : 'ใช้โทนมืด'; };
$('#theme').addEventListener('click', () => { const v = dark() ? 'light' : 'dark'; document.documentElement.dataset.theme = v; try { localStorage.setItem('theme', v); } catch (e) {} themeText(); });
themeText();
// เตือนทุกหน้าเมื่อข้อมูลหุ้นไม่ได้อัปเดตเกินสี่วัน ปกติห่างกันมากสุดสามวันช่วงสุดสัปดาห์
function oldNote() { const d = Math.floor((Date.now() - new Date(META.updatedAt)) / 864e5), el = $('#old'); el.hidden = !(d >= 4); if (d >= 4) el.innerHTML = `<div class="wrap"><div class="warn" role="alert"><p><b>ข้อมูลหุ้นไม่ได้อัปเดตมา ${d} วัน</b> ราคาและตัวเลขในเว็บอาจไม่ตรงกับตอนนี้ ดูสาเหตุได้ที่${RUN}</p></div></div>`; }
function setCore(list, sum, fair) {
  if (list) { LIST = list; SYMS = new Set(list.map(c => c.symbol)); }
  if (fair) FAIR = fair;
  META = sum.meta || {}; SUM = {}; (sum.rows || []).forEach(r => SUM[r.symbol] = r);
  $('#upd').textContent = META.updatedAt ? 'ข้อมูลตัวเลขอัปเดตล่าสุด ' + META.updatedAt.replace('T', ' ').replace('Z', ' UTC') + ' · ดึงสำเร็จ ' + META.ok + ' บริษัท' : '';
}
// แท็บที่เปิดค้างไว้ ดูทุก 10 นาทีว่ามีข้อมูลรอบใหม่หรือขึ้นวันใหม่หรือยัง ถ้ามีจะโหลดหน้าที่เปิดอยู่ใหม่ในตำแหน่งเดิม
let checked = Date.now(), shown = '', typed = 0;
app.addEventListener('input', () => { typed = Date.now(); });
async function refresh() {
  if (document.hidden || Date.now() - checked < 6e5 || Date.now() - typed < 6e5) return;
  checked = Date.now();
  try {
    const get = u => fetch(u, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    const sum = await get('data/summary.json'), key = sum.meta.updatedAt + today();
    if (key === shown) return;
    const [list, fair] = await Promise.all(['data/set100.json', 'data/fair.json'].map(u => get(u).catch(() => null)));
    cache = {}; shown = key; setCore(list, sum, fair); route(true);
  } catch (e) { checked -= 54e4; }   // เน็ตอาจยังไม่กลับมา ลองใหม่ในหนึ่งนาที
}
async function boot() {
  try {
    const [list, sum, fair] = await Promise.all([getJSON('data/set100.json'), getJSON('data/summary.json').catch(() => ({rows: [], meta: {}})), getJSON('data/fair.json').catch(() => null), loadDay()]);
    setCore(list, sum, fair); shown = META.updatedAt + today();
  } catch (e) { app.innerHTML = `<div class="wrap"><h1>โหลดรายชื่อหุ้นไม่สำเร็จ</h1><p class="muted">${esc(e.message)}</p></div>`; return; }
  $('#symlist').innerHTML = LIST.map(c => `<option value="${esc(c.symbol)}">${esc(c.name_th || c.name_en || '')}</option>`).join('');
  markFav([...new Set([...mapList(), ...FAV])]); showFav(mapList()); if (UID) syncFav();
  const q = $('#q');
  const go = () => { const hit = findStock(q.value); if (hit) { location.hash = hit.symbol; q.value = ''; q.blur(); menu(false); } };
  q.addEventListener('change', go); q.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  document.addEventListener('pointerover', e => { const m = e.target.closest?.('.day'); if (m) { const b = m.getBoundingClientRect(); showTip(m.dataset.tip, b.left + b.width / 2, b.top); } });
  document.addEventListener('pointerout', e => { if (e.target.closest?.('.day')) hideTip(); });
  addEventListener('hashchange', () => route());
  setInterval(refresh, 6e4);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - checked >= 6e5) loadDay(); refresh(); });
  route();
}
boot();
}
