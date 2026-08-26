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
.ph-title {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-extrabold);
  color: var(--color-brand-ink);
  letter-spacing: .01em;
  margin: 0;
  line-height: 1.3;
  text-align: left;
}
.ph-desc {
  font-size: var(--font-size-sm);
  color: var(--color-text-regular);
  margin: 6px 0 0;
  line-height: 1.6;
  text-align: left;
}
</style>
