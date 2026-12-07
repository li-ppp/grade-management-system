/* 复验 D-01 / S17-AC-04：返工后断网暂存是否保留表格与输入、能否重试提交 */
const { spawn } = require('child_process');
const { rmSync } = require('fs'); const { tmpdir } = require('os'); const { join } = require('path');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CDP = 9382, PROFILE = join(tmpdir(), 'edge-recheck');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-sandbox', '--window-size=1400,1000', '--disable-sync',
    '--disable-features=msEdgeSyncConfirmationDialog', 'about:blank'], { stdio: 'ignore' });
  edge.unref();
  await new Promise((res, rej) => { const t = Date.now(); (async function p() { try { await fetch(`http://127.0.0.1:${CDP}/json/version`); res(); } catch { Date.now() - t > 15000 ? rej(new Error('Edge 超时')) : setTimeout(p, 300); } })(); });
  const tg = await (await fetch(`http://127.0.0.1:${CDP}/json/new?url=about:blank`, { method: 'PUT' })).json();
  const sock = new WebSocket(tg.webSocketDebuggerUrl);
  await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
  let seq = 0; const pend = new Map();
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
  const send = (m, p = {}) => new Promise((r) => { const id = ++seq; pend.set(id, r); sock.send(JSON.stringify({ id, method: m, params: p })); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  const nav = (u) => new Promise((r) => { const h = (e) => { const m = JSON.parse(e.data); if (m.method === 'Page.loadEventFired') { sock.removeEventListener('message', h); r(); } }; sock.addEventListener('message', h); send('Page.navigate', { url: u }); setTimeout(r, 12000); });
  const ev = async (x) => { const r = await Promise.race([send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }), new Promise((q) => setTimeout(() => q({ to: 1 }), 15000))]); return r.to ? undefined : (r.exceptionDetails ? undefined : r.result?.value); };
  const HELP = `window.__w=async(fn,t=12000)=>{const a=Date.now();while(Date.now()-a<t){try{if(fn())return true}catch{}await new Promise(r=>setTimeout(r,150))}return false};
window.__fill=(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))};
window.__btn=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(t));true`;

  await nav('http://localhost:5173/login'); await ev(`localStorage.clear()`);
  await nav('http://localhost:5173/login'); await sleep(800); await ev(HELP);
  await ev(`__w(()=>document.querySelector('form input:not([type="password"])'))`);
  await ev(`__fill(document.querySelector('form input:not([type="password"])'),'zhangming');__fill(document.querySelector('form input[type="password"]'),'123456');document.querySelector('form button[type="submit"]').click()`);
  await sleep(1800);
  await nav('http://localhost:5173/scores'); await sleep(1800); await ev(HELP);
  await ev(`(()=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.value==='cls_02'));if(s){__fill(s,'cls_02');s.dispatchEvent(new Event('change',{bubbles:true}))}return true})()`);
  await sleep(1600); await ev(HELP);
  const pre = await ev(`({inputs:document.querySelectorAll('input.score-input').length})`);
  const filled = await ev(`(()=>{const i=document.querySelector('input.score-input');if(!i)return null;__fill(i,'77');return i.value})()`);
  console.log('[造场] 输入框=' + pre.inputs + ' 填入=' + filled);

  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await ev(`__btn('暂存（可反复执行）')?.click()`); await sleep(1600);
  const fail = await ev(`({ inputs: document.querySelectorAll('input.score-input').length,
     firstVal: document.querySelector('input.score-input')?.value ?? null,
     hasSaveError: !!document.querySelector('.save-error'),
     hasRetrySave: !!__btn('重试暂存'),
     readFailShown: document.body.innerText.includes('成绩单读取失败'),
     msg: document.querySelector('.save-error')?.innerText?.replace(/\\n/g,' ') || '' })`);
  console.log('[断网暂存后]', JSON.stringify(fail));

  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await sleep(500);
  const clicked = await ev(`(()=>{const b=__btn('重试暂存');if(b){b.click();return b.textContent.trim()}return null})()`);
  await sleep(2200); await ev(HELP);
  const ok = await ev(`({ toast: document.body.innerText.includes('已暂存'),
     inputs: document.querySelectorAll('input.score-input').length,
     firstVal: document.querySelector('input.score-input')?.value ?? null,
     saveErrGone: !document.querySelector('.save-error') })`);
  console.log('[点「' + clicked + '」后]', JSON.stringify(ok));

  const pass = filled === '77' && fail.inputs === 5 && fail.firstVal === '77' && fail.hasSaveError &&
    fail.hasRetrySave && !fail.readFailShown && ok.toast && ok.saveErrGone;
  console.log('\n===== 复验 S17-AC-04：' + (pass ? 'PASS（缺陷已修复）' : 'FAIL（仍有问题）') + ' =====');

  try { sock.close(); } catch {} edge.kill(); await sleep(600);
  try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
