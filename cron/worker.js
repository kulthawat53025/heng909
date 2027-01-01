// ตัวปลุกงานอัปเดตเว็บ SET100 ทำงานบน Cloudflare Workers
// Cloudflare เรียกทุก 10 นาที โค้ดดูว่างานไหนถึงเวลาแล้วแต่ยังไม่เริ่ม แล้วสั่ง GitHub ให้เริ่ม
// ถ้า GitHub เริ่มเองแล้วจะไม่สั่งซ้ำ เว้นแต่รอบนั้นล้มเหลวและงานนั้นยอมให้ลองใหม่ (tries) ถ้าสั่งไม่สำเร็จจะลองใหม่ในรอบถัดไป
// กุญแจ GitHub เก็บเป็น Secret ชื่อ GITHUB_TOKEN ห้ามเขียนลงในไฟล์นี้
const REPO = 'kulthawat53025/heng909';

// เวลาไทย days: 0 คือวันอาทิตย์ 6 คือวันเสาร์ late คือสายได้ไม่เกินกี่นาที เลยจากนั้นรอรอบหน้า
// tries: เริ่มได้กี่ครั้งต่อหนึ่งเวลา งานข่าวให้ครั้งเดียวเพราะอาจส่งอีเมลไปแล้วก่อนล้ม และรอบหน้ามาในหนึ่งชั่วโมง
const WEEK = [1, 2, 3, 4, 5], ALL = [0, 1, 2, 3, 4, 5, 6];
const hours = (a, b, m) => Array.from({length: b - a + 1}, (_, i) => (a + i) * 60 + m);
const JOBS = [
  {file: 'watch-news.yml', days: ALL, at: hours(7, 22, 17), late: 50},
  {file: 'intraday.yml', days: WEEK, at: [...hours(10, 16, 25), 17 * 60 + 5], late: 50},
  {file: 'refresh-data.yml', days: WEEK, at: [18 * 60 + 41], late: 300, tries: 3},
];

// เวลาที่ควรเริ่มล่าสุดของงานนี้ คืน null ถ้ายังไม่ถึงหรือเลยมานานแล้ว
function due(job, now) {
  const th = new Date(now + 7 * 3600e3), min = th.getUTCHours() * 60 + th.getUTCMinutes();
  if (!job.days.includes(th.getUTCDay())) return null;
  const at = job.at.filter(m => m <= min).pop();
  if (at === undefined || min - at > job.late) return null;
  return Date.UTC(th.getUTCFullYear(), th.getUTCMonth(), th.getUTCDate(), 0, at) - 7 * 3600e3;
}

async function github(env, path, body) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {'Authorization': `Bearer ${env.GITHUB_TOKEN}`, 'Accept': 'application/vnd.github+json', 'User-Agent': 'set100-cron', 'X-GitHub-Api-Version': '2026-03-10'},
    body: body && JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`GitHub ตอบ ${r.status} ที่ ${path}`);
  return body ? null : r.json();
}

async function tick(env, now) {
  const failed = [];
  for (const job of JOBS) {
    const at = due(job, now);
    if (at === null) continue;
    try {
      // เผื่อ 5 นาที ถ้ามีรอบที่เพิ่งเริ่มก่อนเวลานิดเดียวให้นับว่าทำแล้ว
      const runs = (await github(env, `${job.file}/runs?per_page=10&exclude_pull_requests=true`)).workflow_runs.filter(r => Date.parse(r.created_at) >= at - 5 * 60e3);
      if (runs.length >= (job.tries || 1) || runs.some(r => r.status !== 'completed' || r.conclusion === 'success')) continue;
      await github(env, `${job.file}/dispatches`, {ref: 'main'});
      console.log(`สั่งเริ่ม ${job.file}`);
    } catch (e) { console.error(e.message); failed.push(job.file); }
  }
  // ให้ขึ้นว่าล้มเหลวในหน้า View events ของ Cloudflare
  if (failed.length) throw new Error(`สั่งไม่สำเร็จ ${failed.join(' ')}`);
}

export default {
  scheduled: (event, env) => tick(env, event.scheduledTime),
  // หน้าเว็บของตัวปลุกไม่ทำอะไร จึงไม่มีใครกดสั่งงานจากข้างนอกได้
  fetch: () => new Response('ok'),
};
