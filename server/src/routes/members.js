/* ============================================================
 * routes/members.js —— 课程成员（M3：S13 批量加入 / S14 单独加入 / S15 移除）
 * 挂载在 /api/courses/:id/members，必须 mergeParams 才能读到 :id
 * 硬边界：分组一律按 enrollments.joined_class_id，绝不 join 学生当前班级（INV-02）
 * 0 分是有效分数：判空一律 score IS NULL
 * ============================================================ */
import { Router } from 'express';
import { query, withTx } from '../db.js';
import { ApiError, sendOk } from '../utils/respond.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router({ mergeParams: true });
router.use(requireAuth, requireRole('teacher'));

function fmtDateTime(value) {
  const d = value instanceof Date ? value : new Date(value);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 课程存在且属于当前教师（INV-07）；顺序固定 NOT_FOUND → FORBIDDEN */
async function requireOwnedCourse(courseId, uid) {
  const rows = await query('SELECT id, code, name, teacher_uid FROM courses WHERE id = ? LIMIT 1', [courseId]);
  if (!rows.length) {
    throw new ApiError('NOT_FOUND', '课程不存在');
  }
  if (rows[0].teacher_uid !== uid) {
    throw new ApiError('FORBIDDEN', '无权访问该课程');
  }
  return rows[0];
}

const MEMBER_SELECT = `
  SELECT e.id AS enrollment_id, e.joined_at, e.joined_class_id, e.student_id,
         s.sno, s.name, cl.name AS class_name,
         r.score, sh.status AS sheet_status
    FROM enrollments e
    JOIN students s ON s.id = e.student_id
    JOIN classes cl ON cl.id = e.joined_class_id
    LEFT JOIN scoresheets sh
           ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
    LEFT JOIN score_rows r
           ON r.sheet_id = sh.id AND r.student_id = e.student_id`;

function toMemberView(row) {
  return {
    enrollmentId: row.enrollment_id,
    studentId: row.student_id,
    sno: row.sno,
    name: row.name,
    classId: row.joined_class_id,
    className: row.class_name,
    joinedAt: fmtDateTime(row.joined_at),
    // 拍板：member VM 带 score 与所在分组成绩单状态，页面照原型显示「草稿 88.5」（契约 §5 已同步）
    hasScore: row.score !== null && row.score !== undefined,
    score: row.score === null || row.score === undefined ? null : Number(row.score),
    sheetStatus: row.sheet_status || null
  };
}

/* ---------- S13/S14 成员列表（classId 过滤 = 分组筛选 + 分页） ---------- */
router.get('/', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    await requireOwnedCourse(courseId, req.user.uid);

    const classId = String(req.query.classId ?? '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));

    const where = ['e.course_id = ?'];
    const params = [courseId];
    if (classId) {
      where.push('e.joined_class_id = ?');
      params.push(classId);
    }
    const whereSql = 'WHERE ' + where.join(' AND ');

    const [countRows, rows] = await Promise.all([
      query(`SELECT COUNT(*) AS n FROM enrollments e ${whereSql}`, params),
      query(`${MEMBER_SELECT} ${whereSql} ORDER BY s.sno LIMIT ? OFFSET ?`,
        [...params, pageSize, (page - 1) * pageSize])
    ]);

    sendOk(res, { list: rows.map(toMemberView), total: Number(countRows[0].n) });
  } catch (err) {
    next(err);
  }
});

/* ---------- S13 按班批量加入（整批一事务，幂等：已在课程的进 skipped） ---------- */
router.post('/batch', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    await requireOwnedCourse(courseId, req.user.uid);

    const classId = String(req.body?.classId ?? '').trim();
    if (!classId) {
      throw new ApiError('EMPTY', '请选择要加入的班级', { field: 'classId' });
    }
    const clsRows = await query('SELECT id, name FROM classes WHERE id = ? LIMIT 1', [classId]);
    if (!clsRows.length) {
      throw new ApiError('NOT_FOUND', '班级不存在', { field: 'classId' });
    }

    // Q04（未决）：目标分组成绩单已确认 → 整批拒绝、不写任何数据（S13-AC-05 技术阻断，非业务结论）
    const confirmedRows = await query(
      "SELECT id FROM scoresheets WHERE course_id = ? AND class_id = ? AND status = 'confirmed' LIMIT 1",
      [courseId, classId]
    );
    if (confirmedRows.length) {
      throw new ApiError('IN_USE', '该分组成绩已确认，暂不支持调整成员', { classId });
    }

    // 成员是「操作那一刻」的快照：只插入当下未加入的学生，之后该班新招的学生不会自动进来（S13-AC-04）
    const all = await query('SELECT id, sno, name FROM students WHERE class_id = ? ORDER BY sno', [classId]);
    const joined = await query('SELECT student_id FROM enrollments WHERE course_id = ?', [courseId]);
    const joinedSet = new Set(joined.map((r) => r.student_id));
    const toAdd = all.filter((s) => !joinedSet.has(s.id));
    const skipped = all
      .filter((s) => joinedSet.has(s.id))
      .map((s) => ({ sno: s.sno, name: s.name, reason: 'ALREADY_JOINED' }));

    // 整批一个事务：任一条失败全部回滚，不出现半批（INV-10 精神）
    if (toAdd.length) {
      await withTx(async (conn) => {
        for (const s of toAdd) {
          await conn.query(
            'INSERT INTO enrollments (id, course_id, student_id, joined_class_id) VALUES (?, ?, ?, ?)',
            [`en_${courseId}_${s.sno}`, courseId, s.id, classId]
          );
        }
      });
    }

    sendOk(res, { added: toAdd.length, skipped },
      toAdd.length ? `已加入 ${toAdd.length} 名成员` : '没有需要加入的学生');
  } catch (err) {
    next(err);
  }
});

