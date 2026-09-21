<template><div class="private-asset"><p v-if="error" role="alert">{{ error }}</p><iframe v-else-if="url && pdf" :src="url" title="原始试卷预览" /><img v-else-if="url" :src="url" alt="试题或手写作答原图" /><span v-else>正在读取材料…</span></div></template>
<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from 'vue'
import request from '@/api/request'
import { testCenterPreviewEnabled, previewAssetUrl } from '@/modules/test-center-preview'
const props = defineProps<{ id: string; role: 'teacher' | 'student'; pdf?: boolean }>()
const url = ref(''), error = ref(''); let sequence = 0
watch(() => [props.id, props.role], async () => { const seq = ++sequence; if (url.value) URL.revokeObjectURL(url.value); url.value = ''; error.value = ''; if (testCenterPreviewEnabled) { url.value = previewAssetUrl(props.id); return } try { const blob = await request.get(`/${props.role}/test-center/assets/${props.id}`, { responseType: 'blob' }) as unknown as Blob; if (seq === sequence) url.value = URL.createObjectURL(blob) } catch { if (seq === sequence) error.value = '材料读取失败，请刷新重试' } }, { immediate: true })
onBeforeUnmount(() => { sequence++; if (url.value) URL.revokeObjectURL(url.value) })
</script>
<style scoped>.private-asset img{max-width:100%;max-height:65vh;object-fit:contain}.private-asset iframe{width:100%;height:65vh;border:0}.private-asset p{color:#b33}</style>
