/* ============================================================
 * stores/pageTitle.js —— 顶栏标题的页面级覆写（M6 优化）
 * AppShell 的 title/sub 优先取这里；路由 meta 是静态兜底。
 * 页面在拿到异步数据后写覆盖值（如课程详情的「数据结构 · CS101」），
 * onUnmounted / 离开路由时必须 reset，避免残留到下一个页面。
 * ============================================================ */
import { reactive } from 'vue';

const state = reactive({ title: '', sub: '' });

export const pageTitle = {
  set(title, sub = '') {
    state.title = title || '';
    state.sub = sub || '';
  },
  reset() {
    state.title = '';
    state.sub = '';
  },
  get current() {
    return state;
  }
};
