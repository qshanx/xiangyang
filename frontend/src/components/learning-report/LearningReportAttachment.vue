<template>
  <section v-if="attachment && !cleared" class="report-attachment" aria-label="学习报告" aria-live="polite">
    <div class="report-copy"><strong>Word 学习报告 <small>第 {{ attachment.version }} 版</small></strong><p>{{ statusText }}</p></div>
    <button v-if="job?.status === 'completed'" type="button" :disabled="busy" @click="download">{{ busy ? '下载中…' : '下载 Word' }}</button>
    <button v-else-if="job?.status === 'failed'" type="button" :disabled="busy || retryBlocked" @click="retry">{{ busy ? '重试中…' : '重新生成' }}</button>
    <p v-if="errorText" class="report-error" role="alert">{{ errorText }}</p>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { createReportPoller, decodeReportAttachment, type ReportJob, retryAfterMs } from '@/modules/learning-report'
import { downloadStudentReport, getStudentReportJob, retryStudentReportJob } from '@/api/learning-report'
const props = withDefaults(defineProps<{ value: unknown; active?: boolean }>(), { active: true })
const attachment = computed(() => decodeReportAttachment(props.value))
const job = ref<ReportJob | null>(null), cleared = ref(false), busy = ref(false), errorText = ref(''), retryBlocked = ref(false)
let operation: AbortController | undefined, retryTimer: ReturnType<typeof setTimeout> | undefined, retryKey: string | undefined
const statusText = computed(() => ({ collecting: '正在整理学习内容…', rendering: '正在制作 Word 文档…', completed: '已生成，可下载并打印。', failed: '生成未完成，重试后会继续保存到这份报告。' })[job.value?.status || 'collecting'])
function clear() { cleared.value = true; job.value = null; errorText.value = ''; operation?.abort() }
function fail(error: any) {
  if ([401, 403, 404].includes(error?.response?.status)) return clear()
  if (error?.response?.status === 429) {
    retryBlocked.value = true
    clearTimeout(retryTimer); retryTimer = setTimeout(() => { retryBlocked.value = false }, retryAfterMs(error.response.headers?.['retry-after']))
  }
  errorText.value = error?.response?.status === 409 ? '已有更新版本，请刷新对话后重新提出修改要求。' : '暂时无法连接，请稍后重试。'
}
const poller = createReportPoller({ read: async signal => {
  if (!attachment.value) throw new Error('无效报告')
  const result = await getStudentReportJob(attachment.value.jobId, signal)
  if (result.reportId !== attachment.value.reportId || result.requestedVersion !== attachment.value.version) throw new Error('报告版本不一致')
  return result
}, update: result => { job.value = result; errorText.value = '' }, clear, error: fail })
function visibility() { const active = !!attachment.value && props.active !== false && !document.hidden; poller.setActive(active); if (!active) operation?.abort() }
watch(() => props.active, visibility)
onMounted(() => { document.addEventListener('visibilitychange', visibility); visibility() })
onUnmounted(() => { poller.dispose(); operation?.abort(); clearTimeout(retryTimer); document.removeEventListener('visibilitychange', visibility) })
async function retry() {
  if (!attachment.value || busy.value || retryBlocked.value) return
  busy.value = true; operation = new AbortController(); retryKey ||= crypto.randomUUID()
  try { const result = await retryStudentReportJob(attachment.value.jobId, retryKey, operation.signal); operation.signal.throwIfAborted(); job.value = result; retryKey = undefined; errorText.value = ''; poller.refresh() }
  catch (error) { if (!operation.signal.aborted) fail(error) } finally { busy.value = false }
}
async function download() {
  if (!attachment.value || busy.value) return
  busy.value = true; operation = new AbortController()
  try { await downloadStudentReport(attachment.value.reportId, attachment.value.version, operation.signal) }
  catch (error) { if (!operation.signal.aborted) fail(error) } finally { busy.value = false }
}
</script>
<style scoped>
.report-attachment { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; min-width: 0; max-width: 100%; margin-top: 12px; padding: 14px; border: 1px solid var(--color-border-light, #dbe4dd); border-radius: 12px; background: var(--color-surface, #fff); }
.report-copy { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
.report-copy strong { font-size: 14px; } small { font-weight: normal; color: #68736a; white-space: nowrap; }
p { margin: 6px 0 0; font-size: 13px; line-height: 1.5; }
button { border: 1px solid #476b4b; border-radius: 8px; background: #fff; color: #315a37; padding: 10px 14px; min-height: 44px; cursor: pointer; }
button:disabled { opacity: .6; cursor: wait; }
.report-error { flex-basis: 100%; color: #9e3232; }
@media (max-width: 480px) { .report-attachment { padding: 12px; gap: 8px; } button { width: 100%; } }
</style>
