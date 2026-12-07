/* ============================================================
 * api/classes.js —— 班级相关端点（M2）
 * 只做「方法名 → 端点」映射；业务判断一律在后端
 * ============================================================ */
import { http } from './http.js';

export const classApi = {
  list: (keyword) => http.get('/classes', { keyword }),
  create: (payload) => http.post('/classes', payload),
  rename: (id, name) => http.patch(`/classes/${id}`, { name }),
  remove: (id) => http.del(`/classes/${id}`)
};
