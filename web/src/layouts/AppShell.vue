<script setup>
/* ============================================================
 * AppShell —— 应用外壳（侧边栏 + 顶栏 + 内容出口）
 * 所有业务页共用；导航按角色渲染，换账号不残留上一角色的痕迹
 * ============================================================ */
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useSession } from '../stores/session.js';
import { pageTitle } from '../stores/pageTitle.js';
import AppModal from '../components/AppModal.vue';
import PasswordModal from '../components/PasswordModal.vue';

const route = useRoute();
const router = useRouter();
const session = useSession();
const pageOverride = pageTitle.current;

/* 导航表：教师 4 项、学生 1 项（与原型侧边栏一致） */
const NAV = {
  teacher: [
    { key: 'courses', label: '我的课程', to: '/courses', icon: 'book' },
    { key: 'classes', label: '班级与学生', to: '/classes', icon: 'users' },
    { key: 'scores', label: '成绩录入', to: '/scores', icon: 'edit' },
    { key: 'stats', label: '课程统计', to: '/stats', icon: 'chart' }
  ],
  student: [
    { key: 'my-scores', label: '我的成绩', to: '/my-scores', icon: 'chart' }
  ]
};

const nav = computed(() => NAV[session.user?.role] || []);
const active = computed(() => route.meta.nav || '');
// 页面覆写优先（pageTitle store），路由 meta 静态值兜底；路由变化时清掉上一个页面的覆写
const title = computed(() => pageOverride.title || route.meta.title || '');
const sub = computed(() => pageOverride.sub || route.meta.sub || '');
watch(() => route.path, () => pageTitle.reset());

const roleText = computed(() =>
  session.user?.role === 'teacher' ? '教师' : '学生'
);
const avatarText = computed(() => (session.user?.name || '?').slice(0, 1));

