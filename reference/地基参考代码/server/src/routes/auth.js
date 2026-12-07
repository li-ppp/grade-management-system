/* ============================================================
 * routes/auth.js —— 登录与会话（S01a / S01b / S02）
 * 这是「路由写法范本」：其它模块照这个结构写
 *   Router → 参数校验 → ApiError 抛业务错误 → sendOk 返回
 * ============================================================ */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { ApiError, sendOk } from '../utils/respond.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = Router();

/** 账号行 → 前端视图模型（绝不含 password_hash） */
function toUserView(row) {
  return {
    uid: row.id,
    login: row.login,
    role: row.role,
    name: row.name,
    sno: row.sno ?? null,
    classId: row.class_id ?? null,
    title: row.title ?? null
  };
}

/* ---------- S01a 登录 ---------- */
router.post('/login', async (req, res, next) => {
  try {
    const username = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '').trim();

    // 空值单独给 EMPTY，让前端能做「字段级红字」
    if (!username || !password) {
      throw new ApiError('EMPTY', '请输入账号和口令');
    }

    const rows = await query('SELECT * FROM users WHERE login = ? LIMIT 1', [username]);
    const row = rows[0];

    // 账号不存在与口令错误返回同一句，避免账号枚举
    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      throw new ApiError('BAD_CREDENTIALS', '账号或口令不正确，请重新输入');
    }

    const user = toUserView(row);
    const token = signToken(user);
    sendOk(res, { token, user }, '登录成功');
  } catch (err) {
    next(err);
  }
});

/* ---------- S01b 当前身份（刷新页面后恢复会话） ---------- */
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [req.user.uid]);
    if (!rows.length) {
      // 账号被删除后，旧 token 不应继续可用（INV-06）
      throw new ApiError('UNAUTHORIZED', '账号已失效，请重新登录');
    }
    sendOk(res, { user: toUserView(rows[0]) });
  } catch (err) {
    next(err);
  }
});

/* ---------- S02 退出登录 ---------- */
router.post('/logout', requireAuth, (_req, res) => {
  // JWT 无状态：服务端不维护黑名单，由前端丢弃 token 完成退出
  sendOk(res, null, '已退出登录');
});

export default router;
