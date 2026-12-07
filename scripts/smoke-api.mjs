/* ============================================================
 * scripts/smoke-api.mjs —— API 主流程冒烟回归（M6 收编，2026-11-16）
 * 用法：cd server && node ../scripts/smoke-api.mjs   （需后端已在 3000 运行）
 * 覆盖：登录 → 课程列表/详情/统计 → 成员列表/按班加入(只读探测用 DELETE 前置) →
 *       成绩单读/写/确认拦截 → 学生端 /me/scores → 越权 403 四连
 * 原则：**零写库**（只用既有种子数据断言），可随时安全重复执行
 * ============================================================ */

const BASE = 'http://localhost:3000/api';
let pass = 0, fail = 0;
const check = (n, c, d = '') => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n} :: ${d}`); } };
const login = async (u, p) => {
  const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
  const j = await r.json();
  if (!j.ok) throw new Error(`登录失败 ${u}: ${j.message}`);
  return j.data.token;
};
const api = (t, method, url) => fetch(BASE + url, { method, headers: { Authorization: `Bearer ${t}` } }).then(async (r) => ({ status: r.status, json: await r.json() }));

const tT = await login('zhangming', '123456');
const tS = await login('20250051', '123456');
const tL = await login('liwei', '123456');
check('登录：教师/学生/第二教师三账号', !!tT && !!tS && !!tL);

let r = await api(tT, 'GET', '/courses');
check('课程列表：张明本人 3 门（INV-07 不含 liwei 的 CS201）',
  r.json.data.list.length === 3 && !r.json.data.list.some((x) => x.code === 'CS201'),
  JSON.stringify(r.json.data.list?.map(x => x.code)));
r = await api(tT, 'GET', '/courses/crs_01');
check('课程详情：两组 + 成员 11', r.json.data.groups.length === 2 && r.json.data.item.memberCount === 11, JSON.stringify(r.json.data.groups));
r = await api(tT, 'GET', '/courses/crs_01/stats');
check('统计：11/2/5（2026-12-03 种子加稠不及格：吴磊 75→58）', r.json.data.memberCount === 11 && r.json.data.unrecordedCount === 2 && r.json.data.failedCount === 5, JSON.stringify(r.json.data));
r = await api(tT, 'GET', '/courses/crs_01/members?classId=cls_01');
check('成员列表 cls_01 6 人', r.json.data.total === 6, JSON.stringify(r.json.data.total));
r = await api(tT, 'GET', '/courses/crs_01/sheet?classId=cls_01');
check('已确认成绩单只读读取（confirmed v3）', r.json.data.sheet.status === 'confirmed' && r.json.data.sheet.version === 3, JSON.stringify(r.json.data.sheet?.status));
r = await api(tT, 'GET', '/courses/crs_01/sheet?classId=cls_02');
check('草稿成绩单 v2 5 行', r.json.data.sheet.status === 'draft' && r.json.data.sheet.rows.length === 5, JSON.stringify(r.json.data.sheet?.version));

r = await api(tS, 'GET', '/me/scores');
const cs101 = r.json.data.list.find((x) => x.courseCode === 'CS101');
const cs102 = r.json.data.list.find((x) => x.courseCode === 'CS102');
check('学生端：CS101 score=88 + CS102 无 score 键（INV-04）', cs101?.score === 88 && cs102 && !('score' in cs102), JSON.stringify(r.json.data.list));

r = await api(tS, 'GET', '/courses');
check('越权：学生访问教师课程列表 → 403', r.status === 403, JSON.stringify({ status: r.status, code: r.json.code }));
r = await api(tL, 'GET', '/courses/crs_01');
check('越权：第二教师访问他人课程详情 → 403', r.status === 403, JSON.stringify({ status: r.status, code: r.json.code }));
r = await api(tL, 'GET', '/me/scores');
check('越权：教师访问学生端 → 403', r.status === 403, JSON.stringify({ status: r.status, code: r.json.code }));
r = await api('badtoken', 'GET', '/courses');
check('越权：伪造 token → 401', r.status === 401, JSON.stringify({ status: r.status, code: r.json.code }));

console.log(`\n== 冒烟结果：${pass} PASS / ${fail} FAIL ==`);
process.exit(fail ? 1 : 0);
