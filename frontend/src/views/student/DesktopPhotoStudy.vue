<template>
  <PhotoStudy v-if="batch?.mode === 'collect'" />
  <main v-else class="desktop-photo-study">
    <header><button type="button" @click="close">← 返回错题本</button><h1>上传错题</h1></header>
    <p v-if="loading" role="status">正在读取已上传的题图…</p>
    <section v-else-if="savedQuestionId" aria-label="继续解题">
      <p role="status">题目已保存{{ entering ? '，正在进入辅导…' : '' }}</p>
      <button type="button" :disabled="entering" @click="enterCoach">继续四步解题</button>
    </section>
    <section v-else-if="batch?.pages.length" aria-label="已上传的题图">
      <label v-if="batch.pages.length > 1">题图页码<select v-model="pageId"><option v-for="(page, index) in batch.pages" :key="page.id" :value="page.id">第 {{ index + 1 }} 页</option></select></label>
      <p>已保留 {{ batch.pages.length }} 张题图。</p>
      <button type="button" @click="continuePage">继续四步解题</button>
    </section>
    <p v-if="error" role="alert">{{ error }} <button v-if="!savedQuestionId" type="button" @click="loadBatch">重试读取</button></p>
    <WrongQuestionUploadDialog :open="open" :initial-file="initialFile" :initial-request-id="initialRequestId" :notebook-id="notebookId" auto-start @close="close" @confirmed="confirmed" />
  </main>
</template>
<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import WrongQuestionUploadDialog from './components/WrongQuestionUploadDialog.vue'
import { photoStudyApi } from '@/api/photo-study'
import { photoError, type BatchView } from '@/modules/photo-study'
import { wrongQuestionCoachRoute } from '@/modules/wrong-question-coach-route'
const route = useRoute(), router = useRouter()
const PhotoStudy = defineAsyncComponent(() => import('./PhotoStudy.vue'))
const open = ref(false), loading = ref(false), entering = ref(false), error = ref('')
const batch = ref<BatchView | null>(null), pageId = ref(''), initialFile = ref<File | null>(null), initialRequestId = ref(''), savedQuestionId = ref<number | null>(null)
const returnTo = typeof route.query.returnTo === 'string' && route.query.returnTo.startsWith('/student/') ? route.query.returnTo : '/student/wrong-book'
const notebookId = computed(() => typeof route.query.notebook === 'string' ? route.query.notebook : undefined)
async function close() { await router.push(returnTo) }
async function loadBatch() {
  const id = route.query.batch
  if (typeof id !== 'string' || !id) { open.value = true; return }
  loading.value = true; error.value = ''
  try { batch.value = await photoStudyApi.batch(id); pageId.value = batch.value.pages[0]?.id || ''; if (!pageId.value) open.value = true }
  catch (cause) { error.value = photoError(cause) }
  finally { loading.value = false }
}
async function continuePage() {
  if (loading.value || !pageId.value || !batch.value) return
  loading.value = true; error.value = ''
  try {
    const existing = batch.value.candidates.find(item => item.wrongQuestionId && item.regions.some(region => region.pageId === pageId.value))
    if (existing?.wrongQuestionId) { error.value = '这页已有收录题目，请返回错题本继续学习。'; return }
    const blob = await photoStudyApi.image(pageId.value)
    initialRequestId.value = `desktop-${pageId.value}`
    initialFile.value = new File([blob], '题目图片', { type: blob.type })
    open.value = true
  } catch (cause) { error.value = photoError(cause) }
  finally { loading.value = false }
}
async function confirmed(result: { wrongQuestionId: number }) {
  savedQuestionId.value = result.wrongQuestionId
  open.value = false
  await enterCoach()
}
async function enterCoach() {
  const target = wrongQuestionCoachRoute(savedQuestionId.value)
  if (!target || entering.value) return
  entering.value = true; error.value = ''
  try {
    const failure = await router.replace({ ...target, query: { returnTo }, state: { uploadConfirmed: true } })
    if (failure) throw new Error('navigation failed')
  } catch { error.value = '题目已保存，暂时无法进入辅导，请重试，无需重新上传。' }
  finally { entering.value = false }
}
onMounted(loadBatch)
</script>
<style scoped>
.desktop-photo-study { max-width:var(--max-content-width); margin:0 auto; padding:24px; color:var(--color-text-primary); }
header { display:flex; align-items:center; gap:16px; margin-bottom:24px; }
h1 { margin:0; font-size:24px; }
button,select { font:inherit; min-height:44px; padding:8px 16px; border:1px solid var(--color-control-border); border-radius:var(--radius-md); background:var(--color-bg-card); color:var(--color-text-primary); cursor:pointer; }
button:focus-visible,select:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:2px; }
[role=alert] { color:var(--color-danger); }
</style>
