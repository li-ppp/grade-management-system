<script setup>
/* ============================================================
 * ScoresView —— 成绩录入与确认（S16—S20）
 * 硬规则：
 *   · 0 是有效分，清空才是未录入（INV-01）
 *   · 已确认不渲染输入框（INV-03，后端同样拒绝写）
 *   · 每次保存带 version；CONFLICT 绝不自动合并（INV-05）
 *   · 本地任一行非法就不发请求，与后端整批校验双保险（INV-10）
 * ============================================================ */
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { courseApi } from '../api/courses.js';
import { sheetApi } from '../api/sheets.js';
import AppModal from '../components/AppModal.vue';
import ErrorRetry from '../components/ErrorRetry.vue';

const PAGE_SIZE = 20;

/* ---------- 课程 / 班级选择 ---------- */
const courses = ref([]);
const detail = ref(null); // courseApi.detail：item 聚合 + groups
const selectedCourseId = ref('');
const selectedClassId = ref('');
const selectLoading = ref(true);
const selectError = ref('');

async function loadCourses() {
  selectLoading.value = true;
  selectError.value = null;
  try {
    const data = await courseApi.list();
    courses.value = data.list;
    if (!courses.value.some((c) => c.id === selectedCourseId.value)) {
      selectedCourseId.value = courses.value[0]?.id || '';
    }
  } catch (err) {
    selectError.value = err.code === 'NETWORK' ? '无法连接服务，请确认后端已启动' : err.message;
  } finally {
    selectLoading.value = false;
  }
}

async function loadDetail() {
  if (!selectedCourseId.value) { detail.value = null; return; }
  detail.value = null;
  try {
    detail.value = await courseApi.detail(selectedCourseId.value);
    const groups = detail.value.groups || [];
    if (!groups.some((g) => g.classId === selectedClassId.value)) {
      selectedClassId.value = groups[0]?.classId || '';
    }
  } catch (err) {
    selectError.value = err.code === 'NETWORK' ? '无法连接服务，请确认后端已启动' : err.message;
  }
}

watch(selectedCourseId, () => {
  selectedClassId.value = '';
  loadDetail();
});

/* ---------- 成绩单 ---------- */
const sheet = ref(null);
const sheetLoading = ref(false);
const sheetError = ref('');   // 读失败：整张成绩单没拿到，用 ErrorRetry 替换表格
const saveError = ref('');    // 写失败（S17-AC-04）：表格和未保存输入必须原样保留，只出提示条
const lastWriteAction = ref(''); // 'save' | 'confirm'，写失败重试时回到对应动作
const isConfirmed = computed(() => sheet.value?.status === 'confirmed');
const greenBar = ref(false); // S19 成功绿条（切班即消失）

async function loadSheet() {
  if (!selectedCourseId.value || !selectedClassId.value) {
    sheet.value = null;
    return;
  }
  sheetLoading.value = true;
  sheetError.value = '';
  saveError.value = '';
  greenBar.value = false;
  page.value = 1;
  try {
    const data = await sheetApi.get(selectedCourseId.value, selectedClassId.value);
    sheet.value = data.sheet;
    initDrafts();
  } catch (err) {
    sheet.value = null;
    sheetError.value = err.code === 'NETWORK' ? '无法连接服务，请确认后端已启动' : err.message;
  } finally {
    sheetLoading.value = false;
  }
}

watch(selectedClassId, loadSheet);

/* ---------- 本地草稿（输入即暂存区，与服务器值分离） ---------- */
const drafts = reactive({}); // studentId -> 输入框字符串
/* 加载/刷新后按服务器值初始化：未编辑的行也要显示原分数，而不是空白 */
function initDrafts() {
  Object.keys(drafts).forEach((k) => delete drafts[k]);
  (sheet.value?.rows || []).forEach((r) => { drafts[r.studentId] = origStr(r.score); });
}
const origStr = (score) => (score === null || score === undefined ? '' : String(score));

