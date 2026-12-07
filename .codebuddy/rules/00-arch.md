---
alwaysApply: true
---

# 架构分层与数据流

## 一条请求的完整路径

```
视图 (views/*.vue)
  → api/*.js        领域方法，如 courseApi.list()
  → api/http.js     加 Authorization、拼查询串、解析信封、抛 ApiError
  → [HTTP] /api/*
  → routes/*.js     校验入参 → 调 db → 组装视图模型
  → db.js           query / withTx
  → MySQL
```

任何一层都不许越界：
- 视图不拼 URL、不读 token、不解析 `ok/code`
- `api/*.js` 只做「方法名 → 端点」映射，不含业务判断
- 路由不含 SQL 字符串拼接（一律参数化 `?`）
- 业务校验集中放在路由内、写库之前，不散落在工具函数里

## 错误流

后端 `throw new ApiError(code, msg)` → `errorMiddleware` 转 `{ok:false,code,message}` + 非 2xx
前端 `http.js` 读到非 2xx 或 `ok:false` → 抛 `ApiError`（保留 code）
视图 `catch` 后按 `err.code` 决定文案与是否显示「重试」

**不要**把后端 message 直接当标题展示；message 用于说明细节，标题由前端按 code 决定。

## 状态归属

| 数据 | 放哪 | 谁写 |
|---|---|---|
| 当前登录用户 | `stores/session.js` | 只有该 store |
| token | `localStorage['gpa_token']` | 只有 `http.js` |
| 列表 / 表单数据 | 视图内 `ref`/`reactive` | 视图自己 |
| 跨页共享（如「返回后刷新」） | 路由 query 或重新拉取 | 优先重新拉取，别搞全局缓存 |

不要建「大而全」的 store。除了 session，其它数据都是页面级，用完即弃。

## 新增一个模块的固定动作

1. `server/src/routes/<module>.js` 写 Router
2. `server/src/app.js` 加 `app.use('/api/<path>', <module>Routes)`
3. `web/src/api/<module>.js` 导出方法
4. `web/src/views/<Xxx>View.vue` 实现页面
5. 需要的话在 `router/index.js` 调整 `meta`（title / sub / nav / roles）
