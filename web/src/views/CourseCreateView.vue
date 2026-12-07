<script setup>
/* ============================================================
 * CourseCreateView —— 新建课程（S11）
 * 独立页（按原型，非弹窗）：左表单卡 + 右说明栏
 * 归属教师只读展示当前登录身份；请求体不带任何归属字段（S11-AC-03）
 * 重复代码：错误落代码字段、顶部红条、表单内容保留（S11-AC-02）
 * ============================================================ */
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { courseApi } from '../api/courses.js';
import { useSession } from '../stores/session.js';

const router = useRouter();
const session = useSession();

const CODE_RE = /^[A-Z0-9-]{2,20}$/;

const form = reactive({ code: '', name: '' });
const errors = reactive({ code: '', name: '' });
const banner = ref('');
const busy = ref(false);

/* 右侧归属教师只读显示（拍板第 1 条） */
const ownerLabel = `${session.user?.name ?? ''}（取自当前登录身份）`;

async function submit() {
  if (busy.value) return;
  banner.value = '';
  const code = form.code.trim().toUpperCase();
  const name = form.name.trim();

  errors.code = CODE_RE.test(code) ? '' : '课程代码须为 2–20 位大写字母、数字或连字符';
  errors.name = name ? '' : '请输入课程名称';
  if (errors.code || errors.name) return;

  busy.value = true;
  try {
    await courseApi.create({ code, name });
    // 成功回列表，新课程立即可见（写操作后重新拉取，不改本地数组）
    router.replace('/courses');
  } catch (err) {
    if (err.code === 'DUPLICATE') {
      errors.code = '该课程代码已被其他课程占用，请更换后重试。';
      banner.value = `创建失败：课程代码 ${code} 已被使用，未新增任何课程。`;
    } else if (err.code === 'EMPTY') {
      errors.name = err.message;
      banner.value = `创建失败：${err.message}`;
    } else if (err.code === 'INVALID') {
      errors.code = err.message;
      banner.value = `创建失败：${err.message}`;
    } else {
      banner.value = `创建失败：${err.message || '请稍后重试'}`;
    }
  } finally {
    busy.value = false;
  }
}

function cancel() {
  router.replace('/courses');
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <h2 class="page-title">新建课程</h2>
      <router-link class="btn btn-sm" to="/courses">返回我的课程</router-link>
    </div>

    <div class="create-layout">
      <!-- 左：表单卡 -->
      <section class="card card-pad">
        <h3 class="block-title">课程基础信息</h3>
        <p class="tiny dim head-hint">创建后课程代码、名称与归属教师不可修改，请确认无误。</p>

        <div v-if="banner" class="alert" role="alert">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
               stroke-linecap="round" stroke-linejoin="round" class="shrink">
            <path d="M12 3.5 21 19H3L12 3.5Z" /><path d="M12 10v4.5M12 17.2v.01" />
          </svg>
          <span class="grow">{{ banner }}</span>
        </div>

        <form novalidate @submit.prevent="submit">
          <div class="field">
            <label class="field-label" for="code">
              课程代码 <span class="dim tiny">（2–20 位，仅大写字母、数字或连字符）</span>
            </label>
            <input
              id="code"
              v-model="form.code"
              class="input mono"
              :aria-invalid="!!errors.code"
              placeholder="如 CS301"
              autocomplete="off"
              @input="form.code = form.code.toUpperCase()"
            />
            <p v-if="errors.code" class="field-error">{{ errors.code }}</p>
          </div>

          <div class="field">
            <label class="field-label" for="name">
              课程名称 <span class="dim tiny">（1—40 字，必填）</span>
            </label>
            <input
              id="name"
              v-model.trim="form.name"
              class="input"
              :aria-invalid="!!errors.name"
              placeholder="数据科学导论"
            />
            <p v-if="errors.name" class="field-error">{{ errors.name }}</p>
          </div>

          <div class="row end">
            <button type="button" class="btn" @click="cancel">取 消</button>
            <button type="submit" class="btn btn-primary" :disabled="busy">
              <span v-if="busy" class="spinner"></span>
              {{ busy ? '创建中…' : '创建课程' }}
            </button>
          </div>
        </form>
      </section>

      <!-- 右：说明栏 -->
      <aside class="aside">
        <div class="warn-card">
          <div class="row">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
                 stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 3.5 21 19H3L12 3.5Z" /><path d="M12 10v4.5M12 17.2v.01" />
            </svg>
            <b>创建后不可修改</b>
          </div>
          <p class="tiny">课程代码、名称与归属教师，创建后不可修改。<br />如需更正课程名称，请联系管理员。</p>
        </div>

        <div class="side-block">
          <h4>归属教师</h4>
          <div class="owner">
            <input class="input ro" :value="ownerLabel" disabled readonly />
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
            </svg>
          </div>
        </div>

        <div class="side-block">
          <h4>输入格式</h4>
          <p class="tiny dim">课程代码：2–20 位大写字母、数字或连字符</p>
          <p class="tiny dim">课程名称：去首尾空格后 1—40 个字</p>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.create-layout {
  display: grid; grid-template-columns: 1fr 300px; gap: 18px;
  align-items: start;
}
.block-title { font-size: 15px; font-weight: 600; }
.head-hint { margin: 6px 0 18px; }
.field { margin-bottom: 16px; }
.row.end { justify-content: flex-end; margin-top: 22px; }

.aside { display: flex; flex-direction: column; gap: 14px; }
.warn-card {
  padding: 14px 16px; border-radius: var(--r-md);
  background: var(--c-warn-soft); border: 1px solid #F0DFC0; color: #8A5E1F;
}
.warn-card .row { color: #B87B2A; margin-bottom: 6px; }
.warn-card .tiny { line-height: 1.8; }

.side-block h4 { font-size: 13px; font-weight: 600; margin-bottom: 8px; }
.side-block .tiny { line-height: 1.9; }
.owner { position: relative; }
.owner svg { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: var(--c-ink-3); }
.owner .input { padding-right: 34px; }
.input.ro { background: var(--c-soft); color: var(--c-ink-2); cursor: not-allowed; }

@media (max-width: 960px) {
  .create-layout { grid-template-columns: 1fr; }
}
</style>
