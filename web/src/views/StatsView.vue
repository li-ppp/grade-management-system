<script setup>
/* ============================================================
 * StatsView —— 课程统计（S22）
 * 骨架按原型：课程信息条（含班级下拉）+ 3 KPI + 口径说明 + 成绩分布四段条
 * 补充（超出原型、按拍板）：分布条下方「不及格名单」表，作用域跟随所选班级
 * 口径全部来自后端；0 分是不及格、59.5 归 0–59 段、60 归 60–79 段
 * ============================================================ */
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { courseApi } from '../api/courses.js';
import { useSession } from '../stores/session.js';
import ErrorRetry from '../components/ErrorRetry.vue';

const route = useRoute();
const session = useSession();

const isLoading = ref(true);
const errorMsg = ref('');
const courses = ref([]);
const course = ref(null);
const stats = ref(null);
const selectedClassId = ref('');
const refreshing = ref(false);

async function load() {
  errorMsg.value = '';
  try {
    const { list } = await courseApi.list();
    courses.value = list;
    if (!list.length) {
      course.value = null;
      stats.value = null;
      return;
    }
    // 课程不做下拉（拍板第 2a 条）：默认第一门，支持 ?courseId= 直达
    const wanted = typeof route.query.courseId === 'string' ? route.query.courseId : '';
    course.value = list.find((c) => c.id === wanted) || list[0];
    const data = await courseApi.stats(course.value.id);
    stats.value = data;
    // 默认「全部班级」（拍板第 1 条）：分布条与名单用课程级数据，避免与 KPI 打架
    selectedClassId.value = '';
  } catch (err) {
    errorMsg.value = err.code === 'NETWORK' ? '无法连接服务，请确认后端已启动' : err.message;
  } finally {
    isLoading.value = false;
  }
}

async function refresh() {
  refreshing.value = true;
  await load();
  refreshing.value = false;
}
onMounted(load);

/* 选中「全部班级」（value ''）时用课程级数据；选中具体班级用该班数据 */
const isAllClasses = computed(() => !selectedClassId.value);
const selectedClass = computed(() =>
  stats.value?.byClass.find((c) => c.classId === selectedClassId.value) || null
);
const scope = computed(() => {
  if (!stats.value) return null;
  if (isAllClasses.value) {
    return {
      label: '全部班级分组',
      memberCount: stats.value.memberCount,
      unrecordedCount: stats.value.unrecordedCount,
      bands: stats.value.bands
    };
  }
  return { ...selectedClass.value, label: selectedClass.value.className };
});

/* 不及格名单跟随当前作用域：全部班级=全量，具体班级=按 className 匹配 */
const failedInScope = computed(() => {
  if (!stats.value) return [];
  if (isAllClasses.value) return stats.value.failedStudents;
  return stats.value.failedStudents.filter((f) => f.className === selectedClass.value?.className);
});

const bands = computed(() => {
  const sc = scope.value;
  if (!sc) return [];
  const total = sc.memberCount || 1;
  const rows = [
    { label: '80 – 100', count: sc.bands['80-100'], color: 'var(--c-ok)' },
    { label: '60 – 79', count: sc.bands['60-79'], color: 'var(--c-primary)' },
    { label: '0 – 59', count: sc.bands['0-59'], color: 'var(--c-err)' },
    { label: '未录入', count: sc.unrecordedCount, color: '#D9CCC3' }
  ];
  return rows.map((r) => ({ ...r, pct: Math.round((r.count / total) * 100) }));
});
</script>