/* ---------- S14 单独加入（按学生当前班级归组，已加入 → DUPLICATE） ---------- */
router.post('/', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    await requireOwnedCourse(courseId, req.user.uid);

    const studentId = String(req.body?.studentId ?? '').trim();
    if (!studentId) {
      throw new ApiError('EMPTY', '请提供要加入的学生', { field: 'studentId' });
    }

    const stuRows = await query(
      `SELECT s.id, s.sno, s.name, s.class_id, cl.name AS class_name
         FROM students s JOIN classes cl ON cl.id = s.class_id
        WHERE s.id = ? LIMIT 1`,
      [studentId]
    );
    if (!stuRows.length) {
      throw new ApiError('NOT_FOUND', '查无此学生', { field: 'studentId' });
    }
    const stu = stuRows[0];

    const dup = await query(
      'SELECT id FROM enrollments WHERE course_id = ? AND student_id = ? LIMIT 1',
      [courseId, studentId]
    );
    if (dup.length) {
      throw new ApiError('DUPLICATE', `学生 ${stu.sno} ${stu.name} 已在该课程中`, { field: 'studentId' });
    }

    // Q04（未决）：该生将落入的分组已确认 → 拒绝且不写数据（S14-AC-04 技术阻断）
    const confirmedRows = await query(
      "SELECT id FROM scoresheets WHERE course_id = ? AND class_id = ? AND status = 'confirmed' LIMIT 1",
      [courseId, stu.class_id]
    );
    if (confirmedRows.length) {
      throw new ApiError('IN_USE', '该分组成绩已确认，暂不支持调整成员', { classId: stu.class_id });
    }

    const enrollmentId = `en_${courseId}_${stu.sno}`;
    await query(
      'INSERT INTO enrollments (id, course_id, student_id, joined_class_id) VALUES (?, ?, ?, ?)',
      [enrollmentId, courseId, studentId, stu.class_id]
    );

    sendOk(res, {
      item: {
        enrollmentId,
        studentId,
        sno: stu.sno,
        name: stu.name,
        classId: stu.class_id,
        className: stu.class_name,
        joinedAt: fmtDateTime(new Date()),
        hasScore: false,
        score: null,
        sheetStatus: null
      }
    }, '已加入课程');
  } catch (err) {
    next(err);
  }
});

/* ---------- S15 移除成员（先查成绩再查确认，账号与班级档案不动） ---------- */
router.delete('/:enrollmentId', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    await requireOwnedCourse(courseId, req.user.uid);

    const enrollmentId = String(req.params.enrollmentId || '');
    const rows = await query(
      'SELECT id, student_id, joined_class_id FROM enrollments WHERE id = ? AND course_id = ? LIMIT 1',
      [enrollmentId, courseId]
    );
    if (!rows.length) {
      throw new ApiError('NOT_FOUND', '成员记录不存在');
    }
    const eng = rows[0];

    // 第一道：任一成绩单里有非空分数（0 分也算有成绩）→ 拒绝（S15-AC-03）
    const [scoredRow] = await query(
      `SELECT COUNT(*) AS n
         FROM score_rows r
         JOIN scoresheets sh ON sh.id = r.sheet_id
        WHERE sh.course_id = ? AND r.student_id = ? AND r.score IS NOT NULL`,
      [courseId, eng.student_id]
    );
    const scoredSheets = Number(scoredRow.n);
    if (scoredSheets > 0) {
      throw new ApiError('IN_USE', '该生已有成绩记录，请先清空该生成绩后再移除', { scoredSheets });
    }

    // 第二道：所在分组成绩单已最终确认（S15-AC-04）
    const confirmedRows = await query(
      "SELECT id FROM scoresheets WHERE course_id = ? AND class_id = ? AND status = 'confirmed' LIMIT 1",
      [courseId, eng.joined_class_id]
    );
    if (confirmedRows.length) {
      throw new ApiError('IN_USE', '该生所在分组成绩单已最终确认，不能移除成员', { classId: eng.joined_class_id });
    }

    await query('DELETE FROM enrollments WHERE id = ?', [enrollmentId]);
    // 空分组不残留：分组由 joined_class_id 聚合而成，末位成员移除后自然不再出现（S15-AC-02）
    sendOk(res, null, '已移出课程');
  } catch (err) {
    next(err);
  }
});

export default router;
