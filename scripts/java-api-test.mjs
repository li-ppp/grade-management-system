/* ============================================================
 * scripts/java-api-test.mjs —— Java（Spring Boot）后端全链路接口测试
 * 用法：后端已在 http://localhost:3000 运行后执行  node scripts/java-api-test.mjs
 *
 * 设计：
 * - 全部业务流测试使用 TMP 前缀造场（临时班级/学生/课程），不碰种子数据
 * - 覆盖「认证 → 班级 → 学生 → 课程 → 成员 → 录入 → 确认 → 导出 → 学生查询 → 删除保护」完整业务流
 * - 每个端点至少 1 正例 + 任务口径点名的反例（EMPTY/INVALID/DUPLICATE/CONFLICT/IN_USE/FORBIDDEN/404/401）
 * - 脚本结束打印残留的 TMP 造场 ID 清单，由外部 SQL 按清单原值清场（确认后的成绩单 API 不可删）
 * - 只读断言部分（种子课程统计等）零写库，可重复执行
 * ============================================================ */

const BASE = 'http://localhost:3000/api';
let pass = 0, fail = 0;
const results = [];

const check = (n, c, d = '') => {
  if (c) { pass++; results.push(`PASS | ${n}`); console.log(`PASS ${n}`); }
  else { fail++; results.push(`FAIL | ${n} :: ${d}`); console.log(`FAIL ${n} :: ${d}`); }
};

