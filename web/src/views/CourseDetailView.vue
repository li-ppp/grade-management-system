<script setup>
/* ============================================================
 * CourseDetailView —— 课程详情与成员（S12—S15）
 * 布局照原型：课程信息条 → 班级 chips 筛选 → 成员表（含「成绩状态」列）
 * 分组按「加入课程一刻的班级」固定（INV-02）；删除/移除的保护拒绝
 * 以「已取消」结果态呈现在弹窗内（S12/S15 原型）
 * ============================================================ */
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { courseApi } from '../api/courses.js';
import { memberApi } from '../api/members.js';
import { classApi } from '../api/classes.js';
import { studentApi } from '../api/students.js';
import { useSession } from '../stores/session.js';
import { pageTitle } from '../stores/pageTitle.js';
import AppModal from '../components/AppModal.vue';
import ErrorRetry from '../components/ErrorRetry.vue';

const route = useRoute();
const router = useRouter();
const session = useSession();

const PAGE_SIZE = 20;

/* ---------- 课程详情与分组 ---------- */
const course = ref(null);
const groups = ref([]);
const detailLoading = ref(true);
const detailError = ref(null); // { code, message, status }
const detailFailLine = computed(() => {
  const e = detailError.value;
  if (!e) return '';
  if (e.code === 'NETWORK') return '无法连接服务，请确认后端已启动。';
  if ((e.status || 0) >= 500) return `服务器返回 ${e.status}。`;
  return e.message;
});

async function loadDetail() {
  detailLoading.value = true;
  detailError.value = null;
  try {
    const data = await courseApi.detail(route.params.id);
    course.value = data.item;
    groups.value = data.groups;
    // 顶栏动态标题（原型「数据结构 · CS101」），离页时由路由 watch 复位
    pageTitle.set(`${data.item.name} · ${data.item.code}`);
    // 当前分组被移空后不再出现在聚合里，回落到第一个
    if (!groups.value.some((g) => g.classId === activeGroupId.value)) {
      activeGroupId.value = groups.value[0]?.classId || '';
    }
  } catch (err) {
    detailError.value = { code: err.code, message: err.message, status: err.status };
  } finally {
    detailLoading.value = false;
  }
}

/* ---------- 成员表（chips 即分组筛选） ---------- */
const activeGroupId = ref('');
const members = ref([]);
const total = ref(0);
const page = ref(1);
const membersLoading = ref(false);
const membersError = ref(null);
const membersFailLine = computed(() => {
  const e = membersError.value;
  if (!e) return '';
  if (e.code === 'NETWORK') return '无法连接服务，请确认后端已启动。';
  if ((e.status || 0) >= 500) return `服务器返回 ${e.status}。`;
  return e.message;
});
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));

async function loadMembers() {
  if (!activeGroupId.value || !course.value) {
    members.value = [];
    total.value = 0;
    return;
  }
  membersLoading.value = true;
  membersError.value = null;
  try {
    const data = await memberApi.list(course.value.id, activeGroupId.value, page.value, PAGE_SIZE);
    members.value = data.list;
    total.value = data.total;
    if (!data.list.length && data.total && page.value > 1) {
      page.value = Math.ceil(data.total / PAGE_SIZE);
    }
  } catch (err) {
    membersError.value = { code: err.code, message: err.message, status: err.status };
  } finally {
    membersLoading.value = false;
  }
}

watch(activeGroupId, () => {
  page.value = 1;
  loadMembers();
});
watch(page, loadMembers);

/* 移除/加入会改变分组与成员数，统一刷新入口 */
async function refreshAll() {
  await loadDetail();
  await loadMembers();
}

/* ---------- 成功提示条 ---------- */
const toast = ref('');
let toastTimer = null;
function toastMsg(msg) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ''), 4200);
}

/* ---------- 弹窗（同一时刻最多一个） ---------- */
const dlg = reactive({
  type: '', // batch | batchResult | single | singleResult | delCourse | removeMember
  step: '', // delCourse / removeMember 的 confirm | refused
  target: null,
  form: {},
  busy: false,
  refusal: '',
  refusalDetail: null,
  fieldErrors: {}
});

