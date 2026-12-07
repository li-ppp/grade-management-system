---
alwaysApply: false
paths: server/**/*.js
---

# 后端编写规范

`routes/auth.js` 是唯一范本，新路由照它的结构写：
**Router → 取参 → 校验并抛 ApiError → 查/写库 → sendOk**。

## 路由骨架

```js
import { Router } from 'express';
import { query, withTx } from '../db.js';
import { ApiError, sendOk } from '../utils/respond.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('teacher'));   // 整个模块统一鉴权

router.get('/', async (req, res, next) => {
  try {
    // 1. 参数校验：类型、必填、范围
    // 2. 权限校验：teacher_uid === req.user.uid，否则 FORBIDDEN
    // 3. 查库
    sendOk(res, { list });
  } catch (err) { next(err); }
});
export default router;
```

- 每个 handler 必须 `try/catch` + `next(err)`，不许漏
- 异步 handler 里不许直接 `res.json`，统一用 `sendOk`
- 参数一律走 `req.body` / `req.query` / `req.params`，自己 trim 与类型转换，不信任前端

## 校验与错误码选择

| 情形 | code |
|---|---|
| 必填为空、格式不对 | `EMPTY` / `INVALID` |
| 账号或口令错 | `BAD_CREDENTIALS` |
| 未登录、token 失效 | `UNAUTHORIZED` |
| 角色不符、访问他人课程、改已确认成绩 | `FORBIDDEN` |
| 记录不存在 | `NOT_FOUND` |
| 唯一键冲突（课程代码、学号、登录名） | `DUPLICATE` |
| 版本不符 | `CONFLICT` |
| 还有引用，不能删 | `IN_USE` |
| 数据库异常 | `STORAGE` |

**顺序很重要**：先 `NOT_FOUND`（资源是否存在）→ 再 `FORBIDDEN`（是不是你的）→ 再业务校验。
反了会泄露「别人的课程存在」这类信息。

## 事务边界

必须用 `withTx` 的操作：
- 新建学生（`users` + `students` 两条，INV-06）
- 删除学生（先删成绩行，再删档案与账号）
- 批量加入成员（整批成功或整批失败，INV-10）
- 保存成绩单（更新 `version` + 批量写 `score_rows`）
- 最终确认（改 `status` + 校验齐备，防并发重复确认）

`withTx` 里用 `conn.query`，不要用外面的 `query`（会跑到另一条连接上，事务失效）。

## 分数处理

- 范围 `0 ≤ score ≤ 100`，最多一位小数；用 `Number.isFinite` + `Math.round(x*10)/10 === x` 校验
- 空字符串 / `null` 都表示「清空」，存 `NULL`，**不要存 0**
- 显式判 `score === null`，别写 `if (!score)`（0 会被误判）

## 视图模型

- `snake_case` → `camelCase` 在路由层转换，写一个小函数 `toXxxView(row)`
- 列表接口返回 `{ list, total }`；单条返回 `{ item }` 或直接对象，同一模块内保持一致
- 学生端成绩接口中，未确认课程的对象**不要带 `score` 键**

## 其它

- 不写 `SELECT *` 给前端用（可以给内部校验用），明确列名，避免泄漏字段
- 分页默认 `page=1, pageSize=20`，上限 100
- 日志只打关键业务事件，不打密码、token、完整请求体
