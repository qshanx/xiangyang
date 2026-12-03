<template>
  <section class="original-image" :class="{ 'practice-preview': photoPracticePreview }" aria-label="错题原图">
    <div v-if="!photoPracticePreview" class="heading"><strong>{{ coachingImageId ? '解题过程图片' : '原题图片' }}</strong><span>仅自己可见</span></div>
    <WrongQuestionGeometryDiagram v-if="diagram" :diagram="diagram" />
    <template v-if="hasImage">
      <p v-if="loading" role="status">正在读取原图…</p>
      <button v-else-if="imageUrl" class="preview" type="button" aria-label="放大查看原图" @click="openViewer"><img :src="imageUrl" alt="上传的错题原图，含题目图形" @error="handlePreviewError" /><span v-if="!photoPracticePreview">点击放大查看</span></button>
      <button v-else type="button" @click="loadImage">重新读取原图</button>
    </template>
    <template v-else>
      <p>这道旧题未保留原图。补传同一道题的图片，不会清空对话和学习进度。</p>
      <label class="file-label">选择原图<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="补传错题原图" :disabled="saving" @change="choose" /></label>
      <div v-if="candidateUrl" class="candidate"><img :src="candidateUrl" alt="待确认的原图" /><p>请核对：是否为当前这道题？</p><button type="button" :disabled="saving" @click="save">{{ saving ? '正在保存…' : '确认补传原图' }}</button><button type="button" :disabled="saving" @click="clearCandidate">取消</button></div>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <slot v-if="photoPracticePreview && !loading && !imageUrl" name="fallback" />
    <dialog ref="viewer" aria-label="查看错题原图" :class="{ 'zoom-viewer': supportsZoom, 'practice-viewer': photoPracticePreview }" @click="closeBackdrop" @keydown.esc="stopViewerKey" @keydown.tab="stopViewerKey" @close="onViewerClose">
      <div class="viewer-toolbar"><strong>{{ coachingImageId ? '解题过程图片' : '原题图片' }}</strong><button type="button" autofocus @click="viewer?.close()">关闭原图</button></div>
      <div v-if="supportsZoom" class="zoom-toolbar" role="group" aria-label="原图缩放">
        <button type="button" :aria-pressed="zoom === null" @click="changeZoom(null)">{{ photoPracticePreview ? '适应窗口' : '适合宽度' }}</button>
        <button type="button" :disabled="!originalWidth" :aria-pressed="zoom === 1" @click="changeZoom(1)">原始尺寸</button>
        <button type="button" aria-label="缩小原图" :disabled="!originalWidth || imageScale <= fitScale" @click="changeZoom(imageScale / 1.25)">−</button>
        <button type="button" aria-label="放大一级" :disabled="!originalWidth || imageScale >= 3" @click="changeZoom(imageScale * 1.25)">＋</button>
        <button v-if="photoPracticePreview" type="button" :disabled="!originalWidth" @click="rotateImage">顺时针旋转 90°</button>
      </div>
      <div v-if="supportsZoom" ref="viewport" class="zoom-viewport" :class="{ panning: !!pan }" tabindex="0" role="region" aria-label="原图浏览区域" @pointerdown="startPan" @pointermove="movePan" @pointerup="endPan" @pointercancel="endPan" @lostpointercapture="endPan">
        <div v-if="imageUrl" class="zoom-frame" :class="{ 'rotation-frame': photoPracticePreview }" :style="frameStyle">
          <img class="zoom-image" :src="imageUrl" :style="imageStyle" alt="错题原图放大显示" draggable="false" @load="readImageSize" />
        </div>
      </div>
      <img v-else-if="imageUrl" :src="imageUrl" alt="错题原图放大显示" />
    </dialog>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
