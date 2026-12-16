# 高校学生成绩管理系统 · 全栈项目（Vue 3 + Spring Boot + MySQL）

> 这份文件 CodeBuddy 每次会话都会自动读取。改动业务口径时，同步改这里与 `.codebuddy/rules/`。

## 1. 项目是什么

教学管理用的学生成绩系统。教师维护班级 / 课程 / 成员并录入成绩，学生只查本人已公布成绩。
**前后端分离**：前端只管界面与请求，业务判定与数据一致性全在后端，数据库是唯一事实来源。

| 层 | 技术 | 位置 |
|---|---|---|
| 前端 | Vue 3.5（`<script setup>`）+ Vite 6 + Vue Router 4 + Pinia 2，手写 CSS | `web/` |
| 后端 | Java 17+ / Spring Boot 3.5 / MyBatis-Plus / JWT（jjwt），与原 Express 版接口逐字节同构 | `server-spring/` |
| 数据库 | MySQL 8，库名 `grade_system` | `server/sql/` |

不引入 UI 组件库（Element / Ant 等）——视觉要贴原型图，组件库会自带一套设计语言。

## 2. 当前状态：这是一个需要从零搭的空项目

工作区根目录现在**只有文档、规则和参照素材，没有 `server/` 和 `web/`**。

- 第一次会话要做的不是写业务，而是**阶段 A 建地基**（登录 + 外壳 + 建表 + 种子）
- 建地基有两条路线（复制 `reference/地基参考代码/` 或从零手写），**必须让用户选**，见 `docs/01-启动说明.md` 第二节
- 地基没验收通过之前，不许开始任何 M 模块

## 3. 权威文档（有疑问先查，不要凭印象写）

| 文档 | 作用 |
|---|---|
| `docs/用户故事与验收-AI规格.md` | **业务唯一规格**。23 条故事、90 条验收项，编号形如 `S07-AC-03` |
| `docs/API契约.md` | 前后端接口约定。**改接口必须先改它，且要先告诉用户** |
| `docs/页面划分表.md` | 模块 → 页面 → 原型文件对照；7 个模块 + 通用异常 |
| `docs/02-模块任务包.md` | 六张推进卡：每模块的端点、原型、验收点、易错点 |
| `docs/tasks/M1—M6` | 每个模块的详细任务书（开工单的依据） |
| `docs/进度看板.md` | 当前做到哪了，每轮由你更新 |
| `reference/原型设计图/` | 30 张 PNG，**视觉与交互的唯一依据**，文件名 = 用户故事编号 + 状态描述 |
| `reference/html版/` | 上一版原生 HTML 实现，业务判定的证人（只看逻辑，不抄代码） |

原型图是最终裁判：布局、区块顺序、空态、错误态都以图为准。文字规格与图冲突时，**先问用户**。

## 4. 启动与命令

```bash
# 后端（server-spring/）——Maven 由 Wrapper 自动下载，无需安装
cd server-spring
npm run dev        # start.cmd：读 .env 后 mvnw spring-boot:run，http://localhost:3000/api/health
# 建表：sql/01-schema.sql；种子数据用仓库外存档的 init-db.js（见 docs/03-启动步骤与命令.md 2.2）

# 前端（web/）
npm run dev        # http://localhost:5173，/api 已代理到 3000
npm run build      # 产线构建，必须零报错
```

演示账号：教师 `zhangming / 123456`、`liwei / 123456`；学生 `20250051 / 123456`、`20250075 / 123456`（未加入任何课程）。

## 5. 目录职责（建成后应长这样）

```
server-spring/src/main/java/com/example/grade/
  controller/*.java       一个模块一个 Controller（auth/courses/classes/students/sheet/me/health）
  service/impl/*.java     业务实现；跨表写 @Transactional
  mapper/*.java           MyBatis-Plus mapper
  auth/JwtService.java    JWT 签发与校验（HS256）；AuthInterceptor 鉴权
  common/                 ApiResult 信封 / ApiException 错误码 / 全局异常处理 / BodySizeLimitFilter
  config/                 WebConfig（CORS+拦截器）/ AppProperties（.env 对应配置）
  resources/application.properties
sql/01-schema.sql         建表脚本
start.cmd                 启动脚本（读 .env 注入环境变量后 mvnw spring-boot:run）

web/src/
  api/http.js          统一请求入口（token、错误码、网络异常）
  api/*.js             按领域封装端点，页面只调这些
  stores/session.js    登录态（唯一持有「当前是谁」的地方）
  router/index.js      路由 + 角色守卫
  layouts/AppShell.vue 侧边栏 + 顶栏外壳
  components/          AppModal、失败态等通用件
  views/*.vue          一个路由一个页面
  styles/              tokens.css（设计变量）+ base.css（通用类）
```

## 6. 推进节奏：一次一个模块，每步等用户发话

**完整规则见 `.codebuddy/rules/50-module-protocol.md`，以那份为准。** 这里只列要点：

