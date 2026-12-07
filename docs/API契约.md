# API 契约

> 前后端唯一接口约定。**改接口先改这份文件，再改代码。**
> 业务口径见 `docs/用户故事与验收-AI规格.md`；本文只定义「怎么传」。

## 0. 通用约定

**基址** `http://localhost:3000/api`（前端开发期用 `/api`，Vite 已代理）

**认证** 除登录外全部需要请求头：

```
Authorization: Bearer <token>
```

**响应信封**（所有接口，成功与失败都是这个形状）

```json
{ "ok": true,  "code": "OK",       "message": "操作成功", "data": { } }
{ "ok": false, "code": "IN_USE",   "message": "该班级下还有 6 名学生，不能删除", "details": { "studentCount": 6 } }
```

**错误码 → HTTP**

| code | HTTP | 何时用 |
|---|---|---|
| `OK` | 200 | 成功 |
| `EMPTY` | 400 | 必填项为空 |
| `INVALID` | 422 | 格式/范围不合法（分数越界、学号格式） |
| `BAD_CREDENTIALS` | 401 | 账号或口令错 |
| `UNAUTHORIZED` | 401 | 未登录 / token 失效 |
| `FORBIDDEN` | 403 | 角色不符、访问他人课程、改已确认成绩 |
| `NOT_FOUND` | 404 | 记录不存在 |
| `DUPLICATE` | 409 | 唯一键冲突（课程代码、学号、登录名、班级名） |
| `CONFLICT` | 409 | `version` 不符 |
| `IN_USE` | 409 | 有引用不能删 |
| `STORAGE` | 500 | 服务端异常 |

**命名** 数据库 `snake_case`，接口一律 `camelCase`，转换在后端路由层完成。
**分页** `?page=1&pageSize=20`，返回 `{ list, total }`；`pageSize` 上限 100。
**分数** 数字或 `null`；`null` = 未录入，`0` 是有效分。范围 0–100，最多一位小数。
**时间** 字符串 `'YYYY-MM-DD HH:mm'`。

## 1. 认证

### POST `/auth/login`
入参 `{ username, password }`｜出参 `{ token, user }`
错误：`EMPTY`、`BAD_CREDENTIALS`

```json
{ "token": "eyJ...", "user": { "uid": "acc_t01", "login": "zhangming", "role": "teacher", "name": "张明", "sno": null, "classId": null, "title": "任课教师" } }
```

### GET `/auth/me`
出参 `{ user }`｜错误：`UNAUTHORIZED`（账号已删除同样返回这个）

### POST `/auth/logout`
出参 `null`（JWT 无状态，前端丢弃 token）

### PUT `/auth/password`（S24 扩展需求，2026-12-02）
入参 `{ oldPassword, newPassword }`｜出参 `null`｜错误：`EMPTY`、`INVALID`、`BAD_CREDENTIALS`、`UNAUTHORIZED`

- 新口令规则：6—20 位、仅字母数字、不得与当前口令相同（`INVALID` 时 `details.field = 'newPassword'`）
- 旧口令错误返回 `BAD_CREDENTIALS`；教师/学生通用，只认会话 uid（INV-08）
- 改密成功后前端清 token 跳登录页强制重登（2026-12-02 拍板）；服务端 JWT 无状态不校验改密时间，有效期内的旧 token 仍可用（沿用 D-09 风险记录）
- 响应永不包含 `password_hash`

## 2. 班级（教师）

| 方法 | 路径 | 入参 | 出参 | 错误 |
|---|---|---|---|---|
| GET | `/classes` | `keyword?` | `{ list, total }` | — |
| POST | `/classes` | `{ name, dept?, grade? }` | `{ item }` | `EMPTY` `DUPLICATE` |
| PATCH | `/classes/:id` | `{ name }` | `{ item }` | `EMPTY` `DUPLICATE` `NOT_FOUND` |
| DELETE | `/classes/:id` | — | `null` | `NOT_FOUND` `IN_USE` |

`class` 视图模型

```json
{ "id": "cls_01", "name": "计科2101", "dept": "计算机学院", "grade": "2021", "studentCount": 6 }
```

`DELETE` 的 `IN_USE.details` 要给原因：`{ "studentCount": 6, "courseCount": 0 }`，
学生数为 0 但被课程成员引用过也要拒绝（`joined_class_id` 指向它）。

## 3. 学生（教师）

| 方法 | 路径 | 入参 | 出参 | 错误 |
|---|---|---|---|---|
| GET | `/students` | `classId?` `keyword?` `courseId?` `page?` `pageSize?` | `{ list, total }` | — |
| POST | `/students` | `{ sno, name, classId }` | `{ item, account }` | `EMPTY` `INVALID` `DUPLICATE` `NOT_FOUND` |
| PATCH | `/students/:id` | `{ name?, sno?, classId? }` | `{ item }` | `INVALID` `DUPLICATE` `NOT_FOUND` |
| DELETE | `/students/:id` | — | `null` | `NOT_FOUND` `IN_USE` |

`student` 视图模型

