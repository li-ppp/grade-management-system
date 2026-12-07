# 粘给 CodeBuddy 的开工确认（阶段 A · 地基）

> 用法：把下面「复制区」整段贴进 CodeBuddy 对话框，一次发完。不要分条发，不要改动。

---

## 复制区（从这里开始）

```
阶段 A 地基，这是我拍的板，按这个执行。

一、五条决定

1. 路线 = 路线一。server/ 与 web/ 我已经从 reference/地基参考代码/ 复制到项目根目录
   （server/src 7 个文件、web/src 20 个文件）。不要再复制一遍，不要覆盖任何已有文件。
   判断依据：根目录已经有 server/ 和 web/，有就不要动。

2. 数据库密码已填好，不用等我。server/.env 里 DB_PASSWORD 已写入，我已实测能连上
   MySQL 8.4.11。你不要改这一行、不要问我密码、不要在输出或交付单里打印它的值。
   其余配置：DB_HOST=127.0.0.1、DB_PORT=3306、DB_USER=root、DB_NAME=grade_system、
   JWT_SECRET 已随机生成 64 位、CORS_ORIGIN=http://localhost:5173。
   开工第一步直接 npm install，不需要任何确认。

3. npm run db:init 可以跑。我已确认 grade_system 库不存在（SHOW DATABASES 只有 4 个系统库），
   零数据风险。它只做 CREATE DATABASE IF NOT EXISTS + 在库内 DROP 那 7 张表，不影响其它库。

4. 种子全量灌，按 scripts/init-db.js 现有 seed 全跑：3 班级 / 2 教师 / 16 学生 / 4 门课 /
   4 组批量选课 / 2 张成绩单。不许精简成「4 个账号 + 几个班」。下面这些 AC 全靠种子：
   · 教师只看本人课 → crs_04 CS201 属李伟
   · 学生端空态 → 曹阳 20250075 未加入任何课
   · 删除课程成功 → crs_03 CS103 无成员
   · 暂存/清空草稿 → crs_01+cls_02 草稿单 version=2
   · 学生查已公布 → crs_01+cls_01 已确认 version=3
   · INV-01 边界 → 0 分 / 59.5 / 60 / 100 / 45

5. JWT_SECRET 已随机生成并写进 .env。不要改、不要打印、不要写进任何 md 或交付单。

二、硬约束

· 这 4 个文件的接口形状不许改，只能在其上新增路由：
  server/src/utils/respond.js、server/src/middleware/auth.js、
  web/src/api/http.js、web/src/stores/session.js
· DB_NAME 必须保持 grade_system。sql/01-schema.sql 第 10 行写死了 USE grade_system，
  改了会「表建在一个库、数据灌进另一个库」直接报错。
· reference/ 下任何文件不许改，那是核对基准。
· 密码与 JWT 不许出现在代码、md、日志、交付单里。

三、执行顺序（每步贴真实输出，不许写「应该成功」）

1. cd server && npm install；cd ../web && npm install
2. 确认 server/.env 的 DB_PASSWORD 非空（已填，跳过等待）
3. cd server && npm run db:init，贴建表与插入条数
4. npm run dev（后台），curl http://localhost:3000/api/health
5. 登录冒烟：教师 zhangming / 123456、学生 20250051 / 123456 各一次。
   不要打印 token 全文，只报长度与前 8 位
6. cd web && npm run build，报模块数与产物大小
7. npm run dev（后台，5173），对照 reference/原型设计图/S01a-登录并进入本人角色范围.png
   说明 /login 的还原差异
8. 更新 docs/进度看板.md 的「A 地基」为 🟦 已交付（待验收）

四、交付单

· 14 条地基 AC（S01 十条 + S02 四条）逐条 ✅/⚠️/❌，没验证就写「未验证」
· 最后一行固定写：下一个模块是 M1，等你说开始 M1
```

## 复制区结束

---

## 附：我这边已经做完的事（不用 CodeBuddy 重做）

| 项 | 状态 |
|---|---|
| `server/` `web/` 就位 | ✅ server/src 7 文件、web/src 20 文件，来自 `reference/地基参考代码/` |
| `server/.env` | ✅ 已生成，`DB_PASSWORD` 已写入（实测可连 MySQL 8.4.11），`JWT_SECRET` 64 位随机 |
| `server/.gitignore`、根 `.gitignore` | ✅ 已忽略 `.env` 与 `node_modules` |
| MySQL 可用性 | ✅ MySQL 8.4.11，3306 在跑，root 可登录（密码含半角 `!`） |
| `grade_system` 库 | ✅ 不存在，可放心建 |
| 依赖安装 | ⬜ 未装，等 CodeBuddy `npm install` |

## 附：你不需要再手动改什么

`server/.env` 的 `DB_PASSWORD` 已经写好了，我实测连得上 MySQL。粘完上面那段，CodeBuddy 会直接开始装依赖、建库、灌种子，中途不会再停下来问你要密码。
