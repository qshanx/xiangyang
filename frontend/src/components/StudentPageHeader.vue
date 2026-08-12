<template>
  <div class="student-page">
    <PageHeader :title="title" :description="description" />
    <slot />
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'

defineProps<{
  title: string
  description?: string
}>()
</script>

<style scoped>
.student-page { max-width: 1120px; margin: 0 auto; width: 100%; box-sizing: border-box; }
</style>
