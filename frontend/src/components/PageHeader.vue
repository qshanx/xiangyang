<template>
  <div class="page-header">
    <h1 class="ph-title">{{ title }}</h1>
    <p v-if="description" class="ph-desc">{{ description }}</p>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<style scoped>
.page-header { margin-bottom: 20px; width: 100%; text-align: left; display: block; }
.ph-title { font-size: 24px; font-weight: 700; color: #303133; margin: 0; line-height: 1.3; text-align: left; }
.ph-desc { font-size: 13px; color: #909399; margin: 6px 0 0; line-height: 1.5; text-align: left; }
</style>
