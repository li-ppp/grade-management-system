<script setup>
/* ============================================================
 * ForbiddenView —— 403 越权被拒（M6，照 X-01 原型重写）
 * 带外壳呈现（路由在 AppShell children 下）；未登录会被守卫先拦去登录。
 * 文案照原型：「403 · 该请求已被拒绝」+ 四张信息卡 + 说明卡；
 * 「当前身份」「返回按钮」按角色动态（教师 返回我的课程 / 学生 返回我的成绩）。
 * ============================================================ */
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useSession } from '../stores/session.js';

const route = useRoute();
const router = useRouter();
const session = useSession();

const roleLabel = computed(() => (session.user?.role === 'teacher' ? '教师' : '学生'));
const homeLabel = computed(() => (session.user?.role === 'teacher' ? '返回我的课程' : '返回我的成绩'));

function goHome() {
  router.replace(session.user ? session.homePath() : '/login');
}
</script>

<template>
  <div class="page">
    <!-- 提示条卡 -->
    <section class="card fb-banner">
      <div class="fb-main">
        <b>403 · 该请求已被拒绝</b>
        <p>你当前的登录身份没有访问该页面的权限。请求已被服务器拒绝，页面不会泄露任何数据。</p>
      </div>
      <button class="btn btn-primary" @click="goHome">{{ homeLabel }}</button>
    </section>

    <!-- 四张信息卡 -->
    <div class="fb-cards">
      <div class="fcard"><span>谁被拒</span><b class="mono">403</b></div>
      <div class="fcard"><span>拒绝原因</span><b>身份越界</b></div>
      <div class="fcard"><span>当前身份</span><b class="fb-role">{{ roleLabel }}</b></div>
      <div class="fcard"><span>处理结果</span><b class="fb-denied">已拒绝</b></div>
    </div>

    <!-- 说明卡 -->
    <section class="card fb-note">
      <b>为什么会看到这个页面</b>
      <p>
        系统按登录身份限定可访问范围。当你直接输入地址或错误链接跳转到范围之外的页面时，
        服务器不会返回任何数据，只给出这一提示；返回你自己的页面即可继续。
      </p>
    </section>
  </div>
</template>

<style scoped>
.fb-banner {
  display: flex; align-items: center; gap: 16px;
  padding: 18px 24px;
  background: linear-gradient(135deg, #FBEFE4, var(--c-card));
}
.fb-main { min-width: 0; }
.fb-main b { font-size: 16px; font-weight: 700; color: var(--c-ink); }
.fb-main p { margin: 4px 0 0; font-size: 12.5px; color: var(--c-ink-2); line-height: 1.7; }
.fb-banner .btn { margin-left: auto; flex-shrink: 0; }

.fb-cards {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px;
  margin-top: 18px;
}
.fcard {
  border: 1px solid var(--c-line); border-radius: var(--r-md);
  background: var(--c-card); padding: 14px 18px;
  display: flex; flex-direction: column; gap: 5px;
}
.fcard span { font-size: 11.5px; color: var(--c-ink-3); }
.fcard b { font-size: 17px; font-weight: 700; color: var(--c-ink); }
.fcard .mono { font-family: var(--font-num); letter-spacing: 1px; }
.fb-role { color: var(--c-warn); }
.fb-denied { color: var(--c-err); }

.fb-note { margin-top: 18px; padding: 16px 22px; }
.fb-note b { display: block; font-size: 13px; color: var(--c-ink); }
.fb-note p { margin: 4px 0 0; font-size: 12px; color: var(--c-ink-2); line-height: 1.8; }

@media (max-width: 900px) {
  .fb-cards { grid-template-columns: repeat(2, 1fr); }
  .fb-banner { flex-direction: column; align-items: stretch; }
  .fb-banner .btn { margin-left: 0; }
}
</style>
