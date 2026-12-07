<script setup>
/* ============================================================
 * CoursesView —— 我的课程（S10）
 * 四态：加载 / 空（引导创建）/ 失败可重试 / 正常
 * 数字全部来自接口聚合，前端不算业务数
 * ============================================================ */
import { computed, onMounted, ref } from 'vue';
import { courseApi } from '../api/courses.js';
import { useSession } from '../stores/session.js';
import ErrorRetry from '../components/ErrorRetry.vue';

const session = useSession();

const isLoading = ref(true);
const errorMsg = ref('');
const list = ref([]);
const keyword = ref('');

/* 欢迎条点名句：取未录入最多的一门课 + 该课未录入最多的班组（拍板第 1 条） */
const highlight = ref(null);

/* 失败态首行：断网与 5xx 文案分开，避免误导（列表来自接口口径） */
const failLine1 = computed(() =>
  errorMsg.value.startsWith('无法连接')
    ? '无法连接服务，本次没有取到任何课程数据。'
    : '服务器返回 500，本次没有取到任何课程数据。'
);

async function load() {
  isLoading.value = true;
  errorMsg.value = '';
  try {
    const data = await courseApi.list();
    list.value = data.list;
    await buildHighlight();
  } catch (err) {
    errorMsg.value = err.code === 'NETWORK' ? '无法连接服务，请确认后端已启动' : err.message;
  } finally {
    isLoading.value = false;
  }
}

async function buildHighlight() {
  const total = list.value.reduce((acc, c) => acc + c.unrecordedCount, 0);
  if (!list.value.length || !total) {
    highlight.value = null;
    return;
  }
  // 先给课程级兜底（点名句立即可见），再取该课的班组明细把「班级名」补上
  const worst = [...list.value].sort((a, b) => b.unrecordedCount - a.unrecordedCount)[0];
  highlight.value = { courseName: worst.name, className: null, count: worst.unrecordedCount };
  try {
    const s = await courseApi.stats(worst.id);
    const cls = [...s.byClass].sort((a, b) => b.unrecordedCount - a.unrecordedCount)[0];
    if (cls && cls.unrecordedCount > 0) {
      highlight.value = { courseName: worst.name, className: cls.className, count: cls.unrecordedCount };
    }
  } catch {
    // 明细取不到就保持课程级兜底，不让欢迎条报错
  }
}
onMounted(load);

/* 问候语按时段取浏览器本地时间（拍板第 4 条） */
const greeting = computed(() => {
  const h = new Date().getHours();
  if (h < 11) return '早上好';
  if (h < 18) return '下午好';
  return '晚上好';
});

const totalCourses = computed(() => list.value.length);
const totalMembers = computed(() => list.value.reduce((acc, c) => acc + c.memberCount, 0));
const totalUnrecorded = computed(() => list.value.reduce((acc, c) => acc + c.unrecordedCount, 0));
const totalFailed = computed(() => list.value.reduce((acc, c) => acc + c.failedCount, 0));

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return list.value;
  return list.value.filter(
    (c) => c.name.toLowerCase().includes(kw) || c.code.toLowerCase().includes(kw)
  );
});

function progressOf(course) {
  if (!course.memberCount) return 0;
  return Math.round((course.scoredCount / course.memberCount) * 100);
}

/* 全部成员的分组都已确认 → 绿条 + 「已公布」，否则橙条 + 录入进度（S10 原型两张卡的差别） */
function isAllConfirmed(course) {
  return course.memberCount > 0 && course.confirmedCount === course.memberCount;
}
</script>

