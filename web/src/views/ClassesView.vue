】po<script setup>
/* ============================================================
 * ClassesView —— 班级与学生（S03—S09）
 * 左栏班级目录（选中 / 新建 / 重命名 / 删除），右栏学生表（查找 / 分页）
 * 弹窗统一走 AppModal；删除保护（IN_USE）在弹窗内出红色拒绝块
 * ============================================================ */
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { classApi } from '../api/classes.js';
import { studentApi } from '../api/students.js';
import AppModal from '../components/AppModal.vue';
import ErrorRetry from '../components/ErrorRetry.vue';

const PAGE_SIZE = 20;

/* ---------- 班级目录 ---------- */
const classes = ref([]);
const selectedClassId = ref('');
const classesLoading = ref(true);
const classesError = ref('');
const selectedClass = computed(() => classes.value.find((c) => c.id === selectedClassId.value) || null);

async function loadClasses() {
  classesLoading.value = true;
  classesError.value = '';
  try {
    const data = await classApi.list();
    classes.value = data.list;
    // 当前选中项被删掉时回落到第一个，保证右栏始终有班级可看
    if (!classes.value.some((c) => c.id === selectedClassId.value)) {
      selectedClassId.value = classes.value[0]?.id || '';
    }
  } catch (err) {
    classesError.value = err.code === 'NETWORK' ? '无法连接服务，请确认后端已启动' : err.message;
  } finally {
    classesLoading.value = false;
  }
}

/* ---------- 学生表 ---------- */
const students = ref([]);
const total = ref(0);
const page = ref(1);
const keyword = ref('');
const studentsLoading = ref(false);
const studentsError = ref(null); // { code, message, status }
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));

/* 失败态首行：断网与 5xx 文案分开（对齐 M1 课程页失败块） */
const failLine1 = computed(() => {
  const e = studentsError.value;
  if (!e) return '';
  if (e.code === 'NETWORK') return '无法连接服务，请确认后端已启动。';
  if ((e.status || 0) >= 500) return `服务器返回 ${e.status}。`;
  return e.message;
});

async function loadStudents() {
  if (!selectedClassId.value) {
    students.value = [];
    total.value = 0;
    return;
  }
  studentsLoading.value = true;
  studentsError.value = '';
  try {
    const data = await studentApi.list({
      classId: selectedClassId.value,
      keyword: keyword.value.trim(),
      page: page.value,
      pageSize: PAGE_SIZE
    });
    students.value = data.list;
    total.value = data.total;
    // 删人后本页可能被清空，回退一页避免停留在空页
    if (!data.list.length && data.total && page.value > 1) {
      page.value = Math.ceil(data.total / PAGE_SIZE);
    }
  } catch (err) {
    studentsError.value = { code: err.code, message: err.message, status: err.status };
  } finally {
    studentsLoading.value = false;
  }
}

watch(selectedClassId, () => {
  page.value = 1;
  loadStudents();
});
watch(page, loadStudents);

