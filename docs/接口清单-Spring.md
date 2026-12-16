# 接口清单 · Spring Boot 实现（按 Controller 组织）

> **用途**：查阅某个接口由哪个 Java 类实现、入参/响应字段、可能返回的错误码。
> **口径以 `docs/API契约.md` 为准**——本文档按 Controller 组织，便于对照 Java 源码；两边若出现出入，以契约与本清单同步修订为准。
> Express 版（已归档）与本文档描述的 Spring 版**接口路径、入参、响应、错误码逐字节同构**，前端零改动。

---

## 全局约定

**响应信封**（`common/ApiResult.java`）：所有 JSON 响应统一 `{ ok, code, message, data, details? }`，成功恒 `code:"OK"`；`details` 仅业务失败时出现（携带定位字段，如 `{field:"code"}`）。

**错误码 → HTTP 状态**（`common/ApiException.java`）：

| code | HTTP | 含义 |
|---|---|---|
| EMPTY | 400 | 必填项缺失 |
| INVALID | 422 | 格式/取值非法（details 带定位） |
| UNAUTHORIZED / BAD_CREDENTIALS | 401 | 未登录 / 账号或口令错 |
| FORBIDDEN | 403 | 无权访问（角色不符 / 非本人课程 / 非本人数据） |
| NOT_FOUND | 404 | 资源不存在 |
| DUPLICATE / CONFLICT / IN_USE | 409 | 重复 / 版本冲突 / 有引用禁删 |
| STORAGE / NETWORK | 500 | 服务端异常 / 网络层异常 |

**全局异常处理**（`common/GlobalExceptionHandler.java`）：路径不存在 → `404 NOT_FOUND`；数据库唯一键冲突兜底 → `409 DUPLICATE`；未知异常 → `500 STORAGE`（不泄露堆栈）。

**鉴权**（`config/WebConfig.java` + `auth/AuthInterceptor.java`）：拦截 `/api/**`，显式放行 `/api/auth/login` 与 `/api/health`。缺/坏/过期 token → `401 UNAUTHORIZED`；方法级 `@RequireRole("teacher"|"student")` 不符 → `403 FORBIDDEN`。JWT 为 HS256（jjwt），claim 含 `uid/login/role/name/sno/classId/title`；口令 BCrypt 强度 10（与历史数据兼容）。

**其他**：CORS 允许 `CORS_ORIGIN` 配置的来源（默认 `http://localhost:5173`）；请求体超过 1MB → `500 STORAGE`（`common/BodySizeLimitFilter`）；缺 `JWT_SECRET` 应用拒绝启动。

下表「鉴权」列：**token+教师** = 需登录且角色 teacher；**token+学生** = 需登录且角色 student；**免登录** = 拦截器放行。通用错误（UNAUTHORIZED/FORBIDDEN）不再在每行重复。

---

## 1. AuthController — 认证与账户

`controller/AuthController.java`（Base `/api/auth`，业务 `service/impl/AuthServiceImpl.java`）

| 方法 | 路径 | 入参 | 成功 data | 错误码 | 鉴权 |
|---|---|---|---|---|---|
| POST | /api/auth/login | body: `username`, `password` | `{token, user:{uid,login,role,name,sno,classId,title}}` | EMPTY / BAD_CREDENTIALS / STORAGE | 免登录 |
| GET | /api/auth/me | — | `{user}`（账号已删的旧 token → UNAUTHORIZED） | UNAUTHORIZED | 需 token |
| POST | /api/auth/logout | — | `null`（JWT 无状态，前端丢 token 即退出） | — | 需 token |
| PUT | /api/auth/password | body: `oldPassword`, `newPassword` | `null` | EMPTY / INVALID（新口令须 6–20 位字母数字、不得与旧相同，details `{field:"newPassword"}`）/ BAD_CREDENTIALS（旧口令错） | 需 token |

## 2. CourseController — 课程与成员（教师端）

`controller/CourseController.java`（业务 `CourseServiceImpl` / `MemberServiceImpl`；整模块教师限定——教师只能访问 `teacherUid = 本人` 的课程，他人课程返回 FORBIDDEN 且先于 NOT_FOUND 判定顺序经过防泄露处理）

