/* ============================================================
 * routes/me.js —— 学生本人数据（M5：S21 查询本人最终成绩）
 * 挂载在 /api/me，requireAuth + requireRole('student')。
 * 硬规则：
 *   · 只查本人行（INV-08）：条件用 session 里的 uid，不接受任何 studentId 入参
 *   · 未确认的课程对象不出现 score / confirmedAt 键（INV-04）——不是给 null，
 *     是键都不存在，前端因此不可能把草稿分数渲染出来
 *   · className 取 enrollments.joined_class_id 对应班级（INV-02），
 *     学生转班后历史卡不变；禁止用 students.class_id
 * ============================================================ */
import { Router } from 'express';
import { query } from '../db.js';
import { sendOk } from '../utils/respond.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('student'));

function fmtDateTime(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* GET /api/me/scores —— 本人已加入课程与最终成绩 */
router.get('/scores', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT e.course_id, c.code, c.name AS course_name,
              cl.name AS class_name, t.name AS teacher_name,
              s.status, s.confirmed_at, r.score
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         JOIN classes cl ON cl.id = e.joined_class_id
         JOIN users t    ON t.id = c.teacher_uid
         LEFT JOIN scoresheets s ON s.course_id = e.course_id AND s.class_id = e.joined_class_id
         LEFT JOIN score_rows  r ON r.sheet_id = s.id AND r.student_id = e.student_id
        WHERE e.student_id = (SELECT id FROM students WHERE uid = ? LIMIT 1)
        ORDER BY c.code`,
      [req.user.uid]
    );

    const list = rows.map((r) => {
      const item = {
        courseId: r.course_id,
        courseCode: r.code,
        courseName: r.course_name,
        // 加入时班级：JOIN 的是 joined_class_id 对应的 classes，不是 students.class_id（INV-02）
        className: r.class_name,
        teacherName: r.teacher_name,
        status: r.status || 'draft'
      };
      // 条件加字段：只有确认过的对象才带分数与公布时间（INV-04；0 分也要如实带上，INV-01）
      if (item.status === 'confirmed') {
        item.score = Number(r.score);
        item.confirmedAt = fmtDateTime(r.confirmed_at);
      }
      return item;
    });

    sendOk(res, { list });
  } catch (err) {
    next(err);
  }
});

export default router;
