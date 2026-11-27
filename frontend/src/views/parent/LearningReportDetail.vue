<template>
  <main class="report-reader">
    <header class="reader-actions"><button @click="back">← 返回学习报告</button><button class="download" :disabled="!report || downloading || loading" @click="download">{{ downloading ? '正在下载…' : '下载 Word' }}</button></header>
    <p v-if="loading" role="status">正在读取报告…</p>
    <p v-if="error" role="alert">{{ error }} <button @click="load(null)">重试</button></p>
    <template v-if="report">
      <p class="version-caption">版本 {{ report.version }} · {{ date(report.publishedAt) }} 发布</p>
      <p v-if="latestVersion > report.version" class="update-notice" role="status">已有版本 {{ latestVersion }}。<button @click="load(null)">查看最新版本</button></p>
      <details ref="chapterPicker" class="chapter-picker">
        <summary>报告章节</summary>
        <nav aria-label="报告章节">
          <a v-for="(section, index) in report.content.sections" :key="section.id"
             :href="`#report-section-${index}`" @click.prevent="jump(index)">{{ section.title }}</a>
        </nav>
      </details>
      <details class="version-picker"><summary>历史版本</summary><label>选择版本 <select :value="report.version" :disabled="loading" @change="load(Number(($event.target as HTMLSelectElement).value))"><option v-for="item in versions" :key="item.version" :value="item.version">版本 {{ item.version }} · {{ date(item.publishedAt) }}</option></select></label><button @click="checkVersions">刷新版本列表</button></details>
      <LearningReportContent :content="report.content" :image-urls="images" />
      <p v-if="readFailed" role="status">已读状态未保存。<button @click="markRead">重试保存</button></p>
    </template>
  </main>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LearningReportContent from '@/components/learning-report/LearningReportContent.vue'