import WrongQuestionGeometryDiagram from './WrongQuestionGeometryDiagram.vue'
const props = defineProps<{ wrongQuestionId?: number; photoSessionId?: string; hasSourceImage?: boolean; coachingImageId?: number; diagram?: GeometryDiagram; wrongBookPreview?: boolean; zoomable?: boolean; photoPracticePreview?: boolean }>()
const emit = defineEmits<{ viewerClosed: [] }>()
const supplemented = ref(false)
const hasImage = computed(() => !!props.photoSessionId || !!props.coachingImageId || props.hasSourceImage || supplemented.value)
const imageUrl = ref(''), candidateUrl = ref(''), error = ref(''), loading = ref(false), saving = ref(false)
const viewer = ref<HTMLDialogElement | null>(null)
const viewport = ref<HTMLElement | null>(null)
const supportsZoom = computed(() => props.zoomable || props.photoPracticePreview)
const originalWidth = ref(0), originalHeight = ref(0)
const availableWidth = ref(0), availableHeight = ref(0), zoom = ref<number | null>(null), rotation = ref(0)
const quarterTurn = computed(() => rotation.value % 180 !== 0)
const frameWidth = computed(() => quarterTurn.value ? originalHeight.value : originalWidth.value)
const frameHeight = computed(() => quarterTurn.value ? originalWidth.value : originalHeight.value)
const fitScale = computed(() => {
  const widthScale = frameWidth.value && availableWidth.value ? availableWidth.value / frameWidth.value : 1
  const heightScale = props.photoPracticePreview && frameHeight.value && availableHeight.value ? availableHeight.value / frameHeight.value : 1
  return Math.min(1, widthScale, heightScale)
})
const imageScale = computed(() => zoom.value ?? fitScale.value)
const frameStyle = computed(() => !props.photoPracticePreview || !originalWidth.value ? undefined : {
  width: `${Math.round(frameWidth.value * imageScale.value)}px`,
  height: `${Math.round(frameHeight.value * imageScale.value)}px`,
})
const imageStyle = computed(() => ({
  width: originalWidth.value ? `${Math.round(originalWidth.value * imageScale.value)}px` : '100%',
  transform: props.photoPracticePreview ? `translate(-50%, -50%) rotate(${rotation.value}deg)` : undefined,
}))
const pan = ref<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
let resizeObserver: ResizeObserver | undefined
watch(viewport, element => {
  resizeObserver?.disconnect()
  if (!element) return
  resizeObserver = new ResizeObserver(() => readViewportSize(element))
  resizeObserver.observe(element)
})

function readViewportSize(element: HTMLElement) {
  availableWidth.value = element.clientWidth
  availableHeight.value = element.clientHeight
}

function openViewer() {
  zoom.value = null
  rotation.value = 0
  viewer.value?.showModal()
  if (viewport.value) {
    readViewportSize(viewport.value)
    viewport.value.scrollTo(0, 0)
  }
}

function readImageSize(event: Event) {
  const image = event.target as HTMLImageElement
  originalWidth.value = image.naturalWidth
  originalHeight.value = image.naturalHeight
}

function rotateImage() {
  rotation.value = (rotation.value + 90) % 360
  if (zoom.value !== null) zoom.value = Math.max(zoom.value, fitScale.value)
  void nextTick(() => viewport.value?.scrollTo(0, 0))
}

function changeZoom(requested: number | null) {
  const element = viewport.value
  if (!element || !originalWidth.value) return
  const previous = imageScale.value
  const centeredInset = (scale: number) => Math.max(0, (element.clientWidth - frameWidth.value * scale) / 2)
  const x = element.scrollLeft + element.clientWidth / 2 - centeredInset(previous)
  const y = element.scrollTop + element.clientHeight / 2
  const next = requested === null ? null : Math.min(3, Math.max(fitScale.value, requested))
  zoom.value = next
  void nextTick(() => {
    if (!viewer.value?.open || zoom.value !== next) return
    const ratio = imageScale.value / previous
    element.scrollTo(x * ratio + centeredInset(imageScale.value) - element.clientWidth / 2,
      y * ratio - element.clientHeight / 2)
  })
}

function startPan(event: PointerEvent) {
  const element = viewport.value
  if (!element || event.pointerType !== 'mouse' || event.button !== 0 ||
    element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight) return
  pan.value = { id: event.pointerId, x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop }
  element.setPointerCapture(event.pointerId)
  event.preventDefault()
}

function movePan(event: PointerEvent) {
  const dragging = pan.value
  if (!dragging || dragging.id !== event.pointerId) return
  viewport.value?.scrollTo(dragging.left + dragging.x - event.clientX, dragging.top + dragging.y - event.clientY)
}

function endPan(event: PointerEvent) {
  if (event.pointerId === pan.value?.id) pan.value = null
}

function stopViewerKey(event: KeyboardEvent) {
  if (supportsZoom.value) event.stopPropagation()
}