const req = async (method, url, { token, body, raw } = {}) => {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const r = await fetch(BASE + url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  if (raw) {
    const buf = Buffer.from(await r.arrayBuffer());
    return { status: r.status, headers: r.headers, text: buf.toString('utf8'), bytes: buf };
  }
  let json = null;
  try { json = await r.json(); } catch { /* 非 JSON（如 404 路径） */ }
  return { status: r.status, json };
};

const expectCode = (r, status, code) =>
  r.status === status && r.json?.ok === false && r.json?.code === code;

const login = async (u, p) => {
  const r = await req('POST', '/auth/login', { body: { username: u, password: p } });
  return r;
};

/* ---------- 造场数据（TMP 前缀，测后由外部 SQL 清场） ---------- */
const TMP = {
  className: 'TMP测试班A',
  className2: 'TMP测试班A改',
  student1: { sno: '99990001', name: 'TMP张三' },
  student2: { sno: '99990002', name: 'TMP李四' },
  courseCode: 'TMPTST01',
  courseCode2: 'TMPTST02',
  courseName: 'TMP课程X',
  courseName2: 'TMP课程Y',
  ids: {},   // 记录造场 ID，供清场
};

/* ============================================================
 * 1. 健康检查 + 认证流
 * ============================================================ */
console.log('\n===== 1. 健康检查 / 认证 =====');

let r = await req('GET', '/health');
check('T01 健康检查 200 ok:true', r.status === 200 && r.json?.ok === true && !!r.json?.data?.time, JSON.stringify(r.json));

r = await login('zhangming', '123456');
const tT = r.json?.data?.token;
check('T02 教师登录成功（token + role=teacher）',
  r.status === 200 && !!tT && r.json.data.user.role === 'teacher' && r.json.data.user.name === '张明',
  JSON.stringify({ status: r.status, user: r.json?.data?.user }));

r = await login('zhangming', 'wrongpass');
check('T03 登录口令错误 → 401 BAD_CREDENTIALS', expectCode(r, 401, 'BAD_CREDENTIALS'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', '/auth/login', { body: { username: '' } });
check('T04 登录缺参 → 400 EMPTY', expectCode(r, 400, 'EMPTY'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('GET', '/courses');
check('T05 无 token 访问业务接口 → 401 UNAUTHORIZED', expectCode(r, 401, 'UNAUTHORIZED'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('GET', '/courses', { token: 'forged.token.value' });
check('T06 伪造 token → 401 UNAUTHORIZED', expectCode(r, 401, 'UNAUTHORIZED'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('GET', '/auth/me', { token: tT });
check('T07 GET /auth/me 返回当前用户', r.status === 200 && r.json?.data?.user?.login === 'zhangming', JSON.stringify(r.json?.data));

r = await req('PUT', '/auth/password', { token: tT, body: { oldPassword: 'wrongold', newPassword: 'abc123' } });
check('T08 改密旧口令错 → 401 BAD_CREDENTIALS', expectCode(r, 401, 'BAD_CREDENTIALS'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('PUT', '/auth/password', { token: tT, body: { oldPassword: '123456', newPassword: '12' } });
check('T09 改密新口令过短 → 422 INVALID（details.field=newPassword）',
  expectCode(r, 422, 'INVALID') && r.json?.details?.field === 'newPassword',
  JSON.stringify({ status: r.status, code: r.json?.code, details: r.json?.details }));

r = await req('PUT', '/auth/password', { token: tT, body: { oldPassword: '123456', newPassword: '123456' } });
check('T10 改密新旧相同 → 422 INVALID（不落库，基线不受影响）', expectCode(r, 422, 'INVALID'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', '/auth/logout', { token: tT });
check('T11 登出 200 ok:true', r.status === 200 && r.json?.ok === true, JSON.stringify(r.json));

/* ============================================================
 * 2. 班级业务流
 * ============================================================ */
console.log('\n===== 2. 班级业务流 =====');

r = await req('POST', '/classes', { token: tT, body: { name: '' } });
check('T12 新建班级缺名 → 400 EMPTY', expectCode(r, 400, 'EMPTY'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', '/classes', { token: tT, body: { name: 'X'.repeat(31) } });
check('T13 班级名超 30 字 → 422 INVALID', expectCode(r, 422, 'INVALID'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', '/classes', { token: tT, body: { name: TMP.className, dept: '计算机学院', grade: '2026' } });
TMP.ids.classId = r.json?.data?.item?.id;
check('T14 新建班级成功（含 dept/grade/studentCount=0）',
  r.status === 200 && !!TMP.ids.classId && r.json.data.item.studentCount === 0,
  JSON.stringify(r.json?.data));

r = await req('POST', '/classes', { token: tT, body: { name: TMP.className } });
check('T15 班级重名 → 409 DUPLICATE', expectCode(r, 409, 'DUPLICATE'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('GET', `/classes?keyword=${encodeURIComponent(TMP.className)}`, { token: tT });
check('T16 按关键词查班级命中 1 条', r.status === 200 && r.json?.data?.total === 1 && r.json.data.list[0].id === TMP.ids.classId,
  JSON.stringify(r.json?.data));

r = await req('PATCH', `/classes/${TMP.ids.classId}`, { token: tT, body: { name: TMP.className2 } });
check('T17 重命名班级成功', r.status === 200 && r.json?.data?.item?.name === TMP.className2, JSON.stringify(r.json?.data));

r = await req('PATCH', '/classes/cls_nope', { token: tT, body: { name: TMP.className2 } });
check('T18 改不存在班级 → 404 NOT_FOUND', expectCode(r, 404, 'NOT_FOUND'), JSON.stringify({ status: r.status, code: r.json?.code }));

/* ============================================================
 * 3. 学生业务流（建号 → 登录 → 改学号）
 * ============================================================ */
console.log('\n===== 3. 学生业务流 =====');

r = await req('POST', '/students', { token: tT, body: { sno: '9999000a', name: 'TMP张三', classId: TMP.ids.classId } });
check('T19 学号含非数字 → 422 INVALID', expectCode(r, 422, 'INVALID'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', '/students', { token: tT, body: { sno: TMP.student1.sno, name: TMP.student1.name, classId: TMP.ids.classId } });
TMP.ids.student1 = r.json?.data?.item?.id;
check('T20 建号成功：档案 + 账号同事务（initialPassword=123456）',
  r.status === 200 && !!TMP.ids.student1 && r.json.data.account?.login === TMP.student1.sno && r.json.data.account?.initialPassword === '123456',
  JSON.stringify(r.json?.data));

r = await req('POST', '/students', { token: tT, body: { sno: TMP.student1.sno, name: 'TMP张三乙', classId: TMP.ids.classId } });
check('T21 学号重复 → 409 DUPLICATE', expectCode(r, 409, 'DUPLICATE'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', '/students', { token: tT, body: { sno: '99990002', name: TMP.student2.name, classId: TMP.ids.classId } });
TMP.ids.student2 = r.json?.data?.item?.id;
check('T22 建第二个学生成功', r.status === 200 && !!TMP.ids.student2, JSON.stringify(r.json?.data));

r = await req('GET', `/students?keyword=${encodeURIComponent(TMP.student1.name)}`, { token: tT });
check('T23 关键词查学生命中 1 条（含 login 字段）',
  r.status === 200 && r.json?.data?.total === 1 && r.json.data.list[0].login === TMP.student1.sno,
  JSON.stringify(r.json?.data));

r = await req('GET', `/students?keyword=${encodeURIComponent(TMP.student1.name)}&courseId=crs_01`, { token: tT });
check('T24 students 带 courseId 时返回 enrolled:false', r.status === 200 && r.json?.data?.total === 1 && r.json.data.list[0].enrolled === false,
  JSON.stringify(r.json?.data));

r = await login(TMP.student1.sno, '123456');
const tS1 = r.json?.data?.token;
check('T25 新学生用初始口令登录成功（role=student）', r.status === 200 && r.json?.data?.user?.role === 'student', JSON.stringify(r.json?.data?.user));

r = await req('GET', '/me/scores', { token: tS1 });
check('T26 新学生 /me/scores 空列表', r.status === 200 && r.json?.data?.list?.length === 0, JSON.stringify(r.json?.data));

r = await req('PATCH', `/students/${TMP.ids.student2}`, { token: tT, body: { sno: '20250051' } });
check('T27 改学号撞已有学号 → 409 DUPLICATE', expectCode(r, 409, 'DUPLICATE'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('PATCH', `/students/${TMP.ids.student2}`, { token: tT, body: { sno: TMP.student2.sno, name: TMP.student2.name } });
check('T28 改学号/姓名成功（主键不动只改业务键）',
  r.status === 200 && r.json?.data?.item?.sno === TMP.student2.sno && r.json.data.item.id === TMP.ids.student2,
  JSON.stringify(r.json?.data));

/* ============================================================
 * 4. 课程业务流
 * ============================================================ */
console.log('\n===== 4. 课程业务流 =====');

r = await login('liwei', '123456');
const tL = r.json?.data?.token;
check('T29 第二教师登录成功', r.status === 200 && !!tL, JSON.stringify(r.json?.code));

r = await req('GET', '/courses', { token: tT });
check('T30 张明课程列表 3 门且不含 CS201（INV-07 隔离）',
  r.status === 200 && r.json?.data?.total === 3 && !r.json.data.list.some((x) => x.code === 'CS201'),
  JSON.stringify(r.json?.data?.list?.map((x) => x.code)));

r = await req('POST', '/courses', { token: tT, body: { code: 'T@1', name: TMP.courseName } });
check('T31 课程代码非法 → 422 INVALID', expectCode(r, 422, 'INVALID'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', '/courses', { token: tT, body: { code: '', name: '' } });
check('T32 新建课程缺参 → 400 EMPTY', expectCode(r, 400, 'EMPTY'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', '/courses', { token: tT, body: { code: 'tmptst01', name: TMP.courseName } });
TMP.ids.course1 = r.json?.data?.item?.id;
check('T33 新建课程成功且小写自动转大写（code=TMPTST01，计数全 0）',
  r.status === 200 && TMP.ids.course1 && r.json.data.item.code === 'TMPTST01' && r.json.data.item.memberCount === 0,
  JSON.stringify(r.json?.data));

r = await req('POST', '/courses', { token: tT, body: { code: 'TMPTST01', name: '另一个' } });
check('T34 课程代码重复 → 409 DUPLICATE', expectCode(r, 409, 'DUPLICATE'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('GET', `/courses/${TMP.ids.course1}`, { token: tL });
check('T35 第二教师访问他人课程 → 403 FORBIDDEN', expectCode(r, 403, 'FORBIDDEN'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('GET', '/courses/crs_nope', { token: tT });
check('T36 课程不存在 → 404 NOT_FOUND', expectCode(r, 404, 'NOT_FOUND'), JSON.stringify({ status: r.status, code: r.json?.code }));

/* ============================================================
 * 5. 成员业务流（单独加入 + 按班加入）
 * ============================================================ */
console.log('\n===== 5. 成员业务流 =====');

r = await req('POST', `/courses/${TMP.ids.course1}/members`, { token: tT, body: {} });
check('T37 单独加入缺参 → 400 EMPTY', expectCode(r, 400, 'EMPTY'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', `/courses/${TMP.ids.course1}/members`, { token: tT, body: { studentId: TMP.ids.student1 } });
TMP.ids.enroll1 = r.json?.data?.item?.enrollmentId;
check('T38 单独加入学生 1 成功（hasScore=false）',
  r.status === 200 && !!TMP.ids.enroll1 && r.json.data.item.hasScore === false, JSON.stringify(r.json?.data));

r = await req('POST', `/courses/${TMP.ids.course1}/members`, { token: tT, body: { studentId: TMP.ids.student1 } });
check('T39 重复加入 → 409 DUPLICATE', expectCode(r, 409, 'DUPLICATE'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', `/courses/${TMP.ids.course1}/members/batch`, { token: tT, body: { classId: TMP.ids.classId } });
check('T40 按班加入：1 人入班（学生 1 已在课程 skipped）',
  r.status === 200 && r.json?.data?.added === 1 && r.json.data.skipped?.[0]?.sno === TMP.student1.sno,
  JSON.stringify(r.json?.data));

r = await req('GET', `/courses/${TMP.ids.course1}/members?classId=${TMP.ids.classId}`, { token: tT });
check('T41 成员列表 2 人（含 sno/name/className）',
  r.status === 200 && r.json?.data?.total === 2 && r.json.data.list[0].className === TMP.className2,
  JSON.stringify(r.json?.data));

/* ============================================================
 * 6. 成绩录入与确认流（INV-09 整批不写 / 乐观锁 / 只读）
 * ============================================================ */
console.log('\n===== 6. 成绩录入与确认流 =====');

r = await req('GET', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`, { token: tT });
TMP.ids.sheet1 = r.json?.data?.sheet?.id;
const v1 = r.json?.data?.sheet?.version;
const rowMap = Object.fromEntries((r.json?.data?.sheet?.rows ?? []).map((x) => [x.studentId, x]));
check('T42 GET 成绩单自动建单（draft v1，2 行按成员同步）',
  r.status === 200 && r.json.data.sheet.status === 'draft' && v1 === 1 && r.json.data.sheet.rows.length === 2,
  JSON.stringify(r.json?.data?.sheet?.status));

r = await req('PUT', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: 99, rows: [{ studentId: TMP.ids.student1, score: 80 }] } });
check('T43 版本不符 → 409 CONFLICT（details.latestVersion，不覆盖）',
  expectCode(r, 409, 'CONFLICT') && r.json?.details?.latestVersion === 1, JSON.stringify({ status: r.status, details: r.json?.details }));

r = await req('PUT', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: v1, rows: [{ studentId: TMP.ids.student1, score: 101 }] } });
check('T44 分数超 0–100 → 422 INVALID（failures 定位到人）',
  expectCode(r, 422, 'INVALID') && r.json?.details?.failures?.[0]?.studentId === TMP.ids.student1,
  JSON.stringify({ status: r.status, details: r.json?.details }));

r = await req('PUT', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: v1, rows: [{ studentId: 'stu_nope', score: 80 }] } });
check('T45 学生不在分组 → 422 INVALID（整批不写）', expectCode(r, 422, 'INVALID'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('PUT', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: v1, rows: [{ studentId: TMP.ids.student1, score: 80.25 }] } });
check('T46 超一位小数 → 422 INVALID', expectCode(r, 422, 'INVALID'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('PUT', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: v1, rows: [{ studentId: TMP.ids.student1, score: 75.5 }, { studentId: TMP.ids.student2, score: 55 }] } });
check('T47 暂存成功（version+1=2，75.5/55 落库）',
  r.status === 200 && r.json?.data?.sheet?.version === 2 &&
  Object.fromEntries(r.json.data.sheet.rows.map((x) => [x.studentId, x.score]))[TMP.ids.student1] === 75.5,
  JSON.stringify(r.json?.data?.sheet?.rows));

r = await req('POST', `/courses/${TMP.ids.course1}/sheet/confirm?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: 99 } });
// 此刻全员已录分、版本 2，仅版本不符 → 才能干净地测出 CONFLICT
check('T49 确认版本不符 → 409 CONFLICT（details.latestVersion=2）',
  expectCode(r, 409, 'CONFLICT') && r.json?.details?.latestVersion === 2,
  JSON.stringify({ status: r.status, details: r.json?.details }));

r = await req('PUT', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: 2, rows: [{ studentId: TMP.ids.student1, score: '' }] } });
const cleared = Object.fromEntries(r.json?.data?.sheet?.rows?.map((x) => [x.studentId, x.score]) ?? []);
check('T48 空串清分 → score 变 null（0 是有效分、null 才是未录入）',
  r.status === 200 && cleared[TMP.ids.student1] === null, JSON.stringify(cleared));

r = await req('POST', `/courses/${TMP.ids.course1}/sheet/confirm?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: 3 } });
// T48 后 version 已是 3（版本正确），但学生 1 分数被清空 → 有未录入
check('T50 有学生未录入确认 → 422 INVALID（failures 指名到人）',
  expectCode(r, 422, 'INVALID') && (r.json?.details?.failures ?? []).some((f) => f.name === TMP.student1.name),
  JSON.stringify(r.json?.details));

r = await req('PUT', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: 3, rows: [{ studentId: TMP.ids.student1, score: 75.5 }] } });
const vAfter = r.json?.data?.sheet?.version;
check('T51 重新暂存 75.5（version 推进）', r.status === 200 && vAfter === 4, JSON.stringify({ status: r.status, version: r.json?.data?.sheet?.version }));

r = await req('POST', `/courses/${TMP.ids.course1}/sheet/confirm?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: vAfter } });
check('T52 确认成功 → status=confirmed（之后只读）',
  r.status === 200 && r.json?.data?.sheet?.status === 'confirmed' && !!r.json.data.sheet.confirmedAt,
  JSON.stringify(r.json?.data?.sheet));

r = await req('PUT', `/courses/${TMP.ids.course1}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: 5, rows: [{ studentId: TMP.ids.student1, score: 90 }] } });
check('T53 已确认成绩单写 → 403 FORBIDDEN（接口层拒绝写，不只靠前端）',
  expectCode(r, 403, 'FORBIDDEN'), JSON.stringify({ status: r.status, code: r.json?.code }));

r = await req('POST', `/courses/${TMP.ids.course1}/sheet/confirm?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: 5 } });
check('T54 重复确认 → 403 FORBIDDEN', expectCode(r, 403, 'FORBIDDEN'), JSON.stringify({ status: r.status, code: r.json?.code }));

/* ============================================================
 * 7. 统计 + 导出 CSV
 * ============================================================ */
console.log('\n===== 7. 统计 / 导出 =====');

r = await req('GET', `/courses/${TMP.ids.course1}/stats`, { token: tT });
check('T55 统计：2 人 / 未录入 0 / 不及格 1（55 分）',
  r.status === 200 && r.json?.data?.memberCount === 2 && r.json.data.unrecordedCount === 0 && r.json.data.failedCount === 1,
  JSON.stringify(r.json?.data));
check('T56 统计 bands 分段（0-59=1，60-79=1，80-100=0）',
  r.json?.data?.bands?.['0-59'] === 1 && r.json.data.bands['60-79'] === 1 && r.json.data.bands['80-100'] === 0,
  JSON.stringify(r.json?.data?.bands));
check('T57 不及格名单含 TMP李四 55',
  (r.json?.data?.failedStudents ?? []).some((s) => s.name === TMP.student2.name && Number(s.score) === 55),
  JSON.stringify(r.json?.data?.failedStudents));

r = await req('GET', `/courses/${TMP.ids.course1}/sheet/export?classId=${TMP.ids.classId}`, { token: tT, raw: true });
const csvOk = r.status === 200
  && (r.headers.get('content-type') || '').includes('text/csv')
  && r.text.charCodeAt(0) === 0xFEFF
  && r.text.includes('学号,姓名,分数')
  && r.text.includes(TMP.student1.sno);
check('T58 导出 CSV：text/csv + UTF-8 BOM + 表头 + 数据行',
  csvOk, JSON.stringify({ status: r.status, head: r.text.slice(0, 60) }));

r = await req('GET', `/courses/${TMP.ids.course2 ?? 'crs_nope'}/sheet/export?classId=${TMP.ids.classId}`, { token: tT });
check('T59 导出课程不存在 → 404 NOT_FOUND（JSON 信封）', expectCode(r, 404, 'NOT_FOUND'), JSON.stringify({ status: r.status, code: r.json?.code }));

/* ============================================================
 * 8. 学生端公布流（INV-04 draft 不带 score 键）
 * ============================================================ */
console.log('\n===== 8. 学生端公布流 =====');

r = await req('POST', '/courses', { token: tT, body: { code: TMP.courseCode2, name: TMP.courseName2 } });
TMP.ids.course2 = r.json?.data?.item?.id;
check('T60 建第二门 TMP 课程（用于 draft 不泄露验证）', r.status === 200 && !!TMP.ids.course2, JSON.stringify(r.json?.data));

r = await req('POST', `/courses/${TMP.ids.course2}/members`, { token: tT, body: { studentId: TMP.ids.student2 } });
check('T61 学生 2 加入 TMP 课程 Y', r.status === 200, JSON.stringify({ status: r.status }));

r = await req('GET', `/courses/${TMP.ids.course2}/sheet?classId=${TMP.ids.classId}`, { token: tT });
TMP.ids.sheet2 = r.json?.data?.sheet?.id;
const vY = r.json?.data?.sheet?.version;
check('T62 课程 Y 建单 draft', r.status === 200 && r.json?.data?.sheet?.status === 'draft', JSON.stringify(r.json?.data?.sheet?.status));

r = await req('PUT', `/courses/${TMP.ids.course2}/sheet?classId=${TMP.ids.classId}`,
  { token: tT, body: { version: vY, rows: [{ studentId: TMP.ids.student2, score: 58 }] } });
check('T63 课程 Y 暂存 draft 58 分（不及格草稿）', r.status === 200, JSON.stringify({ status: r.status }));

r = await req('GET', '/me/scores', { token: tS1 });
const pubItem = (r.json?.data?.list ?? []).find((x) => x.courseCode === 'TMPTST01');
check('T64 学生 1 查本人成绩：TMPTST01 已公布 score=75.5 + teacherName/className',
  r.status === 200 && pubItem && pubItem.score === 75.5 && pubItem.status === 'confirmed'
  && pubItem.teacherName === '张明' && pubItem.className === TMP.className2,
  JSON.stringify(pubItem));

r = await login(TMP.student2.sno, '123456');
const tS2 = r.json?.data?.token;
r = await req('GET', '/me/scores', { token: tS2 });
const s2List = r.json?.data?.list ?? [];
const s2Pub = s2List.find((x) => x.courseCode === 'TMPTST01');
const s2Draft = s2List.find((x) => x.courseCode === 'TMPTST02');
check('T65 学生 2 在已确认课程见到的是自己那行 55 分（不是他人 75.5，INV-08 只读本人）',
  r.status === 200 && s2List.length === 2 && s2Pub && s2Pub.score === 55,
  JSON.stringify(s2List));
check('T66 INV-04：draft 课程项不带 score 键（不是 null 不是 0）',
  !!s2Draft && !('score' in s2Draft) && s2Draft.status === 'draft',
  JSON.stringify(s2Draft));

/* ============================================================
 * 9. 删除保护（IN_USE 四连 + 确认分组冻结）
 * ============================================================ */
console.log('\n===== 9. 删除保护 =====');

r = await req('DELETE', `/courses/${TMP.ids.course1}/members/${TMP.ids.enroll1}`, { token: tT });
check('T67 删有成绩成员 → 409 IN_USE（details.scoredSheets）',
  expectCode(r, 409, 'IN_USE') && r.json?.details?.scoredSheets >= 1, JSON.stringify({ status: r.status, details: r.json?.details }));

r = await req('DELETE', `/courses/${TMP.ids.course1}`, { token: tT });
check('T68 删有成员课程 → 409 IN_USE（details.memberCount=2）',
  expectCode(r, 409, 'IN_USE') && r.json?.details?.memberCount === 2, JSON.stringify({ status: r.status, details: r.json?.details }));

r = await req('DELETE', `/students/${TMP.ids.student2}`, { token: tT });
check('T69 删已选课学生 → 409 IN_USE（enrollmentCount≥1）',
  expectCode(r, 409, 'IN_USE'), JSON.stringify({ status: r.status, details: r.json?.details }));

r = await req('DELETE', `/classes/${TMP.ids.classId}`, { token: tT });
check('T70 删有学生班级 → 409 IN_USE（studentCount=2）',
  expectCode(r, 409, 'IN_USE') && r.json?.details?.studentCount === 2, JSON.stringify({ status: r.status, details: r.json?.details }));

/* ============================================================
 * 10. 结果汇总 + 清场清单
 * ============================================================ */
console.log('\n===== 结果 =====');
console.log(`全链路结果：${pass} PASS / ${fail} FAIL`);
console.log('\nTMP 造场残留 ID（由外部 SQL 清场用）：');
console.log(JSON.stringify(TMP.ids, null, 2));

process.exit(fail ? 1 : 0);
