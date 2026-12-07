/* ============================================================
 * store.js —— 数据层（唯一读写口）
 * 所有页面只能通过 DB.* 访问数据，不要自己 JSON.parse(localStorage)
 * ============================================================ */

const DB_KEY = 'gpa_db_v1';
const DB_VERSION = 1;

/* ---------------- 种子数据 ---------------- */
function seedData() {
  const classes = [
    { id: 'cls_01', name: '计科2101', dept: '计算机学院', grade: '2021 级' },
    { id: 'cls_02', name: '计科2102', dept: '计算机学院', grade: '2021 级' },
    { id: 'cls_03', name: '软工2101', dept: '软件学院', grade: '2021 级' }
  ];

  const raw = [
    ['cls_01', '20250042', '张伟'], ['cls_01', '20250043', '李四'],
    ['cls_01', '20250044', '张三'], ['cls_01', '20250051', '王芳'],
    ['cls_01', '20250052', '赵敏'], ['cls_01', '20250053', '陈晨'],
    ['cls_02', '20250061', '刘洋'], ['cls_02', '20250062', '孙悦'],
    ['cls_02', '20250063', '周涛'], ['cls_02', '20250064', '吴敏'],
    ['cls_03', '20250071', '郑昊'], ['cls_03', '20250072', '冯雪'],
    ['cls_03', '20250073', '蒋磊']
  ];

  // 学生 + 账号一一对应（BR05：建档即建号）
  const students = [], accounts = [];
  raw.forEach(([classId, sno, name], i) => {
    const sid = 'stu_' + sno;
    students.push({ id: sid, sno, name, classId, uid: 'acc_' + sno });
    accounts.push({
      uid: 'acc_' + sno, login: sno, pwd: '123456',
      role: 'student', name, sno, classId
    });
  });

  accounts.push({
    uid: 'acc_t01', login: 'zhangming', pwd: '123456',
    role: 'teacher', name: '张明', title: '任课教师'
  });

  const courses = [
    { id: 'crs_01', code: 'CS101', name: '数据结构', teacherUid: 'acc_t01', createdAt: '2026-09-02' },
    { id: 'crs_02', code: 'CS204', name: '计算机网络', teacherUid: 'acc_t01', createdAt: '2026-09-03' }
  ];

  // 成员：joinedClassId = 加入时所在班级，之后转班也不变（BR03/BR05）
  const join = (courseId, sno, cls) => ({
    id: 'en_' + courseId + '_' + sno,
    courseId, studentId: 'stu_' + sno, joinedClassId: cls, joinedAt: '2026-09-10'
  });

  const enrollments = [
    join('crs_01', '20250042', 'cls_01'), join('crs_01', '20250043', 'cls_01'),
    join('crs_01', '20250044', 'cls_01'), join('crs_01', '20250051', 'cls_01'),
    join('crs_01', '20250052', 'cls_01'),
    join('crs_02', '20250042', 'cls_01'), join('crs_02', '20250043', 'cls_01'),
    join('crs_02', '20250044', 'cls_01'), join('crs_02', '20250051', 'cls_01'),
    join('crs_02', '20250052', 'cls_01')
  ];

  // 成绩单 = 「课程 + 班级分组」粒度；score 用 null 表示未录入，0 是有效分
  const scoresheets = [
    {
      id: 'sh_crs_01_cls_01', courseId: 'crs_01', classId: 'cls_01',
      status: 'draft', version: 2, confirmedAt: null,
      rows: [
        { studentId: 'stu_20250042', score: 88.5 },
        { studentId: 'stu_20250043', score: null },
        { studentId: 'stu_20250044', score: 0 },
        { studentId: 'stu_20250051', score: 100 },
        { studentId: 'stu_20250052', score: 58.5 }
      ]
    },
    {
      id: 'sh_crs_02_cls_01', courseId: 'crs_02', classId: 'cls_01',
      status: 'confirmed', version: 1, confirmedAt: '2026-09-28 16:20',
      rows: [
        { studentId: 'stu_20250042', score: 88.5 },
        { studentId: 'stu_20250043', score: 62 },
        { studentId: 'stu_20250044', score: 0 },
        { studentId: 'stu_20250051', score: 100 },
        { studentId: 'stu_20250052', score: 58.5 }
      ]
    }
  ];

  return { version: DB_VERSION, accounts, classes, students, courses, enrollments, scoresheets };
}

