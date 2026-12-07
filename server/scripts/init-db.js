/* ============================================================
 * scripts/init-db.js —— 建表 + 写入种子数据
 *
 * 用法：npm run db:init
 * 会先执行 sql/01-schema.sql（含 DROP TABLE，仅开发环境用），再灌入演示数据。
 *
 * 种子数据的用意是「一次装好，所有页面状态都有的可看」：
 *   · CS101 计科2101 → 已最终确认（学生端能查到分数）
 *   · CS101 计科2102 → 草稿，有未录入的（能演示暂存、确认被拒）
 *   · CS102 计科2101 → 还没有成绩单（验证首次进入自动建单）
 *   · CS103 无成员（能演示删除课程成功）
 *   · 李伟的 CS201（验证「教师只看本人课程」）
 *   · 曹阳未加入任何课程（学生端空态）
 * ============================================================ */
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB_NAME = process.env.DB_NAME || 'grade_system';
const DEFAULT_PWD = '123456';

/* ---------- 种子定义 ---------- */

const CLASSES = [
  { id: 'cls_01', name: '计科2101', dept: '计算机学院', grade: '2021' },
  { id: 'cls_02', name: '计科2102', dept: '计算机学院', grade: '2021' },
  { id: 'cls_03', name: '软工2101', dept: '软件学院', grade: '2021' }
];

const TEACHERS = [
  { uid: 'acc_t01', login: 'zhangming', name: '张明', title: '任课教师' },
  { uid: 'acc_t02', login: 'liwei', name: '李伟', title: '任课教师' }
];

const STUDENTS = [
  { sno: '20250051', name: '王芳', classId: 'cls_01' },
  { sno: '20250052', name: '陈晨', classId: 'cls_01' },
  { sno: '20250053', name: '刘洋', classId: 'cls_01' },
  { sno: '20250054', name: '赵敏', classId: 'cls_01' },
  { sno: '20250055', name: '孙浩', classId: 'cls_01' },
  { sno: '20250056', name: '周雪', classId: 'cls_01' },
  { sno: '20250061', name: '吴磊', classId: 'cls_02' },
  { sno: '20250062', name: '郑爽', classId: 'cls_02' },
  { sno: '20250063', name: '冯雷', classId: 'cls_02' },
  { sno: '20250064', name: '蒋雯', classId: 'cls_02' },
  { sno: '20250065', name: '韩雪', classId: 'cls_02' },
  { sno: '20250071', name: '沈鹏', classId: 'cls_03' },
  { sno: '20250072', name: '何雨', classId: 'cls_03' },
  { sno: '20250073', name: '许晴', classId: 'cls_03' },
  { sno: '20250074', name: '邓超', classId: 'cls_03' },
  { sno: '20250075', name: '曹阳', classId: 'cls_03' }
];

const COURSES = [
  { id: 'crs_01', code: 'CS101', name: '程序设计基础', teacherUid: 'acc_t01' },
  { id: 'crs_02', code: 'CS102', name: '数据结构', teacherUid: 'acc_t01' },
  { id: 'crs_03', code: 'CS103', name: '操作系统', teacherUid: 'acc_t01' },
  { id: 'crs_04', code: 'CS201', name: '计算机网络', teacherUid: 'acc_t02' }
];

/* 按班整批加入（S13 的种子形态） */
const ENROLL_BATCHES = [
  { courseId: 'crs_01', classId: 'cls_01' },
  { courseId: 'crs_01', classId: 'cls_02' },
  { courseId: 'crs_02', classId: 'cls_01' },
  { courseId: 'crs_04', classId: 'cls_03' }
];

/* 成绩单：rows 用 {学号: 分数}，null 表示未录入（INV-01：0 是有效分）
 * 不及格（score < 60）分布刻意加稠，供外部补考模块读取：
 *   已确认不及格 5 人：陈晨 0、刘洋 59.5、周雪 45（CS101/计科2101）+ 沈鹏 48、许晴 33（CS201/软工2101）
 *   草稿不及格 2 人：冯雷 52、吴磊 58（CS101/计科2102）
 * 硬约束：20250051 的 CS101 必须是 88、CS102 必须无成绩单（smoke-api 断言依赖） */
const SHEETS = [
  {
    courseId: 'crs_01', classId: 'cls_01', status: 'confirmed', version: 3,
    confirmedAt: '2026-10-20 16:40:00',
    rows: { 20250051: 88, 20250052: 0, 20250053: 59.5, 20250054: 60, 20250055: 100, 20250056: 45 }
  },
  {
    courseId: 'crs_01', classId: 'cls_02', status: 'draft', version: 2,
    confirmedAt: null,
    rows: { 20250061: 58, 20250062: null, 20250063: 52, 20250064: null, 20250065: 88 }
  },
  {
    courseId: 'crs_04', classId: 'cls_03', status: 'confirmed', version: 1,
    confirmedAt: '2026-11-05 10:15:00',
    rows: { 20250071: 48, 20250072: 71, 20250073: 33, 20250074: 90 }
  }
];

const studentsOf = (classId) => STUDENTS.filter((s) => s.classId === classId);

/* 刻意不加入任何课程的学生：用于演示「学生端空态」（S21） */
const NO_ENROLL = new Set(['20250075']);

/* ---------- 执行 ---------- */

const conn = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: true,
  charset: 'utf8mb4'
});

