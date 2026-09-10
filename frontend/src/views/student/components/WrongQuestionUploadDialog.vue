<template>
  <Teleport to="body">
  <div v-if="open" class="mask" @keydown="handleKeydown">
    <section ref="dialog" class="dialog" role="dialog" aria-modal="true" aria-label="上传错题" tabindex="-1" @paste="handlePaste">
      <header><div><h2>上传错题</h2><p>{{ recognized ? '对照原图核对，再存入错题本。' : '拍下不会的题，让 AI 帮你整理和练习。' }}</p><button v-if="recognized && previewUrl" type="button" class="text-button mobile-image" @click="openImage">查看原图</button></div><button class="close" type="button" aria-label="关闭上传错题" :disabled="loading && !!recognized" @click="closeDialog">×</button></header>
      <ol class="steps" aria-label="上传进度"><li :class="{ active: !recognized }">1 上传题图</li><li :class="{ active: recognized }">2 核对识别</li><li>3 开始辅导</li></ol>
      <div class="dialog-body">
      <template v-if="!recognized">
        <section v-if="loading && Object.keys(recognitionPreview).length" class="stream-preview" aria-label="正在生成的识别内容" :aria-busy="loading">
          <h3>正在识别，内容逐步显示</h3>
          <template v-for="field in previewFields" :key="field.key">
            <div v-if="recognitionPreview[field.key]" class="preview-field"><strong>{{ field.label }}</strong><div class="rich-copy" v-html="renderRichMarkdown(recognitionPreview[field.key] || '')" /></div>
          </template>
          <p class="hint">识别完成后可对照原图修改并确认。</p>
        </section>
        <div class="image-picker" :class="{ 'has-file': previewUrl }" @dragover.prevent @drop.prevent="handleDrop">
          <input ref="fileInput" class="file-input" accept="image/jpeg,image/png,image/webp" type="file" aria-label="选择错题图片" :disabled="loading" @change="select" />
          <input ref="cameraInput" class="file-input" accept="image/jpeg,image/png,image/webp" capture="environment" type="file" aria-label="拍摄错题图片" :disabled="loading" @change="select" />
          <img v-if="previewUrl" :src="previewUrl" alt="待识别的错题原图" />
          <template v-else><span class="pick-symbol" aria-hidden="true">＋</span><strong>添加一张错题图片</strong><span>可选择图片、拖放图片，或直接粘贴截图</span></template>
          <span v-if="previewUrl" class="file-name">{{ file?.name }}</span>
          <div class="picker-actions">
            <button type="button" class="picker-action" :disabled="loading" @click="openFilePicker">选择图片</button>
            <button type="button" class="picker-action" :disabled="loading" @click="openCamera">拍照</button>
            <button v-if="previewUrl" type="button" class="picker-action remove" :disabled="loading" @click="removeSelectedImage">删除图片</button>
          </div>
        </div>
        <p class="hint">支持 JPG、PNG、WebP，单张不超过 10 MB。电脑可 Ctrl+V 粘贴截图，手机可直接拍照。</p>
        <p v-if="loading" class="recognizing" role="status">{{ recognitionStage === 'uploading' ? '正在上传题图。' : recognitionStage === 'recognizing' ? '正在整理题目、作答和知识点，生成核对卡。' : '题图已上传，正在识别题目与作答信息。' }} 已等待 {{ elapsedSeconds }} 秒。超时后可保留原图重试。</p>
        <p v-else class="hint">识别后先由你核对。确认前仅自己可见，草稿保留 30 分钟。</p>
      </template>
      <template v-else>
        <div class="recognition-layout"><aside class="original-image"><h3>错题原图</h3><button v-if="previewUrl" type="button" class="image-preview-button" aria-label="放大查看原图" @click="openImage"><img :src="previewUrl" alt="用于核对的错题原图" /><span>点击放大原图</span></button><button type="button" class="text-button" :disabled="loading" @click="upload">{{ loading ? '正在重新识别…' : '重新识别' }}</button></aside><div class="recognition-card">
        <div class="review-heading"><h3>核对题目</h3></div><p class="hint">请核对题干、全部选项和你当时的作答，识别有误可以直接修改。</p>
        <div class="field-heading"><strong>题目</strong><button type="button" class="text-button" :disabled="loading" :aria-expanded="editingTitle" @click="editingTitle = !editingTitle">{{ editingTitle ? '完成修改' : '修改题目' }}</button></div>
        <label v-if="editingTitle">题目内容<textarea v-model="recognized.title" rows="3" :disabled="loading" /></label>
        <div class="title-preview rich-copy" v-html="renderRichMarkdown(recognized.title)" />
        <section v-if="isChoice || recognized.options?.length" class="recognized-options" aria-label="题目选项">
          <div class="field-heading"><strong>选项</strong><button type="button" class="text-button" :disabled="loading || recognized.options.length >= 8" @click="addOption">添加选项</button></div>
          <div v-for="option in recognized.options" :key="option.label" :data-option-label="option.label" class="recognized-option">
            <div class="option-heading"><strong>{{ option.label }}.</strong><div><button type="button" class="text-button" :disabled="loading" :aria-label="`修改选项 ${option.label}`" :aria-expanded="editingOptions.includes(option.label)" @click="toggleOptionEdit(option.label)">{{ editingOptions.includes(option.label) ? '完成修改' : '修改' }}</button><button type="button" class="text-button delete-option" :disabled="loading" :aria-label="`删除选项 ${option.label}`" @click="removeOption(option.label)">删除</button></div></div>
            <label v-if="editingOptions.includes(option.label)">{{ option.label }} 选项内容<textarea v-model="option.content" rows="2" maxlength="20000" :disabled="loading" /></label>
            <div class="rich-copy" v-html="renderRichMarkdown(option.content)" />
          </div>
          <p v-if="recognized.options.length < 2" class="error" role="alert">选项未识别完整，请添加并补齐至少两个选项，也可以重新识别。</p>
        </section>
        <WrongQuestionGeometryDiagram v-if="recognized.diagram" :diagram="recognized.diagram" />
        <p v-if="recognized.diagram" class="hint">示意图只用于核对点线关系；与原图不一致时，请重新识别，以原图和题干为准。</p>
        <section class="original-response" aria-label="我当时的答案">
          <strong>我当时的答案</strong><p class="hint">填写原来的作答，方便分析错因，不是在这里重新答题。</p>
          <div v-if="isChoice" class="original-answer-buttons" role="group" :aria-label="recognized.type === 'multiple_choice' ? '选择当时勾选的所有选项' : '选择当时的选项'">
            <button v-for="option in recognized.options" :key="option.label" type="button" :disabled="loading" :aria-pressed="originalLabels.includes(option.label)" @click="chooseOriginal(option.label)">{{ option.label }}</button>
          </div>
          <label v-else>当时的作答内容<textarea v-model="recognized.userAnswer" rows="2" :disabled="loading || recognized.userAnswer === '未填写'" /></label>
          <button type="button" class="text-button unanswered" :disabled="loading" :aria-pressed="recognized.userAnswer === '未填写'" @click="toggleUnanswered">{{ recognized.userAnswer === '未填写' ? '已选择：当时没作答（点击取消）' : '当时没作答' }}</button>
          <p v-if="isChoice && originalAnswerInvalid" class="error" role="alert">请重新选择当时的答案，或选择“当时没作答”。{{ recognized.userAnswer ? `原识别：${recognized.userAnswer}` : '' }}</p>
        </section>
        <details class="more-information"><summary>更多题目信息</summary>
        <label>图形说明（无图可留空）<textarea v-model="recognized.diagramDescription" rows="2" maxlength="2000" placeholder="对照原图核对点、线和标注关系" :disabled="loading" /></label>
        <dl><div><dt>题型</dt><dd>{{ wrongQuestionTypeLabel(recognized.type) }}</dd></div><div><dt>学科</dt><dd>{{ recognized.subject || '待确认' }}</dd></div><div><dt>知识点</dt><dd>{{ recognized.knowledgePoints?.join('、') || '待确认' }}</dd></div><div><dt>难度</dt><dd>{{ ['基础', '中档', '拔高'][recognized.difficulty - 1] || '待确认' }}</dd></div></dl>
        <p v-if="elapsedSeconds !== null" class="hint">识别耗时 {{ elapsedSeconds }} 秒</p>
        </details>
        <p class="hint">核对好后，先查看完整学习地图；哪里不懂再追问，也可以直接做一道变式检验。</p>
        </div></div>
      </template>
      </div>
      <footer><p v-if="validationError && recognized" class="error" role="status">{{ validationError }}</p><p v-if="loading && recognized" class="hint" role="status">{{ uploadController ? '正在重新识别，原来的修改会保留到识别成功。' : '正在核对改动并保存，请稍候。' }}</p><p v-if="error" class="error" role="alert">{{ error }}</p><div class="footer-actions"><p>{{ recognized ? '题干和选项会进入公共题库；你当时的答案、原图和辅导记录仅自己可见。' : '确认入库前，你都可以核对识别结果。' }}</p><button v-if="!recognized" type="button" class="primary" :disabled="!file || loading" @click="upload">{{ loading ? '正在识别…' : error ? '重试识别' : '开始识别' }}</button><template v-else><button type="button" class="text-button save-later" :disabled="loading || !!validationError" @click="confirm(false)">先保存，稍后学</button><button type="button" class="primary" :disabled="loading || !!validationError" @click="confirm(true)">{{ loading ? '正在保存…' : '确认并开始辅导' }}</button></template></div></footer>
      <dialog ref="imageViewer" class="image-viewer" aria-label="错题原图放大查看" @close="imageExpanded = false" @cancel.prevent="closeImage" @click="closeImageBackdrop">
        <div class="image-viewer-toolbar"><button type="button" @click="imageActualSize = !imageActualSize">{{ imageActualSize ? '适应屏幕' : '查看原始大小' }}</button><button type="button" autofocus @click="closeImage">关闭原图</button></div>
        <div class="image-viewer-body"><img v-if="previewUrl" :src="previewUrl" :class="{ 'actual-size': imageActualSize }" alt="错题原图，可查看公式和标注细节" /></div>
      </dialog>
    </section>
  </div>
  </Teleport>
