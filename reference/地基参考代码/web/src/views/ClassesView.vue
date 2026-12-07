<script setup>
import PagePlaceholder from '../components/PagePlaceholder.vue';
</script>

<template>
  <PagePlaceholder
    module="M2"
    title="班级与学生"
    task="docs/tasks/M2-班级与学生.md"
    :stories="['S03 按班级查找学生', 'S04 新建班级', 'S05 重命名班级', 'S06 删除班级（删除保护）', 'S07 添加学生并同步创建账号', 'S08 修改学生资料与转班', 'S09 删除学生及其账号']"
    :prototypes="[
      'S03-按班级查找学生.png',
      'S04-新建班级.png',
      'S05-重命名班级.png',
      'S06-删除班级被拒（删除保护）.png',
      'S07-添加学生并同步创建账号.png',
      'S08-修改学生资料与转班.png',
      'S09-删除学生及其账号.png'
    ]"
  />
</template>