function isDirty(row) {
  if (!(row.studentId in drafts)) return false;
  return drafts[row.studentId] !== origStr(row.score);
}
function effectiveScore(row) {
  if (!(row.studentId in drafts)) return row.score;
  const v = drafts[row.studentId].trim();
  return v === '' ? null : Number(v);
}

/* 本地校验：只允许数字与一个小数点，0—100、一位小数 */
function localInvalidReason(row) {
  if (!(row.studentId in drafts)) return null;
  const v = drafts[row.studentId].trim();
  if (v === '') return null; // 留空 = 清空，合法
  if (!/^\d*\.?\d*$/.test(v)) return '分数必须是数字';
  const n = Number(v);
  if (n < 0 || n > 100) return `分数 ${v} 超出 0—100 的范围`;
  if (Math.round(n * 10) !== n * 10) return `分数 ${v} 超过一位小数`;
  return null;
}
const invalidRows = computed(() => (sheet.value?.rows || []).filter((r) => localInvalidReason(r)));

/* 渲染热路径收敛：每次按键只算一遍，模板与状态列查 Map，不再逐行重复执行正则校验 */
const invalidMap = computed(() => {
  const m = new Map();
  (sheet.value?.rows || []).forEach((r) => {
    const reason = localInvalidReason(r);
    if (reason) m.set(r.studentId, reason);
  });
  return m;
});
const statusMap = computed(() => new Map((sheet.value?.rows || []).map((r) => [r.studentId, statusOf(r)])));
const recordedCount = computed(() => (sheet.value?.rows || []).filter((r) => effectiveScore(r) !== null).length);

const dirtyCount = computed(() => (sheet.value?.rows || []).filter(isDirty).length);

/* 状态列文案（照原型逐字） */
function statusOf(row) {
  if (isConfirmed.value) {
    if (row.score === 0) return { text: '已确认（0 分）', cls: 'st-ok' };
    if (row.score !== null && row.score < 60) return { text: '已确认 · 低于 60', cls: 'st-bad' };
    return { text: '已确认', cls: 'st-ok' };
  }
  if (invalidMap.value.has(row.studentId)) return { text: '非法', cls: 'st-err' };
  if (isDirty(row)) {
    const v = drafts[row.studentId].trim();
    if (v === '') return { text: '本次已清空（与 0 分不同）', cls: 'st-dim' };
    if (row.score === null) return { text: '本次前录入', cls: 'st-dim' };
    return { text: `本次已修改（原 ${row.score}）`, cls: 'st-dim' };
  }
  if (row.score === null) return { text: '未录入（不是 0 分）', cls: 'st-null' };
  if (row.score === 0) return { text: '草稿 · 合法 0 分', cls: 'st-warn' };
  if (row.score === 100) return { text: '草稿 · 边界值 100', cls: 'st-warn' };
  if (row.score < 60) return { text: '草稿 · 低于 60 计不及格', cls: 'st-bad' };
  return { text: '草稿 · 已保存', cls: 'st-ok' };
}

/* ---------- 本地分页（rows 全量在内存，契约零改动） ---------- */
const page = ref(1);
const totalPages = computed(() => Math.max(1, Math.ceil((sheet.value?.rows?.length || 0) / PAGE_SIZE)));
const pagedRows = computed(() => {
  const rows = sheet.value?.rows || [];
  const start = (page.value - 1) * PAGE_SIZE;
  return rows.slice(start, start + PAGE_SIZE);
});

/* ---------- 暂存（S17） ---------- */
const saving = ref(false);

function openSaveFail(failures) {
  dlg.type = 'saveFail';
  dlg.failures = failures;
}

