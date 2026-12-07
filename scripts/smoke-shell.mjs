/* ============================================================
 * scripts/smoke-shell.mjs —— 地基浏览器点验（11 条，M6 收编 2026-11-16）
 * 用法：后端 3000 + 前端 5173 已启动 → node scripts/smoke-shell.mjs
 * 覆盖：登录页视觉/行为、外壳三块（品牌区/侧边栏/顶栏/底部头像）、
 *       退出确认卡、token 持久、守卫 redirect、学生壳
 * 依赖：无头 Edge + CDP（Node 22 内置 WebSocket，无新依赖）
 * ============================================================ */
import { spawn } from 'child_process';
import { rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CDP = 9355;
const PROFILE = join(tmpdir(), 'edge-shell-smoke');
/* 上次崩溃会跳过收尾清理，残留 profile 的旧 token 会让 /login 被守卫重定向，
   点验全貌失真——启动前先清（2026-11-30 修） */
try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
let pass = 0, fail = 0;
const check = (n, c, d = '') => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n} :: ${d}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-sandbox',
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
  if (res.evalTimeout) { console.log(`EVAL 超时: ${expr.slice(0, 60)}`); return undefined; }
  if (res.exceptionDetails) throw new Error('页面异常: ' + (res.exceptionDetails.exception?.description || ''));
  return res.result.value;
};
const HELPERS = `(function(){
  window.__qa=(s)=>[...document.querySelectorAll(s)];
  window.__btn=(t)=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(t));
  window.__sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  window.__waitFor=async(fn,t=15000)=>{const a=Date.now();while(Date.now()-a<t){try{if(fn())return true}catch{}await __sleep(150)}return false};
  window.__fill=(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))};
  true; })()`;
const nav = async (url) => { await pageNav(url); await sleep(400); await evalJS(HELPERS); };
const pageLogin = async (user, pass) => {
  await evalJS(`__waitFor(()=>document.querySelector('form input:not([type="password"])'), 10000)`);
  await evalJS(`__fill(document.querySelector('form input:not([type="password"])'), ${JSON.stringify(user)})`);
  await evalJS(`__fill(document.querySelector('form input[type="password"]'), ${JSON.stringify(pass)})`);
  await evalJS(`document.querySelector('form button[type="submit"]').click()`);
  await sleep(1200); await evalJS(HELPERS);
};

/* 1. 登录页视觉块：品牌标识 + 系统名 + 表单 + 说明 */
await nav('http://localhost:5173/login');
/* Vite 冷启动时 Vue 挂载可能晚于 load 事件 + 400ms，必须等表单出现再断言（2026-11-30 修竞态） */
await evalJS(`__waitFor(()=>document.querySelector('form'), 10000)`);
const lp = await evalJS(`JSON.stringify({
  brand: !!document.querySelector('.login-brand, .brand, [class*="brand"]'),
  form: !!document.querySelector('form'),
  hint: document.body.textContent.includes('教师账号由教学环境预置'),
  title: document.body.textContent.includes('欢迎回来')
})`);
check('1. 登录页视觉块齐全（品牌/表单/预置说明/欢迎标题）', JSON.parse(lp).brand && JSON.parse(lp).form && JSON.parse(lp).hint && JSON.parse(lp).title, lp);

/* 2. 错误口令 → 页内错误提示（不用 alert） */
await pageLogin('zhangming', 'wrong-pass');
check('2. 错误口令 → 页内错误提示且停留登录页',
  await evalJS(`__waitFor(()=>document.body.textContent.includes('登录名或口令不正确') || document.body.textContent.includes('不正确'), 8000) && location.pathname==='/login'`),
  (await evalJS(`document.body.innerText.slice(0,120)`))?.replace(/\n/g, '|'));

/* 3. 登录成功 → 教师壳 */
await pageLogin('zhangming', '123456');
check('3. 登录成功 → /courses 教师工作台',
  await evalJS(`__waitFor(()=>location.pathname==='/courses' && document.body.textContent.includes('CS101'))`),
  `pathname=${await evalJS('location.pathname')}`);