</template>
<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'
import { useRequestElapsed } from '@/composables/useRequestElapsed'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { wrongQuestionTypeLabel } from '@/modules/wrong-question-correction'
import WrongQuestionGeometryDiagram from './WrongQuestionGeometryDiagram.vue'
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; confirmed: [value: any] }>()
const file = ref<File | null>(null); const loading = ref(false); const error = ref(''); const recognized = ref<any>(null); const draftId = ref('')
const { elapsedSeconds } = useRequestElapsed(loading)
const previewUrl = ref('')
const editingTitle = ref(false)
const editingOptions = ref<string[]>([])
const imageViewer = ref<HTMLDialogElement | null>(null), imageExpanded = ref(false), imageActualSize = ref(false)
const isChoice = computed(() => ['choice', 'single_choice', 'multiple_choice'].includes(recognized.value?.type))
const originalLabels = computed<string[]>(() => String(recognized.value?.userAnswer || '').toUpperCase().split(/[,，、\s]+/).filter(Boolean))
const originalAnswerInvalid = computed(() => recognized.value?.userAnswer !== '未填写' && (!originalLabels.value.length || (recognized.value?.type !== 'multiple_choice' && originalLabels.value.length !== 1) || originalLabels.value.some(label => !recognized.value?.options?.some((option: any) => option.label === label))))
const validationError = computed(() => {
  const card = recognized.value
  if (!card) return ''
  if (!card.title?.trim()) return '请填写题目。'
  if (isChoice.value && card.options.length < 2) return '请补齐至少两个选项后保存。'
  if (card.options.some((option: any) => !option.content?.trim())) return '请补全每个选项的内容。'
  if (new Set(card.options.map((option: any) => option.label)).size !== card.options.length) return '选项标签不能重复。'
  if ((isChoice.value && originalAnswerInvalid.value) || !String(card.userAnswer || '').trim()) return '请确认我当时的答案，或选择当时没作答。'
  return ''
})
function toggleOptionEdit(label: string) { editingOptions.value = editingOptions.value.includes(label) ? editingOptions.value.filter(item => item !== label) : [...editingOptions.value, label] }
async function addOption() {
  const label = [...'ABCDEFGH'].find(label => !recognized.value.options.some((option: any) => option.label === label))
  if (!label) return
  recognized.value.options.push({ label, content: '' }); recognized.value.options.sort((a: any, b: any) => a.label.localeCompare(b.label)); editingOptions.value.push(label)
  await nextTick(); dialog.value?.querySelector<HTMLTextAreaElement>(`[data-option-label="${label}"] textarea`)?.focus()
}
function removeOption(label: string) {
  recognized.value.options = recognized.value.options.filter((option: any) => option.label !== label)
  editingOptions.value = editingOptions.value.filter(item => item !== label)
  if (originalLabels.value.includes(label)) recognized.value.userAnswer = ''
}
function chooseOriginal(label: string) {
  if (recognized.value.type !== 'multiple_choice') recognized.value.userAnswer = label
  else {
    const selected = originalLabels.value.filter(value => recognized.value.options.some((option: any) => option.label === value))
    recognized.value.userAnswer = (selected.includes(label) ? selected.filter(value => value !== label) : [...selected, label]).join(',')
  }
}
function toggleUnanswered() { recognized.value.userAnswer = recognized.value.userAnswer === '未填写' ? '' : '未填写' }
function openImage() { imageActualSize.value = false; imageExpanded.value = true; imageViewer.value?.showModal() }
function closeImage() { imageViewer.value?.close(); imageExpanded.value = false }
function closeImageBackdrop(event: MouseEvent) { if (event.target === imageViewer.value) closeImage() }