try {
  console.log('→ 执行建表脚本 sql/01-schema.sql ...');
  const schema = fs.readFileSync(path.join(ROOT, 'sql', '01-schema.sql'), 'utf8');
  await conn.query(schema);
  await conn.query(`USE \`${DB_NAME}\``);

  const pwdHash = bcrypt.hashSync(DEFAULT_PWD, 10);

  console.log('→ 写入班级 ...');
  for (const c of CLASSES) {
    await conn.query(
      'INSERT INTO classes (id, name, dept, grade) VALUES (?, ?, ?, ?)',
      [c.id, c.name, c.dept, c.grade]
    );
  }

  console.log('→ 写入账号 ...');
  for (const t of TEACHERS) {
    await conn.query(
      'INSERT INTO users (id, login, password_hash, role, name, title) VALUES (?, ?, ?, ?, ?, ?)',
      [t.uid, t.login, pwdHash, 'teacher', t.name, t.title]
    );
  }
  for (const s of STUDENTS) {
    // 学生建档即建号：账号 id = acc_<学号>，登录名 = 学号（INV-06）
    await conn.query(
      'INSERT INTO users (id, login, password_hash, role, name, sno, class_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['acc_' + s.sno, s.sno, pwdHash, 'student', s.name, s.sno, s.classId]
    );
  }

  console.log('→ 写入学生档案 ...');
  for (const s of STUDENTS) {
    await conn.query(
      'INSERT INTO students (id, sno, name, class_id, uid) VALUES (?, ?, ?, ?, ?)',
      ['stu_' + s.sno, s.sno, s.name, s.classId, 'acc_' + s.sno]
    );
  }

  console.log('→ 写入课程 ...');
  for (const c of COURSES) {
    await conn.query(
      'INSERT INTO courses (id, code, name, teacher_uid) VALUES (?, ?, ?, ?)',
      [c.id, c.code, c.name, c.teacherUid]
    );
  }

  console.log('→ 按班加入课程成员 ...');
  for (const b of ENROLL_BATCHES) {
    for (const s of studentsOf(b.classId)) {
      if (NO_ENROLL.has(s.sno)) continue;
      await conn.query(
        'INSERT INTO enrollments (id, course_id, student_id, joined_class_id) VALUES (?, ?, ?, ?)',
        [`en_${b.courseId}_${s.sno}`, b.courseId, 'stu_' + s.sno, b.classId]
      );
    }
  }

  console.log('→ 写入成绩单与分数 ...');
  for (const sh of SHEETS) {
    const sheetId = `sh_${sh.courseId}_${sh.classId}`;
    await conn.query(
      'INSERT INTO scoresheets (id, course_id, class_id, status, version, confirmed_at) VALUES (?, ?, ?, ?, ?, ?)',
      [sheetId, sh.courseId, sh.classId, sh.status, sh.version, sh.confirmedAt]
    );
    for (const [sno, score] of Object.entries(sh.rows)) {
      await conn.query(
        'INSERT INTO score_rows (sheet_id, student_id, score) VALUES (?, ?, ?)',
        [sheetId, 'stu_' + sno, score]
      );
    }
  }

  /* 自检：每个成绩单的行数必须等于该分组成员数（ensureScoresheet 的同一条口径） */
  const [chk] = await conn.query(`
    SELECT s.id, s.class_id,
           (SELECT COUNT(*) FROM enrollments e
             WHERE e.course_id = s.course_id AND e.joined_class_id = s.class_id) AS members,
           (SELECT COUNT(*) FROM score_rows r WHERE r.sheet_id = s.id) AS rows_
      FROM scoresheets s
  `);
  const bad = chk.filter((r) => Number(r.members) !== Number(r.rows_));
  if (bad.length) {
    console.warn('\n[注意] 以下成绩单行数与成员数不一致：', bad);
  }

  console.log(`
✅ 初始化完成 · 数据库 ${DB_NAME}

   教师   zhangming / ${DEFAULT_PWD}   张明（CS101 / CS102 / CS103）
          liwei     / ${DEFAULT_PWD}   李伟（CS201，用来验证课程隔离）

   学生   20250051 / ${DEFAULT_PWD}   王芳（计科2101，CS101 已公布 88 分）
          20250052 / ${DEFAULT_PWD}   陈晨（CS101 得 0 分，验证「0 不是未录入」）
          20250053 / ${DEFAULT_PWD}   刘洋（CS101 得 59.5，不及格边界）
          20250054 / ${DEFAULT_PWD}   赵敏（CS101 得 60，及格边界）
          20250075 / ${DEFAULT_PWD}   曹阳（未加入任何课程，验证空态）

   演示要点
   · CS101 / 计科2101 已确认 → 教师端只读、学生端可见分数
   · CS101 / 计科2102 是草稿且含未录入 → 可试暂存、齐备校验会被拒（指名到人）
   · CS102 还没有成绩单 → 首次进入自动建单并补齐行
   · CS103 无成员 → 可试删除课程；CS101 有成员 → 删除被拒
   · CS201 / 软工2101 已确认 → 验证李伟的课程隔离；不及格名单见上方 SHEETS 注释（补考模块取数用）
`);
} catch (err) {
  console.error('\n❌ 初始化失败：', err.code || '', err.message);
  if (err.code === 'ER_ACCESS_DENIED_ERROR') {
    console.error('   → server/.env 里的 DB_USER / DB_PASSWORD 不对');
  } else if (err.code === 'ECONNREFUSED') {
    console.error('   → MySQL 服务没启动（Windows 服务里启动 MySQL80）');
  }
  process.exitCode = 1;
} finally {
  await conn.end();
}
