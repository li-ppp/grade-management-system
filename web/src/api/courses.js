/* ============================================================
 * api/courses.js —— 课程相关端点（M1 列表/新建/统计；M3 详情/删除）
 * 只做「方法名 → 端点」映射；业务判断一律在后端
 * ============================================================ */
import { http } from './http.js';

export const courseApi = {
  list: () => http.get('/courses'),
  create: (payload) => http.post('/courses', payload),
  stats: (id) => http.get(`/courses/${id}/stats`),
  detail: (id) => http.get(`/courses/${id}`),
  remove: (id) => http.del(`/courses/${id}`)
};
