/* ============================================================
 * http.js —— 统一请求入口
 * 页面不许直接 fetch，一律走这里，保证 token、错误码、超时处理一致
 * ============================================================ */
const TOKEN_KEY = 'gpa_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}
export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

/** 业务异常：code 取值见 docs/用户故事与验收-AI规格.md §4.1 */
export class ApiError extends Error {
  constructor(code, message, details = null, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

function buildUrl(path, query) {
  const url = '/api' + path;
  if (!query) return url;
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return qs ? `${url}?${qs}` : url;
}

/**
 * @param {string} path   形如 '/courses'
 * @param {object} options  { method, body, query }
 * @returns {Promise<any>} 直接返回后端 data 字段
 */
export async function request(path, { method = 'GET', body, query } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    // 后端没起、断网都会走到这里：必须与「业务失败」区分开，页面才能给「重试」
    throw new ApiError('NETWORK', '网络异常，请检查后端是否已启动后重试');
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok || !payload || payload.ok === false) {
    const code = payload?.code || (res.status === 401 ? 'UNAUTHORIZED' : 'NETWORK');
    throw new ApiError(code, payload?.message || '请求失败，请稍后重试', payload?.details, res.status);
  }

  return payload.data;
}

/**
 * 下载文件（S25 导出 CSV）：成功路径是文件流，错误路径仍是 JSON 信封
 * 与 request() 同一套 token / 错误码处理，只是成功时不解析 JSON
 * @param {string} path     形如 '/courses/:id/sheet/export'
 * @param {object} query    查询串，如 { classId }
 * @param {string} filename 保存文件名（前端已知课程代码与班级名，不依赖 Content-Disposition）
 */
export async function downloadFile(path, query, filename) {
  const headers = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(buildUrl(path, query), { headers });
  } catch {
    throw new ApiError('NETWORK', '网络异常，请检查后端是否已启动后重试');
  }

  const ct = res.headers.get('content-type') || '';
  if (!res.ok || ct.includes('application/json')) {
    let payload = null;
    try { payload = await res.json(); } catch { payload = null; }
    const code = payload?.code || (res.status === 401 ? 'UNAUTHORIZED' : 'NETWORK');
    throw new ApiError(code, payload?.message || '导出失败，请稍后重试', payload?.details, res.status);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const http = {
  get: (path, query) => request(path, { query }),
  post: (path, body, query) => request(path, { method: 'POST', body, query }),
  put: (path, body, query) => request(path, { method: 'PUT', body, query }),
  patch: (path, body, query) => request(path, { method: 'PATCH', body, query }),
  del: (path, query) => request(path, { method: 'DELETE', query })
};
