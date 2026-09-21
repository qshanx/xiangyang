<template><div v-if="testCenterPreviewEnabled" class="preview-notice"><span class="preview-dot" /><strong>交互预览</strong><span>当前为示例数据，可以放心体验。操作仅保留在本次浏览器会话中。</span></div></template>
<script setup lang="ts">
import { testCenterPreviewEnabled } from '@/modules/test-center-preview'
</script>
<style scoped>.preview-notice{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#fff8e9;color:#806129;border:1px solid #eee0be;border-radius:9px;padding:11px 15px;font-size:12px;margin-bottom:24px;line-height:1.6}.preview-dot{width:6px;height:6px;background:#b89247;border-radius:50%}.preview-notice strong{font-weight:600}</style>
