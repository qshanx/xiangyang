<template>
  <div class="placeholder-page">
    <h2>{{ pageTitle }}</h2>
    <p class="placeholder-text">该功能正在开发中，敬请期待...</p>
    <button class="back-btn" @click="$router.back()">← 返回</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const routeMeta = route.matched?.[route.matched.length - 1]?.meta
const pageTitle = computed(() => (routeMeta?.title as string) || '页面')
</script>

<style scoped>
.placeholder-page { max-width: 800px; text-align: center; padding: 80px 20px; }
.placeholder-page h2 { font-size: var(--font-size-xl); color: var(--color-text-primary); margin-bottom: var(--space-md); }
.placeholder-text { font-size: var(--font-size-md); color: var(--color-text-secondary); margin-bottom: var(--space-xl); }
.back-btn { padding: 8px 24px; background: none; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; color: var(--color-text-secondary); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
</style>