const recognitionStage = ref<'uploading' | 'connecting' | 'recognizing'>('uploading')
const recognitionPreview = ref<Record<string, string>>({})
const previewFields = [{ key: 'title', label: '题目' }, { key: 'userAnswer', label: '我的作答' }, { key: 'subject', label: '学科' }, { key: 'diagramDescription', label: '图形说明' }]
const dialog = ref<HTMLElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const cameraInput = ref<HTMLInputElement | null>(null)
let returnFocus: HTMLElement | null = null
let uploadController: AbortController | null = null
let uploadVersion = 0
function cancelUpload() { uploadVersion++; uploadController?.abort(); uploadController = null; if (!recognized.value) loading.value = false }
function closeDialog() { if (loading.value && recognized.value) return; closeImage(); cancelUpload(); emit('close') }
watch(() => props.open, async open => {
  if (open) { returnFocus = document.activeElement as HTMLElement | null; await nextTick(); dialog.value?.focus() }
  else { closeImage(); cancelUpload(); returnFocus?.focus() }
})
function handleKeydown(event: KeyboardEvent) {
  if (imageExpanded.value) { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeImage() }; return }
  if (event.key === 'Escape') { event.preventDefault(); closeDialog(); return }
  if (event.key !== 'Tab') return
  const items = [...(dialog.value?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), summary') || [])].filter(item => item.getClientRects().length)
  const first = items[0], last = items.at(-1)
  if (!first || !last) { event.preventDefault(); return }
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.value)) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}
function clearPreview() { if (previewUrl.value) URL.revokeObjectURL(previewUrl.value); previewUrl.value = '' }
onUnmounted(() => { cancelUpload(); clearPreview() })
function resetFileInputs() { if (fileInput.value) fileInput.value.value = ''; if (cameraInput.value) cameraInput.value.value = '' }
function openFilePicker() { if (!loading.value) fileInput.value?.click() }
function openCamera() { if (!loading.value) cameraInput.value?.click() }
function acceptImage(selected: File) {
  error.value = ''
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) || selected.size > 10 * 1024 * 1024) {
    error.value = '请上传不超过 10MB 的 JPEG、PNG 或 WebP 题图。'
    return false
  }
  file.value = selected
  clearPreview()
  previewUrl.value = URL.createObjectURL(selected)
  return true
}
function select(event: Event) {
  const selected = (event.target as HTMLInputElement).files?.[0] || null
  if (!selected) return
  acceptImage(selected)
  ;(event.target as HTMLInputElement).value = ''
}
function handleDrop(event: DragEvent) {
  if (loading.value || recognized.value) return
  const selected = Array.from(event.dataTransfer?.files || []).find(item => item.type.startsWith('image/'))
  if (selected) acceptImage(selected)
  else error.value = '请拖入一张 JPG、PNG 或 WebP 题图。'
}
function handlePaste(event: ClipboardEvent) {
  if (loading.value || recognized.value) return
  const item = Array.from(event.clipboardData?.items || []).find(entry => entry.type.startsWith('image/'))
  const selected = item?.getAsFile()
  if (!selected) return
  event.preventDefault()
  acceptImage(selected)
}
function removeSelectedImage() {
  if (loading.value) return
  file.value = null
  clearPreview()
  resetFileInputs()
  error.value = ''
}
async function upload() {
  if (!file.value || loading.value) return
  const current = ++uploadVersion
  const controller = new AbortController(); uploadController = controller
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, 50_000)
  loading.value = true; error.value = ''; recognitionStage.value = 'uploading'; recognitionPreview.value = {}
  try {
    const form = new FormData(); form.append('file', file.value)
    const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
    const token = localStorage.getItem('xy-token') || localStorage.getItem('token') || sessionStorage.getItem('xy-token') || ''
    const response = await fetch(`${baseUrl}/student/wrong-question-uploads/stream`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form, signal: controller.signal })
    if (!response.ok) throw new Error(await recognitionError(response))
    const payload = await readRecognitionStream(response, () => { if (current === uploadVersion) recognitionStage.value = 'recognizing' }, preview => { if (current === uploadVersion) recognitionPreview.value = preview }, () => { if (current === uploadVersion) recognitionStage.value = 'connecting' })
    if (current !== uploadVersion) return
    if (!payload?.draftId || !payload?.recognized) throw new Error('识别结果不完整，请重新上传。')
    draftId.value = payload.draftId; recognized.value = { ...payload.recognized, options: payload.recognized.options || [] }; editingTitle.value = false; editingOptions.value = []
  } catch (e: any) {
    if (current !== uploadVersion) return
    error.value = timedOut ? '识别等待较久，已停止本次请求。原图已保留，请重试。' : e instanceof Error && e.message ? e.message + ' 原图已保留，可重试。' : '识别失败，原图已保留，请重试。'
  } finally { clearTimeout(timer); if (current === uploadVersion) { loading.value = false; uploadController = null } }
}

