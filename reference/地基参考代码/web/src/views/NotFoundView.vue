<script setup>
import { useRouter } from 'vue-router';
import { useSession } from '../stores/session.js';

const router = useRouter();
const session = useSession();

function goHome() {
  router.replace(session.user ? session.homePath() : '/login');
}
</script>

<template>
  <div class="full">
    <div class="box">
      <div class="code">404</div>
      <h1>没有找到这个页面</h1>
      <p>地址可能输错了，或者这个页面已经不在当前位置。</p>
      <div class="acts">
        <button class="btn btn-primary" @click="goHome">回到首页</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.full { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; background: var(--c-bg); }
.box { width: 440px; max-width: 100%; text-align: center; background: var(--c-card); border: 1px solid var(--c-line); border-radius: var(--r-card); padding: 44px 36px; box-shadow: var(--sh-card); }
.code { font-size: 46px; font-weight: 700; color: var(--c-ink-3); letter-spacing: 2px; font-family: var(--font-num); }
h1 { font-size: 19px; margin-top: 6px; }
p { font-size: 13px; color: var(--c-ink-2); margin-top: 12px; }
.acts { margin-top: 24px; }
</style>
