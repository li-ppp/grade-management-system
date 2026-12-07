<script setup>
/* ============================================================
 * PagePlaceholder —— 尚未实现的页面占位
 * 目的：项目一开始就能跑通全流程，且每页都明确写出「归哪份任务书」
 * CodeBuddy 实现某个模块时，直接整体替换对应视图即可
 * ============================================================ */
defineProps({
  module: { type: String, required: true },
  title: { type: String, required: true },
  stories: { type: Array, default: () => [] },
  prototypes: { type: Array, default: () => [] },
  task: { type: String, default: '' }
});
</script>

<template>
  <div class="page">
    <div class="card card-pad">
      <div class="row" style="gap: 10px;">
        <span class="badge badge-primary">{{ module }}</span>
        <h2 class="page-title">{{ title }}</h2>
        <span class="badge badge-warn">待实现</span>
      </div>

      <p class="page-desc">
        这一页还没有写业务代码。按任务书 <b class="mono">{{ task }}</b> 让 CodeBuddy 生成，
        完成后把本文件整体替换掉即可。
      </p>

      <div class="grid">
        <div class="box">
          <h4>承载的用户故事</h4>
          <ul>
            <li v-for="s in stories" :key="s">{{ s }}</li>
          </ul>
        </div>
        <div class="box">
          <h4>对照原型图</h4>
          <ul>
            <li v-for="p in prototypes" :key="p" class="mono">{{ p }}</li>
          </ul>
          <p class="hint">原型目录：C:\Users\20918\Desktop\jw作业\原型设计图\</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page { max-width: 980px; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 20px; }
.box { background: var(--c-soft); border: 1px solid var(--c-line); border-radius: var(--r-md); padding: 14px 16px; }
.box h4 { font-size: 12.5px; color: var(--c-ink-2); font-weight: 600; letter-spacing: .4px; margin-bottom: 8px; }
.box ul { list-style: none; display: flex; flex-direction: column; gap: 5px; }
.box li { font-size: 12.5px; color: var(--c-ink); line-height: 1.6; }
.box li::before { content: '· '; color: var(--c-primary); font-weight: 700; }
.hint { margin-top: 8px; font-size: 10.5px; color: var(--c-ink-3); line-height: 1.6; }
@media (max-width: 760px) { .grid { grid-template-columns: 1fr; } }
</style>