let kwTimer = null;
watch(keyword, () => {
  clearTimeout(kwTimer);
  kwTimer = setTimeout(() => {
    page.value = 1;
    loadStudents();
  }, 300);
});
function clearSearch() {
  keyword.value = '';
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
const dlg = reactive({ type: '', target: null, form: {}, busy: false, refusal: '', fieldErrors: {} });

function openDlg(type, target = null) {
  dlg.type = type;
  dlg.target = target;
  dlg.busy = false;
  dlg.refusal = '';
  dlg.fieldErrors = {};
  if (type === 'createClass') dlg.form = { name: '', dept: '', grade: '' };
  else if (type === 'renameClass') dlg.form = { name: target.name };
  else if (type === 'addStudent') dlg.form = { sno: '', name: '', classId: selectedClassId.value };
  else if (type === 'editStudent') dlg.form = { sno: target.sno, name: target.name, classId: target.classId };
  else dlg.form = {};
}
function closeDlg() {
  if (dlg.busy) return;
  dlg.type = '';
}

async function submitDlg() {
  if (dlg.busy) return;
  dlg.busy = true;
  dlg.refusal = '';
  dlg.fieldErrors = {};
  try {
    if (dlg.type === 'createClass') {
      const data = await classApi.create({ ...dlg.form });
      toastMsg(`班级「${data.item.name}」已创建`);
      await loadClasses();
      selectedClassId.value = data.item.id;
      dlg.type = '';
    } else if (dlg.type === 'renameClass') {
      await classApi.rename(dlg.target.id, dlg.form.name);
      toastMsg('班级已重命名，历史分组与成绩不受影响');
      await loadClasses();
      dlg.type = '';
    } else if (dlg.type === 'delClass') {
      await classApi.remove(dlg.target.id);
      toastMsg('班级已删除');
      await loadClasses(); // 若删的是选中项，loadClasses 会回落选择并触发右栏刷新
      dlg.type = '';
    } else if (dlg.type === 'addStudent') {
      const data = await studentApi.create({ ...dlg.form });
      await Promise.all([loadClasses(), loadStudents()]);
      // 初始口令只显示一次：转常驻结果弹窗让教师当场抄录（原型 P05），不进 toast
      dlg.target = data;
      dlg.type = 'addStudentResult';
    } else if (dlg.type === 'editStudent') {
      const snoChanged = dlg.form.sno !== dlg.target.sno;
      await studentApi.update(dlg.target.id,
        { sno: dlg.form.sno, name: dlg.form.name, classId: dlg.form.classId });
      toastMsg(snoChanged
        ? `学号已更新，登录名同步为 ${dlg.form.sno}`
        : '学生资料已更新，历史课程分组保持不变');
      await Promise.all([loadClasses(), loadStudents()]);
      dlg.type = '';
    } else if (dlg.type === 'delStudent') {
      await studentApi.remove(dlg.target.id);
      toastMsg('学生及其登录账号已删除');
      await Promise.all([loadClasses(), loadStudents()]);
      dlg.type = '';
    }
  } catch (err) {
    if (err.code === 'IN_USE') {
      // 删除保护：拒绝块留在弹窗内，教师能看清后果（S06-AC-02/03、S09-AC-02）
      dlg.refusal = err.message;
    } else if (err.details?.field) {
      dlg.fieldErrors[err.details.field] = err.message;
    } else {
      dlg.refusal = err.code === 'NETWORK' ? '无法连接服务，请稍后重试' : err.message;
    }
  } finally {
    dlg.busy = false;
  }
}

onMounted(loadClasses);
</script>

<template>
  <div class="page">
    <!-- 成功提示条（轻轻一扫的绿色提示） -->
    <div v-if="toast" class="alert alert-ok toast" role="status">{{ toast }}</div>

    <div class="layout">
      <!-- ========== 左栏：班级目录 ========== -->
      <aside class="card side">
        <header class="between side-head">
          <h3 class="side-title">班级目录</h3>
          <button class="btn btn-sm btn-primary btn-pill" @click="openDlg('createClass')">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
            新建
          </button>
        </header>

        <div v-if="classesLoading" class="empty">
          <span class="spinner spinner-dark"></span><span>加载中…</span>
        </div>
        <div v-else-if="classesError" class="side-body">
          <ErrorRetry compact title="班级列表读取失败" :message="classesError" @retry="loadClasses" />
        </div>
        <ul v-else-if="classes.length" class="cls-list">
          <li v-for="c in classes" :key="c.id" class="cls-item"
              :class="{ active: c.id === selectedClassId }" @click="selectedClassId = c.id">
            <span class="cls-name nowrap">{{ c.name }}</span>
            <span class="cls-count mono">{{ c.studentCount }} 人</span>
            <span class="cls-ops" @click.stop>
              <button class="op-btn" title="重命名" @click="openDlg('renameClass', c)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" /><path d="M13.5 6.5l3 3" />
                </svg>
              </button>
              <button class="op-btn danger" title="删除" @click="openDlg('delClass', c)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 7h16" /><path d="M9 7V4.5h6V7" /><path d="M6.5 7l1 13h9l1-13" /><path d="M10 11v5M14 11v5" />
                </svg>
              </button>
            </span>
          </li>
        </ul>
        <div v-else class="empty">
          <b>暂无可管理的班级</b>
          <span class="tiny">共享目录里一个班都没有，新建后即可添加学生。</span>
          <button class="btn btn-primary" @click="openDlg('createClass')">新建班级</button>
        </div>

        <footer class="side-foot tiny dim">
          班级与学生目录由全体教师共同维护；重命名不影响历史分组与成绩。
        </footer>
      </aside>

      <!-- ========== 右栏：学生表 ========== -->
      <section class="card main">
        <div class="toolbar">
          <div class="search-wrap grow">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
            </svg>
            <input v-model="keyword" class="search-input" placeholder="按学号或姓名查找学生" />
          </div>
          <span v-if="selectedClass" class="badge badge-primary cls-badge">
            班级：{{ selectedClass.name }}
          </span>
          <button class="btn btn-primary" :disabled="!selectedClass" @click="openDlg('addStudent')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
            添加学生
          </button>
        </div>

        <!-- 加载中 -->
        <div v-if="studentsLoading" class="empty">
          <span class="spinner spinner-dark"></span><span>加载中…</span>
        </div>

        <!-- 加载失败（M6 统一组件），与「无匹配」严格区分 -->
        <ErrorRetry v-else-if="studentsError" title="学生列表读取失败" :message="failLine1" @retry="loadStudents" />

        <!-- 搜索无结果（S03-AC-03） -->
        <div v-else-if="keyword.trim() && !students.length" class="empty">
          <span class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /><path d="M8.5 8.5l5 5M13.5 8.5l-5 5" />
            </svg>
          </span>
          <b>没有匹配的学生</b>
          <p class="empty-desc">关键词 “{{ keyword }}” 在该班没有匹配的学生。</p>
          <button class="btn" @click="clearSearch">清空搜索</button>
        </div>

        <!-- 班级里还没有学生 -->
        <div v-else-if="!students.length" class="empty">
          <span class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="9" cy="8" r="3.5" /><path d="M3.5 20c.6-3.4 2.8-5.5 5.5-5.5s4.9 2.1 5.5 5.5" />
              <path d="M17 8h5M19.5 5.5v5" />
            </svg>
          </span>
          <b>该班还没有学生</b>
          <span class="tiny">添加学生后，系统会同步创建其登录账号。</span>
          <button class="btn btn-primary" @click="openDlg('addStudent')">添加学生</button>
        </div>

        <template v-else>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>学号</th>
                  <th>姓名</th>
                  <th>当前班级</th>
                  <th>登录名</th>
                  <th class="ta-r">操作</th>
                </tr>
              </thead>
              <tbody>
                <!-- 点学生行进入资料维护（S03-AC-02 衔接 S08） -->
                <tr v-for="s in students" :key="s.id" class="stu-row" @click="openDlg('editStudent', s)">
                  <td class="num">{{ s.sno }}</td>
                  <td class="bold">{{ s.name }}</td>
                  <td>{{ s.className }}</td>
                  <td class="mono">{{ s.login }}</td>
                  <td class="ta-r" @click.stop>
                    <button class="link as-btn" @click="openDlg('editStudent', s)">资料维护</button>
                    <button class="icon-del" title="删除" @click="openDlg('delStudent', s)">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                           stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M4 7h16" /><path d="M9 7V4.5h6V7" /><path d="M6.5 7l1 13h9l1-13" /><path d="M10 11v5M14 11v5" />
                      </svg>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <footer class="between table-foot">
            <span class="tiny dim">共 {{ total }} 名学生 · 第 {{ page }} / {{ totalPages }} 页</span>
            <div class="row">
              <button class="btn btn-sm" :disabled="page <= 1" @click="page--">上一页</button>
              <button class="btn btn-sm" :disabled="page >= totalPages" @click="page++">下一页</button>
            </div>
          </footer>
        </template>

        <!-- 没有任何班级时的引导 -->
        <div v-if="!classesLoading && !classes.length && !studentsError" class="table-state">
          <div class="alert alert-warn">还没有任何班级，先在左侧「新建」一个班级，才能添加学生。</div>
        </div>
      </section>
    </div>

    <!-- ========== 弹窗：新建班级（S04） ========== -->
    <AppModal v-if="dlg.type === 'createClass'" title="新建班级" confirm-text="创建"
              :busy="dlg.busy" @confirm="submitDlg" @cancel="closeDlg">
      <p class="dlg-desc">确认后该班立即出现在班级目录中，可用于添加学生与课程分组。</p>
      <div class="field">
        <label class="field-label">班级名称<span class="req">*</span></label>
        <input v-model="dlg.form.name" class="input" placeholder="如：软工2102"
               :aria-invalid="!!dlg.fieldErrors.name" @keyup.enter="submitDlg" />
        <span v-if="dlg.fieldErrors.name" class="field-error">{{ dlg.fieldErrors.name }}</span>
      </div>
      <div class="field">
        <label class="field-label">所属院系</label>
        <input v-model="dlg.form.dept" class="input" placeholder="如：计算机学院" />
      </div>
      <div class="field">
        <label class="field-label">年级</label>
        <input v-model="dlg.form.grade" class="input" placeholder="如：2021 级" />
      </div>
      <div class="warn-block">班级名称在同一目录内唯一，重名会被拒绝；重命名不影响历史分组与成绩。</div>
    </AppModal>

    <!-- ========== 弹窗：重命名班级（S05） ========== -->
    <AppModal v-if="dlg.type === 'renameClass'" title="重命名班级" confirm-text="保存名称"
              :busy="dlg.busy" @confirm="submitDlg" @cancel="closeDlg">
      <p class="dlg-desc">重命名只改变显示名，不影响历史课程分组与已录入的成绩。</p>
      <div class="field">
        <label class="field-label">当前名称</label>
        <div class="readonly-line">{{ dlg.target.name }}</div>
      </div>
      <div class="field">
        <label class="field-label">新名称<span class="req">*</span></label>
        <input v-model="dlg.form.name" class="input" :aria-invalid="!!dlg.fieldErrors.name"
               @keyup.enter="submitDlg" />
        <span v-if="dlg.fieldErrors.name" class="field-error">{{ dlg.fieldErrors.name }}</span>
      </div>
      <div class="warn-block">重命名不影响历史分组与成绩；与新名称重名时会被拒绝。</div>
    </AppModal>

    <!-- ========== 弹窗：删除班级（S06） ========== -->
    <AppModal v-if="dlg.type === 'delClass'" title="删除班级" confirm-text="删除班级" danger
              :busy="dlg.busy" @confirm="submitDlg" @cancel="closeDlg">
      <p class="dlg-desc">
        正在删除班级「{{ dlg.target.name }}」。系统会先检查该班级是否仍被学生、课程分组或成绩单引用。
      </p>
      <div v-if="dlg.refusal" class="refuse-block">{{ dlg.refusal }}</div>
    </AppModal>

    <!-- ========== 弹窗：添加学生（S07） ========== -->
    <AppModal v-if="dlg.type === 'addStudent'" title="在班级中添加学生" confirm-text="确认添加"
              :busy="dlg.busy" @confirm="submitDlg" @cancel="closeDlg">
      <p class="dlg-desc">确认添加后，系统会同步建立该生的登录账号与档案，并向你展示最终登录名与初始口令。</p>
      <div class="field">
        <label class="field-label">学号<span class="req">*</span></label>
        <input v-model="dlg.form.sno" class="input mono" placeholder="8–12 位数字"
               :aria-invalid="!!dlg.fieldErrors.sno" @keyup.enter="submitDlg" />
        <span v-if="dlg.fieldErrors.sno" class="field-error">{{ dlg.fieldErrors.sno }}</span>
      </div>
      <div class="field">
        <label class="field-label">姓名<span class="req">*</span></label>
        <input v-model="dlg.form.name" class="input" :aria-invalid="!!dlg.fieldErrors.name"
               @keyup.enter="submitDlg" />
        <span v-if="dlg.fieldErrors.name" class="field-error">{{ dlg.fieldErrors.name }}</span>
      </div>
      <div class="field">
        <label class="field-label">所属班级<span class="req">*</span></label>
        <select v-model="dlg.form.classId" class="select">
          <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <span v-if="dlg.fieldErrors.classId" class="field-error">{{ dlg.fieldErrors.classId }}</span>
      </div>
      <div class="warn-block">学号全局唯一；重复或中途失败时整体回滚，不会留下「有账号没档案」的半成品。</div>
    </AppModal>

    <!-- ========== 弹窗：添加成功 · 一次性凭据（原型 P05） ========== -->
    <AppModal v-if="dlg.type === 'addStudentResult'" title="添加成功" hide-footer>
      <p class="dlg-desc">账号、档案与班级归属同时建立；初始口令只在本处显示一次。</p>
      <div class="kv"><span class="kv-key">学号</span><b class="mono">{{ dlg.target.item.sno }}</b></div>
      <div class="kv"><span class="kv-key">姓名</span><b>{{ dlg.target.item.name }}</b></div>
      <div class="kv"><span class="kv-key">登录名</span><b class="mono cred">{{ dlg.target.account.login }}</b></div>
      <div class="kv"><span class="kv-key">初始口令</span><b class="mono cred">{{ dlg.target.account.initialPassword }}</b></div>
      <p class="tiny dim">目录里此后不再重复显示口令。</p>
      <div class="result-foot">
        <button class="btn btn-primary" @click="dlg.type = ''">完成</button>
      </div>
    </AppModal>

    <!-- ========== 弹窗：学生资料维护（S08） ========== -->
    <AppModal v-if="dlg.type === 'editStudent'" title="学生资料维护" confirm-text="保存资料"
              :busy="dlg.busy" @confirm="submitDlg" @cancel="closeDlg">
      <p class="dlg-desc">修改姓名或办理转班只更新档案与当前班级；已加入的课程分组、成绩与登录名保持不变。</p>
      <div class="field">
        <label class="field-label">学号<span class="req">*</span></label>
        <input v-model="dlg.form.sno" class="input mono" :aria-invalid="!!dlg.fieldErrors.sno"
               @keyup.enter="submitDlg" />
        <span v-if="dlg.fieldErrors.sno" class="field-error">{{ dlg.fieldErrors.sno }}</span>
        <span class="field-hint">学号即登录名，修改后该生须用新学号登录；已选课程与历史成绩不受影响。</span>
      </div>
      <div class="field">
        <label class="field-label">姓名<span class="req">*</span></label>
        <input v-model="dlg.form.name" class="input" :aria-invalid="!!dlg.fieldErrors.name"
               @keyup.enter="submitDlg" />
        <span v-if="dlg.fieldErrors.name" class="field-error">{{ dlg.fieldErrors.name }}</span>
      </div>
      <div class="field">
        <label class="field-label">转入班级（当前：{{ dlg.target.className }}）</label>
        <select v-model="dlg.form.classId" class="select">
          <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <span v-if="dlg.fieldErrors.classId" class="field-error">{{ dlg.fieldErrors.classId }}</span>
      </div>
    </AppModal>

    <!-- ========== 弹窗：删除学生（S09） ========== -->
    <AppModal v-if="dlg.type === 'delStudent'" title="删除学生及其账号" confirm-text="删除学生" danger
              :busy="dlg.busy" @confirm="submitDlg" @cancel="closeDlg">
      <p class="dlg-desc">删除会同时移除该生的登录账号与档案，且不可恢复。</p>
      <div class="field">
        <label class="field-label">学号</label>
        <div class="readonly-line mono">{{ dlg.target.sno }}</div>
      </div>
      <div class="field">
        <label class="field-label">姓名</label>
        <div class="readonly-line">{{ dlg.target.name }}</div>
      </div>
      <div class="field">
        <label class="field-label">当前班级</label>
        <div class="readonly-line">{{ dlg.target.className }}</div>
      </div>
      <div class="warn-block">若该生已加入课程或已有成绩，删除会被拒绝；账号与档案一并删除，不可恢复。</div>
      <div v-if="dlg.refusal" class="refuse-block">{{ dlg.refusal }}</div>
    </AppModal>
  </div>
</template>

<style scoped>
/* ---------- 双栏骨架 ---------- */
.layout {
  display: flex; gap: 16px; align-items: flex-start;
  min-height: 0; flex: 1;
}
.side { width: 260px; flex-shrink: 0; display: flex; flex-direction: column; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; }

/* ---------- 左栏 ---------- */
.side-head { padding: 16px 18px 12px; border-bottom: 1px solid var(--c-line); }
.side-title { font-size: 15px; font-weight: 700; }
.side-body { padding: 14px 18px; }
.cls-list { list-style: none; padding: 8px; display: flex; flex-direction: column; gap: 2px; }
.cls-item {
  display: flex; align-items: center; gap: 8px;
  padding: 10px 12px; border-radius: 12px;
  cursor: pointer; transition: .16s;
}
.cls-item:hover { background: #F7EFE7; }
.cls-item.active { background: var(--c-primary-soft); }
.cls-item.active .cls-name { color: var(--c-primary-ink); font-weight: 600; }
.cls-name { font-size: 13.5px; flex: 1; }
.cls-count { font-size: 12px; color: var(--c-ink-3); }
.cls-item.active .cls-count { color: var(--c-primary-ink); }
.cls-ops { display: none; gap: 2px; }
.cls-item:hover .cls-ops { display: inline-flex; }
.op-btn {
  width: 24px; height: 24px; border-radius: 8px;
  display: inline-flex; align-items: center; justify-content: center;
  color: var(--c-ink-3);
}
.op-btn:hover { background: #fff; color: var(--c-primary-ink); }
.op-btn.danger:hover { color: var(--c-err); }
.side-foot { padding: 12px 18px 16px; border-top: 1px solid var(--c-line); line-height: 1.7; }

/* ---------- 右栏工具条 ---------- */
.toolbar {
  display: flex; align-items: center; gap: 10px;
  padding: 14px 18px; border-bottom: 1px solid var(--c-line);
}
.search-wrap {
  display: flex; align-items: center; gap: 8px;
  height: 38px; padding: 0 12px;
  background: var(--c-soft);
  border: 1px solid var(--c-line); border-radius: 12px;
  color: var(--c-ink-3); max-width: 380px;
}
.search-wrap:focus-within { border-color: var(--c-primary); background: #fff; box-shadow: 0 0 0 3px rgba(224, 122, 95, .12); }
.search-input { border: none; background: none; height: 100%; width: 100%; font-size: 13px; }
.cls-badge { flex-shrink: 0; }

/* ---------- 表格区 ---------- */
.table-wrap { min-height: 200px; }
.ta-r { text-align: right; }
.stu-row { cursor: pointer; }
.as-btn { border: none; background: none; padding: 0; margin-left: 14px; font-size: 13px; }
.table-foot { padding: 12px 18px; border-top: 1px solid var(--c-line); }
.table-state { padding: 18px; }

/* ---------- 空态图标 ---------- */
.empty-icon {
  width: 56px; height: 56px; border-radius: 50%;
  background: var(--c-primary-soft); color: var(--c-primary-ink);
  display: flex; align-items: center; justify-content: center;
}
.empty.tall { padding: 72px 20px; }
.empty-desc { max-width: 380px; font-size: 12.5px; line-height: 1.8; }
.empty .btn { margin-top: 6px; }

/* ---------- 行尾删除图标（有意偏离原型：主按钮「资料维护」+ 淡显删除图标） ---------- */
.icon-del {
  width: 26px; height: 26px; border-radius: 8px; margin-left: 10px; vertical-align: middle;
  display: inline-flex; align-items: center; justify-content: center;
  color: var(--c-ink-3); opacity: .55;
}
.icon-del:hover { color: var(--c-err); opacity: 1; background: var(--c-err-soft); }

/* ---------- 添加成功 · 一次性凭据 ---------- */
.kv { display: flex; align-items: center; gap: 12px; padding: 7px 0; }
.kv-key { width: 64px; flex-shrink: 0; font-size: 13px; color: var(--c-ink-2); }
.kv b { font-size: 13.5px; }
.kv b.cred { color: var(--c-primary-ink); }
.result-foot { display: flex; justify-content: flex-end; margin-top: 14px; }

/* ---------- 弹窗内 ---------- */
.dlg-desc { margin-bottom: 14px; }
.field { margin-bottom: 12px; }
.readonly-line {
  min-height: 40px; padding: 8px 12px;
  background: var(--c-soft); border: 1px solid var(--c-line); border-radius: 12px;
  font-size: 13.5px; color: var(--c-ink-2);
}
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

/* ---------- 提示条 ---------- */
.toast { position: fixed; top: 76px; right: 24px; z-index: 1100; max-width: 420px; box-shadow: var(--sh-pop); }

@media (max-width: 900px) {
  .layout { flex-direction: column; }
  .side { width: 100%; }
}
</style>
