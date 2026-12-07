/* ============================================================
 * api/students.js —— 学生相关端点（M2）
 * 只做「方法名 → 端点」映射；业务判断一律在后端
 * ============================================================ */
import { http } from './http.js';

export const studentApi = {
  list: (params) => http.get('/students', params),
  create: (payload) => http.post('/students', payload),
  update: (id, payload) => http.patch(`/students/${id}`, payload),
  remove: (id) => http.del(`/students/${id}`)
};