<template>
  <div class="page">
    <!-- 失败态（M6 统一组件） -->
    <ErrorRetry v-if="errorMsg" title="课程统计读取失败" :message="errorMsg" @retry="load" />

    <!-- 加载态 -->
    <section v-else-if="isLoading" class="card">
      <div class="empty">
        <span class="spinner spinner-dark"></span>
        <span>加载中…</span>
      </div>
    </section>

    <!-- 没有任何课程：引导创建 -->
    <section v-else-if="!course" class="card">
      <div class="empty tall">
        <b>还没有课程</b>
        <p class="empty-desc">先创建课程，才有可统计的成员与成绩。</p>
        <router-link class="btn btn-primary" to="/courses/new">去创建课程</router-link>
      </div>
    </section>

    <template v-else-if="stats">
      <!-- 课程信息条 + 班级下拉 -->
      <section class="card head-card">
        <div class="row wrap">
          <span class="badge badge-primary mono">{{ course.code }}</span>
          <b class="course-name">{{ course.name }}</b>
          <span class="tiny dim">
            {{ course.classCount }} 个班级分组 · {{ stats.memberCount }} 名成员 · 归属教师：{{ session.user?.name }}
          </span>
        </div>
        <div class="row">
          <select v-model="selectedClassId" class="select class-select" aria-label="选择班级">
            <option value="">全部班级分组</option>
            <option v-for="c in stats.byClass" :key="c.classId" :value="c.classId">
              {{ c.className }}（{{ c.memberCount }} 人）
            </option>
          </select>
          <button class="btn btn-sm" :disabled="refreshing" @click="refresh">
            <span v-if="refreshing" class="spinner spinner-dark"></span>
            {{ refreshing ? '刷新中…' : '刷新' }}
          </button>
        </div>
      </section>

      <!-- 3 张 KPI -->
      <section class="kpi-row">
        <div class="card kpi">
          <span class="tiny dim">总人数（课程实际成员）</span>
          <b class="kpi-num">{{ stats.memberCount }} <i>人</i></b>
        </div>
        <div class="card kpi">
          <span class="tiny dim">未录入（不计为 0 分）</span>
          <b class="kpi-num warn">{{ stats.unrecordedCount }} <i>人</i></b>
        </div>
        <div class="card kpi">
          <span class="tiny dim">不及格（已保存分数低于 60）</span>
          <b class="kpi-num err">{{ stats.failedCount }} <i>人</i></b>
        </div>
      </section>

      <!-- 零成员态：KPI 照常渲染并显示 0，说明/分布/名单换成空态引导 -->
      <section v-if="!stats.memberCount" class="card">
        <div class="empty tall">
          <b>暂无统计数据</b>
          <p class="empty-desc">该课程还没有成员，三项指标均显示 0。</p>
          <router-link class="btn btn-primary" :to="'/courses/' + course.id">去加入成员</router-link>
        </div>
      </section>

      <template v-else>
      <!-- 统计口径说明 -->
      <section class="card card-pad rule-card">
        <h3 class="block-title">统计口径说明</h3>
        <p class="small">总人数按课程实际成员计算；成员增减后，三项统计随之变化。</p>
        <p class="small">没有分数的成员计为未录入；未录入既不计为 0 分，也不参与不及格统计。</p>
        <p class="small">已保存的分数低于 60 计不及格（含草稿分数）；59.5 计入，60 不计入。</p>
        <p class="small example">示例：5 名学生成绩为未录入、0、50、60、100 时，显示总人数 5、未录入 1、不及格 2。</p>
      </section>

      <!-- 成绩分布（跟随所选作用域：全部班级 / 具体班级） -->
      <section v-if="scope" class="card card-pad">
        <h3 class="block-title">成绩分布（{{ scope.label }} · {{ scope.memberCount }} 人）</h3>
        <p class="tiny dim">仅统计已保存的分数；未录入单独列出，不并入任何分数段。</p>
        <div class="band-list">
          <div v-for="b in bands" :key="b.label" class="band-row">
            <span class="band-label mono small">{{ b.label }}</span>
            <div class="band-track">
              <span class="band-fill" :style="{ width: b.pct + '%', background: b.color }"></span>
            </div>
            <span class="band-count small" :class="{ 'err-text': b.label === '0 – 59' && b.count > 0 }">
              {{ b.count }} 人
            </span>
          </div>
        </div>
      </section>

      <!-- 不及格名单（补充项：超出原型，按拍板保留） -->
      <section v-if="scope" class="card">
        <div class="card-head">
          <h3 class="block-title">不及格名单（{{ scope.label }}）</h3>
          <span class="tiny dim">共 {{ failedInScope.length }} 人 · 0 分也是不及格，会显示为 0</span>
        </div>
        <div class="card-pad table-pad">
          <table v-if="failedInScope.length" class="table">
            <thead>
              <tr><th>学号</th><th>姓名</th><th>班级</th><th class="num">分数</th></tr>
            </thead>
            <tbody>
              <tr v-for="f in failedInScope" :key="f.sno">
                <td class="mono">{{ f.sno }}</td>
                <td>{{ f.name }}</td>
                <td>{{ f.className }}</td>
                <td class="mono num err-text">{{ f.score }}</td>
              </tr>
            </tbody>
          </table>
          <div v-else class="empty slim">
            <b>{{ isAllClasses ? '暂无不及格学生' : '该班级暂无不及格学生' }}</b>
            <span>已保存的分数都在 60 分及以上。</span>
          </div>
        </div>
      </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.head-card {
  padding: 16px 20px;
  display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
}
.course-name { font-size: 15px; font-weight: 600; }
.class-select { width: 200px; height: 36px; }

.kpi-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.kpi { padding: 14px 18px; display: flex; flex-direction: column; gap: 4px; }
.kpi-num { font-size: 24px; font-weight: 700; line-height: 1.2; }
.kpi-num i { font-style: normal; font-size: 12px; font-weight: 400; color: var(--c-ink-3); margin-left: 2px; }
.kpi-num.warn { color: var(--c-warn); }
.kpi-num.err { color: var(--c-err); }

.rule-card { display: flex; flex-direction: column; gap: 4px; background: var(--c-soft); }
.rule-card .small { font-size: 12.5px; color: var(--c-ink-2); }
.rule-card .example { color: var(--c-err); }
.block-title { font-size: 15px; font-weight: 600; }
.rule-card .block-title { margin-bottom: 4px; }

.band-list { margin-top: 14px; display: flex; flex-direction: column; gap: 12px; }
.band-row { display: flex; align-items: center; gap: 14px; }
.band-label { flex: 0 0 64px; color: var(--c-ink-2); }
.band-track { flex: 1; height: 10px; border-radius: 5px; background: #F3E7DC; overflow: hidden; }
.band-fill { display: block; height: 100%; border-radius: 5px; transition: width .2s; }
.band-count { flex: 0 0 44px; text-align: right; color: var(--c-ink-2); }
.err-text { color: var(--c-err); }

.table-pad { padding-top: 4px; }
.empty.slim { padding: 26px 20px; }
.empty-desc { font-size: 12.5px; }
.empty.tall { padding: 64px 20px; }

@media (max-width: 900px) {
  .kpi-row { grid-template-columns: 1fr; }
}
</style>
