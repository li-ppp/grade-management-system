/* ============================================================
 * auth.js —— 登录态中间件
 * 前端在 Authorization 头里带 Bearer <token>，这里解出 req.user
 * ============================================================ */
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { ApiError } from '../utils/respond.js';

/** 必须登录：解析 token，挂载 req.user */
export function requireAuth(req, _res, next) {
  const raw = req.headers.authorization || '';
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : null;

  if (!token) {
    return next(new ApiError('UNAUTHORIZED', '请先登录'));
  }

  try {
    const payload = jwt.verify(token, config.jwt.secret);
    // payload 只放必要字段，绝不放密码
    req.user = {
      uid: payload.uid,
      login: payload.login,
      role: payload.role,
      name: payload.name,
      sno: payload.sno ?? null,
      classId: payload.classId ?? null,
      title: payload.title ?? null
    };
    next();
  } catch {
    next(new ApiError('UNAUTHORIZED', '登录已失效，请重新登录'));
  }
}

/** 限定角色：requireRole('teacher') / requireRole('student') */
export function requireRole(role) {
  return (req, _res, next) => {
    if (!req.user) return next(new ApiError('UNAUTHORIZED', '请先登录'));
    if (req.user.role !== role) {
      // INV-07 / INV-08 的入口防线：越权一律 403，不泄露对方数据是否存在
      return next(new ApiError('FORBIDDEN', '无权访问该功能'));
    }
    next();
  };
}

/** 签发令牌 */
export function signToken(user) {
  return jwt.sign(
    {
      uid: user.uid,
      login: user.login,
      role: user.role,
      name: user.name,
      sno: user.sno ?? null,
      classId: user.classId ?? null,
      title: user.title ?? null
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}
