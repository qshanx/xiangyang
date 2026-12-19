<template>
  <section class="textbook-pdf-upload">
    <h3>教材 PDF 入库</h3>
    <label>教材 PDF <input ref="pdfInput" type="file" accept="application/pdf,.pdf" :disabled="busy" @change="selectPdf" /></label>
    <details><summary>使用外部目录（可选）</summary><label>目录 JSON <input ref="tocInput" type="file" accept=".json,application/json" :disabled="busy" @change="selectToc" /></label></details>
    <el-button type="primary" :loading="busy" :disabled="!pdf" @click="upload">上传并建立索引</el-button>
    <p v-if="job" aria-live="polite">{{ textbookStageLabel(job) }} <span v-if="job.failureCode">（{{ job.failureCode }}）</span>
      <span v-if="job.failureCode === 'QUALITY_REVIEW_REJECTED'">教材质量复核未通过。请核对原件中的正文、公式和图表是否清晰完整。</span>
      <span v-else-if="job.status === 'failed'">可在修正问题后重新选择相同 PDF 和目录续跑。</span>
      <el-button v-if="job.result?.versionRef" link @click="preview">查看 PDF 第 1 页</el-button>
    </p>
    <img v-if="pageUrl" :src="pageUrl" alt="本次导入教材的 PDF 物理第 1 页" />
    <p v-if="error" role="alert">{{ error }} <el-button v-if="job" link @click="refresh">重试查询</el-button></p>
  </section>
</template>
<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import request from '@/api/request'
import { textbookStageLabel } from '@/modules/textbook-processing'
type Job = { documentId: number; jobRef: string; status: string; stage: string; failureCode?: string; result?: { versionRef?: string; knowledgeBasePublished?: boolean } }
const props = defineProps<{ kbId: number }>()
const emit = defineEmits<{ accepted: [] }>()
const pdf = ref<File>(), toc = ref<File>(), pdfInput = ref<HTMLInputElement>(), tocInput = ref<HTMLInputElement>()
const job = ref<Job>(), busy = ref(false), error = ref('')
const pageUrl = ref('')
const controller = new AbortController()
let timer: ReturnType<typeof setTimeout> | undefined
let epoch = 0
function selectPdf(e: Event) { pdf.value = (e.target as HTMLInputElement).files?.[0] }
function selectToc(e: Event) { toc.value = (e.target as HTMLInputElement).files?.[0] }
function schedule() {
  clearTimeout(timer)
  if (job.value?.status === 'pending' || job.value?.status === 'processing') timer = setTimeout(refresh, 2500)
}
async function refresh() {
  const saved = job.value, current = epoch
  if (!saved || controller.signal.aborted) return
  try {
    const res: any = await request.get('/knowledge-admin/documents/' + saved.documentId + '/processing',
      { params: { jobRef: saved.jobRef }, signal: controller.signal })
    if (controller.signal.aborted || current !== epoch) return
    const result = res?.data ?? res
    if (result?.documentId !== saved.documentId || result?.jobRef !== saved.jobRef) throw Error()
    job.value = result
    error.value = ''
    schedule()
  } catch { if (!controller.signal.aborted && current === epoch) error.value = '无法读取本次上传的处理状态。' }
}
function clearPage() {
  if (pageUrl.value) URL.revokeObjectURL(pageUrl.value)
  pageUrl.value = ''
}
async function preview() {
  const saved = job.value, current = epoch
  if (!saved?.result?.versionRef) return
  try {
    const blob = await request.get('/knowledge-admin/documents/' + saved.documentId + '/pages/1', {
      params: { versionRef: saved.result.versionRef }, responseType: 'blob', signal: controller.signal,
    }) as Blob
    if (controller.signal.aborted || current !== epoch) return
    if (blob.type !== 'image/png') throw Error()
    clearPage()
    pageUrl.value = URL.createObjectURL(blob)
  } catch { if (!controller.signal.aborted && current === epoch) error.value = '无法打开本次导入版本的 PDF 第 1 页。' }
}
async function upload() {
  if (!pdf.value || busy.value) return
  busy.value = true
  error.value = ''
  clearTimeout(timer)
  ++epoch
  clearPage()
  try {
    const form = new FormData()
    form.append('source', pdf.value)
    if (toc.value) {
      if (toc.value.size > 512 * 1024) { error.value = '目录文件超过 512 KB。'; return }
      const raw = await toc.value.text()
      try { if (!Array.isArray(JSON.parse(raw))) throw Error() } catch { error.value = '目录文件需要是 JSON 数组。'; return }
      form.append('toc', raw)
    }
    const res: any = await request.post('/knowledge-admin/' + props.kbId + '/documents/textbook-pdf', form,
      { headers: { 'Content-Type': undefined }, signal: controller.signal })
    if (controller.signal.aborted) return
    const result = res?.data ?? res
    if (!result?.jobRef || !Number.isSafeInteger(result.documentId)) throw Error()
    job.value = result
    pdf.value = undefined
    toc.value = undefined
    if (pdfInput.value) pdfInput.value.value = ''
    if (tocInput.value) tocInput.value.value = ''
    emit('accepted')
  } catch (e: any) { if (!controller.signal.aborted) error.value = e?.response?.data?.message || '教材上传失败。' }
  finally { if (!controller.signal.aborted) { busy.value = false; schedule() } }
}
onBeforeUnmount(() => { controller.abort(); clearTimeout(timer); clearPage() })
</script>
<style scoped>.textbook-pdf-upload { margin-top:1rem } label,details { display:block; margin:0.5rem 0 } h3 { margin-top:0 } img { display:block; max-width:100%; max-height:60vh }</style>
