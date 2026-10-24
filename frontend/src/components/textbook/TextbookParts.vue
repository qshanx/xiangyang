<template><ol class="textbook-parts"><li v-for="part in parts" :key="part.partRef"><div class="copy" v-html="renderTextbookOriginal(part.text)" /><TextbookParts v-if="part.subparts?.length" :parts="part.subparts" /></li></ol></template>
<script setup lang="ts">
import { renderTextbookOriginal } from '@/utils/textbookOriginal'
defineProps<{ parts: any[] }>()
</script>
<style scoped>
.textbook-parts{padding-left:24px}.textbook-parts li{padding:4px 0}.copy{white-space:pre-wrap;line-height:1.9;overflow-wrap:anywhere;min-width:0}.copy :deep(p){margin:.5em 0}.copy :deep(.katex-display){max-width:100%;overflow-x:auto;overflow-y:hidden}
</style>