function openDlg(type, target = null) {
  dlg.type = type;
  dlg.step = 'confirm';
  dlg.target = target;
  dlg.busy = false;
  dlg.refusal = '';
  dlg.refusalDetail = null;
  dlg.fieldErrors = {};
  if (type === 'batch') {
    dlg.form = { classId: activeGroupId.value || groups.value[0]?.classId || '' };
    if (!classes.value.length) {
      classesLoading.value = true;
      classApi.list()
        .then((d) => { classes.value = d.list; })
        .catch(() => {})
        .finally(() => { classesLoading.value = false; });
    }
  } else if (type === 'single') {
    dlg.form = { keyword: '', studentId: '' };
    searchResults.value = [];
  }
}
function closeDlg() {
  if (dlg.busy) return;
  dlg.type = '';
}

/* ---------- 批量加入（S13） ---------- */
const classes = ref([]);
const classesLoading = ref(false);
const joinedCountOf = (classId) => groups.value.find((g) => g.classId === classId)?.memberCount || 0;

async function submitBatch() {
  if (dlg.busy) return;
  dlg.busy = true;
  dlg.refusal = '';
  dlg.fieldErrors = {};
  try {
    const data = await memberApi.batchAdd(course.value.id, dlg.form.classId);
    await refreshAll();
    dlg.target = data; // { added, skipped }
    dlg.type = 'batchResult';
  } catch (err) {
    if (err.details?.field) dlg.fieldErrors[err.details.field] = err.message;
    else dlg.refusal = err.code === 'NETWORK' ? '无法连接服务，请稍后重试' : err.message;
  } finally {
    dlg.busy = false;
  }
}

/* ---------- 单独加入（S14） ----------
 * 置灰数据源：§3 学生列表带 courseId 时返回的 enrolled 可选字段（M6 优化，
 * 替代原「全量拉成员反查」），拉不到时后端 DUPLICATE 仍兜底 */
const searchResults = ref([]);
const searching = ref(false);
const enrolledIds = computed(() => new Set(searchResults.value.filter((s) => s.enrolled).map((s) => s.id)));

let kwTimer = null;
watch(() => dlg.form.keyword, (kw) => {
  if (dlg.type !== 'single') return;
  clearTimeout(kwTimer);
  kwTimer = setTimeout(async () => {
    const k = String(kw || '').trim();
    if (!k) { searchResults.value = []; return; }
    searching.value = true;
    try {
      const d = await studentApi.list({ keyword: k, courseId: course.value.id, page: 1, pageSize: 20 });
      searchResults.value = d.list;
    } catch {
      searchResults.value = [];
    } finally {
      searching.value = false;
    }
  }, 300);
});

async function submitSingle() {
  if (dlg.busy) return;
  if (!dlg.form.studentId) {
    dlg.refusal = '请先在列表中选择一名学生';
    return;
  }
  dlg.busy = true;
  dlg.refusal = '';
  try {
    const data = await memberApi.add(course.value.id, dlg.form.studentId);
    await refreshAll();
    dlg.target = data.item;
    dlg.type = 'singleResult';
  } catch (err) {
    dlg.refusal = err.code === 'NETWORK' ? '无法连接服务，请稍后重试' : err.message;
  } finally {
    dlg.busy = false;
  }
}

/* ---------- 删除课程（S12，拒绝后转「已取消」结果态） ---------- */
async function submitDelCourse() {
  if (dlg.busy) return;
  dlg.busy = true;
  try {
    await courseApi.remove(course.value.id);
    toastMsg(`课程「${course.value.name}」已删除`);
    router.push('/courses');
  } catch (err) {
    if (err.code === 'IN_USE') {
      dlg.step = 'refused';
      dlg.refusal = err.message;
      dlg.refusalDetail = err.details;
    } else {
      dlg.step = 'refused';
      dlg.refusal = err.code === 'NETWORK' ? '无法连接服务，请稍后重试' : err.message;
    }
  } finally {
    dlg.busy = false;
  }
}

