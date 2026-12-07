/* ============================================================
 * respond.js —— 统一返回码与响应信封
 *
 * 约定：所有接口都返回 { ok, code, message, data }
 * 前端只认 code（不解析 message 文案做判断），HTTP 状态码仅供调试与网关使用。
 * code 与 docs/用户故事与验收-AI规格.md §4.1 完全一致。
 * ============================================================ */

/** 返回码 → HTTP 状态码 */
const HTTP_OF = {
  OK: 200,
  EMPTY: 400,
  INVALID: 422,
  UNAUTHORIZED: 401,
  BAD_CREDENTIALS: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  DUPLICATE: 409,
  CONFLICT: 409,
  IN_USE: 409,
  STORAGE: 500,
  NETWORK: 500
};

/**
 * 业务异常。路由里直接 throw，由 errorMiddleware 统一转响应。
 * 例：throw new ApiError('IN_USE', '该班级下还有学生，不能删除', { studentCount: 3 })
 */
export class ApiError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
  }
}

export function sendOk(res, data = null, message = '操作成功') {
  res.status(200).json({ ok: true, code: 'OK', message, data });
}

/** 全局错误处理：必须放在所有路由之后注册 */
export function errorMiddleware(err, req, res, _next) {
  if (err instanceof ApiError) {
    const status = HTTP_OF[err.code] || 400;
    return res.status(status).json({
      ok: false,
      code: err.code,
      message: err.message,
      details: err.details
    });
  }

  // 数据库唯一键冲突兜底：哪怕路由忘了检查，也不要把 500 抛给前端
  if (err && err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      ok: false,
      code: 'DUPLICATE',
      message: '该记录已存在，请检查是否重复提交',
      details: null
    });
  }

  console.error('[未处理异常]', err);
  res.status(500).json({
    ok: false,
    code: 'STORAGE',
    message: '服务器内部错误，请稍后重试',
    details: null
  });
}

/** 404：路径不存在（与「查询结果为空」是两件事） */
export function notFoundMiddleware(req, res) {
  res.status(404).json({
    ok: false,
    code: 'NOT_FOUND',
    message: `接口不存在：${req.method} ${req.originalUrl}`,
    details: null
  });
}
