/* ============================================================
 * accounts.js —— 模拟账号（mock 数据，独立 JS 文件）
 * 登录实验唯一账号来源：页面不许自己写死账号，也不许直接比对密码
 * 字段：username 用户名 / password 密码（实验要求）
 *       其余字段用于欢迎页展示与角色分流
 * ============================================================ */

const MOCK_ACCOUNTS = [
  {
    username: 'zhangming',
    password: '123456',
    role: 'teacher',
    name: '张明',
    title: '任课教师',
    uid: 'acc_t01'
  },
  {
    username: '20250051',
    password: '123456',
    role: 'student',
    name: '王芳',
    sno: '20250051',
    classId: 'cls_01',
    uid: 'acc_20250051'
  },
  {
    username: '20250042',
    password: '123456',
    role: 'student',
    name: '张伟',
    sno: '20250042',
    classId: 'cls_01',
    uid: 'acc_20250042'
  }
];

window.MOCK_ACCOUNTS = MOCK_ACCOUNTS;