/* ---------- 移除成员（S15，拒绝后转「已取消」结果态） ---------- */
async function submitRemove() {
  if (dlg.busy) return;
  dlg.busy = true;
  try {
    await memberApi.remove(course.value.id, dlg.target.enrollmentId);
    toastMsg(`学生 ${dlg.target.sno} ${dlg.target.name} 已移出课程`);
    dlg.type = '';
    await refreshAll();
  } catch (err) {
    if (err.code === 'IN_USE') {
      dlg.step = 'refused';
      dlg.refusal = err.message;
      dlg.refusalDetail = err.details;
    } else {
      dlg.step = 'refused';
      dlg.refusal = err.code === 'NETWORK' ? '无法连接服务，请稍后重试' : err.message;
    }
  } finally {
    dlg.busy = false;
  }
}

function removeReasonOf(target) {
  if (dlg.refusalDetail?.scoredSheets) {
    const withScore = target.score !== null && target.score !== undefined ? ` ${target.score}` : '';
    return {
      main: `${target.sno} ${target.name} · 已有草稿成绩${withScore}，请先清空该生成绩后再移除。`,
      sub: '若该生所在分组已最终确认，移除同样会被拒绝，且不影响已公布成绩。'
    };
  }
  return {
    main: dlg.refusal,
    sub: '移除以成绩安全为前提，避免已录入的成绩失去归属。'
  };
}

onMounted(loadDetail);
onUnmounted(() => pageTitle.reset());
</script>

