/* ============================================================
 * shell.js —— 应用外壳：顶栏 + 侧边栏，一次写、所有页复用
 * 用法：const user = Auth.requireRole('teacher');
 *       const main = Shell.mount(user, 'courses', '我的课程', '副标题');
 * ============================================================ */

const Shell = {
  NAV: {
    teacher: [
      { key: 'courses', label: '我的课程', href: 'courses.html', icon: 'book' },
      { key: 'classes', label: '班级与学生', href: 'classes.html', icon: 'users' },
      { key: 'scores', label: '成绩录入', href: 'scores.html', icon: 'edit' },
      { key: 'stats', label: '课程统计', href: 'stats.html', icon: 'chart' }
    ],
    student: [
      { key: 'my-scores', label: '我的成绩', href: 'my-scores.html', icon: 'chart' }
    ]
  },

  ICON: {
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.8 19c.6-3.3 3.1-5.2 6.2-5.2s5.6 1.9 6.2 5.2"/><path d="M16.4 5.4a3.2 3.2 0 0 1 0 6.2"/><path d="M18 13.9c2 .7 3.3 2.4 3.6 5.1"/>',
    edit: '<path d="M12 20h8"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z"/>',
    chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>'
  },

  svg(k, size) {
    return '<svg width="' + (size || 18) + '" height="' + (size || 18) +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + this.ICON[k] + '</svg>';
  },

  mount(user, active, title, sub) {
    const nav = this.NAV[user.role] || [];
    const navHtml = nav.map(n =>
      '<a class="nav-item' + (n.key === active ? ' on' : '') + '" href="' + n.href + '">' +
        this.svg(n.icon) + '<span>' + n.label + '</span>' +
      '</a>').join('');

    const root = document.getElementById('app');
    root.innerHTML =
      '<div class="layout">' +
        '<aside class="side">' +
          '<div class="brand">' +
            '<div class="brand-mark">' + this.svg('book', 20) + '</div>' +
            '<div class="brand-txt"><b>学生成绩<br>管理系统</b><i>高校版</i></div>' +
          '</div>' +
          '<nav class="nav">' + navHtml + '</nav>' +
          '<div class="side-foot">' +
            '<div class="who">' +
              '<div class="avatar">' + UI.esc(user.name.slice(0, 1)) + '</div>' +
              '<div class="who-txt"><b>' + UI.esc(user.name) + '</b>' +
                '<i>' + (user.role === 'teacher' ? '任课教师' : '学生 · ' +
                  ((DB.classById(user.classId) || {}).name || '')) + '</i></div>' +
            '</div>' +
            '<button class="btn ghost sm block" id="btnLogout">退出登录</button>' +
          '</div>' +
        '</aside>' +
        '<div class="main">' +
          '<header class="topbar">' +
            '<div><h1>' + title + '</h1>' +
              (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div>' +
            '<div class="top-right">' +
              '<span class="role-chip ' + user.role + '">' +
                (user.role === 'teacher' ? '教师端' : '学生端') + '</span>' +
            '</div>' +
          '</header>' +
          '<div class="content" id="content"></div>' +
        '</div>' +
        '<div class="ui-toast-box" id="uiToast"></div>' +
      '</div>';

    document.getElementById('btnLogout').addEventListener('click', () => {
      UI.modal({
        title: '退出登录',
        desc: '退出后当前身份立即失效，需要重新输入登录名和口令。',
        body: '<p class="muted">已暂存的草稿不会丢失，重新登录后可继续录入。</p>',
        confirmText: '退出', tone: 'warn',
        onConfirm: () => Auth.logout()
      });
    });

    return document.getElementById('content');
  }
};

window.Shell = Shell;