async function doSave() {
  if (saving.value || isConfirmed.value) return;
  if (invalidRows.value.length) {
    openSaveFail(invalidRows.value.map((r) => ({
      studentId: r.studentId, sno: r.sno, name: r.name, reason: localInvalidReason(r)
    })));
    return;
  }
  if (!dirtyCount.value) return;
  saving.value = true;
  const payloadRows = (sheet.value.rows || []).filter(isDirty).map((r) => ({
    studentId: r.studentId,
    score: drafts[r.studentId].trim() === '' ? null : Number(drafts[r.studentId])
  }));
  try {
    const data = await sheetApi.save(selectedCourseId.value, selectedClassId.value,
      { version: sheet.value.version, rows: payloadRows });
    sheet.value = data.sheet;
    initDrafts();
    loadDetail(); // KPI 数字随保存更新
    toastMsg('已暂存，可反复修改；确认前学生端看不到分数');
  } catch (err) {
    if (err.code === 'CONFLICT') await openConflict(err);
    else if (err.code === 'INVALID') openSaveFail(err.details?.failures || []);
    // 写失败只提示，不替换表格（S17-AC-04：已填内容不丢失，可直接重试）
    else {
      lastWriteAction.value = 'save';
      saveError.value = err.code === 'NETWORK' ? '无法连接服务，本次没有保存任何改动；已填内容未丢失，可直接重试' : err.message;
    }
  } finally {
    saving.value = false;
  }
}

/* ---------- 最终确认（S19） ---------- */
const locating = ref('');

function allFailures() {
  return (sheet.value?.rows || [])
    .filter((r) => effectiveScore(r) === null || localInvalidReason(r))
    .map((r) => ({
      studentId: r.studentId, sno: r.sno, name: r.name,
      reason: localInvalidReason(r) || '成绩未录入'
    }));
}

/* 确认入口：先本地齐备校验（双保险），过了才弹二次确认 */
function onConfirmClick() {
  const fails = allFailures();
  if (fails.length) {
    dlg.type = 'confirmFail';
    dlg.failures = fails;
    return;
  }
  dlg.type = 'confirmAsk';
}

async function doConfirm() {
  if (isConfirmed.value) return;
  confirming.value = true;
  try {
    const data = await sheetApi.confirm(selectedCourseId.value, selectedClassId.value,
      { version: sheet.value.version });
    sheet.value = data.sheet;
    initDrafts();
    greenBar.value = true;
    loadDetail();
  } catch (err) {
    if (err.code === 'CONFLICT') await openConflict(err);
    else if (err.code === 'INVALID') {
      dlg.type = 'confirmFail';
      dlg.failures = err.details?.failures || [];
    } else {
      // 同 S17-AC-04：确认写失败也不替换表格
      lastWriteAction.value = 'confirm';
      saveError.value = err.code === 'NETWORK' ? '无法连接服务，本次没有保存任何改动；已填内容未丢失，可直接重试' : err.message;
    }
  } finally {
    confirming.value = false;
  }
}

/* 写失败后的重试：回到上一次失败的动作（暂存或确认） */
function retryWrite() {
  saveError.value = '';
  if (lastWriteAction.value === 'confirm') doConfirm();
  else doSave();
}

/* ---------- 导出 CSV（S25，仅已确认；后端同样拒绝草稿） ---------- */
const exporting = ref(false);
const exportError = ref('');

async function doExport() {
  if (exporting.value || !isConfirmed.value) return;
  exporting.value = true;
  exportError.value = '';
  try {
    const course = courses.value.find((c) => c.id === selectedCourseId.value);
    const clsName = detail.value?.groups?.find((g) => g.classId === selectedClassId.value)?.className || '';
    const filename = `${course?.code || 'course'}-${clsName}.csv`;
    await sheetApi.exportCsv(selectedCourseId.value, selectedClassId.value, filename);
    toastMsg(`已导出 ${filename}`);
  } catch (err) {
    exportError.value = err.code === 'NETWORK' ? '无法连接服务，请确认后端已启动后重试' : err.message;
  } finally {
    exporting.value = false;
  }
}