<template>
  <div class="page">
    <!-- 成功提示条 -->
    <div v-if="toast" class="alert alert-ok toast" role="status">{{ toast }}</div>

    <!-- 课程详情读取失败 / 越权（M6 统一组件，保留「返回我的课程」次按钮） -->
    <ErrorRetry v-if="detailError" title="课程详情读取失败" :message="detailFailLine" @retry="loadDetail">
      <template #extra>
        <router-link class="btn" to="/courses">返回我的课程</router-link>
      </template>
    </ErrorRetry>

    <!-- 详情加载中 -->
    <section v-else-if="detailLoading" class="card">
      <div class="empty"><span class="spinner spinner-dark"></span><span>加载中…</span></div>
    </section>

    <template v-else>
      <!-- 课程信息条 -->
      <section class="card info-card">
        <div class="info-main">
          <div class="info-title">
            <span class="badge badge-primary mono">{{ course.code }}</span>
            <h3>{{ course.name }}</h3>
          </div>
          <p class="info-meta">
            归属教师：{{ session.user?.name }} · {{ course.classCount }} 个班级分组 ·
            {{ course.memberCount }} 名成员
          </p>
        </div>
        <div class="info-ops">
          <button class="btn btn-primary" @click="openDlg('batch')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
            按班批量加入
          </button>
          <button class="btn" @click="openDlg('single')">单独加入一名学生</button>
          <button class="btn btn-del-course" @click="openDlg('delCourse')">删除课程</button>
        </div>
      </section>

      <!-- 分组 chips（有成员才出现） -->
      <div v-if="groups.length" class="chip-row">
        <button v-for="g in groups" :key="g.classId" class="chip"
                :class="{ on: g.classId === activeGroupId }" @click="activeGroupId = g.classId">
          {{ g.className }} · {{ g.memberCount }} 人
        </button>
      </div>

      <!-- 固定分组说明条 -->
      <div v-if="groups.length" class="notice">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="1.7" stroke-linecap="round">
          <circle cx="12" cy="12" r="9" /><path d="M12 8v.01M12 11v5" />
        </svg>
        成员按「加入课程一刻的班级」固定分组；学生之后转班不会移动此分组，成绩也不随转班变化。
      </div>

      <!-- 零成员空态 -->
      <section v-if="!groups.length" class="card">
        <div class="empty tall">
          <span class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="9" cy="8" r="3.5" /><path d="M3.5 20c.6-3.4 2.8-5.5 5.5-5.5s4.9 2.1 5.5 5.5" />
              <path d="M17 8h5M19.5 5.5v5" />
            </svg>
          </span>
          <b>还没有成员</b>
          <span class="tiny">按班级批量加入最快捷，也可以单独添加个别学生。</span>
          <button class="btn btn-primary" @click="openDlg('batch')">按班级批量加入</button>
        </div>
      </section>

      <section v-else class="card">
        <!-- 成员表加载失败（M6 统一组件，紧凑卡内嵌） -->
        <ErrorRetry v-if="membersError" compact title="成员列表读取失败" :message="membersFailLine" @retry="loadMembers" />

        <!-- 加载中 -->
        <div v-else-if="membersLoading" class="empty">
          <span class="spinner spinner-dark"></span><span>加载中…</span>
        </div>

        <template v-else>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>学号</th>
                  <th>姓名</th>
                  <th>加入时班级</th>
                  <th>成绩状态</th>
                  <th class="ta-r">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="m in members" :key="m.enrollmentId">
                  <td class="num">{{ m.sno }}</td>
                  <td class="bold">{{ m.name }}</td>
                  <td>{{ m.className }}</td>
                  <td>
                    <span v-if="m.score !== null" class="score-tag"
                          :class="{ confirmed: m.sheetStatus === 'confirmed' }">
                      {{ m.sheetStatus === 'confirmed' ? '已确认' : '草稿' }} {{ m.score }}
                    </span>
                    <span v-else class="dim">未录入</span>
                  </td>
                  <td class="ta-r">
                    <button class="link as-btn del"
                            :disabled="m.hasScore || m.sheetStatus === 'confirmed'"
                            :title="m.hasScore ? '该生已有成绩，请先清空' : (m.sheetStatus === 'confirmed' ? '该分组成绩已确认' : '')"
                            @click="openDlg('removeMember', m)">移除课程</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <footer class="between table-foot">
            <span class="tiny dim">共 {{ total }} 名成员 · 第 {{ page }} / {{ totalPages }} 页</span>
            <div class="row">
              <button class="btn btn-sm" :disabled="page <= 1" @click="page--">上一页</button>
              <button class="btn btn-sm" :disabled="page >= totalPages" @click="page++">下一页</button>
            </div>
          </footer>
        </template>
      </section>
    </template>

    <!-- ========== 弹窗：按班批量加入（S13） ========== -->
    <AppModal v-if="dlg.type === 'batch'" title="按班级批量加入" confirm-text="确认加入"
              :busy="dlg.busy" @confirm="submitBatch" @cancel="closeDlg">
      <p class="dlg-desc">将该班尚未加入本课程的学生一次性加入；已在课程中的学生会被跳过，不会重复加入。</p>
      <div class="field">
        <label class="field-label">选择班级<span class="req">*</span></label>
        <select v-model="dlg.form.classId" class="select">
          <option v-for="c in classes" :key="c.id" :value="c.id">
            {{ c.name }}（本班 {{ c.studentCount }} 人 · 已在课程 {{ joinedCountOf(c.id) }} 人）
          </option>
        </select>
        <span v-if="dlg.fieldErrors.classId" class="field-error">{{ dlg.fieldErrors.classId }}</span>
      </div>
      <div v-if="dlg.refusal" class="refuse-block">{{ dlg.refusal }}</div>
      <div class="warn-block">成员按「加入课程一刻的班级」固定分组；加入后学生转班不会移动此分组。</div>
    </AppModal>

    <!-- ========== 弹窗：批量加入结果（S13-批量加入结果反馈） ========== -->
    <AppModal v-if="dlg.type === 'batchResult'" title="按班批量加入结果" hide-footer>
      <div class="result-cards">
        <div class="result-card ok">
          <b class="mono">{{ dlg.target.added }} <i>人</i></b>
          <span>实际新增</span>
        </div>
        <div class="result-card warn">
          <b class="mono">{{ dlg.target.skipped.length }} <i>人</i></b>
          <span>被跳过（已在课程中）</span>
        </div>
      </div>
      <div v-if="dlg.target.skipped.length" class="skip-box">
        <b>跳过名单</b>
        <p v-for="s in dlg.target.skipped" :key="s.sno">
          {{ s.sno }} {{ s.name }} · 已在课程中，本次未重复加入
        </p>
      </div>
      <div class="info-bar">批量加入只记录操作那一刻的名单；班级之后新招的学生不会自动出现在课程中。</div>
      <div class="result-foot">
        <button class="btn btn-primary" @click="dlg.type = ''">知道了</button>
      </div>
    </AppModal>

    <!-- ========== 弹窗：单独加入一名学生（S14） ========== -->
    <AppModal v-if="dlg.type === 'single'" title="单独加入一名学生" confirm-text="加入课程"
              :busy="dlg.busy" @confirm="submitSingle" @cancel="closeDlg">
      <p class="dlg-desc">按学号或姓名查找学生；已在该课程的学生会被跳过，不会重复加入。</p>
      <div class="field">
        <label class="field-label">搜索学生<span class="req">*</span></label>
        <input v-model="dlg.form.keyword" class="input" placeholder="输入学号或姓名关键词" />
      </div>
      <div class="pick-list">
        <div v-if="searching" class="empty" style="padding: 18px">
          <span class="spinner spinner-dark"></span><span class="tiny">搜索中…</span>
        </div>
        <p v-else-if="dlg.form.keyword.trim() && !searchResults.length" class="tiny dim pick-empty">
          没有匹配的学生，换个关键词试试。
        </p>
        <p v-else-if="!dlg.form.keyword.trim()" class="tiny dim pick-empty">
          输入关键词后从下方列表中选择。
        </p>
        <label v-for="s in searchResults" :key="s.id" class="pick-item"
               :class="{ off: enrolledIds.has(s.id) }">
          <input v-model="dlg.form.studentId" type="radio" name="pick-student"
                 :value="s.id" :disabled="enrolledIds.has(s.id)" />
          <span class="mono pick-sno">{{ s.sno }}</span>
          <span class="pick-name">{{ s.name }}</span>
          <span class="tiny dim">{{ s.className }}</span>
          <span v-if="enrolledIds.has(s.id)" class="badge">已在课程中</span>
        </label>
      </div>
      <div v-if="dlg.refusal" class="refuse-block">{{ dlg.refusal }}</div>
    </AppModal>

    <!-- ========== 弹窗：单独加入结果（S14-已加入） ========== -->
    <AppModal v-if="dlg.type === 'singleResult'" title="单独加入一名学生" hide-footer>
      <div class="cancel-block ok">
        <b>已加入</b>
        <span>加入成功，可立即录入成绩</span>
      </div>
      <div class="reason-box">
        <b>加入结果</b>
        <p>{{ dlg.target.sno }} {{ dlg.target.name }} · 已加入「{{ dlg.target.className }}」分组，成绩状态为未录入</p>
        <p class="dim">已在该课程的学生会被跳过，不会重复加入；加入时的班级将成为该生的固定分组。</p>
      </div>
      <div class="info-bar">单独加入用于个别补录；加入后该生出现在对应班级分组中，可立即录入成绩。</div>
      <div class="result-foot">
        <button class="btn btn-primary" @click="dlg.type = ''">知道了</button>
      </div>
    </AppModal>

    <!-- ========== 弹窗：删除课程（S12，拒绝转「已取消」） ========== -->
    <AppModal v-if="dlg.type === 'delCourse'" title="删除课程"
              :confirm-text="dlg.step === 'confirm' ? '删除课程' : '知道了'"
              :danger="dlg.step === 'confirm'"
              :busy="dlg.busy"
              @confirm="dlg.step === 'confirm' ? submitDelCourse() : (dlg.type = '')"
              @cancel="closeDlg">
      <template v-if="dlg.step === 'confirm'">
        <p class="dlg-desc">正在删除课程「{{ course.name }}（{{ course.code }}）」。删除后课程从你的课程列表消失，班级与学生目录不受影响。</p>
        <div class="warn-block">删除课程属高危操作：只要课程下仍有成员，删除一律被拒绝；系统会先检查成员引用。</div>
      </template>
      <template v-else>
        <div class="cancel-block">
          <b>已取消</b>
          <span>本次删除未执行</span>
        </div>
        <div class="reason-box">
          <b>阻止删除的原因</b>
          <p>{{ dlg.refusal }}</p>
        </div>
        <div class="info-bar">删除课程属高危操作：只要课程下仍有成员，或任一分组已经最终确认，删除一律被拒绝。</div>
      </template>
    </AppModal>

    <!-- ========== 弹窗：移除课程成员（S15，拒绝转「已取消」） ========== -->
    <AppModal v-if="dlg.type === 'removeMember'" title="移除课程成员"
              :confirm-text="dlg.step === 'confirm' ? '移除' : '知道了'"
              :danger="dlg.step === 'confirm'"
              :busy="dlg.busy"
              @confirm="dlg.step === 'confirm' ? submitRemove() : (dlg.type = '')"
              @cancel="closeDlg">
      <template v-if="dlg.step === 'confirm'">
        <p class="dlg-desc">
          正在将 {{ dlg.target.sno }} {{ dlg.target.name }} 移出「{{ course.name }}」。
          移除后其班级档案与登录账号保留，随时可重新加入。
        </p>
        <div class="warn-block">移除以成绩安全为前提：存在草稿成绩或所在分组已确认时一律拒绝，避免成绩失去归属。</div>
      </template>
      <template v-else>
        <div class="cancel-block">
          <b>已取消</b>
          <span>本次移除未执行</span>
        </div>
        <div class="reason-box">
          <b>被拒绝的成员</b>
          <p>{{ removeReasonOf(dlg.target).main }}</p>
          <p class="dim">{{ removeReasonOf(dlg.target).sub }}</p>
        </div>
        <div class="info-bar">移除以成绩安全为前提：存在草稿成绩或所在分组已确认时一律拒绝，避免成绩失去归属。</div>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* ---------- 课程信息条 ---------- */