/* 线性图标（统一 24 视框、1.7 描边、圆头，与原型一致） */
const ICONS = {
  book: ['M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z', 'M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5'],
  users: ['M2.8 19c.6-3.3 3.1-5.2 6.2-5.2s5.6 1.9 6.2 5.2', 'M16.4 5.4a3.2 3.2 0 0 1 0 6.2', 'M18 13.9c2 .7 3.3 2.4 3.6 5.1'],
  edit: ['M12 20h8', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z'],
  chart: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2']
};

/* 退出：二次确认（S02 要求会话结束时给确认） */
const askLogout = ref(false);
const loggingOut = ref(false);
/* 修改密码弹窗（S24）：入口在底部头像区，教师/学生通用 */
const showPwd = ref(false);

async function doLogout() {
  loggingOut.value = true;
  await session.logout();
  loggingOut.value = false;
  askLogout.value = false;
  // from=logout 让登录页显示「已安全退出」确认卡（S02）
  router.replace({ path: '/login', query: { from: 'logout' } });
}
</script>

<template>
  <div class="layout">
    <aside class="side">
      <div class="brand">
        <div class="brand-mark">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z" />
            <path d="M8 8h8M8 12h5" />
          </svg>
        </div>
        <div class="brand-txt">
          <b>学生成绩管理系统</b>
          <i>{{ roleText }}工作台</i>
        </div>
      </div>

      <nav class="nav">
        <router-link
          v-for="item in nav"
          :key="item.key"
          :to="item.to"
          class="nav-item"
          :class="{ on: active === item.key }"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path v-for="(d, i) in ICONS[item.icon]" :key="i" :d="d" />
          </svg>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="side-foot">
        <button class="who" type="button" title="点击修改密码" @click="showPwd = true">
          <div class="avatar">{{ avatarText }}</div>
          <div class="who-txt">
            <b>{{ session.user?.name }}</b>
            <i>{{ session.user?.role === 'teacher' ? (session.user?.title || '教师') : ('学号 ' + session.user?.sno) }}</i>
          </div>
          <svg class="who-edit" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20h8" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z" />
          </svg>
        </button>
        <button class="logout" @click="askLogout = true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 17l5-5-5-5M20 12H9M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7" />
          </svg>
          退出登录
        </button>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="tb-left">
          <h1>{{ title }}</h1>
          <p v-if="sub">{{ sub }}</p>
        </div>
        <div class="tb-right">
          <!-- 顶栏身份胶囊：桌面是展示件，手机上兼做改密入口（侧边栏收起后的替代路径） -->
          <button class="tb-who" type="button" title="点击修改密码" @click="showPwd = true">
            <span class="dot"></span>{{ session.user?.name }} · {{ roleText }}
          </button>
          <!-- 手机端专用：底部标签栏不含退出，登出收进顶栏 -->
          <button class="tb-logout" type="button" aria-label="退出登录" @click="askLogout = true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <path d="M15 17l5-5-5-5M20 12H9M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7" />
            </svg>
          </button>
        </div>
      </header>
      <main class="content">
        <router-view />
      </main>
    </div>

    <AppModal
      v-if="askLogout"
      title="退出登录"
      confirm-text="确认退出"
      :busy="loggingOut"
      @confirm="doLogout"
      @cancel="askLogout = false"
    >
      退出后需要重新输入账号和口令才能进入系统，未保存的录入内容会丢失。
    </AppModal>

    <PasswordModal v-if="showPwd" @close="showPwd = false" />
  </div>
</template>

<style scoped>
.layout { display: flex; height: 100vh; overflow: hidden; }

/* ---------- 侧边栏 ---------- */
.side {
  width: var(--side-w); flex: 0 0 var(--side-w);
  background: var(--c-soft);
  border-right: 1px solid var(--c-line);
  display: flex; flex-direction: column;
  padding: 22px 14px 16px;
}
.brand { display: flex; gap: 10px; align-items: center; padding: 0 8px 24px; }
.brand-mark {
  width: 38px; height: 38px; flex: 0 0 38px; border-radius: 11px;
  background: linear-gradient(135deg, #EE9077, #D9674A);
  color: #fff; display: flex; align-items: center; justify-content: center;
  box-shadow: 0 4px 12px rgba(200, 95, 70, .28);
}
.brand-txt b { display: block; font-size: 14px; line-height: 1.3; letter-spacing: .2px; }
.brand-txt i { display: block; font-size: 10.5px; color: var(--c-ink-3); font-style: normal; letter-spacing: 1.2px; margin-top: 3px; }

.nav { display: flex; flex-direction: column; gap: 4px; }
.nav-item {
  display: flex; align-items: center; gap: 11px;
  padding: 10px 12px; border-radius: var(--r-md);
  color: var(--c-ink-2); font-size: 13.5px;
  transition: .16s;
}
.nav-item:hover { background: #F6EDE5; color: var(--c-ink); }
.nav-item.on { background: var(--c-primary-soft); color: var(--c-primary-ink); font-weight: 600; }

.side-foot { margin-top: auto; border-top: 1px solid var(--c-line); padding-top: 14px; }
/* 头像区整块可点（S24 修改密码入口）：按钮语义 + 悬停浅橙底 */
.who {
  display: flex; gap: 9px; align-items: center; width: 100%;
  padding: 0 6px 12px; margin: 0;
  background: none; border: none; text-align: left;
  cursor: pointer; border-radius: var(--r-md); transition: .16s;
}
.who:hover { background: #F6EDE5; }
.who:hover .who-edit { opacity: 1; }
.avatar {
  width: 32px; height: 32px; flex: 0 0 32px; border-radius: 50%;
  background: #EBD9CB; color: #9A6B4F;
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 700;
}
.who-txt b { display: block; font-size: 13px; }
.who-txt i { display: block; font-size: 11px; color: var(--c-ink-3); font-style: normal; margin-top: 1px; }
.who-txt { flex: 1; min-width: 0; }
.who-edit { color: var(--c-ink-3); opacity: 0; transition: .16s; flex-shrink: 0; }
.logout {
  display: flex; align-items: center; gap: 8px; width: 100%;
  padding: 8px 10px; border-radius: var(--r-md);
  font-size: 12.5px; color: var(--c-ink-2); transition: .16s;
}
.logout:hover { background: var(--c-err-soft); color: var(--c-err); }

/* ---------- 主区 ---------- */
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.topbar {
  height: var(--topbar-h); flex: 0 0 var(--topbar-h);
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 var(--page-pad);
  background: rgba(250, 245, 240, .86);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--c-line);
}
.tb-left h1 { font-size: 19px; font-weight: 700; letter-spacing: .2px; }
.tb-left p { font-size: 11.5px; color: var(--c-ink-3); margin-top: 2px; }
.tb-right {
  display: flex; align-items: center; gap: 8px;
}
.tb-who {
  display: flex; align-items: center; gap: 6px;
  font-size: 12px; color: var(--c-ink-2);
  background: var(--c-card); border: 1px solid var(--c-line);
  padding: 6px 12px; border-radius: var(--r-pill);
  transition: .16s;
}
.tb-who:hover { background: #FEFBF8; color: var(--c-ink); }
/* 退出图标按钮：桌面隐藏（侧边栏已有），手机端显示 */
.tb-logout {
  display: none;
  width: 34px; height: 34px; border-radius: var(--r-md);
  align-items: center; justify-content: center;
  color: var(--c-ink-2);
  background: var(--c-card); border: 1px solid var(--c-line);
  transition: .16s;
}
.tb-logout:hover { background: var(--c-err-soft); color: var(--c-err); }
.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c-ok); }

.content { flex: 1; overflow-y: auto; min-width: 0; }

@media (max-width: 900px) {
  .side { width: 64px; flex-basis: 64px; padding: 18px 8px; }
  .brand-txt, .nav-item span, .who-txt, .logout { display: none; }
  .brand { justify-content: center; padding: 0 0 18px; }
  .nav-item { justify-content: center; }
}

/* 手机端：侧边栏转底部标签栏，登出/改密收进顶栏 */
@media (max-width: 480px) {
  .side {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 100;
    width: 100%; flex: none;
    flex-direction: row;
    padding: 6px 10px env(safe-area-inset-bottom);
    background: var(--c-card);
    border-right: none; border-top: 1px solid var(--c-line);
    box-shadow: 0 -4px 12px rgba(59, 50, 48, .06);
  }
  .brand, .side-foot { display: none; }
  .nav { flex-direction: row; flex: 1; gap: 2px; }
  .nav-item {
    flex: 1; flex-direction: column; gap: 3px;
    justify-content: center; padding: 7px 0;
  }
  .nav-item span { display: block; font-size: 10.5px; letter-spacing: 0; }
  /* 选中态去底色只留橙色，贴合底栏标签惯例 */
  .nav-item.on { background: none; }
  .tb-left p { display: none; }
  .tb-logout { display: flex; }
  /* 内容区给底部标签栏让位 */
  .content { padding-bottom: calc(64px + env(safe-area-inset-bottom)); }
}
</style>
