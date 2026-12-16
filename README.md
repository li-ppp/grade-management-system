# 高校学生成绩管理系统（Vue 3 + Spring Boot + MySQL）

教学管理用的学生成绩系统：教师维护班级 / 课程 / 成员并录入、确认、统计成绩；学生登录后只查看本人已公布的成绩。前后端分离，业务判定与数据一致性全部在后端，MySQL 是唯一事实来源。

> 不使用任何 UI 组件库（Element / Ant 等），全部手写 CSS，视觉以 `reference/原型设计图/` 的 30 张原型图为准。

## 功能一览

**教师端**

- 我的课程：新建课程、按关键词查找、课程统计（未录入 / 已录入 / 已确认 / 平均分）
- 班级与学生：班级增删改查（有成员引用时禁止删除）、学生建号 / 删号（账号与档案同事务）、按姓名 / 学号查找
- 课程详情：按班级分组成员管理，支持从班级整班导入
- 成绩录入：暂存（草稿）→ 最终确认两段式；确认后只读；多人同时编辑用乐观锁防覆盖
- 课程统计：KPI 汇总、按班级分布比例条、不及格名单

**学生端**

- 我的成绩：只显示已确认且已公布的课程，未公布课程不返回任何分数

**通用**

- JWT 登录 + 角色路由守卫（teacher / student）
- 统一响应信封 `{ ok, code, message, data }`，业务失败走非 2xx + 语义化错误码
- 每个异步页面都有加载 / 空 / 失败可重试三种状态；403 与 404 独立页面

## 界面预览

以下为实际运行截图（更多见 `scripts/snapshots/`；30 张设计原型图在 `reference/原型设计图/`）：

| 我的课程 | 班级与学生 |
|---|---|
| ![我的课程](scripts/snapshots/m1-我的课程.png) | ![班级与学生](scripts/snapshots/m2-班级与学生.png) |
| **课程详情** | **成绩录入** |
| ![课程详情](scripts/snapshots/m3-课程详情.png) | ![成绩录入](scripts/snapshots/m4-成绩录入.png) |
| **课程统计** | **学生·我的成绩** |
| ![课程统计](scripts/snapshots/m6-课程统计.png) | ![我的成绩](scripts/snapshots/m5-我的成绩.png) |

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Vue 3.5（`<script setup>`）+ Vite 6 + Vue Router 4 + Pinia 2，手写 CSS |
| 后端 | Java 17+ / Spring Boot 3.5 / MyBatis-Plus / JWT（jjwt），与原 Express 版接口逐字节同构 |
| 数据库 | MySQL 8，库名 `grade_system` |

## 快速开始

环境要求：JDK 17+、Node 20+、MySQL 8（Maven 无需安装，由 Wrapper `mvnw` 首次运行时自动下载）。

```bash
# 1. 数据库：建库灌种子（建表脚本 server-spring/sql/01-schema.sql；种子由 init-db 脚本灌入，见 docs/）
#    首次启动前，把 server-spring/.env.example 复制为 .env 并按本机改 DB_PASSWORD / JWT_SECRET

# 2. 后端（任选其一）
cd server-spring
npm run dev               # npm 入口，实际执行 start.cmd
# 或直接运行 start.cmd    # 读本目录 .env 后 mvn spring-boot:run
# 验证：curl http://localhost:3000/api/health

# 3. 前端（新开一个终端）
cd web
npm install
npm run dev               # http://localhost:5173，/api 已代理到 3000
```

演示账号（密码均为 `123456`）：

| 角色 | 账号 | 说明 |
|---|---|---|
| 教师 | `zhangming` | 有带学生的课程与成绩数据 |
| 教师 | `liwei` | 空数据，用于看空态 |
| 学生 | `20250051` | 已加入课程，有成绩 |
| 学生 | `20250075` | 未加入任何课程，用于看空态 |

## 目录结构

```
├── web/                 前端（Vite + Vue 3）
│   └── src/
│       ├── api/         统一请求入口 + 按领域封装的端点方法
│       ├── stores/      session（登录态）、pageTitle
│       ├── router/      路由 + 角色守卫
│       ├── layouts/     AppShell（侧边栏 + 顶栏）
│       ├── components/  AppModal、ErrorRetry 等通用件
│       └── views/       一个路由一个页面
├── server-spring/       后端（Spring Boot 3.5）
│   ├── src/             controller / service / mapper / security 分层
│   ├── sql/             建表脚本（01-schema.sql）
│   ├── mvnw.cmd         Maven Wrapper（自动下载 Maven，无需本机安装）
│   ├── start.cmd        启动脚本（读 .env 注入环境变量后经 mvnw 启动）
│   └── .env.example     配置模板（复制为 .env 使用，.env 不入库）
├── scripts/             冒烟自检脚本（smoke-api / smoke-shell / snap-pages）
├── docs/                业务规格、API 契约、模块任务书、进度看板
└── reference/           只读参照：30 张原型图 + 上一版 HTML 实现
```

## 关键设计约束

- 前端不发裸 `fetch`，一律走 `web/src/api/http.js`（统一加 token、解析信封、抛 `ApiError`）
- 后端不手工拼 SQL，一律参数化；跨表写入走 `@Transactional` 事务
- 数据库 `snake_case` → 接口 `camelCase`，转换集中在路由层
- `score === null` 才是未录入，`0` 是有效分
- 学生转班不改 `enrollments.joined_class_id`（快照，写入后永不更新）
- 成绩确认后接口层拒绝写入；未确认课程的学生端响应不带 `score` 字段
- 删除班级 / 课程 / 成员前查引用，有引用返回 `IN_USE`
- 批量录入有一条非法，整批不写

## 自检

```bash
# 健康检查 / 登录 / 带 token 访问
curl -s http://localhost:3000/api/health
curl -s -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"username":"zhangming","password":"123456"}'
curl -s http://localhost:3000/api/courses -H "Authorization: Bearer <token>"

# 前端产线构建（须零报错）
cd web && npm run build
```

## 文档

| 文档 | 内容 |
|---|---|
| `docs/用户故事与验收-AI规格.md` | 业务唯一规格：23 条用户故事、90 条验收项 |
| `docs/API契约.md` | 前后端接口约定与错误码 |
| `docs/接口清单-Spring.md` | Java 端点速查：按 Controller 组织的方法/入参/响应/错误码/源码落点 |
| `docs/02-模块任务包.md` | 六个模块的端点 / 原型 / 验收点对照卡 |
| `docs/进度看板.md` | 开发进度 |
