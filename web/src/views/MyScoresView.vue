<script setup>
/* ============================================================
 * MyScoresView —— 学生·我的成绩（M5：S21）
 * 硬规则：
 *   · INV-04：后端未确认的对象没有 score 键，前端用 'score' in item 判断
 *     （不能用 item.score ?? '—'，那样区分不了「0 分」与「未公布」）
 *   · INV-01：0 分如实显示数字 0
 *   · 页面任何位置都不渲染未公布课程的分数（数据里本来就没有）
 * ============================================================ */
import { computed, onMounted, ref } from 'vue';
import { meApi } from '../api/me.js';
import { useSession } from '../stores/session.js';
import ErrorRetry from '../components/ErrorRetry.vue';

const session = useSession();
const list = ref(null); // null = 还没加载到结果（区别于空数组）
const loading = ref(true);
const errorMsg = ref('');

async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await meApi.scores();
    list.value = data.list;
  } catch (err) {
    list.value = null;
    // 失败态第一行按错误类型：断网 / 5xx 各有各的说法
    errorMsg.value = err.code === 'NETWORK'
      ? '无法连接服务，请确认后端已启动'
      : `服务器返回 ${err.status || '错误'}`;
  } finally {
    loading.value = false;
  }
}

const studentName = computed(() => session.user?.name || '同学');
const isEmpty = computed(() => (list.value?.length || 0) === 0);
/* 只要有一门已确认就不显示「全未公布」的锁定提示条 */
const hasAnyConfirmed = computed(() => (list.value || []).some((x) => x.status === 'confirmed'));

/* 判断是否已公布只能用键存在性：'score' in item 能区分 0 与未公布 */
const isPublished = (item) => 'score' in item;
const scoreText = (item) => (isPublished(item) ? String(item.score) : '未公布');
const statusLine = (item) => (isPublished(item)
  ? `已公布 · ${item.confirmedAt} 最终确认`
  : '教师尚未最终确认');

onMounted(load);
</script>

<template>
  <div class="page">
    <!-- 加载中 -->
    <section v-if="loading" class="card">
      <div class="empty"><span class="spinner spinner-dark"></span><span>加载中…</span></div>
    </section>

    <!-- 失败态（M6 统一组件，文案走 props 保留错误分类） -->
    <ErrorRetry v-else-if="errorMsg" title="成绩读取失败" :message="errorMsg" @retry="load" />

    <template v-else>
      <!-- 全部未公布的锁定提示条（只要有一门确认就不显示） -->
      <div v-if="!isEmpty && !hasAnyConfirmed" class="lock-bar">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="1.7" stroke-linecap="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
        <span>
          当前 {{ list.length }} 门课程均未最终确认，因此统一显示「未公布」。<br />
          教师暂存草稿时同样看不到任何数字，0 分只有确认后才会显示。
        </span>
      </div>

      <!-- 问候条 -->
      <section class="card greet-card">
        <div class="greet-main">
          <b>你好，{{ studentName }}</b>
          <p>{{ isEmpty ? '你还没有被加入任何课程。'
            : `你已加入 ${list.length} 门课程。教师尚未最终确认的成绩统一显示「未公布」，页面与数据中都不会出现任何分数。` }}</p>
        </div>
        <span class="tiny dim greet-side" v-if="!isEmpty">仅显示本人已加入课程</span>
      </section>

      <!-- 空态：暂无课程（与「未公布」是两种情况） -->
      <section v-if="isEmpty" class="card">
        <div class="empty tall">
          <span class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5" /><path d="M6.5 18.5H20V21H6.5A2.5 2.5 0 0 1 4 18.5v-13A2.5 2.5 0 0 1 6.5 3" />
            </svg>
          </span>
          <b>暂无课程</b>
          <p class="empty-desc">你还没有被加入任何课程。</p>
        </div>
      </section>

      <template v-else>
        <!-- 成绩条目（单列横条卡，照原型 P13） -->
        <section class="score-list">
          <article v-for="item in list" :key="item.courseId" class="card score-item">
            <div class="item-info">
              <b class="item-name">{{ item.courseName }}</b>
              <span class="tiny dim">{{ item.courseCode }} · 加入时班级：{{ item.className }} · 任课教师：{{ item.teacherName }}</span>
            </div>
            <div class="item-score">
              <b class="score-num" :class="{ 'score-pending': !isPublished(item) }">{{ scoreText(item) }}</b>
              <span class="tiny" :class="isPublished(item) ? 'dim' : 'dim'">{{ statusLine(item) }}</span>
            </div>
          </article>
        </section>

        <!-- 说明卡（原型有、任务书漏，裁定照原型补上） -->
        <section class="card note-card">
          <b>三种情况要分清</b>
          <p>未公布：教师尚未最终确认，此时看不到任何数字，即使草稿里填的是 0 分。</p>
          <p>暂无课程：你还没有被加入任何课程；这与「未公布」是两种不同情况。</p>
          <p>已公布：显示本人最终分数，0 分也如实显示为数字 0。</p>
          <p>越界请求——查看他人成绩、修改任何分数——一律由服务器拒绝，并提示无权访问。</p>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
/* ---------- 锁定提示条（全未公布时） ---------- */
.lock-bar {
  display: flex; gap: 8px; align-items: flex-start;
  padding: 10px 14px; border-radius: var(--r-md);
  background: var(--c-soft); border: 1px solid var(--c-line);
  font-size: 12px; color: var(--c-ink-2); line-height: 1.7;
}
.lock-bar svg { flex-shrink: 0; margin-top: 3px; color: var(--c-ink-3); }

/* ---------- 问候条 ---------- */
.greet-card {
  display: flex; align-items: center; gap: 16px;
  padding: 18px 24px; min-height: 84px;
  background: linear-gradient(135deg, #FBEFE4, var(--c-card));
}
.greet-main b { font-size: 16px; font-weight: 700; color: var(--c-ink); }
.greet-main p { margin: 4px 0 0; font-size: 12.5px; color: var(--c-ink-2); line-height: 1.7; }
.greet-side { flex-shrink: 0; align-self: flex-start; padding-top: 2px; }

/* ---------- 成绩条目 ---------- */
.score-list { display: flex; flex-direction: column; gap: 12px; }
.score-item {
  display: flex; align-items: center; gap: 16px;
  padding: 16px 22px; min-height: 84px;
}
.item-info { display: flex; flex-direction: column; gap: 5px; }
.item-name { font-size: 15px; font-weight: 600; }
.item-score { margin-left: auto; text-align: right; display: flex; flex-direction: column; gap: 3px; }
.score-num {
  font-family: var(--font-num); font-size: 26px; font-weight: 700;
  line-height: 1.2; color: var(--c-ink);
}
.score-pending { color: var(--c-ink-3); font-size: 20px; font-weight: 600; }
.item-score .tiny { color: var(--c-ink-3); }

/* ---------- 说明卡 ---------- */
.note-card { padding: 16px 22px; }
.note-card b { display: block; margin-bottom: 6px; font-size: 13px; color: var(--c-ink); }
.note-card p { margin: 0; font-size: 12px; color: var(--c-ink-2); line-height: 1.9; }

/* ---------- 空态 ---------- */
.empty-icon {
  width: 56px; height: 56px; border-radius: 50%;
  background: var(--c-primary-soft); color: var(--c-primary-ink);
  display: flex; align-items: center; justify-content: center;
}
.empty.tall { padding: 64px 20px; }
.empty-desc { max-width: 380px; font-size: 12.5px; line-height: 1.8; }
.empty .btn { margin-top: 6px; }
</style>
