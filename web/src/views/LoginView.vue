<script setup>
/* ============================================================
 * LoginView —— 登录页（S01a）
 * 覆盖 6 种页面状态：初始 / 必填缺失 / 提交中 / 凭据错误 / 服务不可用 / 成功进入
 * 与原型 S01a 两张图一致：左品牌区 + 右白卡表单
 * ============================================================ */
import { nextTick, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useSession } from '../stores/session.js';

const router = useRouter();
const route = useRoute();
const session = useSession();

const form = reactive({ username: '', password: '' });
const errors = reactive({ username: '', password: '' });

const busy = ref(false);       // 提交中：按钮转圈 + 禁用 + 输入只读
const success = ref(false);    // 成功：按钮改文案，短暂停留后跳转
const errorCode = ref('');     // 失败码，决定是否显示「重试」
const errorTitle = ref('');    // 提示第一行：结论（加粗）
const errorSub = ref('');      // 提示第二行：补充说明（灰）

const usernameEl = ref(null);
const passwordEl = ref(null);

/* ---- S02 第四种卡态：已安全退出 ----
 * 显示条件（两条同时满足）：from=logout、快照存在且能解析。
 * 卡与登录表单互斥（v-if / v-else），卡片期间不存在「开始新输入」的路径。
 * 快照只有 login 与角色显示名，其余属于本人数据，一律不进 sessionStorage。 */
const lastUser = ref(null);

function readLastUser() {
  if (route.query.from !== 'logout') return null;
  try {
    const raw = sessionStorage.getItem('gpa_last_user');
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || typeof v.login !== 'string' || typeof v.roleLabel !== 'string') return null;
    return { login: v.login, roleLabel: v.roleLabel };
  } catch {
    return null;
  }
}
lastUser.value = readLastUser();

/* 「重新登录」：清快照、去掉 from，回普通登录卡——不直接提交表单 */
function restartLogin() {
  sessionStorage.removeItem('gpa_last_user');
  lastUser.value = null;
  router.replace({ path: '/login' });
}

/* 账号与口令的失败文案分开写，但提示统一，避免账号枚举 */
function validate() {
  errors.username = form.username ? '' : '请输入登录名';
  errors.password = form.password ? '' : '请输入口令';
  return !errors.username && !errors.password;
}

function focusFirstError() {
  nextTick(() => {
    if (errors.username) usernameEl.value?.focus();
    else if (errors.password) passwordEl.value?.focus();
  });
}

function mapError(err) {
  switch (err.code) {
    case 'BAD_CREDENTIALS':
      return { title: '登录名或口令不正确，请重新输入。', text: '凭据校验未通过；不会进入任何业务页面。' };
    case 'EMPTY':
      return { title: '请填写完整', text: '登录名和口令都不能为空。' };
    case 'NETWORK':
      return { title: '无法连接到服务', text: '后端服务可能未启动，或网络中断。请稍后重试。' };
    case 'STORAGE':
      return { title: '服务暂时不可用', text: '请稍后重试；若持续出现，请联系管理员。' };
    default:
      return { title: '登录失败', text: err.message || '请稍后重试。' };
  }
}

