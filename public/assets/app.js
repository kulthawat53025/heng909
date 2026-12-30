{
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isNum = v => typeof v === 'number' && isFinite(v);
const nf = (v, d = 0) => isNum(v) ? v.toLocaleString('th-TH', {maximumFractionDigits: d, minimumFractionDigits: d}) : '–';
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

let LIST = [], SUM = {}, META = {};
const cache = {};
const getJSON = async u => { if (cache[u]) return cache[u]; const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return cache[u] = await r.json(); };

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
function lineChart(svg, pts) {
  const draw = () => {
    const W = svg.clientWidth || 600, H = 220, L = 52, B = 26, T = 10;
    if (pts.length < 2) { svg.innerHTML = ''; return; }
    const vs = pts.map(p => p[1]); const mx = Math.max(...vs), mn = Math.min(...vs) * 0.97;
    const x = i => L + (W - L) * i / (pts.length - 1), y = v => T + (H - T - B) * (mx - v) / ((mx - mn) || 1);
    let g = '';
    for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4; g += `<line class="ax" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(nf(v, v < 20 ? 2 : 0))}</text>`; }
    let lastY = '';
    pts.forEach((p, i) => { const yr = p[0].slice(0, 4); if (yr !== lastY && p[0].slice(5, 7) <= '01') { lastY = yr; g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(yr)}</text>`; } });
    g += `<polyline fill="none" stroke="var(--slate)" stroke-width="2" points="${pts.map((p, i) => x(i).toFixed(1) + ',' + y(p[1]).toFixed(1)).join(' ')}"/>`;
    const lp = pts[pts.length - 1]; g += `<circle cx="${x(pts.length - 1)}" cy="${y(lp[1])}" r="4" fill="var(--yel)" stroke="var(--ink)" stroke-width="1.5"/><line id="cross" y1="${T}" y2="${H - B}" stroke="var(--mute)" visibility="hidden"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = g;
    svg.onpointermove = e => { const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - b.left - L) / (W - L) * (pts.length - 1)))), c = svg.querySelector('#cross'); c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('visibility', 'visible'); showTip(thDate(pts[i][0]) + '  ' + x2(pts[i][1]) + ' บาท', b.left + x(i), b.top + y(pts[i][1])); };
    svg.onpointerleave = () => { svg.querySelector('#cross')?.setAttribute('visibility', 'hidden'); hideTip(); };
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
const rowsHTML = (items, fmt, hl) => { const mx = Math.max(...items.map(i => Math.abs(i.v || 0)), 1e-9); return `<div class="rows">${items.map((i, k) => `<div class="row"><span>${i.href ? `<a href="#${esc(i.href)}">${esc(i.label)}</a>` : esc(i.label)}</span><span class="track"><span class="fill${hl === k ? ' hl' : ''}" style="width:${(Math.max(i.v || 0, 0) / mx * 100).toFixed(1)}%;display:block"></span></span><span class="v">${esc(fmt(i.v, i))}</span></div>`).join('')}</div>`; };

