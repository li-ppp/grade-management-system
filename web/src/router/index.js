/* ============================================================
 * router/index.js —— 路由与访问守卫
 *
 * 约定：
 *   meta.roles  → 允许进入的角色；不写表示登录即可
 *   meta.nav    → 侧边栏高亮项（AppShell 用）
 *   meta.title  → 顶栏标题 / 浏览器标题
 *   meta.sub    → 顶栏右侧说明文字
 * 不在路由里做数据预取，页面自己 onMounted 拉数据（便于处理加载失败态）
 * ============================================================ */
import { createRouter, createWebHistory } from 'vue-router';
import { defineComponent } from 'vue';
import { useSession, homeOf } from '../stores/session.js';

import AppShell from '../layouts/AppShell.vue';
import LoginView from '../views/LoginView.vue';

/* 业务页懒加载：按角色切分 chunk，学生端不下载教师端代码（首屏仅保留登录页） */
const CoursesView = () => import('../views/CoursesView.vue');
const CourseCreateView = () => import('../views/CourseCreateView.vue');
const ClassesView = () => import('../views/ClassesView.vue');
const CourseDetailView = () => import('../views/CourseDetailView.vue');
const ScoresView = () => import('../views/ScoresView.vue');
const StatsView = () => import('../views/StatsView.vue');
const MyScoresView = () => import('../views/MyScoresView.vue');
const ForbiddenView = () => import('../views/ForbiddenView.vue');
const NotFoundView = () => import('../views/NotFoundView.vue');

/* '/' 的占位：真正的落点由守卫按角色决定 */
const Blank = defineComponent({ render: () => null });

const routes = [
  {
    path: '/login',
    name: 'login',
    component: LoginView,
    meta: { public: true, title: '登录' }
  },

  /* ---- 带外壳的业务页（教师 4 项 / 学生 1 项） ---- */
  {
    path: '/',
    component: AppShell,
    children: [
      { path: '', name: 'root', component: Blank },

      {
        path: 'courses',
        name: 'courses',
        component: CoursesView,
        meta: { nav: 'courses', title: '我的课程', sub: '教师 · 仅本人课程', roles: ['teacher'] }
      },
      {
        path: 'courses/new',
        name: 'course-create',
        component: CourseCreateView,
        meta: { nav: 'courses', title: '新建课程', sub: '教师 · 创建后不可修改', roles: ['teacher'] }
      },
      {
        path: 'courses/:id',
        name: 'course-detail',
        component: CourseDetailView,
        meta: { nav: 'courses', title: '课程详情', sub: '教师 · 课程成员以「加入时班级」分组', roles: ['teacher'] }
      },
      {
        path: 'classes',
        name: 'classes',
        component: ClassesView,
        meta: { nav: 'classes', title: '班级与学生', sub: '教师 · 全体共同维护', roles: ['teacher'] }
      },
      {
        path: 'scores',
        name: 'scores',
        component: ScoresView,
        meta: { nav: 'scores', title: '成绩录入', sub: '教师 · 按「课程 + 班级」录入并确认', roles: ['teacher'] }
      },
      {
        path: 'stats',
        name: 'stats',
        component: StatsView,
        meta: { nav: 'stats', title: '课程统计', sub: '口径：未录入不计为 0 分', roles: ['teacher'] }
      },
      {
        path: 'my-scores',
        name: 'my-scores',
        component: MyScoresView,
        meta: { nav: 'my-scores', title: '我的成绩', sub: '学生 · 仅本人', roles: ['student'] }
      },
      {
        /* 403 带外壳（X-01 原型在侧边栏 + 顶栏内呈现）；未登录会先被守卫拦去登录 */
        path: '403',
        name: 'forbidden',
        component: ForbiddenView,
        meta: { title: '无权访问', sub: '按登录身份限定可访问范围' }
      }
    ]
  },

  { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView, meta: { title: '页面不存在' } }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
});

router.beforeEach(async (to) => {
  const session = useSession();
  await session.restore();

  // 根路径 → 按角色落到各自首页（教师 我的课程 / 学生 我的成绩）
  if (to.name === 'root') {
    return session.user ? homeOf(session.user.role) : '/login';
  }

  if (to.meta.public) {
    // 已登录就不用再看登录页
    if (session.user && to.name === 'login') return homeOf(session.user.role);
    return true;
  }

  if (!session.user) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  // 角色不符 → 403，而不是静默跳走（用户需要知道发生了什么）
  const roles = to.meta.roles;
  if (roles && !roles.includes(session.user.role)) {
    return { name: 'forbidden', query: { from: to.fullPath } };
  }

  return true;
});

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · 学生成绩管理系统` : '学生成绩管理系统';
});

export default router;