| 方法 | 路径 | 入参 | 成功 data | 错误码 | 鉴权 |
|---|---|---|---|---|---|
| GET | /api/courses | — | `{list:[CourseView], total}`；CourseView 含 `id,code,name,createdAt,memberCount,classCount,scoredCount,unrecordedCount,failedCount,confirmedCount` | STORAGE | token+教师 |
| POST | /api/courses | body: `code`（2–20 位大写字母/数字/连字符，小写自动转大写）、`name` | `{item}`（新建计数全 0） | EMPTY / INVALID / DUPLICATE（code 重复） | token+教师 |
| GET | /api/courses/{id} | path: `id` | `{item, groups:[{classId,className,memberCount,sheetStatus}]}` | NOT_FOUND | token+教师 |
| DELETE | /api/courses/{id} | path: `id` | `null`（事务内连带清成绩单与成绩行） | NOT_FOUND / IN_USE（仍有成员，details `{memberCount}`） | token+教师 |
| GET | /api/courses/{id}/stats | path: `id` | `{memberCount, unrecordedCount, failedCount, bands:{80-100,60-79,0-59}, byClass:[…各班含 status 与 bands], failedStudents:[{sno,name,className,score}]}` | NOT_FOUND | token+教师 |
| GET | /api/courses/{id}/members | path: `id`；query: `classId?`, `page?`(≥1), `pageSize?`(1–100，默认 20) | `{list:[MemberView], total}`；MemberView 含 `enrollmentId,studentId,sno,name,className,joinedAt,hasScore,score,sheetStatus` | NOT_FOUND | token+教师 |
| POST | /api/courses/{id}/members | path: `id`；body: `studentId` | `{item}`（hasScore=false） | EMPTY / NOT_FOUND / DUPLICATE（已在课程）/ IN_USE（分组已确认冻结） | token+教师 |
| POST | /api/courses/{id}/members/batch | path: `id`；body: `classId` | `{added, skipped:[{sno,name,reason:"ALREADY_JOINED"}]}`（整批一个事务） | EMPTY / NOT_FOUND / IN_USE（分组已确认） | token+教师 |
| DELETE | /api/courses/{id}/members/{enrollmentId} | path: `id`, `enrollmentId` | `null` | NOT_FOUND / IN_USE（有成绩记录 details `{scoredSheets}`，或分组已确认 details `{classId}`） | token+教师 |

## 3. ClassController — 班级

`controller/ClassController.java`（Base `/api/classes`，业务 `ClassServiceImpl`）

| 方法 | 路径 | 入参 | 成功 data | 错误码 | 鉴权 |
|---|---|---|---|---|---|
| GET | /api/classes | query: `keyword?` | `{list:[{id,name,dept,grade,studentCount}], total}` | STORAGE | token+教师 |
| POST | /api/classes | body: `name`(≤30 字), `dept?`, `grade?` | `{item}` | EMPTY / INVALID / DUPLICATE（重名） | token+教师 |
| PATCH | /api/classes/{id} | path: `id`；body: `name` | `{item}` | NOT_FOUND / EMPTY / INVALID / DUPLICATE | token+教师 |
| DELETE | /api/classes/{id} | path: `id` | `null` | NOT_FOUND / IN_USE×2（仍有学生 `{studentCount}`；历史课程分组仍引用 `{courseCount}`） | token+教师 |

## 4. StudentController — 学生

`controller/StudentController.java`（Base `/api/students`，业务 `StudentServiceImpl`；建号初始密码固定 `123456`，users+students 同事务增删）

| 方法 | 路径 | 入参 | 成功 data | 错误码 | 鉴权 |
|---|---|---|---|---|---|
| GET | /api/students | query: `classId?`, `keyword?`, `page?`, `pageSize?`, `courseId?`（带时每项追加 `enrolled:boolean`） | `{list:[{id,sno,name,classId,className,login,uid}], total}` | STORAGE | token+教师 |
| POST | /api/students | body: `sno`(8–12 位数字), `name`(≤20 字), `classId` | `{item, account:{login, initialPassword:"123456"}}`（档案与账号同事务创建） | EMPTY / INVALID / NOT_FOUND（班级不存在）/ DUPLICATE（学号=登录名已用） | token+教师 |
| PATCH | /api/students/{id} | path: `id`；body 可选: `name?`, `sno?`, `classId?` | `{item}`（主键不动，只改业务键；已选课也可改学号） | NOT_FOUND / EMPTY / INVALID / DUPLICATE | token+教师 |
| DELETE | /api/students/{id} | path: `id` | `null`（student+user 同事务删除） | NOT_FOUND / IN_USE×2（有成绩 `{scoredCourses}`；已加入课程 `{enrollmentCount}`） | token+教师 |

