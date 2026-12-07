/* ============================================================
 * routes/sheets.js —— 成绩单（M4：S16 查看 / S17 暂存 / S19 确认）
 * 挂载在 /api/courses/:id/sheet，mergeParams 读 :id
 * 硬规则：
 *   · score IS NULL 才是未录入，0 是有效分（INV-01）
 *   · confirmed 后一律拒绝写（INV-03）
 *   · 每次写都校验 version，不符即 CONFLICT，不覆盖不合并（INV-05）
 *   · 一行非法整批不写（INV-10）
 * ============================================================ */
import { Router } from 'express';
import { query, withTx } from '../db.js';
import { ApiError, sendOk } from '../utils/respond.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router({ mergeParams: true });
router.use(requireAuth, requireRole('teacher'));

function fmtDateTime(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 课程存在且属于当前教师（INV-07） */
async function requireOwnedCourse(courseId, uid) {
  const rows = await query('SELECT id, teacher_uid FROM courses WHERE id = ? LIMIT 1', [courseId]);
  if (!rows.length) throw new ApiError('NOT_FOUND', '课程不存在');
  if (rows[0].teacher_uid !== uid) throw new ApiError('FORBIDDEN', '无权访问该课程的成绩');
}

/** classId 必填 + 班级存在（归属课程与班级两级都查） */
async function requireClassId(req) {
  const classId = String(req.query.classId ?? '').trim();
  if (!classId) throw new ApiError('EMPTY', '请选择班级', { field: 'classId' });
  const cls = await query('SELECT id FROM classes WHERE id = ? LIMIT 1', [classId]);
  if (!cls.length) throw new ApiError('NOT_FOUND', '班级不存在', { field: 'classId' });
  return classId;
}

/** 分数校验：返回 null 表示合法（存 NULL），否则返回 failure reason */
function scoreFailureReason(raw) {
  if (raw === null || raw === undefined || raw === '') return null; // 清空 → 存 NULL，不是 0（INV-01）
  const n = Number(raw);
  if (!Number.isFinite(n)) return '分数必须是数字';
  if (n < 0 || n > 100) return `分数 ${raw} 超出 0—100 的范围`;
  if (Math.round(n * 10) !== n * 10) return `分数 ${raw} 超过一位小数`;
  return null;
}

/** 读整份 sheet（rows 带学号姓名，按学号排序） */
async function readSheet(courseId, classId) {
  const sheets = await query(
    'SELECT id, course_id, class_id, status, version, confirmed_at FROM scoresheets WHERE course_id = ? AND class_id = ? LIMIT 1',
    [courseId, classId]
  );
  if (!sheets.length) return null;
  const sh = sheets[0];
  const rows = await query(
    `SELECT r.student_id, s.sno, s.name, r.score
       FROM score_rows r JOIN students s ON s.id = r.student_id
      WHERE r.sheet_id = ?
      ORDER BY s.sno`,
    [sh.id]
  );
  return {
    id: sh.id,
    courseId: sh.course_id,
    classId: sh.class_id,
    status: sh.status,
    version: Number(sh.version),
    confirmedAt: fmtDateTime(sh.confirmed_at),
    rows: rows.map((r) => ({
      studentId: r.student_id,
      sno: r.sno,
      name: r.name,
      score: r.score === null ? null : Number(r.score)
    }))
  };
}

/* ---------- S16 查看成绩单（GET 副作用：按需建单 + 同步行集合） ---------- */
router.get('/', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    const classId = await requireClassId(req);
    await requireOwnedCourse(courseId, req.user.uid);

    await withTx(async (conn) => {
      // 1. 没有成绩单就建（version 1，draft）
      let sheets = await conn.query(
        'SELECT id FROM scoresheets WHERE course_id = ? AND class_id = ? LIMIT 1 FOR UPDATE',
        [courseId, classId]
      );
      if (!sheets[0].length) {
        await conn.query(
          'INSERT INTO scoresheets (id, course_id, class_id, status, version) VALUES (?, ?, ?, ?, ?)',
          [`sh_${courseId}_${classId}`, courseId, classId, 'draft', 1]
        );
      }
      const sheetId = `sh_${courseId}_${classId}`;

      // 2. 按当前成员同步行集合：漏行的补 NULL，移出的删行（漏做会让后加入者躲过确认校验）
      const members = await conn.query(
        'SELECT student_id FROM enrollments WHERE course_id = ? AND joined_class_id = ?',
        [courseId, classId]
      );
      const memberIds = new Set(members[0].map((r) => r.student_id));
      const existing = await conn.query('SELECT student_id FROM score_rows WHERE sheet_id = ?', [sheetId]);
      const existingIds = new Set(existing[0].map((r) => r.student_id));

      for (const sid of memberIds) {
        if (!existingIds.has(sid)) {
          await conn.query('INSERT INTO score_rows (sheet_id, student_id, score) VALUES (?, ?, NULL)', [sheetId, sid]);
        }
      }
      for (const sid of existingIds) {
        if (!memberIds.has(sid)) {
          await conn.query('DELETE FROM score_rows WHERE sheet_id = ? AND student_id = ?', [sheetId, sid]);
        }
      }
    });

    const sheet = await readSheet(courseId, classId);
    sendOk(res, { sheet });
  } catch (err) {
    next(err);
  }
});

