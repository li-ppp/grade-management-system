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
const errorCode = ref('');     // 失败码，决定提示样式与是否显示「重试」
const errorText = ref('');

const usernameEl = ref(null);
const passwordEl = ref(null);

/* 账号与口令的失败文案分开写，但提示统一，避免账号枚举 */
function validate() {
  errors.username = form.username ? '' : '请输入账号';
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
      return { title: '账号或口令不正确', text: '请确认大小写与空格后重试；连续失败请联系管理员核对账号。' };
    case 'EMPTY':
      return { title: '请填写完整', text: '账号和口令都不能为空。' };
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
  errorText.value = '';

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
    errorText.value = `${m.title}。${m.text}`;
    passwordEl.value?.focus();
  } finally {
    busy.value = false;
  }
}

/* 演示账号：仅开发期方便，正式部署可删 */
function fill(login) {
  form.username = login;
  form.password = '123456';
  errors.username = '';
  errors.password = '';
  errorCode.value = '';
  errorText.value = '';
  passwordEl.value?.focus();
}
</script>

<template>
  <div class="login">
    <!-- 左：品牌区 -->
    <section class="brand-side">
      <div class="brand-top">
        <div class="mark">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z" />
            <path d="M8 8h8M8 12h5" />
          </svg>
        </div>
        <span>高校学生成绩管理系统</span>
      </div>

      <div class="hero">
        <h1>成绩从录入<br />到公布，全程有据可查</h1>
        <p>班级、课程、成员、分数一条链上对齐，谁改的、改到哪一步，都留得下痕迹。</p>
        <ul class="points">
          <li>
            <span class="tick">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
            </span>
            按角色进入：教师只管本人课程，学生只看本人成绩
          </li>
          <li>
            <span class="tick">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
            </span>
            暂存可改、确认即锁定，未公布前不露分数
          </li>
          <li>
            <span class="tick">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
            </span>
            多窗口同时录入不会互相覆盖
          </li>
        </ul>
      </div>

      <p class="brand-foot">软件工程 24402 · 第五组</p>
    </section>

    <!-- 右：表单区 -->
    <section class="form-side">
      <div class="panel">
        <h2>欢迎回来</h2>
        <p class="sub">请使用学校分配的账号登录</p>

        <div v-if="errorText" class="alert err" role="alert">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5v.01" /></svg>
          <span class="grow">{{ errorText }}</span>
          <button v-if="errorCode === 'NETWORK' || errorCode === 'STORAGE'" class="retry" @click="onSubmit">重试</button>
        </div>

        <div v-if="success" class="alert ok" role="status">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
          <span class="grow">登录成功，正在进入…</span>
        </div>

        <form novalidate @submit.prevent="onSubmit">
          <div class="field">
            <label class="field-label" for="username">账号<span class="req">*</span></label>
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
              placeholder="初始口令为 123456"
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

        <div class="demo">
          <span>演示账号</span>
          <button type="button" @click="fill('zhangming')">张明 · 教师</button>
          <button type="button" @click="fill('20250051')">王芳 · 学生</button>
        </div>

        <p class="tip">登录即表示同意按学校规定使用本人成绩数据。<br />忘记口令请联系教务管理员重置。</p>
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
  width: 36px; height: 36px; border-radius: 10px;
  background: rgba(255, 255, 255, .18);
  border: 1px solid rgba(255, 255, 255, .3);
  display: flex; align-items: center; justify-content: center;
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
.submit { height: 44px; margin-top: 8px; font-size: 15px; letter-spacing: 2px; }

.alert { margin-bottom: 16px; padding: 10px 12px; font-size: 12.5px; align-items: center; }
.alert.ok { background: var(--c-ok-soft); color: #42663F; border-color: #D8E7D9; }
.retry {
  font-size: 12px; color: var(--c-err); font-weight: 600;
  border-bottom: 1px solid currentColor; padding: 0 0 1px; flex: 0 0 auto;
}

.demo {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  margin-top: 20px; padding-top: 16px;
  border-top: 1px dashed var(--c-line);
  font-size: 11.5px; color: var(--c-ink-3);
}
.demo button {
  font-size: 11.5px; color: var(--c-primary-ink);
  background: var(--c-primary-soft);
  padding: 4px 10px; border-radius: var(--r-pill);
  transition: .16s;
}
.demo button:hover { background: #F2DACD; }

.tip { margin-top: 14px; font-size: 10.5px; color: var(--c-ink-3); line-height: 1.8; }

/* 窄屏：品牌区收起，只留表单 */
@media (max-width: 860px) {
  .brand-side { display: none; }
  .form-side { background: var(--c-soft); }
}
</style>
