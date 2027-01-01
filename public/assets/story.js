// บทวิเคราะห์รายหุ้นบนหน้าหุ้น ข้อมูลมาจาก data/story/<หุ้น>.json ซึ่ง scripts/story.py สร้างทุกวัน
const storyHTML = (s, r, {esc, nf, pct, x2, isNum, thDate, sgn}) => {
  const t = s.text, pair = (h, L) => `<div><h3>${h}</h3>${L.map(([a, b]) => `<h4>${esc(a)}</h4><p>${esc(b)}</p>`).join('')}</div>`;
  const bars = B => { const top = Math.max(...B.map(b => Math.abs(b[1]))) || 1; return `<div class="stbars" role="img" aria-label="กำไรสุทธิ ${B.map(([y, v]) => `${esc(y)} ${nf(v / 1e6)}`).join(' ')} ล้าน">${B.map(([y, v], i) => `<div><b>${nf(v / 1e6)}</b><i class="${v < 0 ? 'neg' : i === B.length - 1 ? 'now' : ''}" style="height:${Math.max(2, Math.abs(v) / top * 72)}px"></i><span>${esc(y)}</span></div>`).join('')}</div>`; };
  const rank = x => `<div class="strank"><dt>${esc(x.t)}</dt><dd><div class="rail"><span class="pin" style="left:${x.n > 1 ? (1 - (x.r - 1) / (x.n - 1)) * 100 : 50}%"></span></div><b>อันดับ ${x.r}</b> <span class="muted">จาก ${x.n}</span><span class="small muted">${esc(x.d)}</span></dd></div>`;
  const P = s.peers;
  return `<div class="sec story" id="s-an">
    ${t ? `<h2>${esc(t.h)}</h2><p class="lead">${esc(t.lead)}</p>
    <div class="cols">${pair('สิ่งที่ทำให้น่าสนใจ', t.good)}${pair('สิ่งที่ต้องระวัง', t.risk)}</div>
    <div class="cols stif"><div><h3>ถ้าไปได้ดี</h3><p>${esc(t.up)}</p></div><div><h3>ถ้าไม่เป็นใจ</h3><p>${esc(t.down)}</p></div></div>
    <h3>ต่อจากนี้ให้ดูอะไร</h3><dl class="stwatch">${t.watch.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
    <p class="note">ส่วนนี้เขียนเมื่อ ${esc(thDate(t.day))} จากเอกสารบริษัทและข่าวถึงวันนั้น เป็นการอ่านข้อมูล ไม่ใช่คำแนะนำให้ซื้อหรือขาย ตัวเลขในส่วนถัดไปคิดใหม่เองทุกวันทำการ</p>` : '<h2>บทวิเคราะห์</h2>'}
  </div>
  <div class="sec story" id="s-num"><h2>ตัวเลขบอกอะไร</h2>
    ${s.facts.map(f => `<div class="stfact"><div><b class="stk">${esc(f.k)}</b><span class="small muted">${esc(f.u)}</span></div><div><h3>${esc(f.h)}</h3>${f.p.map(x => `<p>${esc(x)}</p>`).join('')}${f.bars && f.bars.length > 1 ? bars(f.bars) : ''}</div></div>`).join('')}
    <p class="note">คิดจากงบใน Yahoo Finance และราคาปิด ${esc(thDate(s.asOf))} กำไรสี่ไตรมาสล่าสุดคือผลรวมของสี่ไตรมาสที่ประกาศแล้ว</p>
  </div>
  <div class="sec story" id="s-six"><h2>เทียบกับหุ้นตัวอื่นใน SET100</h2>
    <dl class="stsix">${s.six.map(rank).join('')}</dl>
    <p class="note">หมุดยิ่งอยู่ขวายิ่งดีกว่าตัวอื่นในด้านนั้น อันดับดีหลายด้านไม่ได้แปลว่าราคาจะขึ้น</p>
    ${P ? `<h3>เทียบกับกลุ่ม${esc(P.name)}</h3><div class="scroll"><table><thead><tr><th>หุ้น</th><th>P/E (เท่า)</th><th>P/BV (เท่า)</th><th>กำไรต่อทุน</th><th>ปันผล 12 เดือน</th><th>กำไรเทียบปีบัญชีก่อน</th><th>ราคาใน 1 ปี</th></tr></thead><tbody>${P.rows.map(x => `<tr${x.s === s.symbol ? ' class="me" aria-current="true"' : ''}><td><a href="#${esc(x.s)}">${esc(x.s)}</a></td><td>${isNum(x.pe) ? nf(x.pe, 1) : x.loss ? 'ไม่มีกำไร' : '–'}</td><td>${x2(x.pb)}</td><td>${pct(x.roe)}</td><td>${pct(x.dy)}</td><td class="${sgn(x.g)}">${pct(x.g)}</td><td class="${sgn(x.y)}">${pct(x.y)}</td></tr>`).join('')}</tbody></table></div><p class="note">กำไรใช้สี่ไตรมาสล่าสุดเทียบกับปีบัญชีล่าสุด ช่องที่เป็นขีดคือเทียบไม่ได้ เช่น ปีก่อนขาดทุนหรือมีงบไม่ครบ</p>` : ''}
    ${r && r.recent_th ? `<h3 id="s-rec">ความเคลื่อนไหวปี 2569</h3><p>${esc(r.recent_th)}</p>` : ''}
    ${r && r.analysis_th ? `<details id="s-doc"><summary>สรุปจากเอกสารบริษัท</summary><p>${esc(r.analysis_th)}</p></details>` : ''}
  </div>`;
};
