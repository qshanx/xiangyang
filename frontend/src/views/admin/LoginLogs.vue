<template>
  <div class="teacher-page">
  <PageHeader title="登录日志" description="查看用户登录记录和异常登录情况" />

    <div class="empty-state">
      <div class="empty-icon">🔑</div>
      <h3>功能建设中</h3>
      <p>登录日志查询、异常登录分析与安全审计正在完善，后续将开放使用</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
</script>

<style scoped>
.page-container {  }
.empty-state { text-align: center; padding: 80px 20px; }
.empty-icon { font-size: 48px; margin-bottom: 16px; }
.empty-state h3 { font-size: 18px; font-weight: 600; color: var(--color-text-primary); margin: 0 0 8px; }
.empty-state p { font-size: 14px; color: var(--color-text-secondary); margin: 0; }
</style>
