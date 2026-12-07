/* ============================================================
 * login-api.js —— 统一请求入口
 * 页面只调用 LoginAPI.submit({username, password})，拿一个 Promise：
 *   { ok, code, message, user }
 * code：OK | EMPTY | BAD_CREDENTIALS | NETWORK | STORAGE
 * 只有这里能比对账号密码、只有这里能写登录态
 * ============================================================ */

const LoginAPI = (function () {
  const SESS_KEY = 'gpa_session';   // 与 auth.js 同一会话键，其它页面可直接识别本次登录
  const DELAY = 700;                // 模拟网络往返耗时

  let failNext = false;             // 演练开关：让下一次请求失败

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function findAccount(username) {
    const key = String(username || '').trim().toLowerCase();
    const list = window.MOCK_ACCOUNTS || [];
    return list.find(function (a) {
      return String(a.username).toLowerCase() === key;
    }) || null;
  }

  /* 名册里还有这个账号就沿用它真实的 uid，
     这样登录后的会话能被 auth.js 的页面守卫认出来 */
  function resolveUid(acc) {
    try {
      if (window.DB && DB.accountByLogin) {
        const live = DB.accountByLogin(acc.username);
        if (live) return live.uid;
      }
    } catch (e) { /* 名册不可用时退回账号自带的 uid */ }
    return acc.uid;
  }

  /* ===== 统一提交入口 ===== */
  async function submit(input) {
    const username = String((input && input.username) || '').trim();
    const password = String((input && input.password) || '').trim();

    await sleep(DELAY);             // 等待期间页面显示"提交中"

    // 1) 模拟获取失败：只失败一次，恢复后可直接重试
    if (failNext) {
      failNext = false;
      return {
        ok: false, code: 'NETWORK',
        message: '请求失败：网络异常，没有取到登录结果。请检查网络后重试。'
      };
    }

    // 2) 必填（页面已逐字段校验，这里再兜一层）
    if (!username || !password) {
      return { ok: false, code: 'EMPTY', message: '用户名和密码都不能为空。' };
    }

    // 3) 账号比对：不区分用户名大小写，密码区分大小写
    const acc = findAccount(username);
    if (!acc || acc.password !== password) {
      return {
        ok: false, code: 'BAD_CREDENTIALS',
        message: '用户名或密码不正确，请重新输入。'
      };
    }

    // 4) 成功：写会话，返回用户信息（欢迎页显示用户名）
    const user = {
      uid: resolveUid(acc),
      login: acc.username,
      role: acc.role,
      name: acc.name,
      title: acc.title || null,
      sno: acc.sno || null,
      classId: acc.classId || null,
      loginAt: Date.now()
    };

    try {
      sessionStorage.setItem(SESS_KEY, JSON.stringify(user));
    } catch (e) {
      return {
        ok: false, code: 'STORAGE',
        message: '浏览器阻止了本地存储，无法记住登录状态，请用本地服务器打开本页。'
      };
    }
    return { ok: true, code: 'OK', message: '登录成功。', user: user };
  }

  return {
    DELAY: DELAY,
    submit: submit,
    request: submit,                       // 别名，语义更直白

    /* 演练：设置"模拟获取失败" */
    setFailNext: function (v) { failNext = !!v; },
    willFail: function () { return failNext; },

    /* 读会话 / 清会话（欢迎页用它做守卫和退出） */
    session: function () {
      try {
        const s = sessionStorage.getItem(SESS_KEY);
        return s ? JSON.parse(s) : null;
      } catch (e) { return null; }
    },
    clear: function () {
      try { sessionStorage.removeItem(SESS_KEY); } catch (e) {}
    }
  };
})();

window.LoginAPI = LoginAPI;
