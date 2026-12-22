/* ============================================================
 * friendlyError —— 列表加载失败文案的统一取值
 * 此前 StatsView / CoursesView / ClassesView 各自内联同一三元：
 * 断网给操作建议，其余透传后端 message（规则：message 只作细节，不作标题）。
 * 其余视图存在带句号 / 附 err.status 的变体，属有意差异，不强行合并。
 * ============================================================ */
export function friendlyError(err) {
  return err?.code === 'NETWORK' ? '无法连接服务，请确认后端已启动' : err?.message;
}
