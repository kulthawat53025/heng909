// หน้าพอร์ตจริง รายการซื้อขายเก็บในเบราว์เซอร์นี้เท่านั้น ไม่มีการส่งออกไปไหน
// รายการหนึ่งคือ {d: วันที่ตลาดสหรัฐ, s: ชื่อ, side: 'buy' หรือ 'sell', n: หน่วย, p: ราคาดอลลาร์ต่อหน่วย, fx: บาทต่อดอลลาร์}
const PORT = (() => {
  const NAMES = ['VOO', 'SCHD', 'GEV', 'BE', 'VIST', 'MRK', 'AZN', 'RVMD', 'RTX', 'MP', 'USAR', 'TLT', 'TMF', 'GLD', 'UGL', 'QQQ', 'QLD'], TAX = 0.85, EPS = 1e-7;
  const ok = t => t && NAMES.includes(t.s) && (t.side === 'buy' || t.side === 'sell') && /^\d{4}-\d\d-\d\d$/.test(t.d) && !isNaN(new Date(t.d + 'T00:00:00')) && [t.n, t.p, t.fx].every(v => typeof v === 'number' && isFinite(v) && v > 0);
  const order = a => a.map((t, i) => [t, i]).sort((x, y) => x[0].d < y[0].d ? -1 : x[0].d > y[0].d ? 1 : (x[0].side === y[0].side ? x[1] - y[1] : x[0].side === 'buy' ? -1 : 1)).map(x => x[0]);
  const split = (F, s, a, b) => Object.entries(F.rows[s].s).reduce((k, [d, r]) => d > a && d <= b ? k * r : k, 1);   // แตกพาร์หลังวัน a ถึงวัน b
  const close = (F, s, i) => F.rows[s].c[i] * split(F, s, F.days[i], F.asOf);   // ราคาในไฟล์ปรับการแตกพาร์ย้อนหลังแล้ว คืนเป็นราคาที่เห็นในวันนั้นจริง
  // กองที่เพิ่งเพิ่มเข้าแผนอาจยังไม่มีในไฟล์ราคาจนกว่าจะถึงรอบอัปเดต ใช้ราคาที่ซื้อล่าสุดไปก่อน
  const whole = (F, list) => NAMES.every(s => F.rows[s] && !F.rows[s].none) ? F : {...F, rows: Object.fromEntries(NAMES.map(s => { const R = F.rows[s]; if (R && !R.none) return [s, R]; const t = order(list).filter(x => x.s === s).pop(); return [s, {none: true, c: F.days.map(() => t ? t.p : 0), d: {}, s: {}}]; }))};
  // ขายเกินจำนวนที่ถือในวันนั้นหรือไม่ คืนรายการแรกที่ผิด
  function bad(list, F) {
    F = whole(F, list);
    const q = {}, last = {};
    for (const t of order(list)) {
      if (!ok(t)) return t;
      q[t.s] = (q[t.s] || 0) * split(F, t.s, last[t.s] || t.d, t.d); last[t.s] = t.d;
      q[t.s] += t.side === 'buy' ? t.n : -t.n;
      if (q[t.s] < -EPS) return t;
    }
    return null;
  }
  // เทียบกับการเอาเงินบาทจำนวนเดียวกันไปซื้อขาย VOO ที่ราคาปิดวันเดียวกัน ปันผลของทั้งสองฝั่งหักภาษีสหรัฐ 15% แล้วนับเป็นเงินสด
  function calc(list, F) {
    F = whole(F, list);
    const T = order(list), pos = {}, sales = [], end = F.asOf, lastDay = T.length ? T[T.length - 1].d : end;
    const days = F.days.filter(d => T.length && d >= T[0].d), late = T.some(t => t.d > end);
    if (late) days.push(lastDay);                                     // รายการที่ราคาปิดยังไม่มา ใช้ราคาที่ซื้อไปก่อน
    if (T.length && days[0] !== undefined && !F.days.includes(T[0].d) && T[0].d < days[0]) days.unshift(T[0].d);
    let k = 0, cash = 0, paid = 0, put = 0, vq = 0, vcash = 0, ia = 1, ib = 1, pa = 0, pb = 0, top = 1, topB = 1, dd = 0, ddB = 0, prev = '';
    const curve = [];
    const at = d => { let i = -1; for (let j = 0; j < F.days.length && F.days[j] <= d; j++) i = j; return Math.max(i, 0); };
    for (const d of days) {
      const i = at(d), fx = F.fx[i], known = d <= end;
      for (const s of NAMES) {                                        // แตกพาร์และปันผลมีผลกับหน่วยที่ถือมาก่อนวันนี้
        const P = pos[s];
        for (const [x, r] of Object.entries(F.rows[s].s)) if (x > prev && x <= d && prev) { if (P) P.n *= r; if (s === 'VOO') vq *= r; }
        for (const [x, w] of Object.entries(F.rows[s].d)) if (x > prev && x <= d && prev) { const v = w * split(F, s, x, end); if (P) { cash += P.n * v * TAX * fx; P.div += P.n * v * TAX * fx; } if (s === 'VOO') vcash += vq * v * TAX * fx; }
      }
      let flow = 0;
      for (; k < T.length && T[k].d <= d; k++) {
        const t = T[k], P = pos[t.s] = pos[t.s] || {n: 0, cost: 0, usd: 0, div: 0, p: t.p}, thb = t.n * t.p * t.fx;
        P.p = t.p; P.fx = t.fx; P.at = t.d;
        if (t.side === 'buy') { P.n += t.n; P.cost += thb; P.usd += t.n * t.p; flow += thb; put += thb; }
        else { const part = Math.min(1, t.n / P.n), c = P.cost * part, u = P.usd * part; sales.push({...t, thb, cost: c, gain: thb - c, usdGain: t.n * t.p - u}); P.cost -= c; P.usd -= u; P.n = Math.max(0, P.n - t.n); flow -= thb; }
      }
      const px = s => known && !(pos[s] && pos[s].at > F.days[i]) ? close(F, s, i) * fx : pos[s].at > end ? pos[s].p * pos[s].fx : close(F, s, i) * fx;
      const held = NAMES.reduce((a, s) => a + (pos[s] && pos[s].n > EPS ? pos[s].n * px(s) : 0), 0);
      vq += flow / (close(F, 'VOO', i) * fx);
      paid += flow;
      const a = held + cash, b = vq * close(F, 'VOO', i) * fx + vcash;
      // ดัชนีที่ตัดผลของเงินที่เติมออก เพื่อดูว่าพอร์ตเคยลงจากจุดสูงสุดเท่าไร
      if (pa > 0) ia *= (a - flow) / pa; else if (flow > 0) ia *= a / flow;
      if (pb > 0) ib *= (b - flow) / pb; else if (flow > 0) ib *= b / flow;
      pa = a; pb = b; top = Math.max(top, ia); topB = Math.max(topB, ib); dd = Math.min(dd, ia / top - 1); ddB = Math.min(ddB, ib / topB - 1);
      curve.push([d, a, b, paid]); prev = d;
    }
    const i = F.days.length - 1, now = curve[curve.length - 1] || [end, 0, 0, 0];
    const rows = NAMES.filter(s => pos[s] && pos[s].n > EPS).map(s => { const P = pos[s], v = P.n * (P.at > end ? P.p * P.fx : F.rows[s].c[i] * F.fx[i]); return {s, n: P.n, value: v, cost: P.cost, gain: v - P.cost, div: P.div}; });
    const held = rows.reduce((a, r) => a + r.value, 0);
    rows.forEach(r => { r.weight = held ? r.value / held : 0; });
    return {rows, held, cash, paid, put, gain: now[1] - paid, gainVoo: now[2] - paid, drop: ia / top - 1, dd, ddB, usd: held / F.fx[i], sales, curve, late: late || rows.some(r => F.rows[r.s].none), asOf: end};
  }
  const HEAD = 'date,symbol,side,units,price_usd,thb_per_usd';
  const toCSV = list => HEAD + '\n' + order(list).map(t => [t.d, t.s, t.side, t.n, t.p, t.fx].join(',')).join('\n') + '\n';
  function fromCSV(text) {
    const L = text.replace(/^\ufeff/, '').trim().split(/\r?\n/);
    if ((L.shift() || '').trim() !== HEAD) return null;
    const a = L.filter(x => x.trim()).map(x => { const [d, s, side, n, p, fx] = x.split(',').map(v => v.trim()); return {d, s, side, n: +n, p: +p, fx: +fx}; });
    return a.every(ok) ? a : null;
  }
  return {NAMES, whole, ok, bad, calc, toCSV, fromCSV, order, close};
})();