.info-card {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 20px 24px;
}
.info-title { display: flex; align-items: center; gap: 10px; }
.info-title h3 { font-size: 17px; font-weight: 700; }
.info-meta { margin-top: 6px; font-size: 12.5px; color: var(--c-ink-2); }
.info-ops { display: flex; gap: 10px; flex-shrink: 0; }
.btn-del-course { color: var(--c-err); }
.btn-del-course:hover { background: var(--c-err-soft); color: var(--c-err); border-color: #F3D4CF; }

/* ---------- chips ---------- */
.chip-row { display: flex; gap: 10px; flex-wrap: wrap; }
.chip {
  height: 34px; padding: 0 16px; border-radius: var(--r-pill);
  border: 1px solid var(--c-line); background: var(--c-card);
  font-size: 13px; color: var(--c-ink-2); transition: .16s;
}
.chip:hover { border-color: var(--c-primary); color: var(--c-primary-ink); }
.chip.on {
  background: var(--c-primary); border-color: var(--c-primary);
  color: #fff; font-weight: 600;
  box-shadow: 0 4px 12px rgba(200, 95, 70, .18);
}

/* ---------- 说明条 ---------- */
.notice {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 14px; border-radius: var(--r-md);
  background: var(--c-soft); border: 1px solid var(--c-line);
  font-size: 12.5px; color: var(--c-ink-2);
}
.notice svg { flex-shrink: 0; color: var(--c-ink-3); }

/* ---------- 表格 ---------- */
.ta-r { text-align: right; }
.score-tag { color: var(--c-warn); font-weight: 600; font-size: 13px; }
.score-tag.confirmed { color: var(--c-ok); }
.as-btn { border: none; background: none; padding: 0; font-size: 13px; }
.as-btn.del { color: var(--c-err); }
.as-btn.del:disabled { color: var(--c-ink-3); opacity: .55; cursor: not-allowed; }
.table-foot { padding: 12px 18px; border-top: 1px solid var(--c-line); }

/* ---------- 空态 ---------- */
.empty-icon {
  width: 56px; height: 56px; border-radius: 50%;
  background: var(--c-primary-soft); color: var(--c-primary-ink);
  display: flex; align-items: center; justify-content: center;
}
.empty.tall { padding: 72px 20px; }
.empty-desc { max-width: 380px; font-size: 12.5px; line-height: 1.8; }
.empty .btn { margin-top: 6px; }

/* ---------- 弹窗内 ---------- */
.dlg-desc { margin-bottom: 14px; }
.field { margin-bottom: 12px; }

.warn-block {
  margin-top: 4px; padding: 10px 12px; border-radius: 12px;
  background: var(--c-warn-soft); border: 1px solid #F0DFC0;
  color: #8A5E1F; font-size: 12px; line-height: 1.7;
}
.refuse-block {
  margin-top: 12px; padding: 12px 14px; border-radius: 12px;
  background: var(--c-err-soft); border: 1px solid #F3D4CF;
  color: #8E3D34; font-size: 12.5px; line-height: 1.7;
}

/* 结果态（S12/S15「已取消」、S13/S14 结果弹窗） */
.cancel-block {
  padding: 16px 18px; border-radius: 12px; margin-bottom: 14px;
  background: var(--c-err-soft); border: 1px solid #F3D4CF; color: #8E3D34;
}
.cancel-block.ok { background: var(--c-ok-soft); border-color: #D8E7D9; color: #42663F; }
.cancel-block b { display: block; font-size: 17px; }
.cancel-block span { font-size: 12.5px; }
.reason-box {
  padding: 12px 14px; border-radius: 12px; margin-bottom: 12px;
  background: var(--c-soft); border: 1px solid var(--c-line);
  font-size: 12.5px; line-height: 1.8; color: var(--c-ink-2);
}
.reason-box b { display: block; margin-bottom: 4px; color: var(--c-ink); }
.info-bar {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 12px; border-radius: 12px;
  background: var(--c-soft); border: 1px solid var(--c-line);
  font-size: 12px; color: var(--c-ink-2); line-height: 1.7;
}
.result-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
.result-card {
  padding: 16px 18px; border-radius: 12px;
  display: flex; flex-direction: column; gap: 2px;
}
.result-card b { font-size: 26px; line-height: 1.2; }
.result-card b i { font-style: normal; font-size: 12px; font-weight: 400; color: var(--c-ink-3); }
.result-card span { font-size: 12px; }
.result-card.ok { background: var(--c-ok-soft); color: #42663F; border: 1px solid #D8E7D9; }
.result-card.warn { background: var(--c-warn-soft); color: #8A5E1F; border: 1px solid #F0DFC0; }
.skip-box {
  padding: 12px 14px; border-radius: 12px; margin-bottom: 12px;
  background: var(--c-soft); border: 1px solid var(--c-line);
  font-size: 12.5px; line-height: 1.9; color: var(--c-ink-2);
}
.skip-box b { display: block; margin-bottom: 2px; color: var(--c-ink); }
.result-foot { display: flex; justify-content: flex-end; margin-top: 14px; }

/* ---------- 单独加入：候选列表 ---------- */
.pick-list {
  border: 1px solid var(--c-line); border-radius: 12px;
  max-height: 240px; overflow-y: auto; margin-bottom: 12px;
}
.pick-empty { padding: 14px 16px; }
.pick-item {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 14px; cursor: pointer; font-size: 13.5px;
  border-bottom: 1px solid #F5EBE3;
}
.pick-item:last-child { border-bottom: none; }
.pick-item:hover { background: #FEFBF8; }
.pick-item.off { cursor: not-allowed; color: var(--c-ink-3); }
.pick-item.off:hover { background: none; }
.pick-sno { width: 90px; flex-shrink: 0; }
.pick-name { flex: 1; font-weight: 600; }
.pick-item.off .pick-name { font-weight: 400; }

/* ---------- 提示条 ---------- */
.toast { position: fixed; top: 76px; right: 24px; z-index: 1100; max-width: 420px; box-shadow: var(--sh-pop); }

@media (max-width: 900px) {
  .info-card { flex-direction: column; align-items: flex-start; }
}
</style>