/* 点击失败名单定位到该生所在页并高亮 1.5s（S19） */
async function locateStudent(studentId) {
  const rows = sheet.value?.rows || [];
  const idx = rows.findIndex((r) => r.studentId === studentId);
  if (idx < 0) return;
  page.value = Math.floor(idx / PAGE_SIZE) + 1;
  locating.value = studentId;
  await nextTick();
  document.getElementById('row-' + studentId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => (locating.value = ''), 1500);
}

/* ---------- 冲突（S20）：绝不自动合并 ---------- */
const conflict = ref(null); // { latestVersion, latestRows, attempted }
const confirming = ref(false);

async function openConflict(err) {
  // 前端自己重新 GET 做结果对照；本地输入原样保留
  let latest = null;
  try {
    const d = await sheetApi.get(selectedCourseId.value, selectedClassId.value);
    latest = d.sheet;
  } catch { /* 拿不到最新就只显示提示 */ }
  conflict.value = {
    latestVersion: err.details?.latestVersion ?? latest?.version ?? '—',
    latestRows: latest?.rows || [],
    attempted: (sheet.value?.rows || []).filter(isDirty).map((r) => ({
      sno: r.sno, name: r.name,
      mine: drafts[r.studentId]?.trim() === '' ? '已清空' : drafts[r.studentId],
      server: (latest?.rows || []).find((x) => x.studentId === r.studentId)
    }))
  };
  dlg.type = 'conflict';
}
async function conflictReload() {
  dlg.type = '';
  await loadSheet(); // 丢弃本地改动，看最新
  toastMsg('已载入最新成绩单，未保存的本地输入已放弃');
}

/* 读失败后的重试：页面上若有未暂存输入，先二次确认再重新载入（防 initDrafts 覆盖） */
function hasUnsavedInput() {
  return Object.values(drafts).some((v) => String(v).trim() !== '');
}
const unsavedInputCount = computed(() =>
  Object.values(drafts).filter((v) => String(v).trim() !== '').length
);
function onSheetRetry() {
  if (hasUnsavedInput()) { dlg.type = 'reloadAsk'; return; }
  loadSheet();
}
async function forceReload() {
  dlg.type = '';
  await loadSheet();
}

/* ---------- 弹窗 ---------- */
const dlg = reactive({ type: '', failures: [] });
function closeDlg() { dlg.type = ''; }

/* ---------- 提示条 ---------- */
const toast = ref('');
let toastTimer = null;
function toastMsg(msg) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ''), 4200);
}

/* ---------- 空态 ---------- */
const hasCourses = computed(() => courses.value.length > 0);
const hasMembers = computed(() => (detail.value?.groups?.length || 0) > 0);

onMounted(loadCourses);
</script>

