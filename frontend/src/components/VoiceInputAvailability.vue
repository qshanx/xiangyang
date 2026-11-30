<template>
  <p v-if="status === 'error'" class="voice-availability" role="status">
    {{ message || '语音连接暂时失败，文字输入可以继续。' }}
    <button type="button" @click="$emit('retry')">重试语音连接</button>
  </p>
</template>
<script setup lang="ts">
defineProps<{ status: 'unchecked' | 'loading' | 'ready' | 'disabled' | 'error'; message?: string }>()
defineEmits<{ retry: [] }>()
</script>
<style scoped>
.voice-availability { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:6px 0; color:var(--color-text-secondary,#65716a); font-size:14px; }
button { min-height:44px; padding:6px 12px; border:1px solid var(--color-control-border,#b7d2aa); border-radius:10px; background:var(--color-bg-card,#fff); color:var(--color-primary,#3f7a45); font:inherit; cursor:pointer; }
button:focus-visible { outline:3px solid var(--color-focus-ring,#8db488); outline-offset:2px; }
</style>
