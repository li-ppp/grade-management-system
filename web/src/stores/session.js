/* ============================================================
 * stores/session.js —— 登录态
 * 唯一持有「当前是谁」的地方；页面读这里，不要自己读 localStorage
 * ============================================================ */
import { defineStore } from 'pinia';
import { getToken, setToken, clearToken } from '../api/http.js';
import { authApi } from '../api/auth.js';

/** 角色落地页：教师 → 我的课程，学生 → 我的成绩（S01b） */
export function homeOf(role) {
  return role === 'student' ? '/my-scores' : '/courses';
}

export const useSession = defineStore('session', {
  state: () => ({
    user: null,
    ready: false,    // 是否已尝试恢复过会话（防止每次跳转都打 /auth/me）
    restoring: false
  }),

  getters: {
    isLoggedIn: (s) => !!s.user,
    isTeacher: (s) => s.user?.role === 'teacher',
    isStudent: (s) => s.user?.role === 'student'
  },

  actions: {
    /** 刷新页面后用本地 token 换回身份 */
    async restore() {
      if (this.ready || this.restoring) return this.user;
      this.restoring = true;
      try {
        if (!getToken()) {
          this.user = null;
          return null;
        }
        const data = await authApi.me();
        this.user = data.user;
        return this.user;
      } catch (err) {
        // 令牌失效就清掉；网络问题保留令牌，让用户重试而不是被迫重新登录
        if (err.code === 'UNAUTHORIZED') clearToken();
        this.user = null;
        return null;
      } finally {
        this.ready = true;
        this.restoring = false;
      }
    },

    async login(username, password) {
      const data = await authApi.login(username, password);
      setToken(data.token);
      this.user = data.user;
      this.ready = true;
      // 新会话建立，S02 退出确认卡随之作废
      sessionStorage.removeItem('gpa_last_user');
      return data.user;
    },

    async logout() {
      // S02 退出确认卡快照：只允许账号名与角色显示名两个字段，
      // 姓名/学号/班级/uid/token 都属于「本人数据」，一律不落（S02-AC-01 边界）
      if (this.user) {
        sessionStorage.setItem('gpa_last_user', JSON.stringify({
          login: this.user.login,
          roleLabel: this.user.role === 'teacher' ? '教师' : '学生'
        }));
      }
      try {
        await authApi.logout();
      } catch {
        // 令牌可能已过期，退出照常完成（S02：本地必须清干净）
      }
      clearToken();
      this.user = null;
      this.ready = true;
    },

    homePath() {
      return homeOf(this.user?.role);
    }
  }
});
