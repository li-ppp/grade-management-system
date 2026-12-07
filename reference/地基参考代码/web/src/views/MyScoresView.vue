<script setup>
import PagePlaceholder from '../components/PagePlaceholder.vue';
</script>

<template>
  <PagePlaceholder
    module="M5"
    title="我的成绩"
    task="docs/tasks/M5-学生我的成绩.md"
    :stories="['S21 学生查询本人最终成绩（含未公布隔离）']"
    :prototypes="['S21-学生查询本人最终成绩.png', 'S21-未公布（未确认隔离）.png']"
  />
</template>
