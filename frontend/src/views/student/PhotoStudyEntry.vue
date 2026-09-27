<template><component :is="entry" /></template>
<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
// Keep an active upload mounted if the viewport changes during file selection.
const entry = defineAsyncComponent(window.matchMedia('(max-width: 768px)').matches
  ? () => import('./PhotoStudy.vue')
  : () => import('./DesktopPhotoStudy.vue'))
</script>