/* 4. 品牌区：渐变方块 + 系统名 */
const brand = await evalJS(`JSON.stringify({
  block: !!document.querySelector('aside [class*="brand"], [class*="logo"], aside > div:first-child'),
  sysName: document.body.textContent.includes('学生成绩管理系统') || document.body.textContent.includes('成绩管理'),
  aside: !!document.querySelector('aside')
})`);
check('4. 外壳品牌区（渐变方块容器 + 系统名 + 侧边栏）', JSON.parse(brand).block && JSON.parse(brand).sysName && JSON.parse(brand).aside, brand);

/* 5. 顶栏：标题 19px/700 + 右侧胶囊（姓名 · 角色）+ 绿点 */
const tb = await evalJS(`JSON.stringify({
  h1: __qa('header h1, .topbar h1').length,
  pill: document.body.textContent.includes('张明') && document.body.textContent.includes('教师'),
  green: __qa('header i, .topbar i, [class*="dot"]').length > 0
})`);
check('5. 顶栏标题 + 姓名/角色胶囊', JSON.parse(tb).h1 > 0 && JSON.parse(tb).pill && JSON.parse(tb).green, tb);

/* 6. 侧边栏教师四项导航 + 选中态 */
const navs = await evalJS(`JSON.stringify({
  items: ['我的课程','班级与学生','成绩录入','课程统计'].filter(t=>document.body.textContent.includes(t)).length,
  activeCls: __qa('[class*="active"]').length > 0
})`);
check('6. 侧边栏教师四项 + 选中态样式', JSON.parse(navs).items === 4 && JSON.parse(navs).activeCls, navs);

/* 7. 底部：圆形头像 + 姓名 + 身份 */
const ft = await evalJS(`JSON.stringify({
  avatar: __qa('[class*="avatar"], aside img, aside .mono').length > 0 || !!document.querySelector('aside .avatar'),
  name: document.body.textContent.includes('张明')
})`);
check('7. 底部头像区 + 姓名', JSON.parse(ft).avatar && JSON.parse(ft).name, ft);

/* 8. token 持久：整页刷新仍保持登录 */
await pageNav('http://localhost:5173/courses');
await sleep(600); await evalJS(HELPERS);
check('8. 整页刷新后仍保持登录（token 持久）',
  await evalJS(`__waitFor(()=>location.pathname==='/courses' && document.body.textContent.includes('CS101'))`),
  `pathname=${await evalJS('location.pathname')}`);

/* 9. 未登录访问受保护页 → login?redirect */
await evalJS(`localStorage.clear()`);
await nav('http://localhost:5173/stats');
check('9. 未登录访问 /stats → /login?redirect=/stats',
  await evalJS(`__waitFor(()=>location.pathname==='/login' && location.search.includes('redirect=/stats'))`),
  `url=${await evalJS('location.href')}`);

/* 10. 退出确认卡（已安全退出） */
await pageLogin('zhangming', '123456');
await evalJS(`__waitFor(()=>document.body.textContent.includes('CS101'))`);
await evalJS(`__btn('退出登录').click()`);
await evalJS(`__waitFor(()=>document.querySelector('.dialog'))`);
await evalJS(`[...document.querySelectorAll('.dlg-foot button')].pop().click()`);
check('10. 退出 → 「已安全退出」确认卡',
  await evalJS(`__waitFor(()=>location.pathname==='/login' && document.body.textContent.includes('已安全退出'))`),
  (await evalJS(`document.body.innerText.slice(0,120)`))?.replace(/\n/g, '|'));

/* 11. 学生登录 → 学生壳（仅我的成绩，无教师项） */
await nav('http://localhost:5173/login');
await pageLogin('20250051', '123456');
check('11. 学生壳：默认落「我的成绩」且无教师导航项',
  await evalJS(`__waitFor(()=>location.pathname==='/my-scores' && document.body.textContent.includes('我的成绩'))`) &&
  !(await evalJS(`document.body.textContent.includes('成绩录入')`)),
  `pathname=${await evalJS('location.pathname')}`);

try { sock.close(); } catch {}
edge.kill();
await sleep(1000);
try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
console.log(`\n== 地基点验：${pass} PASS / ${fail} FAIL ==`);
process.exit(fail ? 1 : 0);
