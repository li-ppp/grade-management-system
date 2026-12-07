---
alwaysApply: false
paths: web/src/**/*.{vue,js}
---

# 前端编写规范

## 页面结构（顺序固定）

```vue
<div class="page">
  <div class="page-head">标题 + 右侧主操作</div>
  <div class="card">筛选 / 工具条</div>
  <div class="card">主体（表格或卡片列表）</div>
</div>
```

`.page` 已带 24px 内边距与 18px 纵向间距，不要再自己加外层 padding。

## 异步页面必须四态齐备

```js
const loading = ref(true);
const error = ref('');       // 有值 → 显示失败条 + 重试
const list = ref([]);        // 空数组 → 显示空态（与失败区分）

async function load() {
  loading.value = true;
  error.value = '';
  try {
    list.value = await xxxApi.list();
  } catch (err) {
    error.value = err.code === 'NETWORK' ? '无法连接服务，请确认后端已启动' : err.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);
```

四态写法：
- 加载：`.empty` 里放 `.spinner.spinner-dark` + 「加载中…」
- 空：`.empty` + `<b>还没有课程</b>` + 一句下一步建议
- 失败：`.alert` + 「重试」按钮（`@click="load"`）
- 成功：正常内容

**空态与失败态不许复用同一段文案** —— 这是验收项 S10/S21 都明确要求的。

## 表单与提交

- 提交按钮三态：常态 / `busy`（`<span class="spinner">` + 「保存中…」+ `:disabled`）/ 成功提示
- 字段级错误用 `errors.xxx` + `.field-error`，不要只用一条总错误
- 输入框 `:aria-invalid="!!errors.xxx"`，失焦或提交后校验
- 危险操作必须 `AppModal` 二次确认，文案写清后果

## 请求

- 只调 `api/*.js` 的方法，不写 `fetch`、不拼 URL
- 不要在 `api/*.js` 里做业务判断（如「分数 > 60 算及格」），那是后端的事
- 写操作成功后：重新拉取受影响的数据，不要手动改本地数组「假装成功」

## 组件与样式

- 一律 `<script setup>`，`defineProps` / `defineEmits` 显式声明
- 样式写在 `<style scoped>`；只允许用 `tokens.css` 的变量与 `base.css` 的通用类
- 重复两次以上的区块抽成组件放 `components/`
- 列表用 `v-for` 必须带稳定 `:key`（用业务 id，不用 index）
- 金额/分数等数字加 `.mono`，并 `font-variant-numeric: tabular-nums`（已内置）

## 路由与权限

- 页面不要自己判断「是不是教师」再隐藏入口了事；真正的拦截在后端
- 需要按角色显示/隐藏的按钮，读 `session.isTeacher` 等 getter
- 跳转用 `router.push`，不要 `location.href`（会整页刷新丢状态）

## 命名

- 组件 `XxxView.vue` / `XxxCard.vue` / `XxxModal.vue`
- 事件用 `@save` `@cancel` `@confirm` 这种动词；不用 `@onSave`
- 布尔 `isLoading` `hasError` `canConfirm`
