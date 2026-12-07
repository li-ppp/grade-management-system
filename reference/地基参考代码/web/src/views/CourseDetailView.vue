<script setup>
import PagePlaceholder from '../components/PagePlaceholder.vue';
</script>

<template>
  <PagePlaceholder
    module="M3"
    title="课程详情与成员"
    task="docs/tasks/M3-课程详情与成员.md"
    :stories="['S12 删除课程（删除保护）', 'S13 按班级批量加入成员', 'S14 单独加入成员', 'S15 移除成员（有成绩拒绝）']"
    :prototypes="[
      'S12-删除课程被拒（成员保护）.png',
      'S13-按班批量加入课程成员.png',
      'S13-批量加入结果反馈.png',
      'S14-单独加入课程成员.png',
      'S15-移除课程成员被拒.png'
    ]"
  />
</template>