1. 用户说「开始 Mx」→ 你**只输出开工单**（改哪些文件 / 端点 / 区块对哪张原型 / 覆盖哪些 AC / 需要用户拍板的 / 自检方式），然后**停下**
2. 用户说「确认」→ 只做这一个模块
3. 做完输出**交付单**（实际改动 / AC 逐条 ✅⚠️❌ / 真实命令输出 / 遗留），最后一行写「下一个模块是 Mx，等你说继续」
4. 用户说「继续」→ 才输出下一个模块的开工单

**没有收到明确的「开始 Mx」，不写任何业务代码。** 不许做完一个模块自己接下一个，不许一次做两个模块，不许顺手重构。

顺序：`地基 → M1 → M2 → M3 → M4 → M5 → M6`。M1 与 M2 可换序，其余别提前（M3 依赖 M2 的学生，M4 依赖 M3 的成员，M5 依赖 M4 的成绩单）。

每个模块内部的顺序固定：**先后端**（建路由 → 挂 `app.js` → curl 跑通正例与反例）→ **再前端**（`api/*.js` 加方法 → 视图 → 对原型逐区块核）。

## 7. 硬约束（违反即返工）

**分层**
- 前端不许直接 `fetch`，只走 `src/api/http.js`
- 后端不手工拼 SQL，MyBatis-Plus 一律参数化；跨表写在 Service 层 `@Transactional`
- 前端不许用 `localStorage` 存业务数据；只有 `http.js` 读写 token

**接口**
- 响应信封固定 `{ ok, code, message, data }`；`code` 只用规格 §4.1 的十个值
- 业务失败一律 `throw new ApiError(code, message)`，不许手工拼 `res.status().json()`
- HTTP 200 但 `ok:false` 是错误用法；错误必须走非 2xx
- 数据库 `snake_case` → 接口返回 `camelCase`，**在路由层转换**，前端不再转
- 任何响应都不得包含 `password_hash`

**业务（对应规格 §3 的 INV-01…INV-10）**
- `score === null` 才是未录入，`0` 是有效分。SQL 里不要写 `WHERE score > 0`，JS 里不要写 `!score`
- `enrollments.joined_class_id` 写入后永不改（学生转班只改 `students.class_id`）
- `scoresheets.status='confirmed'` 后只读，**接口层也要拒绝写**，不能只靠前端隐藏输入框
- 未确认课程：学生端响应**不带 `score` 字段**（不是给 null，不是 0）
- 保存成绩必须校验 `version`，不符返回 `CONFLICT`，**不覆盖、不合并**
- 学生档案与账号同进同退（建号、删号都在同一事务）
- 教师只能访问 `teacher_uid = req.user.uid` 的课程（`FORBIDDEN`）
- 学生只能读自己的行（`FORBIDDEN`），接口不接受任何 `studentId` 入参
- 删除班级 / 课程 / 成员前必须查引用，有引用返回 `IN_USE`
- 批量录入里有一条非法，整批不写（`INVALID`），不许部分成功

**界面**
- 视觉规范见 `.codebuddy/rules/30-visual.md`；只用 `tokens.css` 的变量，不许写死颜色
- 禁止 `alert` / `confirm` / `prompt`；用组件弹窗与页面内提示条
- 禁止 emoji 当图标；用 24 视框线性 SVG（`stroke-width: 1.7`）
- 每个异步页面都要有：加载中 / 空态 / 失败可重试 三种状态

## 8. 代码风格

- 2 空格缩进、单引号、语句带分号
- Vue 一律 `<script setup>` + Composition API，不用 Options API
- 注释写「为什么这样做」，不写「这行在赋值」
- 函数名动词开头；布尔变量 `is/has/can` 开头
- 单文件超过 400 行就拆组件
- 不装新依赖前先问；能用现有依赖解决就不要加包

## 9. 自检方式

```bash
# 健康检查
curl -s http://localhost:3000/api/health

# 登录拿 token
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"zhangming","password":"123456"}'

# 带 token 访问业务接口
curl -s http://localhost:3000/api/courses -H "Authorization: Bearer <token>"
```

前端自检：`npm run build` 零报错；逐页对照 `reference/原型设计图/` 核区块；把「提交中 / 空态 / 出错」都手动点一遍。

交付单里的每一条 ✅ 都要有依据（命令输出或页面现象）。**没跑过的不许写 ✅。**

## 10. 不要做的事

- 不要改 `reference/` 下的任何文件——那是历史交付物与视觉依据，改了就没有核对基准
- 不要改本工作区之外的任何文件（`1_2login_JavaScript/`、`成绩管理系统-Web/`、`成绩管理系统-Vue/`、`jw作业/` 里的原型与报告都是历史成果）
- 不要把密钥写进代码；只读 `server/.env`
- 不要为了「看起来完整」而伪造种子数据，或让验收项自说自话通过
- 不要实现 S23（修改课程基础信息）——被 Q01 阻塞，规格明确要求不生成代码、不留入口
- 不要把 `docs/tasks` 里的任务书当业务规格；口径冲突时以 `docs/用户故事与验收-AI规格.md` 为准
- 不要在用户没说「确认」时开始写代码；不要在交付单里自动接下一个模块
