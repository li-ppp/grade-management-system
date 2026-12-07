<script setup>
/* ============================================================
 * ErrorRetry —— 统一失败态（M6）
 * 照原型「通用-加载失败与重试」：浅橙提示条卡 + 四张信息卡 + 说明卡。
 * 各页已验收的错误分类文案通过 message 传入（NETWORK → 无法连接服务…；
 * 5xx → 服务器返回 {status}；其它 → 后端 message），组件不吞文案；
 * 标题用各页原失败标题，只替换区块不换口径。
 * 空态与失败态视觉不同：空态灰底居中无红卡，这里整块是失败语义。
 * ============================================================ */
import { computed } from 'vue';

const props = defineProps({
  title: { type: String, required: true },   // 各页已验收的失败标题，如「课程列表读取失败」
  message: { type: String, required: true }, // 第一行文案，按错误类型由页面给出
  busy: { type: Boolean, default: false },   // 重试请求进行中
  compact: { type: Boolean, default: false } // 窄栏模式：只保留提示条 + 重新加载，无四卡与说明卡
});
defineEmits(['retry']);

/* 「可能原因」卡：从错误分类文案派生，不要求各页再传一份 */
const reason = computed(() => {
  if (props.message.includes('无法连接服务')) return '网络波动或服务未启动';
  if (props.message.includes('服务器返回')) return '服务器内部错误';
  return '服务返回错误信息';
});
</script>

<template>
  <section class="card fail-wrap">
    <!-- 提示条卡 -->
    <div class="fail-banner">
      <div class="fail-main">
        <b>{{ title }} · 请重试</b>
        <p>{{ message }}。你的数据不会因此丢失。</p>
      </div>
      <div class="fail-actions">
        <slot name="extra"></slot>
        <button class="btn btn-primary" :disabled="busy" @click="$emit('retry')">
          <span v-if="busy" class="spinner"></span>
          <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 5v14M5 12h14" />
          </svg>{{ busy ? '重新加载中…' : '重新加载' }}
        </button>
      </div>
    </div>

    <!-- 四张信息卡（窄栏模式省略） -->
    <div v-if="!compact" class="fail-cards">
      <div class="fcard"><span>状态</span><b>加载失败</b></div>
      <div class="fcard"><span>可能原因</span><b>{{ reason }}</b></div>
      <div class="fcard"><span>已保存数据</span><b class="fcard-ok">不受影响</b></div>
      <div class="fcard"><span>建议操作</span><b class="fcard-ok">重新加载</b></div>
    </div>

    <!-- 说明卡（窄栏模式省略） -->
    <div v-if="!compact" class="fail-note">
      <b>为什么会加载失败</b>
      <p>列表与详情数据来自服务器。网络波动、登录状态过期或服务暂时不可用都可能触发失败。
         你已暂存的草稿与已保存的成绩不会因为这次失败而丢失，重新加载即可继续。</p>
    </div>
  </section>
</template>

<style scoped>
.fail-wrap { padding: 0; overflow: hidden; }

.fail-banner {
  display: flex; align-items: center; gap: 16px;
  padding: 18px 24px;
  background: linear-gradient(135deg, #FBEFE4, var(--c-card));
}
.fail-main { min-width: 0; }
.fail-main b { font-size: 16px; font-weight: 700; color: var(--c-ink); }
.fail-main p { margin: 4px 0 0; font-size: 12.5px; color: var(--c-ink-2); line-height: 1.7; }
.fail-actions { margin-left: auto; display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.fail-actions .btn { display: inline-flex; align-items: center; gap: 6px; }

.fail-cards {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px;
  padding: 0 24px 14px;
}
.fcard {
  border: 1px solid var(--c-line); border-radius: var(--r-md);
  background: var(--c-card); padding: 12px 16px;
  display: flex; flex-direction: column; gap: 4px;
}
.fcard span { font-size: 11.5px; color: var(--c-ink-3); }
.fcard b { font-size: 15px; font-weight: 700; color: var(--c-ink); }
.fcard-ok { color: var(--c-warn); }

.fail-note {
  margin: 0 24px 18px; padding: 12px 16px;
  border-radius: var(--r-md);
  background: var(--c-soft); border: 1px solid var(--c-line);
}
.fail-note b { display: block; font-size: 13px; color: var(--c-ink); }
.fail-note p { margin: 4px 0 0; font-size: 12px; color: var(--c-ink-2); line-height: 1.8; }

@media (max-width: 900px) {
  .fail-cards { grid-template-columns: repeat(2, 1fr); }
  .fail-banner { flex-direction: column; align-items: stretch; }
  .fail-actions { margin-left: 0; justify-content: flex-end; }
}
</style>
