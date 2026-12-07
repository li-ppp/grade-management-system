/* ============================================================
 * auth.js —— 会话层：我是谁 / 什么角色 / 能不能进
 * 登录态放 sessionStorage：关掉标签页即退出
 * ============================================================ */

const SESS_KEY = 'gpa_session';

const Auth = {
  /* 登录：返回 {ok, msg, user} */
  login(login, pwd) {
    login = String(login || '').trim();
    pwd = String(pwd || '').trim();

    if (!login || !pwd) return { ok: false, msg: '登录名和口令都不能为空' };

    const acc = DB.accountByLogin(login);
    // 统一提示，不告诉对方"账号存在但密码错"
    if (!acc || acc.pwd !== pwd) {
      return { ok: false, msg: '登录名或口令不正确' };
    }

    const user = {
      uid: acc.uid, login: acc.login, role: acc.role,
      name: acc.name, sno: acc.sno || null, classId: acc.classId || null,
      loginAt: Date.now()
    };
    try {
      sessionStorage.setItem(SESS_KEY, JSON.stringify(user));
    } catch (e) {
      return { ok: false, msg: '浏览器阻止了本地存储，请用本地服务器打开本页' };
    }
    return { ok: true, user };
  },

  current() {
    try {
      const s = sessionStorage.getItem(SESS_KEY);
      if (!s) return null;
      const u = JSON.parse(s);
      // 账号可能已被删除 → 会话失效
      return DB.accountByUid(u.uid) ? u : null;
    } catch (e) { return null; }
  },

  /* 守卫：没登录就踢回登录页，并把来路记下来 */
  requireLogin() {
    const u = this.current();
    if (!u) {
      sessionStorage.removeItem(SESS_KEY);
      location.replace(this.root() + 'login.html?from=' +
        encodeURIComponent(location.pathname.split('/').pop() + location.search));
      return null;
    }
    return u;
  },

  /* 角色守卫 */
  requireRole(role) {
    const u = this.requireLogin();
    if (!u) return null;
    if (u.role !== role) {
      location.replace(this.root() + (u.role === 'teacher' ? 'courses.html' : 'my-scores.html'));
      return null;
    }
    return u;
  },

  logout() {
    try { sessionStorage.removeItem(SESS_KEY); } catch (e) {}
    location.replace(this.root() + 'login.html');
  },

  /* 页面都在同一层，root 为空；留口子便于以后放子目录 */
  root() { return ''; },

  /* 角色默认落点 */
  homeOf(role) {
    return role === 'teacher' ? 'courses.html' : 'my-scores.html';
  }
};

window.Auth = Auth;
