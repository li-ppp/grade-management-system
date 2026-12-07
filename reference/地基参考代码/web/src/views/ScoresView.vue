<script setup>
import PagePlaceholder from '../components/PagePlaceholder.vue';
</script>

<template>
  <PagePlaceholder
    module="M4"
    title="成绩录入与确认"
    task="docs/tasks/M4-成绩录入与确认.md"
    :stories="['S16 按班级查看录入情况', 'S17 阶段性保存', 'S18 修改与清空草稿', 'S19 最终确认（齐备校验）', 'S20 并发冲突保护']"
    :prototypes="[
      'S16-按班级查看成绩录入情况.png',
      'S17-非法分数被拒（不半存）.png',
      'S18-修改与清空草稿.png',
      'S19-最终确认被拒（指名到人）.png',
      'S19-最终确认成功（只读）.png',
      'S20-并发冲突保护.png'
    ]"
  />
</template>