async function recognitionError(response: Response) {
  try {
    const body = await response.json()
    return typeof body?.message === 'string' ? body.message : typeof body?.data?.message === 'string' ? body.data.message : '识别失败，请换一张更清晰的题图。'
  } catch { return '识别失败，请换一张更清晰的题图。' }
}

async function readRecognitionStream(response: Response, onFirstContent: () => void, onPreview: (preview: Record<string, string>) => void, onUploaded: () => void) {
  if (!response.body) throw new Error('识别连接未建立，请重试。')
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffered = ''; let result: any = null
  const consume = (frame: string) => {
    const lines = frame.split('\n'); const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim() || 'message'
    const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n')
    if (!data) return
    const payload = JSON.parse(data)
    if (event === 'start') { onUploaded(); return }
    if (event === 'first_content') { onFirstContent(); return }
    if (event === 'preview') {
      onPreview(Object.fromEntries(previewFields.filter(field => typeof payload?.[field.key] === 'string').map(field => [field.key, payload[field.key]])))
      return
    }
    if (event === 'done') { result = payload; return }
    if (event === 'error') throw new Error(typeof payload?.message === 'string' ? payload.message : '识别失败，请重新上传。')
  }
  try {
  while (true) {
    const next = await reader.read()
    buffered += decoder.decode(next.value || new Uint8Array(), { stream: !next.done }).replace(/\r\n/g, '\n')
    const frames = buffered.split('\n\n'); buffered = frames.pop() || ''
    for (const frame of frames) consume(frame)
    if (result || next.done) break
  }
  if (buffered) consume(buffered)
  if (!result) throw new Error('AI 识别未正常完成，请重新上传。')
  return result
  } finally { await reader.cancel().catch(() => {}) }
}
async function confirm(startCoaching: boolean) { if (!draftId.value || validationError.value || loading.value) return; loading.value = true; error.value = ''; try { const response: any = await request.post('/student/wrong-question-uploads/confirm', { draftId: draftId.value, title: recognized.value.title, options: recognized.value.options, userAnswer: recognized.value.userAnswer, diagramDescription: recognized.value.diagramDescription }); recognized.value = null; draftId.value = ''; file.value = null; clearPreview(); emit('confirmed', { ...(response.data?.data || response.data || response), startCoaching }) } catch (e: any) { error.value = e?.response?.data?.message || '入库失败，请稍后重试。' } finally { loading.value = false } }
</script>
<style scoped>
.stream-preview { margin-top:16px; padding:16px; border:1px solid #dbeafe; border-radius:12px; background:#f8fbff; }
.stream-preview h3 { margin:0 0 12px; font-size:15px; }
.preview-field { margin:12px 0; font-size:14px; }
.preview-field .rich-copy { margin:6px 0; overflow-wrap:anywhere; line-height:1.7; }
.mask { position:fixed; inset:0; z-index:2000; display:grid; place-items:center; padding:20px; background:#18231888; }
.dialog { width:min(880px,100%); max-height:calc(100dvh - 40px); display:flex; flex-direction:column; min-height:0; overflow:hidden; border-radius:16px; background:#fff; color:#34432e; box-shadow:0 20px 80px #14201033; outline:none; }
button,input,textarea { font:inherit; } button { cursor:pointer; } button:disabled { opacity:.55; cursor:default; } button:focus-visible,input:focus-visible,textarea:focus-visible,summary:focus-visible,summary:focus-visible { outline:3px solid #548334; outline-offset:3px; }
.dialog header { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; padding:22px 26px 16px; }.dialog h2 { margin:0; font-size:21px; color:#36581f; }.dialog header p { margin:6px 0 0; font-size:13px; color:#63715b; }.close { border:0; background:#f3f5ef; border-radius:8px; width:36px; height:36px; font-size:25px; color:#5f6f52; flex-shrink:0; }
.steps { display:flex; gap:24px; padding:0 26px 16px; margin:0; list-style:none; border-bottom:1px solid #e6eadf; font-size:12px; color:#68755f; }.steps .active { font-weight:600; color:#945000; }
.dialog-body { overflow:auto; overscroll-behavior:contain; min-height:0; padding:24px 26px; }.dialog-body h3 { font-size:14px; margin:14px 0 8px; }.dialog-body h3:first-child { margin-top:0; }.dialog-body p,.dialog-body li { font-size:13px; line-height:1.8; }.dialog-body li { margin-bottom:10px; }
.dialog .image-picker { position:relative; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; min-height:230px; margin:0; padding:20px; border:1px dashed #a8ba96; border-radius:12px; background:#f8faf5; text-align:center; }.image-picker:focus-within { outline:3px solid #548334; outline-offset:3px; }.file-input { display:none; }.image-picker span { font-size:13px; color:#63715b; overflow-wrap:anywhere; }.image-picker .pick-symbol { font-size:36px; color:#698a4e; }.image-picker img { max-width:100%; max-height:280px; object-fit:contain; }.file-name { max-width:100%; }.picker-actions { display:flex; flex-wrap:wrap; justify-content:center; gap:8px; }.picker-action { border:1px solid #9ab280; border-radius:8px; padding:8px 12px; background:#fff; color:#405d2c; font-size:13px; font-weight:600; }.picker-action:hover:not(:disabled) { background:#edf4e4; }.picker-action.remove { border-color:#d9aaa1; color:#9b4539; }.picker-action.remove:hover:not(:disabled) { background:#fff1ef; }.hint { color:#63715b; font-size:12px; }.image-picker + .hint { text-align:center; }.recognizing { padding:14px; background:#f1f6e9; border-radius:8px; }
.recognition-layout { display:grid; grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr); gap:26px; }.original-image { position:sticky; top:0; align-self:start; }.original-image img { width:100%; max-height:350px; object-fit:contain; border:1px solid #e2e8d9; border-radius:8px; }.text-button { border:0; background:transparent; color:#607c44; font-size:13px; padding:10px 0; }.recognition-card { min-width:0; }
.field-heading { display:flex; align-items:center; justify-content:space-between; font-size:13px; }.title-preview { padding:12px; margin-bottom:14px; background:#f8faf5; border:1px solid #e2e8d9; border-radius:8px; font-size:15px; line-height:1.8; }
.save-later { white-space:nowrap; flex-shrink:0; }
.dialog label { display:grid; gap:7px; margin:14px 0; font-size:13px; font-weight:600; }.dialog textarea,.dialog input:not([type=file]) { box-sizing:border-box; width:100%; padding:10px 12px; border:1px solid #cad5bf; border-radius:8px; color:#34432e; background:#fff; line-height:1.6; font-size:14px; font-weight:400; }.dialog textarea { resize:vertical; }.recognized-options { display:grid; gap:10px; margin:16px 0; font-size:14px; }.recognized-option { display:grid; gap:8px; padding:10px 12px; border:1px solid #e0e6d8; border-radius:8px; background:#f7f9f3; }.recognized-option > strong { flex:none; }.recognized-option .rich-copy { min-width:0; overflow-wrap:anywhere; }
.dialog dl { display:grid; grid-template-columns:1fr 1fr; gap:12px; padding:14px; border-radius:8px; background:#f6f8f1; }.dialog dt { font-size:11px; color:#66755d; }.dialog dd { margin:4px 0 0; font-size:13px; }.dialog details { border-top:1px solid #e6eadf; margin-top:12px; }.dialog summary { cursor:pointer; padding:14px 0; font-size:13px; font-weight:600; }.dialog summary span { margin-left:8px; color:#65755c; font-size:11px; font-weight:400; }
.rich-copy { overflow-wrap:anywhere; min-width:0; }.rich-copy :deep(p) { margin:0 0 6px; }.rich-copy :deep(img) { max-width:100%; }.rich-copy :deep(.katex-display),.rich-copy :deep(pre) { overflow-x:auto; max-width:100%; }
.dialog footer { padding:16px 26px; border-top:1px solid #e6eadf; background:#fff; }.footer-actions { display:flex; align-items:center; justify-content:space-between; gap:16px; }.footer-actions p { margin:0; max-width:420px; font-size:12px; color:#63715b; line-height:1.6; }.primary { flex-shrink:0; border:0; padding:11px 18px; border-radius:8px; background:#bf6000; color:#fff; font-size:14px; font-weight:600; }.primary:hover:not(:disabled) { background:#a64f00; }.error { color:#b13c2a; font-size:13px; margin:0 0 12px; }
@media (max-width:640px) { .mask { padding:10px; }.dialog { max-height:calc(100dvh - 20px); }.dialog header { padding:18px 16px 14px; }.dialog header p { line-height:1.6; }.steps { padding:0 16px 14px; gap:16px; }.dialog-body { padding:18px 16px; }.recognition-layout { display:block; }.original-image { position:static; margin-bottom:18px; }.original-image img { max-height:170px; }.dialog footer { padding:12px 16px; }.footer-actions { flex-direction:column; align-items:stretch; gap:10px; }.footer-actions p { font-size:11px; }.primary { width:100%; }.dialog .image-picker { min-height:200px; padding:14px; }.picker-actions { width:100%; }.picker-action { flex:1 1 92px; } }
.option-heading,.review-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; }.option-heading .text-button { min-height:44px; padding:8px; }.delete-option { color:#9b4539; }.original-response { margin:20px 0; font-size:14px; }.original-answer-buttons { display:flex; flex-wrap:wrap; gap:10px; }.original-answer-buttons button { min-width:44px; min-height:44px; border:1px solid #78925f; border-radius:8px; background:#fff; color:#34432e; }.original-answer-buttons button[aria-pressed=true],.unanswered[aria-pressed=true] { background:#e5eed9; color:#284615; font-weight:700; }.unanswered { min-height:44px; }.image-preview-button { width:100%; border:0; background:none; padding:0; color:#496331; font-size:12px; }.image-preview-button span { display:block; padding:8px; }.mobile-image { display:none; }.image-viewer { padding:0; width:calc(100vw - 32px); max-width:1100px; max-height:90dvh; border:0; border-radius:12px; background:white; }.image-viewer::backdrop { background:#17220ddd; }.image-viewer-toolbar { display:flex; justify-content:space-between; gap:12px; padding:12px; }.image-viewer-toolbar button { min-height:44px; padding:8px 12px; border:1px solid #9ab280; border-radius:8px; background:#f7f9f3; color:#34432e; }.image-viewer-body { overflow:auto; max-height:calc(90dvh - 80px); text-align:center; }.image-viewer-body img { max-width:100%; max-height:calc(90dvh - 90px); object-fit:contain; }.image-viewer-body img.actual-size { max-width:none; max-height:none; }.text-button { color:#496331; }.picker-action:first-child { background:#e9f0dc; }
@media (max-width:640px) { .original-image { display:none; }.mobile-image { display:block; min-height:44px; }.review-heading { background:#fff; }.review-heading h3 { margin:0; }.image-viewer { width:calc(100vw - 16px); } }
</style>