// H คือเครื่องมือจาก app.js
async function portPage(H) {
  const {app, $, esc, nf, pct, dp, thDate, getJSON, store, multiLine, FUND, VIEW, here} = H;
  app.innerHTML = '<div class="wrap"><p class="loading">กำลังโหลดข้อมูล</p></div>';
  const F = PORT.whole(await getJSON('data/fund_prices.json'), []);
  if (!here()) return;
  const what = s => VIEW.name[s] || FUND[s === 'VOO' ? 'SPY' : s] || '', read = () => { const a = store.get('trades', []); return Array.isArray(a) ? a.filter(PORT.ok) : []; };
  const LIMIT = 0.35, ESTATE = 60000, today = () => new Date(Date.now() - 12 * 3600e3).toISOString().slice(0, 10), baht = v => `<span class="${v > 0.5 ? 'up' : v < -0.5 ? 'down' : ''}">${v > 0.5 ? '+' : ''}${nf(v)}</span>`;
  let T = read(), msg = '';
  const write = a => { const e = PORT.bad(a, F); if (e) { msg = `ไม่ได้บันทึก เพราะวันที่ ${thDate(e.d)} ขาย ${e.s} มากกว่าที่ถืออยู่`; return false; } store.set('trades', a); T = read(); if (T.length !== a.length) { msg = 'บันทึกไม่สำเร็จ เบราว์เซอร์นี้อาจปิดการเก็บข้อมูลไว้'; return false; } return true; };
  const near = d => { let i = -1; F.days.forEach((x, j) => { if (x <= d) i = j; }); return i; };
  const draw = () => {
    const R = PORT.calc(T, F), n = T.length, diff = R.gain - R.gainVoo, years = [...new Set(R.sales.map(x => x.d.slice(0, 4)))];
    app.innerHTML = `<div class="wrap">
      <p class="crumb"><a href="#">SET100</a> › พอร์ตจริง</p>
      <h1>พอร์ตจริงของฉัน</h1>
      <p>จดสิ่งที่ซื้อจริงตามแผนต้นเดือน แล้วดูว่าได้กำไรมากหรือน้อยกว่าเอาเงินเท่ากันไปซื้อ S&amp;P 500 อย่างเดียว</p>
      ${n ? `<div class="figs"><div><b>${nf(R.held)}</b><span>มูลค่าตอนนี้ (บาท)</span></div><div><b>${baht(R.gain)}</b><span>กำไรรวมปันผล ${R.put ? dp(R.gain / R.put) : ''}</span></div><div><b>${baht(R.gainVoo)}</b><span>ถ้าซื้อ VOO อย่างเดียว ${R.put ? dp(R.gainVoo / R.put) : ''}</span></div><div><b>${pct(-R.drop)}</b><span>ต่ำกว่าจุดสูงสุดตอนนี้</span></div></div>
      <p>${Math.abs(diff) < 1 ? 'ตอนนี้เท่ากับซื้อ VOO อย่างเดียว' : `ตอนนี้${diff > 0 ? 'มากกว่า' : 'น้อยกว่า'}ซื้อ VOO อย่างเดียว ${nf(Math.abs(diff))} บาท`} พอร์ตเคยลงจากจุดสูงสุดหนักที่สุด ${pct(-R.dd)} ส่วน VOO ${pct(-R.ddB)} ${R.dd <= -LIMIT ? '<b class="down">เกิน 35% ที่ตั้งใจรับไว้แล้ว</b>' : 'ยังไม่เกิน 35% ที่ตั้งใจรับไว้'}</p>
      <p class="note">ราคาปิดวันที่ ${esc(thDate(F.asOf))} ค่าเงิน ${nf(F.fx[F.fx.length - 1], 2)} บาทต่อดอลลาร์${R.late ? ' รายการที่ยังไม่มีราคาปิดใช้ราคาที่ซื้อไปก่อน' : ''}</p>
      ${R.curve.length > 1 ? '<div class="sec"><h2>มูลค่าตั้งแต่เริ่มซื้อ</h2><p class="legend"><span><i style="background:var(--gold)"></i>พอร์ตจริง</span><span><i style="background:var(--slate)"></i>ถ้าซื้อ VOO อย่างเดียว</span><span><i style="background:var(--bar)"></i>เงินที่ใส่</span></p><svg class="chart" id="pc" role="img" aria-label="มูลค่าพอร์ตจริงเทียบกับการซื้อ VOO"></svg></div>' : ''}
      <div class="sec"><h2>ถืออะไรอยู่</h2><div class="scroll wraps slim"><table><thead><tr><th>รายการ</th><th>มูลค่า (บาท)</th><th>กำไร</th><th>สัดส่วน</th></tr></thead><tbody>${R.rows.map(r => `<tr><td class="name"><b>${esc(r.s)}</b><br><span class="small muted">${esc(what(r.s))}</span></td><td>${nf(r.value)}<br><span class="small muted">${nf(r.n, 4)} หน่วย</span></td><td>${baht(r.gain)}<br><span class="small">${dp(r.gain / r.cost)}</span></td><td>${pct(r.weight)}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">กำไรในตารางยังไม่รวมปันผล ซึ่งได้มาแล้วประมาณ ${nf(R.cash)} บาทหลังหักภาษีสหรัฐ 15%</p>
        ${R.rows.length ? '<p><button id="toplan" class="main">ใช้มูลค่านี้ในแผนซื้อ</button></p>' : ''}</div>` : '<p class="note">ยังไม่มีรายการ เริ่มจากกรอกการซื้อครั้งแรกด้านล่าง</p>'}
      <div class="sec"><h2>จดการซื้อขาย</h2>
        <p>ดูจำนวนหน่วยและราคาได้จากประวัติคำสั่งในแอปที่ซื้อ กรอกเฉพาะรายการที่ซื้อจริง ที่เหลือเว้นว่างไว้</p>
        <form id="pf"><div class="hold"><label>วันที่ของตลาดสหรัฐ<input type="date" id="pd" required min="${F.days[0]}" max="${today()}" value="${today()}"></label><label>บาทต่อดอลลาร์<input type="number" id="px" inputmode="decimal" step="any" min="1" required></label><label>ทำอะไร<select id="ps"><option value="buy">ซื้อ</option><option value="sell">ขาย</option></select></label></div>
        <div class="scroll"><table class="pform"><thead><tr><th>รายการ</th><th>จำนวนหน่วย</th><th>ราคา (ดอลลาร์)</th></tr></thead><tbody>${PORT.NAMES.map(s => `<tr><td class="name"><b>${esc(s)}</b></td><td><input type="number" inputmode="decimal" step="any" min="0" data-n="${s}" aria-label="จำนวนหน่วย ${s}"></td><td><input type="number" inputmode="decimal" step="any" min="0" data-p="${s}" aria-label="ราคา ${s}"></td></tr>`).join('')}</tbody></table></div>
        <p class="note">ถ้าซื้อหลังเที่ยงคืนเวลาไทย ให้ใส่วันก่อนหน้า เพราะเป็นวันของตลาดสหรัฐ ราคาและค่าเงินที่เติมให้เป็นราคาปิด แก้ให้ตรงกับที่ซื้อจริงได้</p>
        <p><button class="main" type="submit">บันทึก</button></p></form><p id="pm" role="status">${esc(msg)}</p></div>
      ${n ? `<div class="sec"><h2>รายการที่จดไว้</h2><div class="scroll wraps slim"><table><thead><tr><th>รายการ</th><th>หน่วย</th><th>เป็นเงิน (บาท)</th><th></th></tr></thead><tbody>${PORT.order(T).reverse().map(t => `<tr><td>${t.side === 'buy' ? 'ซื้อ' : '<span class="down">ขาย</span>'} <b>${esc(t.s)}</b><br><span class="small muted">${esc(thDate(t.d))}</span></td><td>${nf(t.n, 4)}<br><span class="small muted">${nf(t.p, 2)} ดอลลาร์</span></td><td>${nf(t.n * t.p * t.fx)}</td><td><button type="button" data-del="${T.indexOf(t)}" aria-label="ลบรายการ ${esc(t.s)} วันที่ ${esc(thDate(t.d))}">ลบ</button></td></tr>`).join('')}</tbody></table></div></div>` : ''}
      <div class="sec"><h2>สำรองข้อมูล</h2><p>รายการทั้งหมดอยู่ในเบราว์เซอร์นี้เครื่องเดียว ไม่ส่งไปที่อื่น ถ้าล้างข้อมูลเบราว์เซอร์จะหายไปด้วย จึงควรเก็บไฟล์สำรองหลังจดทุกเดือน และใช้ไฟล์เดียวกันย้ายไปเครื่องอื่นได้</p>
        <p class="btns">${n ? '<button type="button" id="out">ดาวน์โหลดไฟล์สำรอง</button> ' : ''}<button type="button" id="inb">นำไฟล์สำรองเข้า</button><input type="file" id="inf" accept=".csv,text/csv" hidden></p></div>
      <div class="sec"><h2>เรื่องภาษีที่ควรรู้</h2><div class="cols">
        <div><h3>ขายแล้วได้กำไร</h3><p>${years.length ? years.map(y => { const a = R.sales.filter(x => x.d.slice(0, 4) === y).reduce((z, x) => z + x.gain, 0); return `ปี ${+y + 543} ขายแล้ว${a >= 0 ? 'กำไร' : 'ขาดทุน'}ประมาณ ${nf(Math.abs(a))} บาท`; }).join(' ') + ' คิดต้นทุนแบบถัวเฉลี่ย' : 'ยังไม่มีการขาย จึงยังไม่มีกำไรที่ต้องคิดภาษี'} กำไรจะต้องเสียภาษีเมื่อนำเงินส่วนนั้นเข้าไทย ตัวเลขนี้ใช้เตรียมตัว ไม่ใช่ยอดสำหรับยื่นภาษี</p></div>
        <div><h3>ภาษีมรดกของสหรัฐ</h3><p>${n ? `ตอนนี้ถืออยู่ประมาณ ${nf(R.usd)} ดอลลาร์ ${R.usd >= ESTATE ? '<b class="down">เกิน 60,000 ดอลลาร์แล้ว ควรปรึกษาผู้เชี่ยวชาญภาษี</b>' : `คิดเป็น ${pct(R.usd / ESTATE, 0)} ของ 60,000 ดอลลาร์`} ` : ''}ถ้าเสียชีวิตขณะถือทรัพย์สินในสหรัฐเกิน 60,000 ดอลลาร์ ผู้จัดการมรดกต้อง<a href="https://www.irs.gov/individuals/international-taxpayers/some-nonresidents-with-u-s-assets-must-file-estate-tax-returns" target="_blank" rel="noopener">ยื่นแบบภาษีมรดกของสหรัฐ</a></p></div></div></div>
      <p class="note">การเทียบกับ VOO ใช้เงินบาทเท่ากันในวันเดียวกัน ซื้อที่ราคาปิดของวันนั้น ปันผลทั้งสองฝั่งหักภาษีสหรัฐ 15% แล้วนับเป็นเงินสด ไม่ได้นำไปซื้อเพิ่ม ถ้านำปันผลไปซื้อเพิ่มจริง ระบบจะนับเป็นเงินใหม่</p></div>`;
    msg = '';
    if (n && R.curve.length > 1) multiLine($('#pc'), R.curve.map(x => x[0]), [{name: 'เงินที่ใส่', values: R.curve.map(x => x[3]), color: 'var(--bar)'}, {name: 'ถ้าซื้อ VOO', values: R.curve.map(x => x[2]), color: 'var(--slate)'}, {name: 'พอร์ตจริง', values: R.curve.map(x => x[1]), color: 'var(--gold)', w: 3}], 'บาท');
    const fill = () => { const i = near($('#pd').value); if (i < 0) return; if (!$('#px').dataset.own) $('#px').value = F.fx[i].toFixed(2); app.querySelectorAll('[data-p]').forEach(x => { if (!x.dataset.own) x.value = F.rows[x.dataset.p].none ? '' : PORT.close(F, x.dataset.p, i).toFixed(2); }); };
    app.querySelectorAll('[data-p],#px').forEach(x => x.addEventListener('input', () => { x.dataset.own = 1; }));
    $('#pd').addEventListener('change', fill); fill();
    $('#pf').addEventListener('submit', e => {
      e.preventDefault();
      const d = $('#pd').value, fx = +$('#px').value, side = $('#ps').value;
      const a = PORT.NAMES.map(s => ({d, s, side, n: +app.querySelector(`[data-n="${s}"]`).value, p: +app.querySelector(`[data-p="${s}"]`).value, fx})).filter(t => t.n > 0);
      if (!a.length) { $('#pm').textContent = 'ยังไม่ได้กรอกจำนวนหน่วย'; return; }
      if (!a.every(PORT.ok)) { $('#pm').textContent = 'กรอกราคาและค่าเงินให้ครบทุกรายการที่ใส่จำนวนหน่วย'; return; }
      if (write([...T, ...a])) { msg = `บันทึกแล้ว ${a.length} รายการ รวม ${nf(a.reduce((z, t) => z + t.n * t.p * t.fx, 0))} บาท`; draw(); $('#pm').scrollIntoView({block: 'center'}); } else { $('#pm').textContent = msg; msg = ''; }
    });
    app.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'กดอีกครั้งเพื่อลบ'; return; }
      const a = T.filter((_, i) => i !== +b.dataset.del);
      if (write(a)) { msg = 'ลบแล้ว'; draw(); } else { $('#pm').textContent = msg; b.textContent = 'ลบไม่ได้'; $('#pm').scrollIntoView({block: 'center'}); msg = ''; }
    }));
    $('#out')?.addEventListener('click', () => { const u = URL.createObjectURL(new Blob(['\ufeff' + PORT.toCSV(T)], {type: 'text/csv'})), l = Object.assign(document.createElement('a'), {href: u, download: `port-${today()}.csv`}); l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); });
    $('#inb').addEventListener('click', () => $('#inf').click());
    $('#inf').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      const a = PORT.fromCSV(await f.text()), same = t => [t.d, t.s, t.side, t.n, t.p, t.fx].join(), had = T.map(same);
      if (!a) { $('#pm').textContent = 'อ่านไฟล์นี้ไม่ได้ ใช้ได้เฉพาะไฟล์สำรองที่ดาวน์โหลดจากหน้านี้'; $('#pm').scrollIntoView({block: 'center'}); return; }
      const add = a.filter(t => { const i = had.indexOf(same(t)); if (i < 0) return true; had.splice(i, 1); return false; });   // รายการที่มีอยู่แล้วไม่เพิ่มซ้ำ
      if (write([...T, ...add])) { msg = `นำเข้า ${add.length} รายการ${a.length > add.length ? ` ข้ามที่ซ้ำ ${a.length - add.length}` : ''}`; draw(); } else { $('#pm').textContent = msg; msg = ''; }
      $('#pm').scrollIntoView({block: 'center'});
    });
    $('#toplan')?.addEventListener('click', () => { store.set('mixHeld', Object.fromEntries(R.rows.map(r => [r.s === 'VOO' ? 'SPY' : r.s, Math.round(r.value)]))); location.hash = '#plan'; });
  };
  draw();
  document.title = 'พอร์ตจริง · SET100';
}
if (typeof module !== 'undefined') module.exports = PORT;
