/* ============================================================
 * scripts/snap-pages.mjs —— 六大页面快照（M6 收编 2026-11-16）
 * 用法：后端 3000 + 前端 5173 已启动 → node scripts/snap-pages.mjs
 * 产出：scripts/snapshots/*.png（对照 reference/原型设计图/ 用）
 * 原则：只读浏览，不改任何数据
 * ============================================================ */
import { spawn } from 'child_process';
import { rmSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const BASE = 'http://localhost:3000/api';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CDP = 9356;
const PROFILE = join(tmpdir(), 'edge-snap');
const OUT = decodeURIComponent(new URL('./snapshots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const login = async (u, p) => {
  const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
  return (await r.json()).data.token;
};

const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-sandbox',
  '--window-size=1280,900',
  '--disable-sync', '--disable-features=msEdgeSyncConfirmationDialog', 'about:blank'], { stdio: 'ignore' });
edge.unref();
await new Promise((res, rej) => { const t0 = Date.now(); (async function poll() { try { await fetch(`http://127.0.0.1:${CDP}/json/version`); res(); } catch { if (Date.now() - t0 > 15000) rej(new Error('Edge 超时')); else setTimeout(poll, 300); } })(); });
const target = await (await fetch(`http://127.0.0.1:${CDP}/json/new?url=about:blank`, { method: 'PUT' })).json();
const sock = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
let seq = 0; const pending = new Map();
sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m.result); } };
const send = (method, params = {}) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); sock.send(JSON.stringify({ id, method, params })); });
await send('Page.enable');
const pageNav = (url) => new Promise((resolve) => {
  const h = (e) => { const m = JSON.parse(e.data); if (m.method === 'Page.loadEventFired') { sock.removeEventListener('message', h); resolve(); } };
  sock.addEventListener('message', h);
  send('Page.navigate', { url });
  setTimeout(resolve, 20000);
});
const evalJS = async (expr) => {
  const res = await Promise.race([
    send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }),
    new Promise((r) => setTimeout(() => r({ evalTimeout: true }), 25000))
  ]);
  return res.evalTimeout ? undefined : (res.exceptionDetails ? undefined : res.result?.value);
};
const openAs = async (token, path) => {
  /* /login 页在旧 profile 持有他人 token 时可能被守卫重定向，与 evalJS 的 localStorage
     写入存在竞态（m4 偶发带错身份 403 的根因）。写后读回校验 + 重试，确保 token 落地 */
  await pageNav('http://localhost:5173/login');
  for (let i = 0; i < 3; i++) {
    await evalJS(`localStorage.clear()`);
    await evalJS(`localStorage.setItem('gpa_token', ${JSON.stringify(token)})`);
    const cur = await evalJS(`localStorage.getItem('gpa_token')`);
    if (cur === token) break;
    await sleep(500);
  }
  await pageNav('http://localhost:5173' + path);
  await sleep(2500);
};
const snap = async (name) => {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(join(OUT, name), Buffer.from(s.data, 'base64'));
  console.log('snap:', name);
};
import fs from 'fs';

const tT = await login('zhangming', '123456');
const tS = await login('20250051', '123456');

await openAs(tT, '/courses');
await snap('m1-我的课程.png');
await pageNav('http://localhost:5173/courses/new');
await sleep(1500);
await snap('m1-新建课程.png');
await openAs(tT, '/courses/crs_01');
await snap('m3-课程详情.png');
await openAs(tT, '/scores');
await snap('m4-成绩录入.png');
await openAs(tT, '/stats');
await snap('m6-课程统计.png');
await openAs(tT, '/classes');
await snap('m2-班级与学生.png');
await openAs(tS, '/my-scores');
await snap('m5-我的成绩.png');
/* 403：学生访问教师页 */
await openAs(tS, '/classes');
await snap('m6-403.png');

try { sock.close(); } catch {}
edge.kill();
await sleep(1000);
try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
console.log('done ->', OUT);