/* ---------------- 安全存储 ---------------- */
const Store = (() => {
  let mem = null;
  function probe() {
    try {
      localStorage.setItem('__probe__', '1');
      localStorage.removeItem('__probe__');
      return true;
    } catch (e) { return false; }
  }
  const ok = probe();
  return {
    available: ok,
    get() {
      if (!ok) return mem;
      try { return JSON.parse(localStorage.getItem(DB_KEY) || 'null'); }
      catch (e) { return null; }
    },
    set(v) {
      if (!ok) { mem = v; return; }
      localStorage.setItem(DB_KEY, JSON.stringify(v));
    },
    clear() {
      if (!ok) { mem = null; return; }
      localStorage.removeItem(DB_KEY);
    }
  };
})();

/* ---------------- DB API ---------------- */
const DB = {
  _d: null,

  load() {
    if (this._d) return this._d;
    let d = Store.get();
    // 版本不一致 → 重置，避免旧结构把页面搞崩
    if (!d || d.version !== DB_VERSION) {
      d = seedData();
      Store.set(d);
    }
    this._d = d;
    return d;
  },

  save() {
    Store.set(this._d);
    return this._d;
  },

  reset() {
    this._d = seedData();
    Store.set(this._d);
    return this._d;
  },

  /* ---- 账号 ---- */
  accountByLogin(login) {
    return this.load().accounts.find(a => a.login === login) || null;
  },
  accountByUid(uid) {
    return this.load().accounts.find(a => a.uid === uid) || null;
  },

  /* ---- 班级 ---- */
  classes() { return this.load().classes.slice(); },
  classById(id) { return this.load().classes.find(c => c.id === id) || null; },
  studentsOfClass(cid) {
    return this.load().students.filter(s => s.classId === cid);
  },
  studentBySno(sno) {
    return this.load().students.find(s => s.sno === sno) || null;
  },

  /* ---- 课程 ---- */
  coursesOf(teacherUid) {
    return this.load().courses.filter(c => c.teacherUid === teacherUid);
  },
  courseById(id) { return this.load().courses.find(c => c.id === id) || null; },
  courseByCode(code) {
    return this.load().courses.find(c => c.code.toUpperCase() === String(code).toUpperCase()) || null;
  },

  /* ---- 成员 ---- */
  enrollmentsOf(courseId) {
    return this.load().enrollments.filter(e => e.courseId === courseId);
  },
  isEnrolled(courseId, studentId) {
    return this.load().enrollments.some(e => e.courseId === courseId && e.studentId === studentId);
  },
  memberGroups(courseId) {
    const d = this.load();
    const map = new Map();
    this.enrollmentsOf(courseId).forEach(e => {
      const stu = d.students.find(s => s.id === e.studentId);
      if (!stu) return;
      if (!map.has(e.joinedClassId)) map.set(e.joinedClassId, []);
      map.get(e.joinedClassId).push({ ...stu, enrollmentId: e.id });
    });
    return [...map.entries()].map(([classId, list]) => ({
      classId,
      className: (this.classById(classId) || {}).name || '（已删除班级）',
      list
    }));
  },

  /* ---- 成绩单 ---- */
  scoresheet(courseId, classId) {
    return this.load().scoresheets.find(
      s => s.courseId === courseId && s.classId === classId
    ) || null;
  },
  ensureScoresheet(courseId, classId) {
    const members = this.enrollmentsOf(courseId)
      .filter(e => e.joinedClassId === classId);
    let sh = this.scoresheet(courseId, classId);

    if (!sh) {
      sh = {
        id: 'sh_' + courseId + '_' + classId,
        courseId, classId, status: 'draft', version: 1, confirmedAt: null,
        rows: members.map(e => ({ studentId: e.studentId, score: null }))
      };
      this.load().scoresheets.push(sh);
      this.save();
      return sh;
    }

    // 成员有增减时同步行集合：新成员补 null 行，已移出的删掉。
    // 已确认的分组不动 —— 只读就是只读。
    if (sh.status !== 'confirmed') {
      const ids = new Set(sh.rows.map(r => r.studentId));
      const mids = new Set(members.map(m => m.studentId));
      let changed = false;

      members.forEach(m => {
        if (!ids.has(m.studentId)) {
          sh.rows.push({ studentId: m.studentId, score: null });
          changed = true;
        }
      });
      const before = sh.rows.length;
      sh.rows = sh.rows.filter(r => mids.has(r.studentId));
      if (sh.rows.length !== before) changed = true;

      if (changed) this.save();
    }
    return sh;
  },
  scoreOf(studentId, courseId, classId) {
    const sh = this.scoresheet(courseId, classId);
    if (!sh) return null;
    const r = sh.rows.find(x => x.studentId === studentId);
    return r ? r.score : null;
  },

  /* ---- 工具 ---- */
  uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
};

/* 供页面直接使用的短名 */
window.DB = DB;
window.Store = Store;