/* ---------- S17 暂存（行锁 → 状态 → 版本 → 整批校验 → 写入） ---------- */
router.put('/', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    const classId = await requireClassId(req);
    await requireOwnedCourse(courseId, req.user.uid);

    const version = Number(req.body?.version);
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!Number.isFinite(version)) {
      throw new ApiError('EMPTY', '缺少版本号，请刷新后重试');
    }

    await withTx(async (conn) => {
      // 1. 行锁：并发保存在这里排队，读到的一定是最新版本（INV-05）
      const sheets = await conn.query(
        'SELECT id, status, version FROM scoresheets WHERE course_id = ? AND class_id = ? LIMIT 1 FOR UPDATE',
        [courseId, classId]
      );
      if (!sheets[0].length) throw new ApiError('NOT_FOUND', '成绩单不存在，请刷新后重试');
      const sh = sheets[0][0];

      // 2. 已确认 → 一律拒绝（INV-03）
      if (sh.status === 'confirmed') {
        throw new ApiError('FORBIDDEN', '该班成绩已最终确认并公布，不能再修改');
      }
      // 3. 版本不符 → CONFLICT，绝不覆盖（S20）
      if (Number(sh.version) !== version) {
        throw new ApiError('CONFLICT', '成绩已被他人或另一窗口更新，请先查看最新结果', { latestVersion: Number(sh.version) });
      }

      // 4. 整批校验：任何一行非法就全部不写（INV-10）
      const fails = [];
      const memberRows = await conn.query('SELECT student_id FROM score_rows WHERE sheet_id = ?', [sh.id]);
      const known = new Set(memberRows[0].map((r) => r.student_id));
      const snoName = await conn.query(
        `SELECT s.id, s.sno, s.name FROM students s WHERE s.id IN (${rows.map(() => '?').join(',') || "''"})`,
        rows.map((r) => String(r?.studentId ?? ''))
      );
      const stuMap = new Map(snoName[0].map((s) => [s.id, s]));

      for (const row of rows) {
        const studentId = String(row?.studentId ?? '');
        const stu = stuMap.get(studentId);
        if (!known.has(studentId) || !stu) {
          fails.push({ studentId, sno: stu?.sno ?? '—', name: stu?.name ?? '—', reason: '学生不在该班级分组' });
          continue;
        }
        const reason = scoreFailureReason(row?.score);
        if (reason) {
          fails.push({ studentId, sno: stu.sno, name: stu.name, reason });
        }
      }
      if (fails.length) {
        throw new ApiError('INVALID', `有 ${fails.length} 名学生填写的分数不合法，本次不保存任何改动`, { failures: fails });
      }

      // 5. 写行（理论上行都在，INSERT 兜底防竞态）+ 6. 版本 +1
      for (const row of rows) {
        const score = row.score === '' || row.score === null || row.score === undefined ? null : Number(row.score);
        await conn.query(
          `INSERT INTO score_rows (sheet_id, student_id, score) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE score = VALUES(score)`,
          [sh.id, String(row.studentId), score]
        );
      }
      await conn.query('UPDATE scoresheets SET version = version + 1 WHERE id = ?', [sh.id]);
    });

    const sheet = await readSheet(courseId, classId);
    sendOk(res, { sheet }, '已暂存');
  } catch (err) {
    next(err);
  }
});