function onViewerClose() {
  pan.value = null
  emit('viewerClosed')
}
let candidate: File | null = null, disposed = false, generation = 0
const path = () => props.photoSessionId ? `/student/photo-study/sessions/${props.photoSessionId}/${props.coachingImageId ? `coaching/images/${props.coachingImageId}` : 'source-image'}` : props.coachingImageId ? `/student/wrong-questions/${props.wrongQuestionId}/coaching/images/${props.coachingImageId}` : '/student/wrong-questions/' + props.wrongQuestionId + '/source-image'
function clearCandidate() { if (candidateUrl.value) URL.revokeObjectURL(candidateUrl.value); candidateUrl.value = ''; candidate = null }
function choose(event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0]; input.value = ''
  if (!file) return
  clearCandidate(); error.value = ''
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024 || !file.size) { error.value = '请选择不超过 10 MB 的 JPG、PNG 或 WebP 图片。'; return }
  candidate = file; candidateUrl.value = URL.createObjectURL(file)
}
async function loadImage() {
  const current = ++generation, epoch = captureSessionEpoch()
  loading.value = true; error.value = ''
  try {
    const blob = await request.get(path(), { responseType: 'blob', params: props.wrongBookPreview ? { view: 'preview' } : undefined }) as unknown as Blob
    if (disposed || current !== generation || !isSessionEpochCurrent(epoch)) return
    if (!(blob instanceof Blob) || !['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)) throw new Error('invalid_image')
    if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
    imageUrl.value = URL.createObjectURL(blob)
  } catch { if (!disposed && current === generation && isSessionEpochCurrent(epoch)) error.value = '原图暂时无法读取，请重试。' }
  finally { if (!disposed && current === generation) loading.value = false }
}
function handlePreviewError(event: Event) {
  const image = event.target as HTMLImageElement
  if (!props.photoSessionId || props.coachingImageId || image.getAttribute('src') !== imageUrl.value) return
  URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = ''
  error.value = '原图暂时无法读取，请重试。'
}
async function save() {
  if (!candidate || saving.value) return
  const epoch = captureSessionEpoch(), data = new FormData(); data.append('file', candidate)
  saving.value = true; error.value = ''
  try {
    await request.post(path(), data, { headers: { 'Content-Type': 'multipart/form-data' } })
    if (disposed || !isSessionEpochCurrent(epoch)) return
    clearCandidate(); supplemented.value = true
  } catch (e: any) { if (!disposed && isSessionEpochCurrent(epoch)) error.value = e?.response?.data?.message || '原图未保存，请重试。' }
  finally { if (!disposed) saving.value = false }
}
function closeBackdrop(event: MouseEvent) { if (event.target === viewer.value) viewer.value?.close() }
watch(hasImage, value => { if (value) void loadImage() }, { immediate: true })
onUnmounted(() => { disposed = true; generation++; resizeObserver?.disconnect(); clearCandidate(); if (imageUrl.value) URL.revokeObjectURL(imageUrl.value) })
</script>
<style scoped>
.zoom-viewer[open]{display:grid;grid-template-rows:auto auto minmax(0,1fr);height:min(840px,94dvh);gap:8px;overflow:hidden}
.zoom-viewer .viewer-toolbar{position:static;padding:0}
.zoom-toolbar{display:flex;flex-wrap:wrap;gap:6px}
.zoom-toolbar button{min-height:44px;min-width:44px}
.zoom-toolbar button[aria-pressed="true"]{background:var(--color-secondary-bg);border-color:var(--color-secondary-dark)}
.zoom-viewport{min-width:0;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;cursor:grab}
.zoom-viewport.panning{cursor:grabbing}
.zoom-viewport:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:-3px}
.zoom-viewport .zoom-image{display:block;max-width:none;max-height:none;height:auto;margin-inline:auto;user-select:none}
.zoom-frame{display:contents}
.rotation-frame{position:relative;display:block;margin-inline:auto;overflow:hidden}
.rotation-frame .zoom-image{position:absolute;top:50%;left:50%;margin:0}
.practice-viewer{margin:auto}
.original-image.practice-preview{margin:0;padding:0;border:0}
.practice-preview .preview img{max-height:160px}
@media (max-width:768px){.zoom-viewer .viewer-toolbar button{min-height:44px}}
.original-image { margin:18px 0; padding:12px; border:1px solid #dfe5d8; border-radius:9px; font-size:13px; line-height:1.6; }.heading { display:flex; justify-content:space-between; gap:8px; margin-bottom:10px; }.heading span { color:#738069; font-size:11px; }button { font:inherit; cursor:pointer; padding:7px 10px; border:1px solid #cbd7bf; border-radius:7px; background:white; color:#34432e; }button:disabled { opacity:.6; cursor:default; }button:focus-visible,input:focus-visible { outline:3px solid #548334; outline-offset:3px; }.preview { display:block; width:100%; padding:6px; }.preview img,.candidate img { display:block; max-width:100%; max-height:280px; margin:auto; object-fit:contain; }.preview span { display:block; margin-top:6px; color:#526740; }.file-label { display:grid; gap:8px; }input { max-width:100%; }.candidate { margin-top:12px; }.candidate button + button { margin-left:8px; }.error { color:#b13c2a; }dialog { box-sizing:border-box; width:min(960px,96vw); max-height:94dvh; padding:16px; border:1px solid #dfe5d8; border-radius:12px; color:#34432e; }dialog::backdrop { background:rgb(0 0 0 / .55); }.viewer-toolbar { display:flex; align-items:center; justify-content:space-between; position:sticky; top:-16px; background:white; padding:8px 0; }dialog > img { display:block; width:100%; height:auto; }
</style>
