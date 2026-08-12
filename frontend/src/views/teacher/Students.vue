<template>
  <div class="students-page">
    <PageHeader title="学生管理" description="管理学生列表、学习概况与成绩统计" />
    <el-card>
      <el-table :data="[]" border stripe style="width:100%">
        <el-table-column prop="name" label="姓名" width="120" />
        <el-table-column prop="grade" label="年级" width="100" />
        <el-table-column prop="subject" label="学科" width="100" />
        <el-table-column label="操作" width="180" />
      </el-table>
      <div class="empty-placeholder">
        <p>学生管理功能开发中，敬请期待</p>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
</script>

<style scoped>
.students-page {  }
.empty-placeholder { text-align: center; padding: 48px; color: var(--color-text-secondary); font-size: 14px; }
</style>