/* ---------- S19 最终确认（齐备校验按当前成员，指名到人） ---------- */
router.post('/confirm', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    const classId = await requireClassId(req);
    await requireOwnedCourse(courseId, req.user.uid);

    const version = Number(req.body?.version);
    if (!Number.isFinite(version)) {
      throw new ApiError('EMPTY', '缺少版本号，请刷新后重试');
    }

    await withTx(async (conn) => {
      const sheets = await conn.query(
        'SELECT id, status, version FROM scoresheets WHERE course_id = ? AND class_id = ? LIMIT 1 FOR UPDATE',
        [courseId, classId]
      );
      if (!sheets[0].length) throw new ApiError('NOT_FOUND', '成绩单不存在，请刷新后重试');
      const sh = sheets[0][0];
      if (sh.status === 'confirmed') {
        throw new ApiError('FORBIDDEN', '该班成绩已最终确认并公布，不能重复确认');
      }
      if (Number(sh.version) !== version) {
        throw new ApiError('CONFLICT', '成绩已被他人或另一窗口更新，请先查看最新结果', { latestVersion: Number(sh.version) });
      }

      // 齐备校验按「当前成员」而不是表里已有的行：行缺失视为未录入（S19-AC-03 防漏行）
      const members = await conn.query(
        `SELECT e.student_id, s.sno, s.name
           FROM enrollments e JOIN students s ON s.id = e.student_id
          WHERE e.course_id = ? AND e.joined_class_id = ?
          ORDER BY s.sno`,
        [courseId, classId]
      );
      const rowScores = await conn.query('SELECT student_id, score FROM score_rows WHERE sheet_id = ?', [sh.id]);
      const scoreMap = new Map(rowScores[0].map((r) => [r.student_id, r.score]));

      const fails = [];
      for (const m of members[0]) {
        const score = scoreMap.get(m.student_id);
        if (score === undefined || score === null) {
          fails.push({ studentId: m.student_id, sno: m.sno, name: m.name, reason: '成绩未录入' });
        }
      }
      if (fails.length) {
        throw new ApiError('INVALID', `本次确认未通过：该班仍有 ${fails.length} 名学生未录入成绩，整班维持未公布状态`,
          { failures: fails });
      }

      await conn.query(
        "UPDATE scoresheets SET status = 'confirmed', confirmed_at = NOW(), version = version + 1 WHERE id = ?",
        [sh.id]
      );
    });

    const sheet = await readSheet(courseId, classId);
    sendOk(res, { sheet }, '最终确认成功');
  } catch (err) {
    next(err);
  }
});

/* ---------- S25 导出成绩 CSV（仅已确认；文件流，错误仍走 JSON 信封） ---------- */
/** CSV 字段转义：含逗号/引号/换行的字段加引号，内部引号双写 */
function csvField(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

router.get('/export', async (req, res, next) => {
  try {
    const courseId = String(req.params.id || '');
    const classId = await requireClassId(req);
    await requireOwnedCourse(courseId, req.user.uid);

    // 课程/班级取名拼文件名（code 已统一大写存储）
    const course = (await query('SELECT code, name FROM courses WHERE id = ? LIMIT 1', [courseId]))[0];
    const cls = (await query('SELECT name FROM classes WHERE id = ? LIMIT 1', [classId]))[0];

    // 拍板（2026-12-02）：导出=公布后的存档动作，仅 confirmed 可导，与「学生端只看已公布」口径一致
    const sheets = await query(
      'SELECT id, status FROM scoresheets WHERE course_id = ? AND class_id = ? LIMIT 1',
      [courseId, classId]
    );
    if (!sheets.length || sheets[0].status !== 'confirmed') {
      throw new ApiError('FORBIDDEN', '该班成绩尚未最终确认，请先确认后导出');
    }

    const rows = await query(
      `SELECT s.sno, s.name, r.score
         FROM score_rows r JOIN students s ON s.id = r.student_id
        WHERE r.sheet_id = ?
        ORDER BY s.sno`,
      [sheets[0].id]
    );

    // UTF-8 BOM 让 Excel 直接打开不乱码；只保留列名行（拍板：不加说明行）
    const csv = '\uFEFF' + ['学号,姓名,分数']
      .concat(rows.map((r) => [r.sno, r.name, r.score === null ? '' : Number(r.score)].map(csvField).join(',')))
      .join('\r\n') + '\r\n';

    // Windows 文件名非法字符兜底替换
    const safe = (s) => String(s).replace(/[\\/:*?"<>|]/g, '_');
    const filename = `${safe(course.code)}-${safe(cls.name)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
});

export default router;