<template>
  <div class="page">
    <div v-if="toast" class="alert alert-ok toast" role="status">{{ toast }}</div>

    <!-- 顶层失败（M6 统一组件） -->
    <ErrorRetry v-if="selectError" title="成绩录入页读取失败" :message="selectError" @retry="loadCourses" />

    <!-- 没有任何课程 -->
    <section v-else-if="selectLoading" class="card">
      <div class="empty"><span class="spinner spinner-dark"></span><span>加载中…</span></div>
    </section>
    <section v-else-if="!hasCourses" class="card">
      <div class="empty tall">
        <b>还没有课程</b>
        <span class="tiny">先创建课程并加入学生，才能录入成绩。</span>
        <router-link class="btn btn-primary" to="/courses/new">新建课程</router-link>
      </div>
    </section>

    <!-- 课程还没有成员 -->
    <section v-else-if="!hasMembers && detail" class="card">
      <div class="empty tall">
        <span class="empty-icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="9" cy="8" r="3.5" /><path d="M3.5 20c.6-3.4 2.8-5.5 5.5-5.5s4.9 2.1 5.5 5.5" />
            <path d="M17 8h5M19.5 5.5v5" />
          </svg>
        </span>
        <b>这门课还没有学生</b>
        <span class="tiny">按班级批量加入后即可录入成绩。</span>
        <router-link class="btn btn-primary" :to="'/courses/' + selectedCourseId">去课程详情按班加入</router-link>
      </div>
    </section>

    <template v-else>
      <!-- 状态胶囊（页内呈现，右对齐） -->
      <div class="pill-row">
        <span v-if="sheet" class="pill" :class="isConfirmed ? 'pill-ok' : 'pill-warn'">
          {{ isConfirmed ? '已最终确认 · 只读' : '草稿 · 尚未最终确认' }}
        </span>
      </div>

      <!-- 选择条 -->
      <section class="card pick-card">
        <div class="field-inline">
          <label class="field-label">课程</label>
          <select v-model="selectedCourseId" class="select">
            <option v-for="c in courses" :key="c.id" :value="c.id">{{ c.name }}（{{ c.code }}）</option>
          </select>
        </div>
        <div class="field-inline">
          <label class="field-label">班级</label>
          <select v-model="selectedClassId" class="select">
            <option v-for="g in detail?.groups || []" :key="g.classId" :value="g.classId">{{ g.className }}</option>
          </select>
        </div>
        <span v-if="sheet" class="tiny dim class-progress">
          本班 {{ recordedCount }}/{{ sheet.rows.length }} ·
          已录 {{ sheet.rows.length ? Math.round((recordedCount / sheet.rows.length) * 100) : 0 }}%
        </span>
      </section>

      <!-- KPI + 操作（照原型：按钮在 KPI 卡右侧） -->
      <section class="card kpi-card">
        <div class="kpi-row">
          <div class="kpi"><b class="mono">{{ detail?.item?.memberCount ?? 0 }}</b><span>应录入人数（全部）</span></div>
          <div class="kpi"><b class="mono kpi-ok">{{ detail?.item?.scoredCount ?? 0 }}</b><span>已录入（含草稿）</span></div>
          <div class="kpi"><b class="mono kpi-warn">{{ detail?.item?.unrecordedCount ?? 0 }}</b><span>未录入（待补）</span></div>
          <div class="kpi-ops">
            <span v-if="dirtyCount" class="tiny dirty-hint">已修改 {{ dirtyCount }} 项（未暂存）</span>
            <button v-if="!isConfirmed" class="btn btn-soft-primary btn-pill" :disabled="saving || !dirtyCount || invalidRows.length"
                    @click="doSave">
              <span v-if="saving" class="spinner"></span>{{ saving ? '暂存中…' : '暂存（可反复执行）' }}
            </button>
            <button v-else class="btn btn-pill" disabled>暂存（已停用）</button>
            <button v-if="!isConfirmed" class="btn btn-primary btn-pill" :disabled="confirming" @click="onConfirmClick">
              <span v-if="confirming" class="spinner"></span>{{ confirming ? '确认中…' : '最终确认并公布' }}
            </button>
            <button v-else class="btn btn-pill btn-readonly-pill" disabled>已最终确认 · 只读</button>
            <button v-if="isConfirmed" class="btn btn-soft-primary btn-pill" :disabled="exporting" @click="doExport"
                    title="导出本班已确认成绩为 CSV 文件">
              <span v-if="exporting" class="spinner"></span>{{ exporting ? '导出中…' : '导出 CSV' }}
            </button>
          </div>
        </div>
      </section>

      <!-- 成功绿条（S19） -->
      <div v-if="greenBar" class="alert alert-ok">
        最终确认成功：本班 {{ sheet?.rows?.length }} 名学生成绩已公布，学生端可查询本人最终分数。
      </div>

      <!-- 导出失败红条（S25）：独立于写失败重试，避免误触发暂存 -->
      <div v-if="exportError" class="alert export-error" role="alert">
        <span>{{ exportError }}</span>
        <span class="row save-error-ops">
          <button class="btn btn-sm" @click="exportError = ''">关闭</button>
          <button class="btn btn-sm btn-primary" :disabled="exporting" @click="doExport">重试导出</button>
        </span>
      </div>

      <!-- 写失败提示条（S17-AC-04）：只提示不替换表格，未保存输入原样保留 -->
      <div v-if="saveError" class="alert alert-warn save-error" role="alert">
        <span>{{ saveError }}</span>
        <span class="row save-error-ops">
          <button class="btn btn-sm" @click="saveError = ''">关闭</button>
          <button class="btn btn-sm btn-primary" :disabled="saving || confirming" @click="retryWrite">
            {{ lastWriteAction === 'confirm' ? '重试确认' : '重试暂存' }}
          </button>
        </span>
      </div>

      <!-- 成绩表 -->
      <section class="card">
        <div v-if="sheetLoading" class="empty">
          <span class="spinner spinner-dark"></span><span>加载中…</span>
        </div>
        <ErrorRetry v-else-if="sheetError" compact title="成绩单读取失败" :message="sheetError" @retry="onSheetRetry" />
        <template v-else-if="sheet">
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>学号</th>
                  <th>姓名</th>
                  <th>成绩（0—100，最多一位小数）</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in pagedRows" :key="r.studentId" :id="'row-' + r.studentId"
                    class="score-row" :class="{ flash: locating === r.studentId, invalid: invalidMap.has(r.studentId) }">
                  <td class="num">{{ r.sno }}</td>
                  <td class="bold">{{ r.name }}</td>
                  <td>
                    <input v-if="!isConfirmed" v-model="drafts[r.studentId]"
                           class="input score-input mono"
                           :class="{ 'score-invalid': invalidMap.has(r.studentId) }"
                           placeholder="未录入" inputmode="decimal"
                           @input="drafts[r.studentId] = drafts[r.studentId].replace(/[^0-9.]/g, '')" />
                    <b v-else class="mono" :class="{ 'score-bad': r.score !== null && r.score < 60 }">
                      {{ r.score === null ? '—' : r.score }}
                    </b>
                  </td>
                  <td><span class="st" :class="statusMap.get(r.studentId)?.cls">{{ statusMap.get(r.studentId)?.text }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
          <footer class="between table-foot">
            <span class="tiny dim">共 {{ sheet.rows.length }} 名学生 · 第 {{ page }} / {{ totalPages }} 页</span>
            <div class="row">
              <button class="btn btn-sm" :disabled="page <= 1" @click="page--">上一页</button>
              <button class="btn btn-sm" :disabled="page >= totalPages" @click="page++">下一页</button>
            </div>
          </footer>
          <div class="sheet-note">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 8v.01M12 11v5" /></svg>
            <span v-if="!isConfirmed">暂存允许留空，可反复执行，只保存本次改动；清空与填 0 是两种不同的状态。非法分数会整单拒绝并指出是哪名学生。</span>
            <span v-else>该「课程 + 班级」已最终确认并公布，成绩进入只读；重复确认或修改一律拒绝，同一课程的其他班级不受影响。</span>
          </div>
        </template>
      </section>
    </template>

    <!-- ========== 确认前二次确认 ========== -->
    <AppModal v-if="dlg.type === 'confirmAsk'" title="最终确认并公布" confirm-text="最终确认并公布" danger
              :busy="confirming" @confirm="doConfirm" @cancel="closeDlg">
      确认后本班成绩将公布给学生，不能再修改。请先核对全班成绩均已录入完整。
    </AppModal>

    <!-- ========== 暂存被拒（S17） ========== -->
    <AppModal v-if="dlg.type === 'saveFail'" title="暂存成绩" hide-footer>
      <div class="alert">
        本次暂存未保存：有 {{ dlg.failures.length }} 名学生填写的分数不合法，本次不保存任何改动。
      </div>
      <div class="reason-box">
        <b>校验未通过的分数</b>
        <p v-for="f in dlg.failures" :key="f.studentId" class="fail-line">
          {{ f.sno }} {{ f.name }} · {{ f.reason }}
        </p>
      </div>
      <div class="info-bar">分数须为 0—100 且最多一位小数；任一分数不合法时整单拒绝、不做部分保存；已填内容留在页面供修改，可反复重试。</div>
      <div class="result-foot">
        <button class="btn btn-primary" @click="closeDlg">返回修改分数</button>
      </div>
    </AppModal>

    <!-- ========== 确认被拒（S19 指名到人，可点击定位） ========== -->
    <AppModal v-if="dlg.type === 'confirmFail'" title="最终确认并公布" hide-footer>
      <div class="alert">
        本次确认未通过：该班仍有 {{ dlg.failures.filter((f) => f.reason === '成绩未录入').length }} 名学生未录入成绩，整班维持未公布状态。
      </div>
      <div class="reason-box">
        <b>校验未通过的学生（共 {{ dlg.failures.length }} 名）</b>
        <p v-for="f in dlg.failures" :key="f.studentId" class="fail-line as-link"
           @click="locateStudent(f.studentId)">
          {{ f.sno }} {{ f.name }} · {{ f.reason }}
        </p>
      </div>
      <div class="info-bar">全部学生均有合法成绩后才允许确认；确认后该「课程 + 班级」永久只读，同一课程的其他班级不受影响。</div>
      <div class="result-foot">
        <button class="btn btn-primary" @click="closeDlg">返回补录未录入的学生</button>
      </div>
    </AppModal>

    <!-- ========== 读失败重试前的未保存输入保护 ========== -->
    <AppModal v-if="dlg.type === 'reloadAsk'" title="重新载入成绩单" confirm-text="放弃输入并重新载入" danger
              @confirm="forceReload" @cancel="closeDlg">
      页面上还有 {{ unsavedInputCount }} 处未暂存的输入。重新载入会用服务器数据覆盖这些输入，且无法恢复。建议先回到有网络的环境点「暂存」。
    </AppModal>

    <!-- ========== 并发冲突（S20） ========== -->
    <AppModal v-if="dlg.type === 'conflict'" title="保存未成功：成绩已被更新" hide-footer>
      <div class="alert alert-warn">
        这份成绩单在你打开之后已被另一窗口（或另一台设备）保存过。你正在保存的是旧版本，已被拒绝覆盖。
      </div>
      <div class="reason-box">
        <b>结果对照</b>
        <p v-for="a in conflict.attempted" :key="a.sno">
          <span class="dim">服务器最新</span>
          {{ a.sno }} {{ a.name }} {{ a.server?.score === null || a.server?.score === undefined ? '未录入' : a.server.score }} 分
          （version {{ conflict.latestVersion }}）
        </p>
        <p v-for="a in conflict.attempted" :key="'mine-' + a.sno">
          <span class="dim">你刚填的</span>
          {{ a.sno }} {{ a.name }} {{ a.mine }} 分 · 仍保留在页面上，未被覆盖或清空
        </p>
      </div>
      <div class="info-bar">系统不会自动合并两次输入；请核对最新结果后自行决定保留哪一份。已最终确认的成绩单一律拒绝再写入。</div>
      <div class="result-foot row">
        <button class="btn" @click="closeDlg">保留我的输入，待核对</button>
        <button class="btn btn-primary" @click="conflictReload">查看最新结果</button>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
/* ---------- 状态胶囊 ---------- */
.pill-row { display: flex; justify-content: flex-end; }
.pill {
  height: 26px; padding: 0 14px; border-radius: var(--r-pill);
  display: inline-flex; align-items: center;
  font-size: 12px; font-weight: 600;
}
.pill-warn { background: var(--c-warn-soft); color: #8A5E1F; border: 1px solid #F0DFC0; }
.pill-ok { background: var(--c-ok-soft); color: #42663F; border: 1px solid #D8E7D9; }

/* ---------- 选择条 ---------- */
.pick-card { display: flex; align-items: flex-end; gap: 14px; padding: 16px 20px; }
.field-inline { display: flex; flex-direction: column; gap: 5px; }
.field-inline .select { width: 220px; height: 36px; }
.class-progress { padding-bottom: 9px; }

/* ---------- KPI 卡 ---------- */
.kpi-card { padding: 18px 24px; }
.kpi-row { display: flex; align-items: center; gap: 28px; }
.kpi { display: flex; flex-direction: column; }
.kpi b { font-size: 26px; font-weight: 700; line-height: 1.2; }
.kpi span { font-size: 11.5px; color: var(--c-ink-3); }
.kpi-ok { color: var(--c-ok); }
.kpi-warn { color: var(--c-warn); }
.kpi-ops { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.dirty-hint { color: var(--c-warn); }
.btn-soft-primary {
  background: var(--c-primary-soft); color: var(--c-primary-ink);
  border-color: #F3D9C8;
}
.btn-soft-primary:hover:not(:disabled) { background: #F5DCC9; color: var(--c-primary-ink); border-color: var(--c-primary); }
.btn-readonly-pill { color: var(--c-ink-3); }

/* ---------- 表格 ---------- */
.score-input { width: 88px; text-align: center; padding: 0 8px; height: 34px; }
.score-invalid { border-color: var(--c-err); background: var(--c-err-soft); }
.score-bad { color: var(--c-err); }
.score-row.flash td { background: var(--c-primary-soft); transition: background .2s; }
.score-row.invalid td { background: #FDF3F0; }
.st { font-size: 12.5px; }
.st-ok { color: var(--c-ok); }
.st-warn { color: #B87B2A; }
.st-bad { color: var(--c-err); }
.st-err { color: var(--c-err); font-weight: 600; }
.st-null { color: var(--c-ink-3); }
.st-dim { color: var(--c-ink-3); }
.table-foot { padding: 12px 18px; border-top: 1px solid var(--c-line); }
.sheet-note {
  display: flex; align-items: flex-start; gap: 8px;
  margin: 0 18px 16px; padding: 10px 14px; border-radius: var(--r-md);
  background: var(--c-soft); border: 1px solid var(--c-line);
  font-size: 12px; color: var(--c-ink-2); line-height: 1.7;
}
.sheet-note svg { flex-shrink: 0; margin-top: 3px; color: var(--c-ink-3); }

/* ---------- 空态 ---------- */
.empty-icon {
  width: 56px; height: 56px; border-radius: 50%;
  background: var(--c-primary-soft); color: var(--c-primary-ink);
  display: flex; align-items: center; justify-content: center;
}
.empty.tall { padding: 72px 20px; }
.empty .btn { margin-top: 6px; }

/* ---------- 弹窗内 ---------- */
.reason-box {
  padding: 12px 14px; border-radius: 12px; margin: 12px 0;
  background: var(--c-soft); border: 1px solid var(--c-line);
  font-size: 12.5px; line-height: 1.9; color: var(--c-ink-2);
}
.reason-box b { display: block; margin-bottom: 4px; color: var(--c-ink); }
.fail-line { margin: 0; }
.fail-line.as-link { cursor: pointer; color: var(--c-err); }
.fail-line.as-link:hover { text-decoration: underline; }
.info-bar {
  padding: 10px 12px; border-radius: 12px;
  background: var(--c-soft); border: 1px solid var(--c-line);
  font-size: 12px; color: var(--c-ink-2); line-height: 1.7;
}
.result-foot { display: flex; justify-content: flex-end; margin-top: 14px; gap: 10px; }

/* ---------- 提示条 ---------- */
.toast { position: fixed; top: 76px; right: 24px; z-index: 1100; max-width: 420px; box-shadow: var(--sh-pop); }

/* ---------- 写失败提示条 ---------- */
.save-error {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.save-error-ops { flex-shrink: 0; gap: 8px; }

@media (max-width: 900px) {
  .kpi-row { flex-wrap: wrap; gap: 14px; }
  .kpi-ops { margin-left: 0; width: 100%; justify-content: flex-end; }
  .pick-card { flex-direction: column; align-items: stretch; }
  .field-inline .select { width: 100%; }
}
</style>