```json
{ "id": "stu_20250051", "sno": "20250051", "name": "王芳", "login": "20250051", "classId": "cls_01", "className": "计科2101", "uid": "acc_20250051", "enrolled": true }
```

- `login` 为 **D-07 补充字段**（2026-11-30 追认）：学生登录名（= 学号，全局唯一），`GET /students` 恒返回；前端「登录名」列依赖它
- `enrolled` 为 **M6 补充可选字段**（2026-11-16）：仅当请求带 `courseId` 时返回，表示该生是否已在该课程成员中（`EXISTS enrollments`）；用于「单独加入」候选列表置灰，替代前端全量拉成员反查

- `POST` 必须**同时**建账号与档案（同一事务）；`account` 返回 `{ login: '20250051', initialPassword: '123456' }`
- `PATCH` 改 `classId` 只改档案，**不动已有 `enrollments.joinedClassId`**（INV-02）
- `DELETE` 有任一非空成绩 → `IN_USE`，`details: { "scoredCourses": 2 }`
- `sno` 规则：8–12 位数字；`name` 1–20 字

## 4. 课程（教师）

| 方法 | 路径 | 入参 | 出参 | 错误 |
|---|---|---|---|---|
| GET | `/courses` | — | `{ list, total }` | — |
| POST | `/courses` | `{ code, name }` | `{ item }` | `EMPTY` `INVALID` `DUPLICATE` |
| GET | `/courses/:id` | — | `{ item, groups }` | `NOT_FOUND` `FORBIDDEN` |
| DELETE | `/courses/:id` | — | `null` | `NOT_FOUND` `FORBIDDEN` `IN_USE` |

`course` 视图模型（列表带聚合，省一次请求）

```json
{
  "id": "crs_01", "code": "CS101", "name": "程序设计基础",
  "teacherUid": "acc_t01", "createdAt": "2026-10-20 10:00",
  "memberCount": 11, "classCount": 2,
  "scoredCount": 8, "unrecordedCount": 3, "failedCount": 3, "confirmedCount": 6
}
```

聚合口径（与 §7 统计一致，页面数字不能两处打架）：
- `scoredCount` = 已有非空分数的人数（**含草稿**）
- `unrecordedCount` = `memberCount - scoredCount`
- `failedCount` = `score IS NOT NULL AND score < 60`
- `confirmedCount` = 所在分组 `status='confirmed'` 的人数

- `GET /courses` 只返回 `teacher_uid = 当前用户` 的课程（INV-07）
- `code` 规则：2–20 位字母/数字/连字符，全局唯一；`name` 1–40 字；**输入含小写字母时服务端统一转大写后校验与存储**（实现口径，2026-11-16 追认）
- `DELETE` 有成员 → `IN_USE`，`details: { "memberCount": 11 }`
- `groups`：`[{ "classId": "cls_01", "className": "计科2101", "memberCount": 6 }]`（按 `joinedClassId` 聚合）

## 5. 课程成员（教师）

| 方法 | 路径 | 入参 | 出参 | 错误 |
|---|---|---|---|---|
| GET | `/courses/:id/members` | `classId?` `page?` `pageSize?` | `{ list, total }` | `NOT_FOUND` `FORBIDDEN` |
| POST | `/courses/:id/members/batch` | `{ classId }` | `{ added, skipped }` | `NOT_FOUND` `FORBIDDEN` `EMPTY` `IN_USE` |
| POST | `/courses/:id/members` | `{ studentId }` | `{ item }` | `NOT_FOUND` `FORBIDDEN` `DUPLICATE` `IN_USE` |
| DELETE | `/courses/:id/members/:enrollmentId` | — | `null` | `NOT_FOUND` `FORBIDDEN` `IN_USE` |

`member` 视图模型

```json
{ "enrollmentId": "en_crs_01_20250051", "studentId": "stu_20250051", "sno": "20250051", "name": "王芳", "classId": "cls_01", "className": "计科2101", "joinedAt": "2026-10-20 10:00", "hasScore": true, "score": 88.5, "sheetStatus": "draft" }
```

- `score` / `sheetStatus` 为 M3 补充字段（拍板 2026-11-04）：成员表「成绩状态」列照原型显示「草稿 88.5」；`score` 为该生在本课程任一成绩单的非空分数（`score IS NULL` 时为 `null`），`sheetStatus` 为该生所在分组成绩单状态，无成绩单时 `null`
- 列表分页：`page/pageSize` 可选，默认 1/20，上限 100（与 §3 学生列表同口径）
- `batch`：把该班**尚未加入**的学生整批加入；已加入的进 `skipped`，`reason` 为 `ALREADY_JOINED`
- `batch` 是整批一个事务，中途失败全部回滚
- `batch` / 单独加入遇目标分组成绩单已确认 → `IN_USE`「该分组成绩已确认，暂不支持调整成员」（Q04 未决，技术阻断，S13-AC-05 / S14-AC-04 不判通过）
- `DELETE` 该生在本课程任一成绩单里有非空分数 → `IN_USE`，`details: { "scoredSheets": 1 }`；所在分组已确认 → `IN_USE`，`details: { "classId": "cls_01" }`

## 6. 成绩单（教师）

