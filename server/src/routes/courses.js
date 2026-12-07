/* ============================================================
 * routes/courses.js —— 课程（M1：S10 列表 / S11 新建 / S22 统计；M3：S12 详情 / 删除）
 * 结构照 routes/auth.js 范本：Router → 校验 → ApiError → sendOk
 * 整模块教师限定：学生访问一律 403（S10-AC-04 / INV-07 入口防线）
 * ============================================================ */
import { Router } from 'express';
import { query, withTx } from '../db.js';
import { ApiError, sendOk } from '../utils/respond.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('teacher'));

/* 拍板口径：代码 2–20 位，大写字母/数字/连字符；小写由这里统一转大写后校验 */
const CODE_RE = /^[A-Z0-9-]{2,20}$/;

function fmtDateTime(value) {
  const d = value instanceof Date ? value : new Date(value);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 聚合行 → 契约 §4 的课程视图模型；unrecorded 在外面用差值补齐 */
function toCourseView(row) {
  const memberCount = Number(row.member_count) || 0;
  const scoredCount = Number(row.scored_count) || 0;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    teacherUid: row.teacher_uid,
    createdAt: fmtDateTime(row.created_at),
    memberCount,
    classCount: Number(row.class_count) || 0,
    scoredCount,
    unrecordedCount: memberCount - scoredCount,
    failedCount: Number(row.failed_count) || 0,
    confirmedCount: Number(row.confirmed_count) || 0
  };
}

