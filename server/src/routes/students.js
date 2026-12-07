/* ============================================================
 * routes/students.js —— 学生目录（M2：S03 查找 / S07 建档即建号 / S08 资料与转班 / S09 条件删除）
 * 硬边界：本路由绝不写 enrollments / scoresheets / score_rows
 * 0 分是有效分数：判空一律 score IS NULL
 * ============================================================ */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, withTx } from '../db.js';
import { ApiError, sendOk } from '../utils/respond.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('teacher'));

const SNO_RE = /^\d{8,12}$/;
const INITIAL_PWD = '123456';

function toStudentView(row) {
  return {
    id: row.id,
    sno: row.sno,
    name: row.name,
    classId: row.class_id,
    className: row.class_name ?? null,
    login: row.login ?? row.sno,
    uid: row.uid
  };
}

/* ---------- S03 学生列表（classId 过滤 + 学号/姓名关键词 + 分页） ---------- */
router.get('/', async (req, res, next) => {
  try {
    const classId = String(req.query.classId ?? '').trim();
    const keyword = String(req.query.keyword ?? '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));

    const where = [];
    const params = [];
    if (classId) {
      where.push('s.class_id = ?');
      params.push(classId);
    }
    if (keyword) {
      where.push('(s.sno LIKE ? OR s.name LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`);
    }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

    // M6 优化：带 courseId 时逐行附带 enrolled（是否已在该课程成员中），
    // 供「单独加入」候选置灰，替代前端全量拉成员反查。
    // 注意占位符顺序：enrolled 的 ? 在 SELECT 列表（先于 WHERE 的 ?），参数必须放在最前
    const courseId = String(req.query.courseId ?? '').trim();
    const enrolledSelect = courseId
      ? `, EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.course_id = ?) AS enrolled`
      : '';
    const enrolledParams = courseId ? [courseId] : [];

    const [countRows, rows] = await Promise.all([
      query(`SELECT COUNT(*) AS n FROM students s ${whereSql}`, params),
      query(
        `SELECT s.id, s.sno, s.name, s.class_id, s.uid, u.login, c.name AS class_name${enrolledSelect}
           FROM students s
           JOIN classes c ON c.id = s.class_id
           JOIN users u ON u.id = s.uid
           ${whereSql}
          ORDER BY s.sno
          LIMIT ? OFFSET ?`,
        [...enrolledParams, ...params, pageSize, (page - 1) * pageSize]
      )
    ]);

    sendOk(res, {
      list: rows.map((r) => ({
        ...toStudentView(r),
        // 仅 courseId 查询时携带（契约 §3 可选字段）
        ...(courseId ? { enrolled: Number(r.enrolled) === 1 } : {})
      })),
      total: Number(countRows[0].n)
    });
  } catch (err) {
    next(err);
  }
});

/* ---------- S07 添加学生（档案 + 账号同一事务，INV-06） ---------- */
router.post('/', async (req, res, next) => {
  try {
    const sno = String(req.body?.sno ?? '').trim();
    const name = String(req.body?.name ?? '').trim();
    const classId = String(req.body?.classId ?? '').trim();

    if (!sno || !name || !classId) {
      const field = !sno ? 'sno' : !name ? 'name' : 'classId';
      throw new ApiError('EMPTY', '学号、姓名与所属班级都要填写', { field });
    }
    if (!SNO_RE.test(sno)) {
      throw new ApiError('INVALID', '学号须为 8–12 位数字', { field: 'sno' });
    }
    if (name.length > 20) {
      throw new ApiError('INVALID', '姓名最多 20 字', { field: 'name' });
    }

    const cls = await query('SELECT id, name FROM classes WHERE id = ? LIMIT 1', [classId]);
    if (!cls.length) {
      throw new ApiError('NOT_FOUND', '所属班级不存在', { field: 'classId' });
    }

    // 登录名即学号：users.login 全局唯一，这里查重即学号查重
    const dup = await query('SELECT id FROM users WHERE login = ? LIMIT 1', [sno]);
    if (dup.length) {
      throw new ApiError('DUPLICATE', `学号 ${sno} 已被使用`, { field: 'sno' });
    }

    const uid = 'acc_' + sno;
    const stuId = 'stu_' + sno;
    const pwdHash = bcrypt.hashSync(INITIAL_PWD, 10);

    // 任一条失败整体回滚：不会出现「有档案没账号」或「有账号没档案」（INV-06）
    const created = await withTx(async (conn) => {
      await conn.query(
        'INSERT INTO users (id, login, password_hash, role, name, sno, class_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [uid, sno, pwdHash, 'student', name, sno, classId]
      );
      await conn.query(
        'INSERT INTO students (id, sno, name, class_id, uid) VALUES (?, ?, ?, ?, ?)',
        [stuId, sno, name, classId, uid]
      );
      return { sno, name, classId, className: cls[0].name };
    });

    sendOk(res, {
      item: { id: stuId, sno: created.sno, name: created.name, classId, className: created.className, uid },
      account: { login: sno, initialPassword: INITIAL_PWD }
    }, '学生已添加');
  } catch (err) {
    next(err);
  }
});

/* ---------- S08 修改学生资料（姓名 / 学号 / 转班） ---------- */
router.patch('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id || '');
    const name = req.body?.name === undefined ? undefined : String(req.body.name).trim();
    const sno = req.body?.sno === undefined ? undefined : String(req.body.sno).trim();
    const classId = req.body?.classId === undefined ? undefined : String(req.body.classId).trim();

    const rows = await query('SELECT id, sno, name, class_id, uid FROM students WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) {
      throw new ApiError('NOT_FOUND', '学生不存在');
    }
    const stu = rows[0];

    if (name !== undefined && !name) {
      throw new ApiError('EMPTY', '请输入姓名', { field: 'name' });
    }
    if (name !== undefined && name.length > 20) {
      throw new ApiError('INVALID', '姓名最多 20 字', { field: 'name' });
    }
    if (sno !== undefined && sno !== stu.sno) {
      if (!SNO_RE.test(sno)) {
        throw new ApiError('INVALID', '学号须为 8–12 位数字', { field: 'sno' });
      }
      // 登录名即学号：users.login 全局唯一，这里查重即新学号查重
      const dup = await query('SELECT id FROM users WHERE login = ? AND id <> ? LIMIT 1', [sno, stu.uid]);
      if (dup.length) {
        throw new ApiError('DUPLICATE', `学号 ${sno} 已被其他学生使用`, { field: 'sno' });
      }
    }
    if (classId !== undefined && classId !== stu.class_id) {
      const cls = await query('SELECT id FROM classes WHERE id = ? LIMIT 1', [classId]);
      if (!cls.length) {
        throw new ApiError('NOT_FOUND', '目标班级不存在', { field: 'classId' });
      }
    }

    const newName = name !== undefined ? name : stu.name;
    const newSno = sno !== undefined ? sno : stu.sno;
    const newClassId = classId !== undefined ? classId : stu.class_id;

    // id 是稳定内部标识（enrollments / score_rows 都引用它）：改学号只动业务键 sno
    // 与登录名 users.login，students.id / users.id / students.uid 一律保持原值，
    // 历史选课与成绩引用不受影响（INV-02）
    await withTx(async (conn) => {
      await conn.query('UPDATE students SET sno = ?, name = ?, class_id = ? WHERE id = ?',
        [newSno, newName, newClassId, id]);
      await conn.query('UPDATE users SET login = ?, sno = ?, name = ?, class_id = ? WHERE id = ?',
        [newSno, newSno, newName, newClassId, stu.uid]);
    });

    const after = await query(
      `SELECT s.id, s.sno, s.name, s.class_id, s.uid, u.login, c.name AS class_name
         FROM students s
         JOIN classes c ON c.id = s.class_id
         JOIN users u ON u.id = s.uid
        WHERE s.id = ?`,
      [id]
    );
    sendOk(res, { item: toStudentView(after[0]) }, '学生资料已更新');
  } catch (err) {
    next(err);
  }
});

