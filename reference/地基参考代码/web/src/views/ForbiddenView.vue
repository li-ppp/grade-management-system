<script setup>
/* 403：角色不符（不是「页面不存在」，也不是「没登录」） */
import { useRoute, useRouter } from 'vue-router';
import { useSession } from '../stores/session.js';

const route = useRoute();
const router = useRouter();
const session = useSession();

function goHome() {
  router.replace(session.user ? session.homePath() : '/login');
}
</script>

<template>
  <div class="full">
    <div class="box">
      <div class="code">403</div>
      <h1>当前身份无权访问这一页</h1>
      <p>
        你以 <b>{{ session.user?.name || '未登录' }}</b>
        （{{ session.user?.role === 'teacher' ? '教师' : '学生' }}）身份登录，
        而这一页属于另一类角色。
      </p>
      <p v-if="route.query.from" class="path mono">来源：{{ route.query.from }}</p>
      <div class="acts">
        <button class="btn btn-primary" @click="goHome">回到我的首页</button>
        <button class="btn" @click="router.back()">返回上一页</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.full { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; background: var(--c-bg); }
.box { width: 460px; max-width: 100%; text-align: center; background: var(--c-card); border: 1px solid var(--c-line); border-radius: var(--r-card); padding: 44px 36px; box-shadow: var(--sh-card); }
.code { font-size: 46px; font-weight: 700; color: var(--c-primary); letter-spacing: 2px; font-family: var(--font-num); }
h1 { font-size: 19px; margin-top: 6px; }
p { font-size: 13px; color: var(--c-ink-2); line-height: 1.8; margin-top: 12px; }
.path { background: var(--c-soft); border-radius: var(--r-sm); padding: 6px 10px; font-size: 11.5px; word-break: break-all; }
.acts { display: flex; gap: 10px; justify-content: center; margin-top: 24px; }
</style>