/* ---------- S10 课程列表（仅本人 + 聚合，一次查询不出 N+1） ---------- */
router.get('/', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT c.id, c.code, c.name, c.teacher_uid, c.created_at,
              COUNT(e.id) AS member_count,
              COUNT(DISTINCT e.joined_class_id) AS class_count,
              COALESCE(SUM(r.score IS NOT NULL), 0) AS scored_count,
              COALESCE(SUM(r.score IS NOT NULL AND r.score < 60), 0) AS failed_count,
              COALESCE(SUM(sh.status = 'confirmed'), 0) AS confirmed_count
         FROM courses c
         LEFT JOIN enrollments e
                ON e.course_id = c.id
         LEFT JOIN scoresheets sh
                ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
         LEFT JOIN score_rows r
                ON r.sheet_id = sh.id AND r.student_id = e.student_id
        WHERE c.teacher_uid = ?
        GROUP BY c.id, c.code, c.name, c.teacher_uid, c.created_at
        ORDER BY c.created_at, c.id`,
      [req.user.uid]
    );
    const list = rows.map(toCourseView);
    // 没有课程返回空列表而不是 404：空态是正常业务状态
    sendOk(res, { list, total: list.length });
  } catch (err) {
    next(err);
  }
});

/* ---------- S11 新建课程 ---------- */
router.post('/', async (req, res, next) => {
  try {
    // 归属一律取当前登录教师；请求体里塞 teacherUid 也不看（S11-AC-03）
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();

    if (!name) {
      throw new ApiError('EMPTY', '请输入课程名称', { field: 'name' });
    }
    if (!CODE_RE.test(code)) {
      throw new ApiError('INVALID', '课程代码须为 2–20 位大写字母、数字或连字符', { field: 'code' });
    }

    const dup = await query('SELECT id FROM courses WHERE code = ? LIMIT 1', [code]);
    if (dup.length) {
      throw new ApiError('DUPLICATE', `课程代码 ${code} 已被使用`, { field: 'code' });
    }

    // id = crs_ + 两位序号；允许超过 99 门（padStart 自然升到三位）
    const [maxRow] = await query(
      "SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) AS n FROM courses WHERE id LIKE 'crs%'"
    );
    const id = 'crs_' + String(Number(maxRow?.n || 0) + 1).padStart(2, '0');

    await query(
      'INSERT INTO courses (id, code, name, teacher_uid) VALUES (?, ?, ?, ?)',
      [id, code, name, req.user.uid]
    );

    sendOk(res, {
      item: {
        id,
        code,
        name,
        teacherUid: req.user.uid,
        createdAt: fmtDateTime(new Date()),
        memberCount: 0,
        classCount: 0,
        scoredCount: 0,
        unrecordedCount: 0,
        failedCount: 0,
        confirmedCount: 0
      }
    }, '课程已创建');
  } catch (err) {
    next(err);
  }
});

/* ---------- S12 课程详情（信息条 + 按加入时班级聚合的分组，含成绩单状态） ---------- */
router.get('/:id', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    // 顺序固定：先 NOT_FOUND 再 FORBIDDEN，否则会泄露「别人的课程存在」（INV-07）
    const rows = await query(
      `SELECT c.id, c.code, c.name, c.teacher_uid, c.created_at,
              (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS member_count,
              (SELECT COUNT(DISTINCT e.joined_class_id) FROM enrollments e WHERE e.course_id = c.id) AS class_count,
              (SELECT COUNT(*) FROM score_rows r
                 JOIN scoresheets sh ON sh.id = r.sheet_id
                WHERE sh.course_id = c.id AND r.score IS NOT NULL) AS scored_count,
              (SELECT COUNT(*) FROM score_rows r
                 JOIN scoresheets sh ON sh.id = r.sheet_id
                WHERE sh.course_id = c.id AND r.score IS NOT NULL AND r.score < 60) AS failed_count,
              (SELECT COUNT(*) FROM enrollments e
                 JOIN scoresheets sh ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
                WHERE e.course_id = c.id AND sh.status = 'confirmed') AS confirmed_count
         FROM courses c WHERE c.id = ? LIMIT 1`,
      [courseId]
    );
    if (!rows.length) {
      throw new ApiError('NOT_FOUND', '课程不存在');
    }
    if (rows[0].teacher_uid !== req.user.uid) {
      throw new ApiError('FORBIDDEN', '无权访问该课程');
    }

    // 分组按 joined_class_id 聚合（INV-02）；没有成绩单的分组 sheetStatus 为 null（未开始）
    const groupRows = await query(
      `SELECT e.joined_class_id AS class_id, cl.name AS class_name,
              COUNT(*) AS member_count, sh.status AS sheet_status
         FROM enrollments e
         JOIN classes cl ON cl.id = e.joined_class_id
         LEFT JOIN scoresheets sh
                ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
        WHERE e.course_id = ?
        GROUP BY e.joined_class_id, cl.name, sh.status
        ORDER BY e.joined_class_id`,
      [courseId]
    );
    const groups = groupRows.map((r) => ({
      classId: r.class_id,
      className: r.class_name,
      memberCount: Number(r.member_count) || 0,
      sheetStatus: r.sheet_status || null
    }));

    sendOk(res, { item: toCourseView(rows[0]), groups });
  } catch (err) {
    next(err);
  }
});

/* ---------- S12 删除课程（成员保护：有成员一律拒绝，与有无成绩无关） ---------- */
router.delete('/:id', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    const rows = await query('SELECT id, name, teacher_uid FROM courses WHERE id = ? LIMIT 1', [courseId]);
    if (!rows.length) {
      throw new ApiError('NOT_FOUND', '课程不存在');
    }
    if (rows[0].teacher_uid !== req.user.uid) {
      throw new ApiError('FORBIDDEN', '无权删除该课程');
    }

    const [engRow] = await query('SELECT COUNT(*) AS n FROM enrollments WHERE course_id = ?', [courseId]);
    const memberCount = Number(engRow.n);
    if (memberCount > 0) {
      throw new ApiError('IN_USE',
        `课程仍有 ${memberCount} 名成员，直接删除会让这些成员的成绩失去归属。请先逐一移出成员，或保留该课程；有成员的课程不允许删除。`,
        { memberCount });
    }

    // 0 成员才到这里；空成绩单理论上不存在，一并清掉防脏数据（score_rows 先于 scoresheets）
    await withTx(async (conn) => {
      await conn.query(
        'DELETE FROM score_rows WHERE sheet_id IN (SELECT id FROM scoresheets WHERE course_id = ?)',
        [courseId]
      );
      await conn.query('DELETE FROM scoresheets WHERE course_id = ?', [courseId]);
      await conn.query('DELETE FROM courses WHERE id = ?', [courseId]);
    });
    sendOk(res, null, '课程已删除');
  } catch (err) {
    next(err);
  }
});

/* ---------- S22 课程统计 ---------- */
router.get('/:id/stats', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');

    // 顺序固定：先 NOT_FOUND 再 FORBIDDEN，否则会泄露「别人的课程存在」
    const courseRows = await query(
      'SELECT id, code, name, teacher_uid FROM courses WHERE id = ? LIMIT 1',
      [courseId]
    );
    if (!courseRows.length) {
      throw new ApiError('NOT_FOUND', '课程不存在');
    }
    const course = courseRows[0];
    if (course.teacher_uid !== req.user.uid) {
      throw new ApiError('FORBIDDEN', '无权访问该课程的统计');
    }

    // 按班聚合：分数行按「课程 + 加入时班级」的成绩单挂到成员身上
    // bands 为契约 §7 之外新增字段（80-100 / 60-79 / 0-59 三段），已在交付单声明
    const classRows = await query(
      `SELECT e.joined_class_id AS class_id,
              cl.name AS class_name,
              COUNT(*) AS member_count,
              COALESCE(SUM(r.score IS NULL), 0) AS unrecorded,
              COALESCE(SUM(r.score IS NOT NULL AND r.score < 60), 0) AS failed,
              COALESCE(SUM(r.score IS NOT NULL AND r.score >= 80), 0) AS band_80_100,
              COALESCE(SUM(r.score IS NOT NULL AND r.score >= 60 AND r.score < 80), 0) AS band_60_79,
              sh.status AS sheet_status
         FROM enrollments e
         JOIN classes cl ON cl.id = e.joined_class_id
         LEFT JOIN scoresheets sh
                ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
         LEFT JOIN score_rows r
                ON r.sheet_id = sh.id AND r.student_id = e.student_id
        WHERE e.course_id = ?
        GROUP BY e.joined_class_id, cl.name, sh.status
        ORDER BY e.joined_class_id`,
      [courseId]
    );

    const byClass = classRows.map((r) => {
      const memberCount = Number(r.member_count) || 0;
      const unrecordedCount = Number(r.unrecorded) || 0;
      const failedCount = Number(r.failed) || 0;
      return {
        classId: r.class_id,
        className: r.class_name,
        memberCount,
        unrecordedCount,
        failedCount,
        passedCount: memberCount - unrecordedCount - failedCount,
        status: r.sheet_status || null,
        bands: {
          '80-100': Number(r.band_80_100) || 0,
          '60-79': Number(r.band_60_79) || 0,
          '0-59': failedCount
        }
      };
    });

    const failedStudentRows = await query(
      `SELECT s.sno, s.name, cl.name AS class_name, r.score
         FROM score_rows r
         JOIN scoresheets sh ON sh.id = r.sheet_id
         JOIN students s ON s.id = r.student_id
         JOIN classes cl ON cl.id = sh.class_id
        WHERE sh.course_id = ? AND r.score IS NOT NULL AND r.score < 60
        ORDER BY s.sno`,
      [courseId]
    );
    const failedStudents = failedStudentRows.map((r) => ({
      sno: r.sno,
      name: r.name,
      className: r.class_name,
      score: Number(r.score)
    }));

    // 口径：分母是课程全部成员；NULL 才是未录入，0 是有效分且计入不及格
    const memberCount = byClass.reduce((acc, c) => acc + c.memberCount, 0);
    const unrecordedCount = byClass.reduce((acc, c) => acc + c.unrecordedCount, 0);
    const failedCount = byClass.reduce((acc, c) => acc + c.failedCount, 0);

    // 课程级分数段（契约 §7 顶层 bands）：供「全部班级」视图使用
    const bands = {
      '80-100': byClass.reduce((acc, c) => acc + c.bands['80-100'], 0),
      '60-79': byClass.reduce((acc, c) => acc + c.bands['60-79'], 0),
      '0-59': failedCount
    };

    sendOk(res, {
      courseId: course.id,
      courseName: course.name,
      memberCount,
      unrecordedCount,
      failedCount,
      passedCount: memberCount - unrecordedCount - failedCount,
      bands,
      byClass,
      failedStudents
    });
  } catch (err) {
    next(err);
  }
});

export default router;
