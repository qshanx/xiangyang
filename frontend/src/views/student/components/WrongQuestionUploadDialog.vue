<template><Teleport to="body"><div v-if="open" class="mask" @keydown="handleKeydown"><section ref="dialog" class="dialog" role="dialog" aria-modal="true" aria-label="上传错题" tabindex="-1" @paste="handlePaste">
<header><div><h2>上传错题</h2></div><button class="close" type="button" aria-label="关闭上传错题" :disabled="loading" @click="closeDialog">×</button></header>
<ol class="steps" aria-label="上传进度"><li :class="{active:!file}">1 上传题图</li><li :class="{active:!!file}">2 核对原图</li><li>3 开始辅导</li></ol><div class="dialog-body">
        <div class="image-picker" :class="{ 'has-file': previewUrl }" @dragover.prevent @drop.prevent="handleDrop">
          <input ref="fileInput" class="file-input" accept="image/jpeg,image/png,image/webp" type="file" aria-label="选择错题图片" :disabled="loading" @change="select" />
          <input ref="cameraInput" class="file-input" accept="image/jpeg,image/png,image/webp" capture="environment" type="file" aria-label="拍摄错题图片" :disabled="loading" @change="select" />
          <img v-if="previewUrl" :src="previewUrl" alt="错题原图，点击放大" role="button" tabindex="0" @click="openImage" @keydown.enter="openImage" @keydown.space.prevent="openImage" />
          <template v-else><span class="pick-symbol" aria-hidden="true">＋</span><strong>添加一张错题图片</strong><span>可选择图片、拖放图片，或直接粘贴截图</span></template>
          <span v-if="previewUrl" class="file-name">{{ file?.name }}</span>
          <div class="picker-actions">
            <button type="button" class="picker-action" :disabled="loading" @click="openFilePicker">选择图片</button>
            <button type="button" class="picker-action" :disabled="loading" @click="openCamera">拍照</button>
            <button v-if="previewUrl" type="button" class="picker-action remove" :disabled="loading" @click="removeSelectedImage">删除图片</button>
          </div>
        </div>
<p class="hint">支持 JPG、PNG、WebP，单张不超过 10 MB。电脑可 Ctrl+V 粘贴截图，手机可直接拍照。</p><p v-if="loading" class="recognizing" role="status">正在保存原题图片，保存后进入学习地图。已等待 {{elapsedSeconds}} 秒。</p><p v-else class="hint">请确认图片清晰完整。原图和学习记录仅自己可见。</p></div>
<footer><p v-if="error" class="error" role="alert">{{error}}</p><div class="footer-actions"><p>原图先保存，进入后自动生成学习地图。</p><button class="primary" type="button" :disabled="!file||loading" @click="upload">{{loading?'正在保存…':error?'重试保存':'保存并开始辅导'}}</button></div></footer>
<dialog ref="imageViewer" class="image-viewer" aria-label="错题原图放大查看" @close="imageExpanded = false" @cancel.prevent="closeImage" @click="closeImageBackdrop">
        <div class="image-viewer-toolbar"><button type="button" @click="imageActualSize = !imageActualSize">{{ imageActualSize ? '适应屏幕' : '查看原始大小' }}</button><button type="button" autofocus @click="closeImage">关闭原图</button></div>
        <div class="image-viewer-body"><img v-if="previewUrl" :src="previewUrl" :class="{ 'actual-size': imageActualSize }" alt="错题原图，可查看公式和标注细节" /></div>
      </dialog>
    </section>
  </div>
  </Teleport></template>
<script setup lang="ts">
import { ref,watch,nextTick,onUnmounted } from 'vue'
import request from '@/api/request'
import { useRequestElapsed } from '@/composables/useRequestElapsed'
const props=defineProps<{open:boolean;initialFile?:File|null;autoStart?:boolean;initialRequestId?:string;notebookId?:string|number|null}>()
const emit=defineEmits<{close:[];confirmed:[value:any]}>()
const file=ref<File|null>(null),previewUrl=ref(''),loading=ref(false),error=ref('')
const {elapsedSeconds}=useRequestElapsed(loading)
const imageViewer=ref<HTMLDialogElement|null>(null),imageExpanded=ref(false),imageActualSize=ref(false)
function openImage() { imageActualSize.value = false; imageExpanded.value = true; imageViewer.value?.showModal() }
function closeImage() { imageViewer.value?.close(); imageExpanded.value = false }
function closeImageBackdrop(event: MouseEvent) { if (event.target === imageViewer.value) closeImage() }

const dialog = ref<HTMLElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const cameraInput = ref<HTMLInputElement | null>(null)
let returnFocus: HTMLElement | null = null
let uploadController: AbortController | null = null
let uploadVersion = 0
let saveRequestId=''
let uploadNotebookId: string | number | null | undefined
function cancelUpload() { uploadVersion++; uploadController?.abort(); uploadController = null; loading.value = false }
function closeDialog() { if (loading.value) return; closeImage(); cancelUpload(); emit('close') }
watch(() => props.open, async open => {
  if (open) { if(props.initialFile && props.initialFile !== file.value) acceptImage(props.initialFile); returnFocus = document.activeElement as HTMLElement | null; await nextTick(); dialog.value?.focus() }
  else { closeImage(); cancelUpload(); returnFocus?.focus() }
}, { immediate: true })
// The mobile capture entry opens first, then receives the native camera result.
watch(() => props.initialFile, selected => { if (props.open && selected && selected !== file.value) acceptImage(selected) })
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
  saveRequestId = selected === props.initialFile ? props.initialRequestId || '' : ''
  uploadNotebookId = props.notebookId
  file.value = selected
  clearPreview()
  previewUrl.value = URL.createObjectURL(selected)
  if (props.autoStart) void upload()
  return true
}
function select(event: Event) {
  const selected = (event.target as HTMLInputElement).files?.[0] || null
  if (!selected) return
  acceptImage(selected)
  ;(event.target as HTMLInputElement).value = ''
}
function handleDrop(event: DragEvent) {
  if (loading.value) return
  const selected = Array.from(event.dataTransfer?.files || []).find(item => item.type.startsWith('image/'))
  if (selected) acceptImage(selected)
  else error.value = '请拖入一张 JPG、PNG 或 WebP 题图。'
}
function handlePaste(event: ClipboardEvent) {
  if (loading.value) return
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
  if(!file.value||loading.value)return
  const current=++uploadVersion,controller=new AbortController();uploadController=controller
  if(!saveRequestId)saveRequestId=crypto.randomUUID()
  loading.value=true;error.value=''
  try{
    const form=new FormData();form.append('file',file.value);form.append('mode','conversation');form.append('requestId',saveRequestId);form.append('userAnswer','')
    if(uploadNotebookId !== undefined && uploadNotebookId !== null)form.append('notebookId',String(uploadNotebookId))
    const response:any=await request.post('/student/wrong-question-uploads',form,{headers:{'Content-Type':'multipart/form-data'},signal:controller.signal,timeout:30000})
    if(current!==uploadVersion)return
    const result=response.data?.data||response.data||response
    if(!Number.isSafeInteger(result.wrongQuestionId))throw new Error('题图尚未保存，请重试')
    file.value=null;clearPreview();saveRequestId='';emit('confirmed',{...result,startCoaching:true})
  }catch(e:any){if(current===uploadVersion)error.value=e?.response?.data?.message||'题图暂未保存，原图已保留，请重试。'}
  finally{if(current===uploadVersion){loading.value=false;uploadController=null}}
}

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
