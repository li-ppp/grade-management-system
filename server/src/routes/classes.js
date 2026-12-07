/* ============================================================
 * routes/classes.js —— 班级目录（M2：S03 查找 / S04 新建 / S05 重命名 / S06 删除保护）
 * 结构照 routes/auth.js 范本；整模块教师限定
 * ============================================================ */
import { Router } from 'express';
import { query } from '../db.js';
import { ApiError, sendOk } from '../utils/respond.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('teacher'));

function toClassView(row) {
  return {
    id: row.id,
    name: row.name,
    dept: row.dept ?? null,
    grade: row.grade ?? null,
    studentCount: Number(row.student_count) || 0
  };
}

/* ---------- S03 班级列表（keyword 名称模糊 + 每班学生数） ---------- */
router.get('/', async (req, res, next) => {
  try {
    const keyword = String(req.query.keyword ?? '').trim();
    const rows = await query(
      `SELECT c.id, c.name, c.dept, c.grade,
              (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count
         FROM classes c
        ${keyword ? 'WHERE c.name LIKE ?' : ''}
        ORDER BY c.id`,
      keyword ? [`%${keyword}%`] : []
    );
    sendOk(res, { list: rows.map(toClassView), total: rows.length });
  } catch (err) {
    next(err);
  }
});

/* ---------- S04 新建班级 ---------- */
router.post('/', async (req, res, next) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const dept = String(req.body?.dept ?? '').trim();
    const grade = String(req.body?.grade ?? '').trim();

    if (!name) {
      throw new ApiError('EMPTY', '请输入班级名称', { field: 'name' });
    }
    if (name.length > 30) {
      throw new ApiError('INVALID', '班级名称最多 30 字', { field: 'name' });
    }

    const dup = await query('SELECT id FROM classes WHERE name = ? LIMIT 1', [name]);
    if (dup.length) {
      throw new ApiError('DUPLICATE', `班级名称「${name}」已存在`, { field: 'name' });
    }

    // 编号 cls_ + 两位序号（MAX+1）。并发撞主键时由 respond.js 的 ER_DUP_ENTRY
    // 兜底转 409 DUPLICATE：教师重试即得下一号，不会产生半成品
    const [maxRow] = await query(
      "SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) AS n FROM classes WHERE id LIKE 'cls%'"
    );
    const id = 'cls_' + String(Number(maxRow?.n || 0) + 1).padStart(2, '0');

    await query('INSERT INTO classes (id, name, dept, grade) VALUES (?, ?, ?, ?)',
      [id, name, dept || null, grade || null]);

    sendOk(res, { item: { id, name, dept: dept || null, grade: grade || null, studentCount: 0 } }, '班级已创建');
  } catch (err) {
    next(err);
  }
});

/* ---------- S05 重命名班级（只改显示名，历史分组与成绩不动） ---------- */
router.patch('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id || '');
    const name = String(req.body?.name ?? '').trim();

    const rows = await query('SELECT id, name, dept, grade FROM classes WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) {
      throw new ApiError('NOT_FOUND', '班级不存在', { field: 'name' });
    }
    if (!name) {
      throw new ApiError('EMPTY', '请输入班级名称', { field: 'name' });
    }
    if (name.length > 30) {
      throw new ApiError('INVALID', '班级名称最多 30 字', { field: 'name' });
    }

    // 与「其他班级」重名才拒绝；改回自己的原名是无害操作
    const dup = await query('SELECT id FROM classes WHERE name = ? AND id <> ? LIMIT 1', [name, id]);
    if (dup.length) {
      throw new ApiError('DUPLICATE', `班级名称「${name}」已被其他班级使用`, { field: 'name' });
    }

    await query('UPDATE classes SET name = ? WHERE id = ?', [name, id]);
    const after = await query(
      `SELECT c.id, c.name, c.dept, c.grade,
              (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count
         FROM classes c WHERE c.id = ?`,
      [id]
    );
    sendOk(res, { item: toClassView(after[0]) }, '班级已重命名');
  } catch (err) {
    next(err);
  }
});

/* ---------- S06 删除班级（两道删除保护，缺一不可） ---------- */
router.delete('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id || '');
    const rows = await query('SELECT id, name FROM classes WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) {
      throw new ApiError('NOT_FOUND', '班级不存在');
    }

    // 第一道：还有学生
    const [stuRow] = await query('SELECT COUNT(*) AS n FROM students WHERE class_id = ?', [id]);
    const stuCount = Number(stuRow.n);
    if (stuCount > 0) {
      throw new ApiError('IN_USE',
        `删除被拒绝：该班级仍有 ${stuCount} 名学生。为防止学生失去班级归属，本次删除已取消。`,
        { studentCount: stuCount });
    }

    // 第二道：人数为 0 但历史课程分组仍引用（enrollments.joined_class_id 永不迁移）
    const [engRow] = await query('SELECT COUNT(*) AS n FROM enrollments WHERE joined_class_id = ?', [id]);
    const engCount = Number(engRow.n);
    if (engCount > 0) {
      throw new ApiError('IN_USE',
        `删除被拒绝：该班级没有学生，但 ${engCount} 个历史课程分组在引用它。为防止历史成绩失去归属，本次删除已取消。`,
        { courseCount: engCount });
    }

    await query('DELETE FROM classes WHERE id = ?', [id]);
    sendOk(res, null, '班级已删除');
  } catch (err) {
    next(err);
  }
});

export default router;