// ---------- home
function sectorGroups() {
  const g = {};
  LIST.forEach(c => { (g[c.sector] ||= {name: c.sector, th: c.sector_th, items: []}).items.push({...c, ...(SUM[c.symbol] || {})}); });
  return Object.values(g).map(s => ({...s, mcap: s.items.reduce((a, c) => a + (c.marketCap || 0), 0)})).sort((a, b) => b.mcap - a.mcap);
}
function companyTable(items, sortKey) {
  const it = [...items].sort((a, b) => (b[sortKey] ?? -1e18) - (a[sortKey] ?? -1e18));
  return `<div class="scroll"><table><thead><tr><th>หุ้น</th><th>ราคา</th><th>มูลค่าตลาด (ลบ.)</th><th>P/E</th><th>P/BV</th><th>ปันผล 12 เดือน</th><th>รายได้ปีล่าสุด (ลบ.)</th><th>รายได้โต</th><th>กำไรสุทธิ (ลบ.)</th><th>กำไรโต</th><th>อัตรากำไรสุทธิ</th><th>ROE</th></tr></thead><tbody>${it.map(c => `<tr><td class="name"><a href="#${esc(c.symbol)}">${esc(c.symbol)}</a><br><span class="small muted">${esc(c.name_th || c.name_en || '')}</span></td><td>${x2(c.price)}</td><td>${mil(c.marketCap)}</td><td>${x2(c.pe)}</td><td>${x2(c.pb)}</td><td>${pct(c.dividendYield)}</td><td>${mil(c.revenue)}${c.fcur && c.fcur !== 'THB' ? ' <span class="small muted">' + esc(c.fcur) + '</span>' : ''}</td><td class="${sgn(c.revenueGrowth)}">${pct(c.revenueGrowth)}</td><td>${mil(c.netIncome)}${c.fcur && c.fcur !== 'THB' ? ' <span class="small muted">' + esc(c.fcur) + '</span>' : ''}</td><td class="${sgn(c.profitGrowth)}">${pct(c.profitGrowth)}</td><td>${pct(c.netMargin)}</td><td>${pct(c.roe)}</td></tr>`).join('')}</tbody></table></div>`;
}
function home() {
  const groups = sectorGroups();
  const rows = LIST.map(c => ({...c, ...(SUM[c.symbol] || {})}));
  const total = rows.reduce((a, c) => a + (c.marketCap || 0), 0);
  const payers = rows.filter(c => (c.dividendYield || 0) > 0).length;
  const topYield = [...rows].filter(c => isNum(c.dividendYield)).sort((a, b) => b.dividendYield - a.dividendYield).slice(0, 10);
  const big = groups[0];
  app.innerHTML = `<div class="wrap">
  <div class="hero">
    <div>
      <h1>งบการเงินและปันผลของ 100 บริษัทใน SET100</h1>
      <p>ทุกบริษัทมีหน้าของตัวเอง บอกว่ารายได้มาจากธุรกิจไหน จ่ายปันผลแบบไหน และงบการเงินย้อนหลัง 5 ปีกับ 8 ไตรมาสล่าสุด เลือกจาก ${groups.length} หมวดด้านล่างหรือพิมพ์ชื่อหุ้นในช่องค้นหา</p>
      <div class="key"><span class="small">มูลค่าตลาดรวม 100 บริษัท</span><b>${esc(nf(total / 1e12, 2))} ล้านล้านบาท</b></div>
      <div class="figs">
        <div><b>${x2(median(rows.map(r => r.pe)))}</b><span>P/E มัธยฐาน</span></div>
        <div><b>${pct(median(rows.map(r => r.dividendYield)))}</b><span>อัตราปันผลมัธยฐาน</span></div>
        <div><b>${payers}</b><span>บริษัทที่จ่ายปันผลใน 12 เดือน</span></div>
        <div><b>${pct(big.mcap / total, 0)}</b><span>สัดส่วนของหมวด${esc(big.th)}</span></div>
      </div>
    </div>
    <div>
      <h3>มูลค่าตลาดแต่ละหมวด (ล้านล้านบาท)</h3>
      ${rowsHTML(groups.map(g => ({label: g.th, v: g.mcap, href: slug(g.name)})), v => nf(v / 1e12, 2), 0)}
    </div>
  </div>
  <div class="sec"><h2>ปันผลสูงสุด 10 อันดับ</h2><p class="muted">เงินปันผลที่จ่ายใน 12 เดือน หารด้วยราคาล่าสุด</p>
    ${rowsHTML(topYield.map(c => ({label: c.symbol + ' · ' + c.sector_th, v: c.dividendYield, href: c.symbol})), v => pct(v), 0)}
    <p class="note">ปันผลสูงอาจมาจากปันผลพิเศษครั้งเดียว หรือราคาหุ้นที่ลดลงมาก เปิดหน้าบริษัทเพื่อดูประวัติการจ่ายก่อนสรุป</p>
  </div>
  <div class="sec"><h2>รายชื่อตามหมวด</h2>
    <div class="chips">${groups.map(g => `<a href="#${slug(g.name)}">${esc(g.th)} ${g.items.length}</a>`).join('')}</div>
    <p class="field"><label for="sort" class="small muted">เรียงตาม</label><select id="sort"><option value="marketCap">มูลค่าตลาด</option><option value="dividendYield">อัตราปันผล</option><option value="roe">ROE</option><option value="netMargin">อัตรากำไรสุทธิ</option><option value="revenueGrowth">รายได้โต</option><option value="profitGrowth">กำไรโต</option></select></p>
    <div id="secs"></div>
  </div></div>`;
  const sel = $('#sort');
  try { sel.value = localStorage.getItem('sort') || 'marketCap'; } catch (e) {}
  const draw = () => { $('#secs').innerHTML = groups.map(g => `<h3 id="h-${slug(g.name)}"><a href="#${slug(g.name)}">${esc(g.th)}</a> <span class="muted small">${esc(g.name)} · ${g.items.length} บริษัท · ${nf(g.mcap / 1e9, 0)} พันล้านบาท</span></h3>${companyTable(g.items, sel.value)}`).join(''); };
  sel.addEventListener('change', () => { try { localStorage.setItem('sort', sel.value); } catch (e) {} draw(); });
  draw();
  document.title = 'SET100 งบการเงินและปันผล';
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
    </div><div>${bars('marketCap', 'มูลค่าตลาด (พันล้านบาท)', v => nf(v / 1e9, 0))}</div></div>
    <div class="sec"><h2>เทียบกันในหมวด</h2><div class="cols">${bars('dividendYield', 'อัตราปันผล 12 เดือน', v => pct(v))}${bars('roe', 'ROE ปีล่าสุด', v => pct(v))}${bars('netMargin', 'อัตรากำไรสุทธิ', v => pct(v))}${bars('revenueGrowth', 'รายได้โตจากปีก่อน', v => pct(v))}</div></div>
    <div class="sec"><h2>ตัวเลขสำคัญ</h2>${companyTable(items, 'marketCap')}</div>
    <div class="sec"><h2>แต่ละบริษัททำอะไร</h2><div class="cards">${items.map(c => `<a class="card" href="#${esc(c.symbol)}"><b>${esc(c.symbol)}</b> <span class="small muted">${esc(c.name_th || '')}</span><p class="small">${esc((c.r && c.r.business_th || '').slice(0, 220))}${c.r && (c.r.business_th || '').length > 220 ? '…' : ''}</p></a>`).join('')}</div></div>
  </div>`;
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
    const row = c => `<tr><td class="name"><a href="#${esc(c.symbol)}">${esc(c.symbol)}</a><br><span class="small muted">${esc(c.name_th || c.name_en || '')}</span><span class="small muted narrow">${esc(c.sector_th)}</span></td><td class="l">${esc(c.sector_th)}</td><td>${x2(c.rsiClose)}</td><td class="${rsiCls(c.rsi)}">${isNum(c.rsi) ? `<b>${nf(c.rsi, 1)}</b>` : 'รอข้อมูล'}${isNum(c.rsi) && c.rsiDate !== latest ? `<br><span class="small muted">ณ ${esc(thDate(c.rsiDate))}</span>` : ''}</td><td class="${rsiCls(c.rsiPrev)}">${nf(c.rsiPrev, 1)}</td><td>${pct(c.fromHigh52)}</td></tr>`;
    const a = has.filter(ok), b = none.filter(ok);
    rsiStrip($('#rsiCh'), has, ok);
    $('#rsiBox').innerHTML = `<div class="scroll"><table><thead><tr><th>หุ้น</th><th class="l">หมวด</th><th>ราคาปิด</th><th>RSI วันนี้</th><th>RSI 5 วันก่อน</th><th>เทียบจุดสูงสุด 52 สัปดาห์</th></tr></thead><tbody>${a.map(row).join('')}${b.map(row).join('')}</tbody></table></div>${b.length ? `<p class="note">${b.map(c => esc(c.symbol)).join(', ')} ยังมีราคารายวันต่อเนื่องไม่ถึง 15 วัน เช่น เพิ่งเข้าหรือเพิ่งกลับมาซื้อขาย จึงยังไม่จัดอันดับ</p>` : ''}`;
  };
  sel.addEventListener('change', draw); draw();
  document.title = 'จัดอันดับ RSI · SET100';
}

// ---------- company
const rangeHTML = q => { if (![q.low52, q.high52, q.price].every(isNum) || q.high52 <= q.low52) return ''; const p = Math.max(0, Math.min(1, (q.price - q.low52) / (q.high52 - q.low52))); return `<div class="range"><div class="ends"><span>ต่ำสุด 52 สัปดาห์</span><span>สูงสุด 52 สัปดาห์</span></div><div class="rail"><span class="pin" style="left:${(p * 100).toFixed(1)}%"></span></div><div class="ends"><b>${x2(q.low52)}</b><b>${x2(q.high52)}</b></div></div>`; };
const pickRow = (t, k, i) => { const r = (t.rows || []).find(r => r.key === k); return r ? r.values[i] : null; };
function stmtTable(t, quarterly, unit) {
  if (!t || !t.periods || !t.periods.length) return '<p class="muted">Yahoo Finance ไม่มีข้อมูลส่วนนี้ของบริษัทนี้</p>';
  const per = [...t.periods].reverse(); const idx = per.map(p => t.periods.indexOf(p));
  const isRaw = k => k === 'Basic EPS';
  const isShares = k => k === 'Ordinary Shares Number';
  return `<div class="scroll"><table><thead><tr><th>รายการ (${unit})</th>${per.map(p => `<th>${quarterly ? qOf(p) : 'ปี ' + yearOf(p)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr><td class="name">${esc(r.th)}</td>${idx.map(i => { const v = r.values[i]; return `<td class="${v < 0 ? 'down' : ''}">${isRaw(r.key) ? x2(v) : isShares(r.key) ? (isNum(v) ? nf(v / 1e6, 0) + ' ล้านหุ้น' : '–') : mil(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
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
  const [fin, r] = await Promise.all([getJSON(`data/fin/${sym}.json`).catch(() => null), getJSON(`data/research/${sym}.json`).catch(() => null)]);
  const q = fin ? fin.quote : {};
  const A = fin ? fin.annual : {income: {}, balance: {}, cashflow: {}};
  const Q = fin ? fin.quarterly : {income: {}, balance: {}, cashflow: {}};
  const ratios = fin ? fin.ratios : [];
  const dby = fin ? fin.dividendsByYear : {};
  const divYears = Object.keys(dby).sort().slice(-12);
  const seg = r && r.segments;
  const rv = (t, i) => pickRow(t, 'Total Revenue', i) ?? pickRow(t, 'Operating Revenue', i);
  const ni = (t, i) => pickRow(t, 'Net Income Common Stockholders', i) ?? pickRow(t, 'Net Income', i);
  const sec = c.sector;
  const FC = (q.financialCurrency || 'THB'), UNIT = FC === 'THB' ? 'ล้านบาท' : 'ล้าน ' + FC;
  app.innerHTML = `<div class="wrap">
  <p class="crumb"><a href="#">SET100</a> › <a href="#${slug(sec)}">${esc(c.sector_th)}</a> › ${esc(sym)}</p>
  <div class="hero"><div>
    <h1>${esc(sym)}<span class="full">${esc(c.name_th || c.name_en || '')}</span></h1>
    <p class="muted">${esc(c.name_en || '')} · ${esc(c.sector)}</p>
    <div class="key"><span class="small">ราคาล่าสุด</span><b>${x2(q.price)} บาท</b></div>
    ${rangeHTML(q)}
    <div class="figs">
      <div><b>${mil(q.marketCap)}</b><span>มูลค่าตลาด (ล้านบาท)</span></div>
      <div><b>${x2(q.pe)}</b><span>P/E</span></div>
      <div><b>${x2(q.pb)}</b><span>P/BV</span></div>
      <div><b>${pct(q.dividendYield)}</b><span>ปันผล 12 เดือน (${x2(q.dividend12m)} บาท)</span></div>
    </div>
    ${r ? `<p>${esc(r.business_th)}</p>` : ''}
  </div><div>
    <h3>รายได้มาจากไหน</h3>
    ${seg ? segTable(seg) : `<p class="muted">ยังหาตัวเลขรายได้แยกธุรกิจที่เชื่อถือได้ไม่เจอ${r && r.gaps ? ' ' + esc(r.gaps) : ''}</p>`}
  </div></div>
  <div class="chips jump"><a href="#${esc(sym)}" data-go="s-rev">รายได้</a><a href="#${esc(sym)}" data-go="s-div">ปันผล</a><a href="#${esc(sym)}" data-go="s-perf">ผลประกอบการ</a><a href="#${esc(sym)}" data-go="s-fs">งบการเงิน</a><a href="#${esc(sym)}" data-go="s-px">ราคา</a><a href="#${esc(sym)}" data-go="s-an">บทวิเคราะห์</a><a href="#${esc(sym)}" data-go="s-src">แหล่งที่มา</a></div>

  <div class="sec" id="s-rev"><h2>โครงสร้างรายได้</h2>
    ${r ? `<p>${esc(r.revenue_drivers_th || '')}</p>` : ''}
    <div class="cols">
      ${r && r.segments_extra ? `<div><h3>อีกมุมหนึ่งของรายได้</h3>${segTable(r.segments_extra)}</div>` : ''}
      ${r && r.geography ? `<div><h3>รายได้ตามประเทศหรือภูมิภาค</h3>${segTable(r.geography)}</div>` : ''}
    </div>
  </div>

  <div class="sec" id="s-div"><h2>ปันผล</h2>
    <div class="cols"><div>
      <h3>นโยบาย</h3><p>${esc(r ? r.dividend_policy_th : '–')}</p>
      <p class="small muted">ความถี่ในการจ่าย: ${esc(r ? (FREQ[r.dividend_frequency] || r.dividend_frequency || 'ไม่ทราบ') : 'ไม่ทราบ')}</p>
      ${r && r.dividend_notes_th ? `<p>${esc(r.dividend_notes_th)}</p>` : ''}
    </div><div>
      <h3>เงินปันผลต่อหุ้นที่จ่ายในแต่ละปี (บาท)</h3>
      ${divYears.length ? '<svg class="chart" id="chDiv"></svg><p class="note">นับตามปีที่จ่ายเงินจริง ปันผลของผลงานปีหนึ่งมักจ่ายในเดือนเมษายนถึงพฤษภาคมของปีถัดไป ตัวเลขปรับตามการแตกพาร์และหุ้นปันผลแล้ว</p>' : '<p class="muted">ไม่พบประวัติการจ่ายปันผลใน Yahoo Finance</p>'}
    </div></div>
    ${fin && fin.dividends.length ? `<details><summary>รายการจ่ายปันผล ${Math.min(fin.dividends.length, 20)} ครั้งล่าสุด</summary><div class="scroll"><table><thead><tr><th>วันขึ้นเครื่องหมาย XD</th><th>บาทต่อหุ้น</th></tr></thead><tbody>${fin.dividends.slice(-20).reverse().map(d => `<tr><td>${esc(d.date)}</td><td>${nf(d.amount, 4)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
  </div>

  <div class="sec" id="s-perf"><h2>ผลประกอบการ</h2>
    <div class="tabs"><button id="pa" aria-pressed="true">รายปี</button><button id="pq" aria-pressed="false">รายไตรมาส</button></div>
    <p class="legend"><span><i style="background:var(--bar)"></i>รายได้</span><span><i style="background:var(--gold)"></i>กำไรสุทธิ</span><span class="muted">หน่วย${UNIT}</span></p>${FC !== 'THB' ? '<p class="note">บริษัทนี้รายงานงบการเงินเป็นสกุล ' + esc(FC) + ' ตัวเลขในงบจึงเป็นหน่วยล้าน ' + esc(FC) + ' ส่วนราคาหุ้นและปันผลเป็นบาท</p>' : ''}
    <svg class="chart" id="chPerf"></svg>
    <h3>อัตราส่วนสำคัญรายปี</h3>
    ${ratios.length ? `<div class="scroll"><table><thead><tr><th>อัตราส่วน</th>${[...ratios].reverse().map(x => `<th>ปี ${yearOf(x.period)}</th>`).join('')}</tr></thead><tbody>${[
      ['รายได้โต', 'revenueGrowth', pct], ['กำไรโต', 'profitGrowth', pct], ['อัตรากำไรขั้นต้น', 'grossMargin', pct], ['อัตรากำไรจากการดำเนินงาน', 'operatingMargin', pct], ['อัตรากำไรสุทธิ', 'netMargin', pct], ['ROE', 'roe', pct], ['ROA', 'roa', pct], ['หนี้ที่มีดอกเบี้ยต่อทุน (เท่า)', 'debtToEquity', x2], ['หนี้สินรวมต่อทุน (เท่า)', 'liabilitiesToEquity', x2], ['สภาพคล่อง (เท่า)', 'currentRatio', x2], ['กำไรต่อหุ้น (' + (FC === 'THB' ? 'บาท' : FC) + ')', 'eps', x2], ['ปันผลที่จ่ายในปี (บาท)', 'dps', x2], ['ปันผลที่จ่ายในปีต่อกำไรปีเดียวกัน', 'payout', pct], ['กระแสเงินสดอิสระ (' + UNIT + ')', 'freeCashFlow', mil]
    ].filter(([, k]) => ratios.some(x => isNum(x[k])) && !(FC !== 'THB' && k === 'payout')).map(([th, k, f]) => `<tr><td class="name">${th}</td>${[...ratios].reverse().map(x => `<td class="${k.includes('Growth') ? sgn(x[k]) : ''}">${f(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">ไม่มีข้อมูล</p>'}
  </div>

  <div class="sec" id="s-fs"><h2>งบการเงิน</h2>
    <div class="tabs"><button id="fi" aria-pressed="true">งบกำไรขาดทุน</button><button id="fb" aria-pressed="false">งบแสดงฐานะการเงิน</button><button id="fc" aria-pressed="false">งบกระแสเงินสด</button><button id="fq" aria-pressed="false">ดูรายไตรมาส</button></div>
    <div id="fsBox"></div>
    <p class="note">งบรวม ตัวเลขตามที่ Yahoo Finance จัดหมวดไว้ บางบรรทัดอาจรวมหรือแยกต่างจากงบที่บริษัทยื่นต่อตลาดหลักทรัพย์ ธนาคารและบริษัทการเงินจะไม่มีต้นทุนขายหรือกำไรขั้นต้น</p>
  </div>

  <div class="sec" id="s-px"><h2>ราคาหุ้นรายสัปดาห์ 10 ปี</h2>${fin && fin.priceWeekly.length > 1 ? '<svg class="chart" id="chPx"></svg><p class="note">ราคาปิดที่ยังไม่ปรับปันผล</p>' : '<p class="muted">ไม่มีข้อมูลราคาย้อนหลัง</p>'}</div>

  <div class="sec" id="s-an"><h2>อ่านธุรกิจนี้อย่างไร</h2>
    ${r ? `<p>${esc(r.analysis_th || '')}</p>${r.recent_th ? `<h3>ความเคลื่อนไหวปี 2569</h3><p>${esc(r.recent_th)}</p>` : ''}` : '<p class="muted">ยังไม่มีบทวิเคราะห์</p>'}
  </div>

  <div class="sec" id="s-src"><h2>แหล่งที่มา</h2>
    ${r ? `<p class="small">${esc(CONF[r.confidence] || '')}${r.gaps ? ' ' + esc(r.gaps) : ''}</p><ul class="src">${(r.sources || []).map(s => `<li><a href="${esc(/^https?:\/\//.test(s.url || '') ? s.url : '#')}" rel="noopener" target="_blank">${esc(s.title)}</a> <span class="muted">${esc(s.date || '')}</span></li>`).join('')}</ul>` : ''}
    <p class="small muted">ตัวเลขงบการเงิน ราคา และปันผลจาก Yahoo Finance อัปเดตล่าสุด ${esc(fin ? fin.updatedAt.replace('T', ' ').replace('Z', ' UTC') : '–')}</p>
  </div></div>`;
  document.title = sym + ' ' + (c.name_th || '') + ' · SET100';
  app.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); document.getElementById(a.dataset.go)?.scrollIntoView({behavior: 'smooth'}); }));
  if (divYears.length) barChart($('#chDiv'), divYears, [{name: 'ปันผล', values: divYears.map(y => dby[y]), color: 'var(--bar)'}], 1);
  if (fin && fin.priceWeekly.length > 1) lineChart($('#chPx'), fin.priceWeekly);
  // performance chart
  const perf = qtr => { const t = qtr ? Q.income : A.income; const per = [...(t.periods || [])].reverse(); const ix = per.map(p => t.periods.indexOf(p));
    $('#chPerf').innerHTML = ''; barChart($('#chPerf'), per.map(p => qtr ? qOf(p) : yearOf(p)), [{name: 'รายได้', values: ix.map(i => rv(t, i)), color: 'var(--bar)'}, {name: 'กำไรสุทธิ', values: ix.map(i => ni(t, i)), color: 'var(--gold)'}], 1e6);
    $('#pa').setAttribute('aria-pressed', !qtr); $('#pq').setAttribute('aria-pressed', qtr); };
  $('#pa').addEventListener('click', () => perf(false)); $('#pq').addEventListener('click', () => perf(true)); perf(false);
  // statements
  let st = 'income', qtr = false;
  const fs = () => { $('#fsBox').innerHTML = stmtTable((qtr ? Q : A)[st], qtr, UNIT); [['fi', 'income'], ['fb', 'balance'], ['fc', 'cashflow']].forEach(([id, k]) => $('#' + id).setAttribute('aria-pressed', st === k)); $('#fq').setAttribute('aria-pressed', qtr); $('#fq').textContent = qtr ? 'ดูรายปี' : 'ดูรายไตรมาส'; };
  $('#fi').addEventListener('click', () => { st = 'income'; fs(); }); $('#fb').addEventListener('click', () => { st = 'balance'; fs(); }); $('#fc').addEventListener('click', () => { st = 'cashflow'; fs(); }); $('#fq').addEventListener('click', () => { qtr = !qtr; fs(); }); fs();
}
function notFound() { app.innerHTML = `<div class="wrap"><h1>ไม่พบหน้านี้</h1><p><a href="#">กลับหน้าแรก</a></p></div>`; }

// ---------- router
async function route() {
  clearObs(); hideTip();
  const h = decodeURIComponent(location.hash.slice(1));
  try {
    document.querySelectorAll('header.top nav a').forEach(a => a.getAttribute('href') === '#' + h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (!h) home();
    else if (h === 'rsi') rsiPage();
    else if (h.startsWith('sector-')) await sector(h);
    else await company(h.toUpperCase());
  } catch (e) { app.innerHTML = `<div class="wrap"><h1>โหลดข้อมูลไม่สำเร็จ</h1><p class="muted">${esc(e.message)}</p></div>`; }
  window.scrollTo(0, 0);
}
async function boot() {
  try {
    const [list, sum] = await Promise.all([getJSON('data/set100.json'), getJSON('data/summary.json').catch(() => ({rows: [], meta: {}}))]);
    LIST = list; META = sum.meta || {};
    (sum.rows || []).forEach(r => SUM[r.symbol] = r);
  } catch (e) { app.innerHTML = `<div class="wrap"><h1>โหลดรายชื่อหุ้นไม่สำเร็จ</h1><p class="muted">${esc(e.message)}</p></div>`; return; }
  $('#symlist').innerHTML = LIST.map(c => `<option value="${esc(c.symbol)}">${esc(c.name_th || c.name_en || '')}</option>`).join('');
  $('#upd').textContent = META.updatedAt ? 'ข้อมูลตัวเลขอัปเดตล่าสุด ' + META.updatedAt.replace('T', ' ').replace('Z', ' UTC') + ' · ดึงสำเร็จ ' + META.ok + ' บริษัท' : '';
  const q = $('#q');
  const go = () => { const v = q.value.trim().toUpperCase(); if (!v) return; const hit = LIST.find(c => c.symbol === v) || LIST.find(c => c.symbol.startsWith(v)) || LIST.find(c => (c.name_th || '').includes(q.value.trim()) || (c.name_en || '').toUpperCase().includes(v)); if (hit) { location.hash = hit.symbol; q.value = ''; q.blur(); } };
  q.addEventListener('change', go); q.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  addEventListener('hashchange', route);
  route();
}
boot();
}
