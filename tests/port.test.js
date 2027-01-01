// รันด้วย node tests/port.test.js ตรวจการคิดกำไร ปันผล แตกพาร์ และการขายของหน้าพอร์ตจริง
const P=require('../public/assets/port.js'),A=require('assert');
const mk=(c,o={})=>{const days=['2027-01-04','2027-01-05','2027-01-06','2027-01-07'];const rows={};for(const s of P.NAMES)rows[s]={c:[10,10,10,10],d:{},s:{}};Object.assign(rows.VOO,{c:[100,110,99,121]});Object.assign(rows.QQQ,{c:c||[50,60,30,60]});for(const k in o)Object.assign(rows[k],o[k]);return{asOf:'2027-01-07',days,fx:[30,30,30,30],rows}};
const b=(d,s,n,p,fx=30,side='buy')=>({d,s,side,n,p,fx}),near=(x,y,m)=>A(Math.abs(x-y)<1e-6*Math.max(1,Math.abs(y)),`${m}: ${x} != ${y}`);
let F=mk(),R=P.calc([b('2027-01-04','QQQ',10,50)],F);
near(R.held,18000,'held');near(R.gain,3000,'gain');near(R.gainVoo,15000*.21,'voo');near(R.dd,-.5,'dd');near(R.ddB,99/110-1,'ddB');near(R.drop,0,'drop');
// เงินใหม่ต้องไม่กลบการลง
R=P.calc([b('2027-01-04','QQQ',10,50),b('2027-01-06','QQQ',1000,30)],F);near(R.dd,-.5,'dd with deposit');near(R.paid,15000+900000,'paid');
// ถือ VOO อย่างเดียวที่ราคาปิด ต้องเท่ากับคู่เทียบ
R=P.calc([b('2027-01-04','VOO',3,100),b('2027-01-06','VOO',2,99)],mk(null,{VOO:{c:[100,110,99,121],d:{'2027-01-05':1,'2027-01-04':5},s:{}}}));near(R.gain,R.gainVoo,'same');near(R.cash,3*1*.85*30,'div only held before');
// แตกพาร์ 2 ต่อ 1 วันที่ 6 ราคาในไฟล์ปรับย้อนหลังแล้ว ซื้อวันที่ 4 ที่ราคาก่อนแตก
F=mk([25,30,30,60],{QQQ:{c:[25,30,30,60],d:{},s:{'2027-01-06':2}}});R=P.calc([b('2027-01-04','QQQ',10,50)],F);near(R.rows[0].n,20,'split n');near(R.held,20*60*30,'split v');near(R.curve[0][1],15000,'split day1');near(R.dd,0,'split dd');
// ขาย
F=mk();R=P.calc([b('2027-01-04','QQQ',10,50),b('2027-01-05','QQQ',5,60,30,'sell')],F);near(R.sales[0].gain,1500,'realised');near(R.paid,6000,'net');near(R.held,9000,'rest');near(R.gain,3000,'gain after sell');
A(P.bad([b('2027-01-04','QQQ',1,50),b('2027-01-05','QQQ',2,50,30,'sell')],F));A(!P.bad([b('2027-01-04','QQQ',1,50),b('2027-01-04','QQQ',1,50,30,'sell')],F));
// ขายหมดแล้วซื้อใหม่
R=P.calc([b('2027-01-04','QQQ',10,50),b('2027-01-05','QQQ',10,60,30,'sell'),b('2027-01-06','QQQ',10,30)],F);near(R.gain,3000+9000,'sell all rebuy');A(isFinite(R.dd)&&isFinite(R.drop)&&isFinite(R.ddB));console.log('rebuy',R.dd,R.ddB,R.drop);
// ซื้อวันนี้ ราคาปิดยังไม่มา
R=P.calc([b('2027-01-08','QQQ',10,70)],F);near(R.gain,0,'pending');near(R.gainVoo,0,'pending voo');A(R.late);
R=P.calc([b('2027-01-04','QQQ',10,50),b('2027-01-08','QQQ',10,70)],F);console.log('pending 2nd',R.gain,R.held,R.gainVoo);
// วันหยุด: จดวันเสาร์
R=P.calc([b('2027-01-05','QQQ',1,60)],{...F,days:['2027-01-04','2027-01-06','2027-01-07','2027-01-08'],asOf:'2027-01-08'});A(isFinite(R.gain));
const L=[b('2027-01-04','QQQ',1.2345678,50.5,33.9)];A.deepEqual(P.fromCSV('\ufeff'+P.toCSV(L)),L);A.equal(P.fromCSV('x,y\n1'),null);A.equal(P.fromCSV(P.toCSV(L)+'2027-01-04,HACK,buy,1,1,1'),null);
// กองใหม่ที่ยังไม่มีในไฟล์ราคา ใช้ราคาที่ซื้อ กำไรเป็นศูนย์
{const G=mk();delete G.rows.SCHD;R=P.calc([b('2027-01-04','SCHD',10,30),b('2027-01-05','QQQ',1,60)],G);near(R.held,10*30*30+60*30,'no price held');near(R.gain,0,'no price gain');A(R.late&&isFinite(R.gainVoo));A(!P.bad([b('2027-01-04','SCHD',1,30)],G));A(P.bad([b('2027-01-04','SCHD',1,30,30,'sell')],G));near(P.calc([],G).held,0,'no price empty')}
R=P.calc([],F);near(R.held,0,'empty');console.log('ok');