| 方法 | 路径 | 入参 | 出参 | 错误 |
|---|---|---|---|---|
| GET | `/courses/:id/sheet` | `classId`（必填） | `{ sheet }` | `EMPTY` `NOT_FOUND` `FORBIDDEN` |
| PUT | `/courses/:id/sheet` | `classId`；body `{ version, rows }` | `{ sheet }` | `INVALID` `CONFLICT` `FORBIDDEN` `NOT_FOUND` |
| POST | `/courses/:id/sheet/confirm` | `classId`；body `{ version }` | `{ sheet }` | `INVALID` `CONFLICT` `FORBIDDEN` |

`sheet` 视图模型

```json
{
  "id": "sh_crs_01_cls_01", "courseId": "crs_01", "classId": "cls_01",
  "status": "draft", "version": 3, "confirmedAt": null,
  "rows": [
    { "studentId": "stu_20250051", "sno": "20250051", "name": "王芳", "score": 88 },
    { "studentId": "stu_20250052", "sno": "20250052", "name": "陈晨", "score": null }
  ]
}
```

**GET 的副作用是允许的**：该「课程 + 班级」还没有成绩单时，按当前成员创建一行 + 每人一行 `score: null`，版本 `1`。
每次 GET 都要按当前成员同步行集合：新成员补 `null` 行、已移出成员删行（否则漏录的人会躲过确认校验）。

**PUT 语义**
- `rows` 只需传本次改动的行；未出现的行保持不变
- 先整体校验，任何一行非法 → `INVALID`，`details.failures: [{ "sno": "20250053", "reason": "分数必须是 0–100 且最多一位小数" }]`，**一条都不写**（INV-10）
- `version` 与库中不符 → `CONFLICT`
- `status = confirmed` → `FORBIDDEN`
- 成功后 `version + 1`，返回整份 sheet

**confirm 语义**
- 任何一行 `score IS NULL` → `INVALID`，`details.failures: [{ "sno": "20250062", "name": "郑爽", "reason": "成绩未录入" }]`，**指名到人**
- 已确认再确认 → `FORBIDDEN`
- 成功写 `status='confirmed'` + `confirmedAt`，`version + 1`

## 7. 统计（教师）

`GET /courses/:id/stats`

> 追加（2026-12-02，S25 导出端点）：`GET /courses/:id/sheet/export`，`classId` 必填，成功返回**文件流**（`text/csv; charset=utf-8` + BOM，`Content-Disposition` 文件名 `<课程代码>-<班级名>.csv`），是唯一不走 JSON 信封的端点；内容为表头 `学号,姓名,分数` + 学号升序数据行，未录分行分数为空串，含逗号/引号字段加引号双写；错误仍是 JSON 信封（`EMPTY` `NOT_FOUND` `FORBIDDEN` `UNAUTHORIZED`）；仅 `confirmed` 可导（拍板：导出=公布后的存档动作）；无建单副作用。

```json
{
  "courseId": "crs_01", "courseName": "程序设计基础",
  "memberCount": 11, "unrecordedCount": 3, "failedCount": 3, "passedCount": 5,
  "bands": { "80-100": 14, "60-79": 9, "0-59": 3 },
  "byClass": [
    { "classId": "cls_01", "className": "计科2101", "memberCount": 6, "unrecordedCount": 0, "failedCount": 3, "status": "confirmed",
      "bands": { "80-100": 2, "60-79": 1, "0-59": 3 } }
  ],
  "failedStudents": [ { "sno": "20250052", "name": "陈晨", "className": "计科2101", "score": 0 } ]
}
```

统计口径（S22 明确要求与详情页一致）：
- 分母 = 课程全部成员
- 未录入 = `score IS NULL`（**不计入不及格**）
- 不及格 = 已保存分数 `< 60`，**含草稿**
- 59.5 算不及格，60 不算
- 未录入不计入任何分数段；三段之和 + `unrecordedCount` = `memberCount`（课程级与班级级均成立）
- 分段按数值，不做取整：59.5 归 0-59，79.5 归 60-79，100 归 80-100

## 8. 学生端

`GET /me/scores`

```json
{
  "list": [
    { "courseId": "crs_01", "courseCode": "CS101", "courseName": "程序设计基础",
      "className": "计科2101", "teacherName": "张明",
      "status": "confirmed", "score": 88, "confirmedAt": "2026-10-20 16:40" },
    { "courseId": "crs_02", "courseCode": "CS102", "courseName": "数据结构",
      "className": "计科2101", "teacherName": "张明",
      "status": "draft" }
  ]
}
```

- 只返回本人 `studentId` 的行（INV-08）
- 未确认的课程对象**不出现 `score` 与 `confirmedAt` 两个键**，连 `null` 都不要（INV-04）
- `className` 为该生加入课程时的班级（`enrollments.joined_class_id` 对应班级），不是学生当前班级；学生转班后历史卡不变（INV-02）
- `teacherName` 为课程任课教师姓名（`courses.teacher_uid` 对应 users.name），草稿行同样返回
- 没有任何课程 → `{ "list": [] }`，前端显示「暂无课程」，与「未公布」区分
