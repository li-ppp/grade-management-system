<script setup>
import PagePlaceholder from '../components/PagePlaceholder.vue';
</script>

<template>
  <PagePlaceholder
    module="M1"
    title="我的课程"
    task="docs/tasks/M1-我的课程与统计.md"
    :stories="['S10 查看本人课程（含空态）', 'S11 创建课程（含课程代码重复）']"
    :prototypes="['S10-查看本人课程列表.png', 'S10-暂无课程（空态）.png', 'S11-创建课程.png', 'S11-课程代码重复（校验拒绝）.png']"
  />
</template>
