<template>
  <component :is="entry" v-if="entry" />
  <main v-else class="photo-entry-state" role="status">
    <p v-if="loading">正在读取已上传的题图…</p>
    <template v-else><p role="alert">{{ error }}</p><button type="button" @click="resolveEntry">重试读取批次</button><button type="button" @click="router.push('/student/wrong-book')">返回错题本</button></template>
  </main>
</template>
<script setup lang="ts">
import { defineAsyncComponent, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { photoStudyApi } from '@/api/photo-study'
import { photoError } from '@/modules/photo-study'

const route = useRoute(), router = useRouter()
// Fix the viewport choice for this mount so an active file picker or upload survives resize.
const mobile = window.matchMedia('(max-width: 768px)').matches
const manualEntry = defineAsyncComponent(() => import('./PhotoStudy.vue'))
const desktopEntry = defineAsyncComponent(() => import('./DesktopPhotoStudy.vue'))
const entry = ref<typeof manualEntry | null>(null)
const loading = ref(false), error = ref('')
let run = 0

async function resolveEntry() {
  const current = ++run
  if (mobile || route.query.mode === 'collect' || route.query.collectionStyle === 'manual_single') { entry.value = manualEntry; loading.value = false; error.value = ''; return }
  const batchId = typeof route.query.batch === 'string' ? route.query.batch : null
  if (!batchId) { entry.value = desktopEntry; loading.value = false; error.value = ''; return }
  entry.value = null
  loading.value = true; error.value = ''
  try {
    const batch = await photoStudyApi.batch(batchId)
    if (current === run) entry.value = batch.collectionStyle === 'manual_single' ? manualEntry : desktopEntry
  } catch (cause) {
    if (current === run) { entry.value = null; error.value = photoError(cause) }
  } finally { if (current === run) loading.value = false }
}

watch(() => [route.query.batch, route.query.collectionStyle], () => { void resolveEntry() }, { immediate: true })
onUnmounted(() => { run++ })
</script>
<style scoped>
.photo-entry-state{max-width:720px;margin:24px auto;padding:20px;border:1px solid var(--color-border);border-radius:var(--radius-lg);background:var(--color-bg-card);color:var(--color-text-primary)}
.photo-entry-state button{min-height:44px;margin:0 8px 0 0;padding:8px 14px;border:1px solid var(--color-control-border);border-radius:var(--radius-button);background:var(--color-bg-card);color:var(--color-text-primary);font:inherit}
</style>
