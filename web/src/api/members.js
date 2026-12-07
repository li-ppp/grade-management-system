/* ============================================================
 * api/members.js —— 课程成员端点（M3）
 * 只做「方法名 → 端点」映射；业务判断一律在后端
 * ============================================================ */
import { http } from './http.js';

export const memberApi = {
  list: (courseId, classId, page, pageSize) =>
    http.get(`/courses/${courseId}/members`, { classId, page, pageSize }),
  batchAdd: (courseId, classId) => http.post(`/courses/${courseId}/members/batch`, { classId }),
  add: (courseId, studentId) => http.post(`/courses/${courseId}/members`, { studentId }),
  remove: (courseId, enrollmentId) => http.del(`/courses/${courseId}/members/${enrollmentId}`)
};
