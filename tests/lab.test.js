// รันด้วย node tests/lab.test.js ตรวจการคิดผลย้อนหลัง ปันผล และการกระจายความเสี่ยงของหน้าลองจัดพอร์ต
const L = require('../public/assets/lab.js'), A = require('assert');
const near = (x, y, m) => A(Math.abs(x - y) < 1e-6 * Math.max(1, Math.abs(y)), `${m}: ${x} != ${y}`);
const W = ['2026-01-05', '2026-01-12', '2026-02-02', '2026-02-09', '2026-03-02'];
const fin = (c, div = [], vol = []) => ({priceWeekly: W.map((d, i) => [d, c[i], c[i], c[i], c[i], vol[i] ?? 1]).filter(b => b[1]), dividends: div.map(([date, amount]) => ({date, amount}))});
const T = {weeks: W.map((d, i) => [d, [10, 11, 10, 12, 15][i]]), div: []};
// ซื้อ 100 บาทสามครั้งที่ 10, 20, 25 จบที่ 25
let R = L.run([{s: 'A', b: 100}], {A: L.stock(fin([10, 5, 20, 10, 25]))}, T, W[0]);
near(R.put, 300, 'put'); near(R.value, (10 + 5 + 4) * 25, 'value'); near(R.tdex, (10 + 10) * 15 + 100, 'tdex'); near(R.dd, -0.5, 'dd'); A.equal(R.ddFrom, W[0]); near(R.ddB, -1 / 11, 'ddB');
// ปันผลหลังซื้อหักภาษี 10% แล้วซื้อเพิ่ม ปันผลสัปดาห์ที่เพิ่งซื้อไม่ได้ และก้อนซ้ำนับครั้งเดียว
R = L.run([{s: 'A', b: 100}], {A: L.stock(fin([10, 10, 10, 10, 10], [['2026-01-07', 1], ['2026-01-14', 1], ['2026-01-16', 1]]))}, T, W[0]);
near(R.rows[0].div, 9, 'div'); near(R.value, 309, 'reinvest');
// หุ้นที่เข้าตลาดทีหลังหรือหยุดซื้อขาย เดือนนั้นไม่ใส่เงินทั้งสองฝั่ง
R = L.run([{s: 'A', b: 100}], {A: L.stock(fin([0, 0, 20, 20, 20], [], [1, 1, 1, 1, 0]))}, T, W[0]); near(R.put, 100, 'late'); near(R.tdex, 150, 'late tdex'); A.equal(R.rows[0].skip, 2);
// ตัดราคาก่อนควบรวม
A.equal(L.stock(fin([1, 1, 20, 20, 20]), W[2]).first, W[2]);
near(L.yearly(Array(53).fill(0).map((_, i) => i ? 0 : 100), 110), 1.1 ** (52.18 / 52) - 1, 'irr');
// ปันผลของเงินก้อน
let I = L.income([{s: 'A', b: 1}, {s: 'B', b: 3}], {A: {last: 10, div: [['2025-01-02', 9], ['2026-02-02', 1]]}, B: {last: 50, div: [['2026-02-03', 2]]}}, 4000, '2026-12-31');
near(I.month[1], 100 * .9 + 60 * 2 * .9, 'month'); near(I.year, I.month[1], 'year');
// หุ้นสองตัวที่ขยับเหมือนกันทุกสัปดาห์เท่ากับมีตัวเดียว
const N = Array.from({length: 157}, (_, i) => L.plus('2023-01-02', 7 * i)), walk = f => { let p = 100; return {priceWeekly: N.map((d, i) => { p *= 1 + f(i); return [d, p, p, p, p, 1]; }), dividends: []}; }, TT = {weeks: N.map(d => [d, 1]), div: []};
const sg = i => i % 2 ? .02 : -.02, sh = i => i % 4 < 2 ? .02 : -.02;
near(L.spread([{s: 'A', b: 1}, {s: 'B', b: 1}], {A: L.stock(walk(sg)), B: L.stock(walk(sg))}, TT).eff, 1, 'same');
A(Math.abs(L.spread([{s: 'A', b: 1}, {s: 'B', b: 1}], {A: L.stock(walk(sg)), B: L.stock(walk(sh))}, TT).eff - 2) < .05);
// เลือกทิศที่เจ็บกว่า ไม่นับคู่ที่ไม่แน่ใจ
let S = L.shocks([{s: 'A', b: 3}, {s: 'B', b: 1}], {A: [{factor: 'oil', direction: 'negative', certain: true}, {factor: 'x', direction: 'negative', certain: false}], B: [{factor: 'oil', direction: 'positive', certain: true}]});
A.equal(S.length, 1); A(S[0].up); near(S[0].w, .75, 'hurt'); A.deepEqual(S[0].help, ['B']);
A.deepEqual(L.parse('ptt.500,PTT.9,BAD.1,AOT', s => s !== 'BAD'), [{s: 'PTT', b: 500}, {s: 'AOT', b: 1000}]);
console.log('ok');