async function onSubmit() {
  if (busy.value || success.value) return;

  errorCode.value = '';
  errorTitle.value = '';
  errorSub.value = '';

  if (!validate()) {
    focusFirstError();
    return;
  }

  busy.value = true;
  try {
    await session.login(form.username, form.password);
    success.value = true;
    // 留一点时间让「登录成功」可见，再按角色进入（S01a 成功态）
    const target = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
      ? route.query.redirect
      : session.homePath();
    setTimeout(() => router.replace(target), 420);
  } catch (err) {
    const m = mapError(err);
    errorCode.value = err.code || 'NETWORK';
    errorTitle.value = m.title;
    errorSub.value = m.text;
    passwordEl.value?.focus();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="login">
    <!-- 左：品牌区 -->
    <section class="brand-side">
      <div class="brand-top">
        <div class="mark">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2.5 9.5 12 5l9.5 4.5L12 14 2.5 9.5Z" />
            <path d="M6.5 11.8V16c0 1.4 2.5 2.6 5.5 2.6s5.5-1.2 5.5-2.6v-4.2" />
            <path d="M21.5 9.5V14" />
          </svg>
        </div>
        <span>高校学生成绩管理系统</span>
      </div>

      <div class="hero">
        <h1>让每一份成绩<br />都留得下、找得到</h1>
        <p>登记过程可断、可续填；草稿与定稿分开；学生只看到最终确认后的本人成绩。</p>
        <ul class="points">
          <li>
            <span class="tick">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
            </span>
            按班录入，暂存之后随时接着填
          </li>
          <li>
            <span class="tick">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
            </span>
            未录入与 0 分严格区分，不予混淆
          </li>
          <li>
            <span class="tick">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
            </span>
            身份与权限由服务器判定，越界请求被拒绝
          </li>
        </ul>
      </div>
    </section>

    <!-- 右：表单区 -->
    <section class="form-side">
      <!-- S02 已安全退出卡：仅从退出流程进入且快照存在时显示 -->
      <div v-if="lastUser" class="panel">
        <h2>已安全退出</h2>
        <p class="sub">登录状态已清除，页面不会残留任何会话数据。</p>

        <div class="field">
          <label class="field-label" for="last-login">退出账号</label>
          <input id="last-login" class="input ro" :value="lastUser.login" disabled readonly />
        </div>
        <div class="field">
          <label class="field-label" for="last-role">账号角色</label>
          <input id="last-role" class="input ro" :value="lastUser.roleLabel" disabled readonly />
        </div>

        <button class="btn btn-primary btn-block submit" type="button" @click="restartLogin">重新登录</button>

        <p class="tip">
          退出不会丢失已暂存的草稿，重新登录后可从上次的位置继续录入。<br />
          切换账号必须重新认证，不用上一账号的身份和权限。
        </p>
      </div>

      <div v-else class="panel">
        <h2>欢迎回来</h2>
        <p class="sub">请使用教学环境分配的账号登录</p>

        <div v-if="errorTitle" class="alert err" role="alert">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 3.5 21 19H3L12 3.5Z" /><path d="M12 10v4.5M12 17.2v.01" />
          </svg>
          <span class="grow"><b>{{ errorTitle }}</b><span class="err-sub">{{ errorSub }}</span></span>
          <button v-if="errorCode === 'NETWORK' || errorCode === 'STORAGE'" class="retry" @click="onSubmit">重试</button>
        </div>

        <div v-if="success" class="alert ok" role="status">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
          <span class="grow">登录成功，正在进入…</span>
        </div>

        <form novalidate @submit.prevent="onSubmit">
          <div class="field">
            <label class="field-label" for="username">登录名<span class="req">*</span></label>
            <input
              id="username"
              ref="usernameEl"
              v-model.trim="form.username"
              class="input"
              :aria-invalid="!!errors.username"
              :readonly="busy || success"
              placeholder="教师工号 或 学生学号"
              autocomplete="username"
              @input="errors.username = ''"
            />
            <p v-if="errors.username" class="field-error">{{ errors.username }}</p>
          </div>

          <div class="field">
            <label class="field-label" for="password">口令<span class="req">*</span></label>
            <input
              id="password"
              ref="passwordEl"
              v-model="form.password"
              type="password"
              class="input"
              :aria-invalid="!!errors.password"
              :readonly="busy || success"
              placeholder="请输入口令"
              autocomplete="current-password"
              @input="errors.password = ''"
            />
            <p v-if="errors.password" class="field-error">{{ errors.password }}</p>
          </div>

          <button class="btn btn-primary btn-block submit" type="submit" :disabled="busy || success">
            <span v-if="busy" class="spinner"></span>
            {{ busy ? '登录中…' : success ? '登录成功，正在进入…' : '登 录' }}
          </button>
        </form>

        <p class="tip">教师账号由教学环境预置，学生账号由教师创建，不支持自行注册。<br />登录后由服务器端凭据判定身份，页面自报的角色一律无效。</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.login { display: flex; min-height: 100vh; background: var(--c-soft); }

/* ---------- 左：品牌 ---------- */
.brand-side {
  width: 44%; flex: 0 0 44%;
  padding: 40px 52px;
  display: flex; flex-direction: column; justify-content: space-between;
  background: linear-gradient(155deg, #E98D72 0%, #D9674A 52%, #B9523B 100%);
  color: #fff;
  position: relative; overflow: hidden;
}
/* 两个极淡的光斑，避免整块渐变太平 */
.brand-side::before {
  content: ''; position: absolute; width: 420px; height: 420px; border-radius: 50%;
  background: rgba(255, 255, 255, .10); top: -140px; right: -120px;
}
.brand-side::after {
  content: ''; position: absolute; width: 300px; height: 300px; border-radius: 50%;
  background: rgba(255, 255, 255, .07); bottom: -120px; left: -80px;
}
.brand-top { display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 500; letter-spacing: .3px; position: relative; z-index: 1; }
.mark {
  width: 38px; height: 38px; border-radius: 10px;
  background: #fff; color: var(--c-ink);
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 1px 3px rgba(90, 40, 25, .18);
}

.hero { position: relative; z-index: 1; }
.hero h1 { font-size: 34px; line-height: 1.34; font-weight: 700; letter-spacing: .5px; }
.hero p { margin-top: 16px; font-size: 14px; line-height: 1.85; color: rgba(255, 255, 255, .82); max-width: 380px; }
.points { list-style: none; margin-top: 30px; display: flex; flex-direction: column; gap: 12px; }
.points li { display: flex; gap: 9px; align-items: flex-start; font-size: 13px; color: rgba(255, 255, 255, .9); line-height: 1.6; }
.tick {
  width: 17px; height: 17px; flex: 0 0 17px; margin-top: 2px; border-radius: 50%;
  background: rgba(255, 255, 255, .2);
  display: flex; align-items: center; justify-content: center;
}
.brand-foot { position: relative; z-index: 1; font-size: 11.5px; color: rgba(255, 255, 255, .55); letter-spacing: .6px; }

/* ---------- 右：表单 ---------- */
.form-side { flex: 1; display: flex; align-items: center; justify-content: center; padding: 40px 24px; }
.panel {
  width: 400px; max-width: 100%;
  background: var(--c-card);
  border: 1px solid var(--c-line);
  border-radius: 22px;
  box-shadow: 0 12px 40px rgba(140, 100, 80, .08);
  padding: 34px 32px 28px;
}
.panel h2 { font-size: 24px; font-weight: 700; letter-spacing: .3px; }
.panel .sub { font-size: 12.5px; color: var(--c-ink-3); margin-top: 6px; margin-bottom: 22px; }

.field { margin-bottom: 14px; }
.input { height: 42px; }
.input.ro { background: var(--c-soft); color: var(--c-ink-2); cursor: not-allowed; }
.submit { height: 44px; margin-top: 8px; font-size: 15px; letter-spacing: 2px; }

.alert { margin-bottom: 16px; padding: 10px 12px; font-size: 12.5px; align-items: flex-start; }
.alert.ok { background: var(--c-ok-soft); color: #42663F; border-color: #D8E7D9; }
.alert .grow b { display: block; font-weight: 600; }
.err-sub { display: block; margin-top: 2px; color: var(--c-ink-2); font-size: 11.5px; line-height: 1.6; }
.retry {
  font-size: 12px; color: var(--c-err); font-weight: 600;
  border-bottom: 1px solid currentColor; padding: 0 0 1px; flex: 0 0 auto;
}

.tip { margin-top: 14px; font-size: 10.5px; color: var(--c-ink-3); line-height: 1.8; }

/* 窄屏：品牌区收起，只留表单 */
@media (max-width: 860px) {
  .brand-side { display: none; }
  .form-side { background: var(--c-soft); }
}
</style>
