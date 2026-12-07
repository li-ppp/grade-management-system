# 地基参考代码（只读）

这是**已经跑通的阶段 A 成果**：登录全流程 + 应用外壳 + 路由角色守卫 + 设计变量 + 数据库表结构 + 种子数据。
来源是上一轮真实构建并验证过的项目：`web` 侧 `npm run build` 零报错，登录页做过无头截图比对。

---

## 里面有什么

```
地基参考代码/
├── server/
│   ├── package.json / package-lock.json
│   ├── .env.example            环境变量模板（不含真实密码）
│   ├── src/
│   │   ├── config.js           环境变量集中处
│   │   ├── db.js               连接池 + withTx 事务助手
│   │   ├── app.js              路由挂载
│   │   ├── server.js           入口，启动前探测数据库
│   │   ├── middleware/auth.js  requireAuth / requireRole / signToken
│   │   ├── utils/respond.js    ApiError / sendOk / 错误中间件
│   │   └── routes/auth.js      登录范本（唯一已实现的业务路由）
│   ├── sql/01-schema.sql       7 张表 + 建库语句 + 索引 + 唯一键
│   └── scripts/init-db.js      建表 + 种子（5 种页面状态都有数据）
└── web/
    ├── package.json / package-lock.json
    ├── vite.config.js          /api 代理到 3000
    ├── index.html
    └── src/
        ├── main.js / App.vue
        ├── api/http.js         统一请求入口（token、错误码、网络异常）
        ├── api/auth.js
        ├── stores/session.js   登录态
        ├── router/index.js     路由 + 角色守卫 + 按角色落地
        ├── layouts/AppShell.vue 侧边栏 + 顶栏
        ├── components/         AppModal、PagePlaceholder
        ├── views/              LoginView（六态齐全）+ 6 个占位页 + 403 + 404
        └── styles/             tokens.css / base.css
```

**没有 node_modules**，也没有 `.env`（里面有密码）。依赖和密码要你自己装、自己填。

---

## 两种用法

### 用法一：直接当起点（推荐）

在项目根目录（`-开发` 那一份）执行，把两个目录复制成项目的 `server/` 和 `web/`：

```bash
# Git Bash / macOS
cp -r reference/地基参考代码/server ./server
cp -r reference/地基参考代码/web    ./web
```

```powershell
# PowerShell
Copy-Item -Recurse reference\地基参考代码\server .\server
Copy-Item -Recurse reference\地基参考代码\web    .\web
```

然后照 `docs/03-启动步骤与命令.md` 第 2、3 节走：`npm install` → 改 `.env` → `npm run db:init` → `npm run dev`。

### 用法二：不复制，让 CodeBuddy 照着它从零写

适合想把地基当练习、或者想换一套实现的情况。开工单里写「路线二」，它按 `.codebuddy/rules/` 的分层规则自己写，写完和这里对照。

**注意**：不许直接改本目录里的文件。要改就复制出去改。

---

## 这份代码已经满足的事（别重复实现）

| 事项 | 落在哪 |
|---|---|
| 响应信封 `{ok, code, message, data}` | `utils/respond.js` |
| 十个错误码与 HTTP 状态对应 | `utils/respond.js` + `docs/API契约.md` §0 |
| JWT 签发与校验、角色守卫 | `middleware/auth.js` |
| 事务助手 `withTx` | `db.js` |
| 密码 bcrypt 哈希（不存明文） | `scripts/init-db.js` + `routes/auth.js` |
| 前端 token 读写、统一错误抛 ApiError | `api/http.js` |
| 深层链接重载后的登录态恢复 | `stores/session.js` + `router/index.js` |
| 登录六态（初始/校验/提交中/凭据错/网络失败/成功） | `views/LoginView.vue` |
| 按角色落地（教师→课程，学生→成绩） | `router/index.js` 的 `homeOf` |
| 设计变量（色/字/间距/圆角/阴影） | `styles/tokens.css` |

---

## 种子数据（`npm run db:init` 后就有）

| 数据 | 用途 |
|---|---|
| 张明 `zhangming` 的 CS101 / CS102 / CS103 | 课程列表、课程隔离 |
| 李伟 `liwei` 的 CS201 | 验证「教师只看本人课程」→ 访问别人的课必须 403 |
| CS101 · 计科2101 **已确认** | 教师端只读、学生端能查到 88 分 |
| CS101 · 计科2102 **草稿**（有未录入、有 0 分、有 59.5、有 60） | 暂存、确认被拒、不及格口径 |
| CS102 还没有成绩单 | 首次进入自动建单 |
| CS103 无成员 | 删除课程成功路径 |
| 王芳 `20250051` 已加入且有成绩 / 曹阳 `20250075` 未加入任何课程 | 学生端「有分」与「空态」两态 |

口令统一 `123456`。

---

## 一条提醒

复制完之后，**这个目录不要再动**。它是「已知可用」的快照，你哪天怀疑自己写崩了，回来对照它最快。
