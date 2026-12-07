/* ============================================================
 * api/sheets.js —— 成绩单端点（M4）
 * 只做「方法名 → 端点」映射；业务判断一律在后端
 * ============================================================ */
import { http, downloadFile } from './http.js';

export const sheetApi = {
  get: (courseId, classId) => http.get(`/courses/${courseId}/sheet`, { classId }),
  save: (courseId, classId, payload) => http.put(`/courses/${courseId}/sheet`, payload, { classId }),
  confirm: (courseId, classId, payload) => http.post(`/courses/${courseId}/sheet/confirm`, payload, { classId }),
  /* S25 导出：文件流不走信封，用 downloadFile；文件名由调用方拼（课程代码-班级名） */
  exportCsv: (courseId, classId, filename) => downloadFile(`/courses/${courseId}/sheet/export`, { classId }, filename)
};