import { downloadParentReport, getParentReport, getParentReportImage, getParentReportVersions, markParentReportRead } from '@/api/learning-report'
import type { ReportVersion } from '@/modules/learning-report'
import { subscribeSessionEpoch } from '@/modules/auth-session'
const route = useRoute(), router = useRouter()
const childId = computed(() => Number(route.query.child)), reportId = computed(() => String(route.params.reportId))
const report = ref<ReportVersion | null>(null), versions = ref<Array<{ version: number; publishedAt: string }>>([]), images = ref<Record<string, string>>({})
const loading = ref(false), downloading = ref(false), error = ref(''), readFailed = ref(false)
const chapterPicker = ref<HTMLDetailsElement | null>(null)
const latestVersion = computed(() => Math.max(0, ...versions.value.map(v => v.version)))
let generation = 0, controller: AbortController | undefined, timer: ReturnType<typeof setInterval> | undefined
function clearImages() { Object.values(images.value).forEach(URL.revokeObjectURL); images.value = {} }
function clear() { generation++; controller?.abort(); clearImages(); report.value = null; versions.value = []; loading.value = false; downloading.value = false; readFailed.value = false }
const unsubscribe = subscribeSessionEpoch(clear)
const denied = (e: any) => [401, 403, 404].includes(e?.response?.status)
function failure(e: unknown) { if (denied(e)) { clear(); error.value = '报告不存在或查看授权已失效。' } else error.value = '报告暂不可用，请稍后重试。' }
async function load(version: number | null) {
  clear(); error.value = ''; const own = generation
  if (!Number.isSafeInteger(childId.value) || childId.value < 1) { error.value = '请从学习报告列表选择孩子和报告。'; return }
  controller = new AbortController(); const signal = controller.signal; loading.value = true
  try {
    const result = await getParentReport(childId.value, reportId.value, version, signal)
    if (own !== generation) return
    if (result.reportId !== reportId.value || (version !== null && result.version !== version)) throw new Error('版本不匹配')
    const refs = [...new Set(result.content.sections.flatMap(s => s.items.flatMap(i => i.blocks.flatMap(b => b.kind === 'image' ? [b.assetId] : []))))]
    await Promise.all(refs.map(async asset => {
      try {
        const blob = await getParentReportImage(childId.value, reportId.value, result.version, asset, signal)
        if (own === generation && ['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) images.value[asset] = URL.createObjectURL(blob)
      } catch (e) { if (denied(e)) throw e }
    }))
    if (own !== generation) return
    report.value = result; loading.value = false
    await nextTick(); if (own !== generation) return
    document.querySelector('.app-main-layout .content-body')?.scrollTo({ top: 0 })
    void markRead(); void checkVersions()
  } catch (e) { if (own === generation) failure(e) }
  finally { if (own === generation) loading.value = false }
}
async function markRead() {
  const current = report.value, own = generation
  if (!current) return
  try { await markParentReportRead(childId.value, current.reportId, current.version, controller?.signal); if (own === generation) readFailed.value = false }
  catch (e) { if (own !== generation) return; if (denied(e)) failure(e); else readFailed.value = true }
}
async function checkVersions() {
  if (!report.value || document.hidden) return
  const own = generation
  try { const result = await getParentReportVersions(childId.value, reportId.value, controller?.signal); if (own === generation) versions.value = result }
  catch (e) { if (own === generation && denied(e)) failure(e) }
}
async function download() {
  const current = report.value, own = generation
  if (!current) return
  downloading.value = true; error.value = ''
  try { await downloadParentReport(childId.value, current.reportId, current.version, controller?.signal) }
  catch (e) { if (own === generation) failure(e) }
  finally { if (own === generation) downloading.value = false }
}
function back() { void router.push({ path: route.query.list === 'report' ? '/parent/report' : '/parent/dashboard', query: { child: route.query.child, from: route.query.from, to: route.query.to, scroll: route.query.scroll, pages: route.query.pages } }) }
function jump(index: number) {
  const section = document.getElementById(`report-section-${index}`)
  if (!section) return
  if (chapterPicker.value) chapterPicker.value.open = false
  section.focus({ preventScroll: true })
  section.scrollIntoView({ block: 'start' })
}
const date = (value: string) => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium' }).format(new Date(value))
watch(() => [route.params.reportId, route.query.child], () => void load(null), { immediate: true })
onMounted(() => { timer = setInterval(() => void checkVersions(), 30000); document.addEventListener('visibilitychange', checkVersions); window.addEventListener('focus', checkVersions) })
onUnmounted(() => { clear(); clearInterval(timer); document.removeEventListener('visibilitychange', checkVersions); window.removeEventListener('focus', checkVersions); unsubscribe() })
</script>
<style scoped>
.report-reader { max-width: 860px; min-width: 0; width: 100%; margin: 0 auto; color: var(--color-text-primary); }
.reader-actions { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
button, select { font: inherit; color: inherit; border: 1px solid var(--color-control-border); background: var(--color-bg-card); border-radius: 8px; min-height: 44px; padding: 8px 12px; max-width: 100%; cursor: pointer; }
button:disabled { opacity: .6; cursor: wait; } .download { background: var(--gradient-sun); font-weight: 600; }
.chapter-picker { border-block: 1px solid var(--color-border); }
.chapter-picker summary { box-sizing: border-box; min-height: 44px; padding: 12px 0; line-height: 20px; }
.chapter-picker nav { display: grid; gap: 4px; padding-bottom: 8px; }
.chapter-picker a { display: block; min-height: 44px; box-sizing: border-box; color: var(--color-brand-ink); background: var(--color-bg-secondary); padding: 10px 12px; border-radius: 8px; text-decoration: none; overflow-wrap: anywhere; }
.version-caption, .version-picker { color: var(--color-text-secondary); font-size: 14px; } .version-picker { margin-top: 14px; } summary { cursor: pointer; min-height: 32px; } .version-picker label { display: inline-flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 8px; max-width: 100%; }
.update-notice { padding: 12px; background: var(--color-primary-bg); border-radius: 8px; }
@media(max-width: 600px) { .reader-actions { gap: 8px; } .reader-actions button { padding: 8px 10px; font-size: 14px; } }
@media(max-width: 360px) { .report-reader :deep(.learning-report-content h1) { font-size: 22px; } }
</style>
