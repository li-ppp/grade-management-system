<script setup>
/* ============================================================
 * AppModal —— 通用对话框（二次确认、表单弹层都复用它）
 * 用法：
 *   <AppModal title="删除班级" confirm-text="删除" danger :busy="loading"
 *             @confirm="onConfirm" @cancel="show = false">内容</AppModal>
 * 规则：点遮罩与 Esc 等同「取消」；busy 时禁止关闭，避免中断请求
 * ============================================================ */
import { onMounted, onUnmounted } from 'vue';

const props = defineProps({
  title: { type: String, default: '提示' },
  confirmText: { type: String, default: '确定' },
  cancelText: { type: String, default: '取消' },
  danger: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  wide: { type: Boolean, default: false },
  hideFooter: { type: Boolean, default: false }
});
const emit = defineEmits(['confirm', 'cancel']);

function cancel() {
  if (props.busy) return;
  emit('cancel');
}

function onKey(e) {
  if (e.key === 'Escape') cancel();
}

onMounted(() => document.addEventListener('keydown', onKey));
onUnmounted(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <Teleport to="body">
    <div class="mask" @click.self="cancel">
      <div class="dialog" :class="{ wide }" role="dialog" aria-modal="true">
        <header class="dlg-head">
          <h3>{{ title }}</h3>
          <button class="close" :disabled="busy" aria-label="关闭" @click="cancel">×</button>
        </header>
        <div class="dlg-body"><slot /></div>
        <footer v-if="!hideFooter" class="dlg-foot">
          <button class="btn" :disabled="busy" @click="cancel">{{ cancelText }}</button>
          <button
            class="btn"
            :class="danger ? 'btn-danger' : 'btn-primary'"
            :disabled="busy"
            @click="emit('confirm')"
          >
            <span v-if="busy" class="spinner"></span>{{ busy ? '处理中…' : confirmText }}
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mask {
  position: fixed; inset: 0; z-index: 1000;
  background: rgba(59, 50, 48, .42);
  display: flex; align-items: center; justify-content: center;
  padding: 24px;
  animation: fade .16s ease;
}
.dialog {
  width: 420px; max-width: 100%; max-height: 86vh;
  background: var(--c-card); border-radius: var(--r-card);
  box-shadow: var(--sh-pop);
  display: flex; flex-direction: column;
  animation: pop .18s ease;
}
.dialog.wide { width: 620px; }
.dlg-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 18px 22px 14px;
}
.dlg-head h3 { font-size: 16px; font-weight: 700; }
.close { font-size: 22px; line-height: 1; color: var(--c-ink-3); padding: 0 4px; }
.close:hover { color: var(--c-ink); }
.dlg-body { padding: 0 22px 8px; font-size: 13.5px; color: var(--c-ink-2); line-height: 1.75; overflow-y: auto; }
.dlg-foot {
  display: flex; justify-content: flex-end; gap: 10px;
  padding: 16px 22px 20px;
}
@keyframes fade { from { opacity: 0; } }
@keyframes pop { from { opacity: 0; transform: translateY(8px) scale(.98); } }

/* 手机端：弹窗贴底呈抽屉式，操作按钮等宽易点 */
@media (max-width: 480px) {
  .mask { padding: 0; align-items: flex-end; }
  .dialog { width: 100%; max-height: 92vh; border-radius: 18px 18px 0 0; animation: sheet .18s ease; }
  .dlg-head { padding: 14px 16px 10px; }
  .dlg-body { padding: 0 16px 8px; }
  .dlg-foot { padding: 12px 16px calc(14px + env(safe-area-inset-bottom)); }
  .dlg-foot .btn { flex: 1; }
}
@keyframes sheet { from { opacity: 0; transform: translateY(10px); } }
</style>
