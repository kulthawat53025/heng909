// หุ้นที่ติดตามของแต่ละ Universal ID
// ID นี้เป็นอันเดียวกับของ Neurosob ข้อมูลจึงเก็บในฐานข้อมูลเดียวกัน ผ่าน API ของ Neurosob ที่มีอยู่แล้ว ในเอกสารชื่อ set100
// POST /api/fav  header x-key = Universal ID (เลขฐานสิบหก 32 ตัว)  body {f: {PTT: [1, เวลา]}, make: true}
// 1 คือติดตาม 0 คือเลิกติดตาม แต่ละหุ้นใช้ค่าที่กดล่าสุด ตอบกลับเป็นรายการที่รวมแล้ว
const BASE = 'https://neurosob.pages.dev', DOC = 'set100', MAX = 600;
const J = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}});

export function clean(f, now) {
  const o = {};
  if (f && typeof f === 'object' && !Array.isArray(f)) for (const [s, v] of Object.entries(f)) {
    if (/^[A-Z0-9][A-Z0-9.&-]{0,11}$/.test(s) && Array.isArray(v) && Number.isFinite(v[1]) && v[1] > 0) o[s] = [v[0] ? 1 : 0, Math.min(Math.floor(v[1]), now)];
  }
  return o;
}
export function merge(a, b) {
  const o = {...a};
  for (const [s, v] of Object.entries(b)) if (!o[s] || v[1] > o[s][1]) o[s] = v;
  return o;
}
const same = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(s => b[s] && a[s][0] === b[s][0] && a[s][1] === b[s][1]); };

export async function onRequestPost({request, env}) {
  const key = request.headers.get('x-key') || '';
  if (!/^[0-9a-f]{32}$/.test(key)) return J({error: 'bad_id'}, 400);
  let body;
  try { const t = await request.text(); if (t.length > 40000) return J({error: 'too_big'}, 413); body = JSON.parse(t) || {}; } catch (e) { return J({error: 'bad_body'}, 400); }
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const uid = [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
  const doc = async (id, data) => {
    const r = await fetch(`${env.NEUROSOB_URL || BASE}/api/doc?c=data/users/${uid}&id=${id}`, {method: data ? 'PUT' : 'GET', headers: {'x-key': key, ...(data ? {'content-type': 'application/json'} : {})}, body: data ? JSON.stringify(data) : undefined});
    if (!r.ok) throw new Error('store ' + r.status);
    return (await r.json()).data;
  };
  try {
    const [saved, prof] = await Promise.all([doc(DOC), doc('profile')]);
    if (!saved && !prof && !body.make) return J({error: 'unknown'}, 404);
    const now = Date.now(), old = clean(saved && saved.f, now), f = merge(old, clean(body.f, now));
    if (Object.keys(f).length > MAX) return J({error: 'too_many'}, 413);
    if (!saved || !same(old, f)) await doc(DOC, {f, t: now});
    return J({f, name: prof && typeof prof.name === 'string' ? prof.name.slice(0, 40) : ''});
  } catch (e) { return J({error: 'store'}, 502); }
}