/* ---------- S09 删除学生（先查成绩与选课，账号档案同删） ---------- */
router.delete('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id || '');
    const rows = await query('SELECT id, sno, name, uid FROM students WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) {
      throw new ApiError('NOT_FOUND', '学生不存在');
    }
    const stu = rows[0];

    // 第一道：任何成绩单里有非空分数（0 分也是分数，score IS NULL 才是未录入）
    const [scoredRow] = await query(
      `SELECT COUNT(DISTINCT sh.course_id) AS n
         FROM score_rows r
         JOIN scoresheets sh ON sh.id = r.sheet_id
        WHERE r.student_id = ? AND r.score IS NOT NULL`,
      [id]
    );
    const scoredCount = Number(scoredRow.n);
    if (scoredCount > 0) {
      throw new ApiError('IN_USE',
        `删除被拒绝：该学生已有 ${scoredCount} 门课程存在成绩记录。为防止历史成绩失去归属，本次删除已取消。`,
        { scoredCourses: scoredCount });
    }

    // 第二道（S09-AC-02「已加入课程」）：还没成绩但已在课程分组里
    const [engRow] = await query('SELECT COUNT(*) AS n FROM enrollments WHERE student_id = ?', [id]);
    const engCount = Number(engRow.n);
    if (engCount > 0) {
      throw new ApiError('IN_USE',
        `删除被拒绝：该学生已加入 ${engCount} 门课程，请先将其移出课程。`,
        { enrollmentCount: engCount });
    }

    // 显式两条 DELETE（先子后父），同一事务；不依赖级联方向，规则变化也稳
    await withTx(async (conn) => {
      await conn.query('DELETE FROM students WHERE id = ?', [id]);
      await conn.query('DELETE FROM users WHERE id = ?', [stu.uid]);
    });

    sendOk(res, null, '学生已删除');
  } catch (err) {
    next(err);
  }
});

export default router;
