<script setup>
/* ============================================================
 * PasswordModal —— 修改密码弹窗（S24，教师/学生通用）
 * 本地先做字段级校验（必填/规则/两次一致），服务端错误按字段回落显示；
 * 成功后点「完成」走 session.logout() 清 token 跳登录页（2026-12-02 拍板：
 * 改密后强制重登；服务端 JWT 无状态不动，D-09 维持风险记录）
 * ============================================================ */
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { authApi } from '../api/auth.js';
import { useSession } from '../stores/session.js';
import AppModal from './AppModal.vue';

const emit = defineEmits(['close']);
const router = useRouter();
const session = useSession();

const form = reactive({ oldPassword: '', newPassword: '', confirm: '' });
const errors = reactive({ oldPassword: '', newPassword: '', confirm: '' });
const busy = ref(false);
const done = ref(false);
const signingOut = ref(false);

/** 成功后统一出口：清 token、写退出快照（登录页「已安全退出」卡）、回登录页 */
async function finish() {
  if (signingOut.value) return;
  signingOut.value = true;
  try {
    await session.logout();
    // from=logout 让登录页显示「已安全退出」确认卡，与 AppShell 退出一致
    router.replace({ path: '/login', query: { from: 'logout' } });
  } finally {
    emit('close');
  }
}

function setErr(field, msg) { errors[field] = msg; }
function clearErrs() { errors.oldPassword = ''; errors.newPassword = ''; errors.confirm = ''; }

function validateLocal() {
  clearErrs();
  let ok = true;
  if (!form.oldPassword) { setErr('oldPassword', '请输入当前口令'); ok = false; }
  if (!form.newPassword) { setErr('newPassword', '请输入新口令'); ok = false; }
  else if (!/^[A-Za-z0-9]{6,20}$/.test(form.newPassword)) { setErr('newPassword', '新口令须为 6—20 位字母或数字'); ok = false; }
  else if (form.newPassword === form.oldPassword) { setErr('newPassword', '新口令不能与当前口令相同'); ok = false; }
  if (form.confirm !== form.newPassword) { setErr('confirm', '两次输入的新口令不一致'); ok = false; }
  return ok;
}

async function submit() {
  if (done.value) { finish(); return; }
  if (!validateLocal()) return;
  busy.value = true;
  try {
    await authApi.changePassword(form.oldPassword, form.newPassword);
    done.value = true;
  } catch (err) {
    // 服务端错误回落到对应字段；网络/未知错误给在新口令栏下
    if (err.code === 'BAD_CREDENTIALS') setErr('oldPassword', err.message);
    else if (err.code === 'INVALID') setErr(err.details?.field || 'newPassword', err.message);
    else setErr('newPassword', err.message);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AppModal
    title="修改密码"
    :confirm-text="done ? '重新登录' : '确认修改'"
    :busy="busy || signingOut"
    @confirm="submit"
    @cancel="done ? finish() : emit('close')"
  >
    <template v-if="!done">
      <div class="pwd-field">
        <label>当前口令</label>
        <input
          v-model="form.oldPassword" type="password" class="input"
          :class="{ 'input-err': errors.oldPassword }" placeholder="输入现在的登录口令"
          @keyup.enter="submit"
        />
        <p v-if="errors.oldPassword" class="pwd-err">{{ errors.oldPassword }}</p>
      </div>
      <div class="pwd-field">
        <label>新口令</label>
        <input
          v-model="form.newPassword" type="password" class="input"
          :class="{ 'input-err': errors.newPassword }" placeholder="6—20 位字母或数字"
          @keyup.enter="submit"
        />
        <p v-if="errors.newPassword" class="pwd-err">{{ errors.newPassword }}</p>
      </div>
      <div class="pwd-field">
        <label>确认新口令</label>
        <input
          v-model="form.confirm" type="password" class="input"
          :class="{ 'input-err': errors.confirm }" placeholder="再输入一遍新口令"
          @keyup.enter="submit"
        />
        <p v-if="errors.confirm" class="pwd-err">{{ errors.confirm }}</p>
      </div>
      <p class="pwd-tip">修改成功后将退出当前会话，请使用新口令重新登录。</p>
    </template>
    <div v-else class="alert alert-ok" role="status">
      密码已更新，请使用新口令重新登录。
    </div>
  </AppModal>
</template>

<style scoped>
.pwd-field { margin-bottom: 14px; }
.pwd-field label {
  display: block; font-size: 12.5px; color: var(--c-ink-2); margin-bottom: 6px;
}
.pwd-field .input { width: 100%; height: 40px; }
.input-err { border-color: var(--c-err); background: #FDF3F0; }
.pwd-err { margin: 5px 0 0; font-size: 12px; color: var(--c-err); }
.pwd-tip { margin: 4px 0 12px; font-size: 12px; color: var(--c-ink-3); line-height: 1.7; }
</style>