<template>
  <div class="page">
    <!-- 欢迎条 -->
    <section class="welcome">
      <div class="grow">
        <h2>{{ greeting }}，{{ session.user?.name }}老师</h2>
        <p v-if="!totalCourses">还没有课程，创建第一门课程后即可加入学生并录入成绩。</p>
        <p v-else-if="!totalUnrecorded">你负责 {{ totalCourses }} 门课程，成绩已全部录入，暂无待补项。</p>
        <p v-else-if="highlight">
          你负责 {{ totalCourses }} 门课程，其中「{{ highlight.courseName }}<template v-if="highlight.className"> · {{ highlight.className }}</template>」还有 {{ highlight.count }} 名学生未录入成绩。
        </p>
      </div>
      <router-link class="btn btn-primary btn-pill" to="/courses/new">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
        新建课程
      </router-link>
    </section>

    <!-- 失败态（M6 统一组件），与空态文案严格区分 -->
    <ErrorRetry v-if="errorMsg" title="课程列表读取失败" :message="failLine1" @retry="load" />

    <!-- 统计小卡（空列表也显示，全 0，与原型一致） -->
    <section v-else-if="!isLoading" class="stat-row">
      <div class="card stat-card">
        <span class="tiny dim">我的课程</span>
        <b class="stat-num">{{ totalCourses }} <i>门</i></b>
      </div>
      <div class="card stat-card">
        <span class="tiny dim">课程成员</span>
        <b class="stat-num">{{ totalMembers }} <i>人</i></b>
      </div>
      <div class="card stat-card">
        <span class="tiny dim">未录入（待补）</span>
        <b class="stat-num warn">{{ totalUnrecorded }} <i>人</i></b>
      </div>
      <div class="card stat-card">
        <span class="tiny dim">不及格（已保存分数）</span>
        <b class="stat-num err">{{ totalFailed }} <i>人</i></b>
      </div>
    </section>

    <!-- 加载态 -->
    <section v-if="isLoading" class="card">
      <div class="empty">
        <span class="spinner spinner-dark"></span>
        <span>加载中…</span>
      </div>
    </section>

    <template v-else-if="!errorMsg">
      <!-- 区块标题 + 搜索（有课程才出现，与原型一致） -->
      <div v-if="list.length" class="between">
        <h3 class="section-title">我的课程</h3>
        <div class="search-wrap">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.7" stroke-linecap="round">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <input v-model="keyword" class="search-input" placeholder="搜索课程名称或代码" />
        </div>
      </div>

      <!-- 课程卡网格（过滤后为空要能让位给「未找到」分支） -->
      <div v-if="filtered.length" class="course-grid">
        <article v-for="c in filtered" :key="c.id" class="card course-card">
          <header class="between">
            <span class="badge badge-primary mono">{{ c.code }}</span>
            <span class="tiny dim">{{ c.classCount }} 个班级分组</span>
          </header>
          <h4 class="course-name">{{ c.name }}</h4>
          <div class="bar">
            <span class="bar-fill"
                 :style="{ width: progressOf(c) + '%', background: isAllConfirmed(c) ? 'var(--c-ok)' : 'var(--c-primary)' }"></span>
          </div>
          <footer class="between">
            <span class="tiny" :class="isAllConfirmed(c) ? 'ok-text' : 'dim'">
              {{ isAllConfirmed(c)
                  ? `已确认 ${c.confirmedCount}/${c.memberCount} · 已公布`
                  : `已录 ${c.scoredCount}/${c.memberCount} · 未录入 ${c.unrecordedCount} 人` }}
            </span>
            <router-link class="link" :to="'/courses/' + c.id">进入课程 ›</router-link>
          </footer>
        </article>

        <!-- 末位虚线「新建课程」卡 -->
        <router-link to="/courses/new" class="create-card">
          <span class="plus">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          <b>新建课程</b>
          <span class="tiny dim">填写课程代码与名称即可创建</span>
        </router-link>
      </div>

      <!-- 搜索无结果 -->
      <div v-else-if="keyword" class="card">
        <div class="empty">
          <b>未找到匹配的课程</b>
          <span>换个关键词试试，支持课程名与课程代码。</span>
        </div>
      </div>

      <!-- 空态（S10-暂无课程） -->
      <div v-else class="card">
        <div class="empty tall">
          <span class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z" />
              <path d="M8 8h8M8 12h5" />
            </svg>
          </span>
          <b>暂无课程</b>
          <p class="empty-desc">你还没有创建任何课程。课程是成绩登记的范围，创建后即可按班加入学生、录入成绩。</p>
          <router-link class="btn btn-primary" to="/courses/new">新建课程</router-link>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* ---------- 欢迎条 ---------- */
.welcome {
  display: flex; align-items: center; gap: 16px;
  padding: 22px 26px;
  border-radius: var(--r-card);
  background: linear-gradient(120deg, #FBEADD 0%, #F8E7DC 60%, #F6E0D2 100%);
  border: 1px solid #F3D9C8;
}
.welcome h2 { font-size: 19px; font-weight: 700; }
.welcome p { margin-top: 4px; font-size: 13px; color: var(--c-ink-2); }

/* ---------- 统计小卡 ---------- */
.stat-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.stat-card { padding: 14px 18px; display: flex; flex-direction: column; gap: 4px; }
.stat-num { font-size: 24px; font-weight: 700; line-height: 1.2; }
.stat-num i { font-style: normal; font-size: 12px; font-weight: 400; color: var(--c-ink-3); margin-left: 2px; }
.stat-num.warn { color: var(--c-warn); }
.stat-num.err { color: var(--c-err); }

/* ---------- 搜索 ---------- */
.search-wrap {
  display: flex; align-items: center; gap: 8px;
  height: 38px; padding: 0 12px; width: 240px;
  background: var(--c-card);
  border: 1px solid var(--c-line); border-radius: 12px;
  color: var(--c-ink-3);
}
.search-input { border: none; background: none; height: 100%; width: 100%; font-size: 13px; }

/* ---------- 课程卡 ---------- */
.course-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.course-card { padding: 18px 20px; display: flex; flex-direction: column; gap: 10px; }
.course-name { font-size: 15px; font-weight: 600; }
.bar { height: 6px; border-radius: 3px; background: #F3E7DC; overflow: hidden; }
.bar-fill { display: block; height: 100%; border-radius: 3px; transition: width .2s; }
.ok-text { color: var(--c-ok); }

/* ---------- 虚线新建卡 ---------- */
.create-card {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  min-height: 148px;
  border: 1.5px dashed #E3C6B4; border-radius: var(--r-card);
  color: var(--c-primary-ink); background: transparent;
  transition: .16s;
}
.create-card:hover { background: #FDF6F0; border-color: var(--c-primary); }
.create-card .plus {
  width: 36px; height: 36px; border-radius: 50%;
  background: var(--c-primary-soft); color: var(--c-primary-ink);
  display: flex; align-items: center; justify-content: center;
}
.create-card b { font-size: 13.5px; font-weight: 600; }

/* ---------- 空态 ---------- */
.empty.tall { padding: 72px 20px; }
.empty-icon {
  width: 56px; height: 56px; border-radius: 50%;
  background: var(--c-primary-soft); color: var(--c-primary-ink);
  display: flex; align-items: center; justify-content: center;
}
.empty-desc { max-width: 380px; font-size: 12.5px; line-height: 1.8; }
.empty .btn { margin-top: 6px; }

@media (max-width: 1100px) {
  .stat-row { grid-template-columns: repeat(2, 1fr); }
  .course-grid { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 720px) {
  .stat-row, .course-grid { grid-template-columns: 1fr; }
}
</style>