## 5. SheetController — 成绩单（录入 / 确认 / 导出）

`controller/SheetController.java`（业务 `SheetServiceImpl`；所有接口 **query 必填 `classId`**；整模块教师限定）

| 方法 | 路径 | 入参 | 成功 data | 错误码 | 鉴权 |
|---|---|---|---|---|---|
| GET | /api/courses/{id}/sheet | path: `id`；query: `classId` | `{sheet:{id,courseId,classId,status:"draft"\|"confirmed",version,confirmedAt,rows:[{studentId,sno,name,score}]}}`；无单自动建 draft 并按当前成员同步行（事务+行锁） | EMPTY / NOT_FOUND | token+教师 |
| PUT | /api/courses/{id}/sheet | path: `id`；query: `classId`；body: `version`, `rows:[{studentId, score}]`（null/"" 表示清空存 NULL） | `{sheet}`（version+1） | EMPTY / NOT_FOUND / FORBIDDEN（已确认只读）/ CONFLICT（版本不符，details `{latestVersion}`，不覆盖不合并）/ INVALID（非数字 / 超 0–100 / 超一位小数 / 学生不在分组，details `{failures:[…]}`，**整批不写**） | token+教师 |
| POST | /api/courses/{id}/sheet/confirm | path: `id`；query: `classId`；body: `version` | `{sheet}`（status→confirmed，之后只读） | EMPTY / NOT_FOUND / FORBIDDEN（不可重复确认）/ CONFLICT / INVALID（有学生未录入，details `{failures}` 指名到人） | token+教师 |
| GET | /api/courses/{id}/sheet/export | path: `id`；query: `classId` | **非 JSON**：`text/csv; charset=utf-8`（带 BOM，列「学号,姓名,分数」），`Content-Disposition: attachment`，文件名 UTF-8 编码「课程代码-班级名」 | 错误仍走 JSON 信封：EMPTY / NOT_FOUND / FORBIDDEN（仅 confirmed 可导） | token+教师 |

## 6. MeController — 学生·我的成绩

`controller/MeController.java`（业务 `MeServiceImpl`；整模块学生限定，只按 token 中的 uid 查本人，不接受任何 studentId 入参）

| 方法 | 路径 | 入参 | 成功 data | 错误码 | 鉴权 |
|---|---|---|---|---|---|
| GET | /api/me/scores | — | `{list:[{courseId,courseCode,courseName,className,teacherName,status}]}`；仅 `confirmed` 项追加 `score` 与 `confirmedAt`；**draft 项不带 score 键**（未公布不给任何分数，不是 null 也不是 0） | STORAGE | token+学生 |

## 7. HealthController — 健康检查

| 方法 | 路径 | 入参 | 成功 data | 错误码 | 鉴权 |
|---|---|---|---|---|---|
| GET | /api/health | — | `{time}`（ISO-8601 UTC，格式与历史实现一致） | STORAGE | 免登录 |

---

## 源码落点（对照用）

| 模块 | Controller | Service 实现 |
|---|---|---|
| 认证 | `controller/AuthController.java` | `service/impl/AuthServiceImpl.java` |
| 课程/成员 | `controller/CourseController.java` | `service/impl/CourseServiceImpl.java`、`MemberServiceImpl.java` |
| 班级 | `controller/ClassController.java` | `service/impl/ClassServiceImpl.java` |
| 学生 | `controller/StudentController.java` | `service/impl/StudentServiceImpl.java` |
| 成绩单 | `controller/SheetController.java` | `service/impl/SheetServiceImpl.java` |
| 我的成绩 | `controller/MeController.java` | `service/impl/MeServiceImpl.java` |
| 健康检查 | `controller/HealthController.java` | — |
| 横切 | `common/ApiResult` `ApiException` `GlobalExceptionHandler` `BodySizeLimitFilter`；`auth/JwtService` `AuthInterceptor`；`config/WebConfig` `AppProperties` | — |

（路径均相对 `server-spring/src/main/java/com/example/grade/`）

---

## 修订记录

| 日期 | 说明 |
|---|---|
| 2026-12-16 | 首版：从 Spring 源码逐 Controller 提取生成，覆盖 27 个端点；与 Express 版接口逐字节同构 |
