<template>
  <aside ref="pane" class="pdf-reader" aria-label="PDF 阅读区" :style="{ '--pdf-width': width + '%' }">
    <header>
      <div class="contents" @focusout="leaveContents" @keydown.esc.prevent="closeContents">
        <button type="button" ref="contentsTrigger" aria-controls="pdf-contents" :aria-expanded="contentsOpen" @click="toggleContents"><Menu />目录</button>
        <nav v-if="contentsOpen" id="pdf-contents" @mousedown.prevent aria-label="PDF 目录">
          <strong>目录</strong>
          <p v-if="outlineLoading" role="status">正在查找章节…</p>
          <p v-else-if="!headings.length" role="status">{{ outlineError || '暂未识别到章节，可输入页码或按页浏览。' }}</p>
          <button v-for="item in headings" :key="item.page + '-' + item.title" type="button" :aria-current="page === item.page ? 'page' : undefined"
            @click="go(item.page); closeContents()"><span>{{ item.title }}</span><small>第 {{ item.page }} 页</small></button>
        </nav>
      </div>
      <strong v-if="files.length === 1" :title="file.fileName">{{ file.fileName }}</strong>
      <select v-else v-model="index" aria-label="选择 PDF">
        <option v-for="(item, i) of files" :key="item.url" :value="i">{{ item.fileName }}</option>
      </select>
      <button type="button" title="在新窗口打开完整 PDF" aria-label="在新窗口打开完整 PDF" @click="openOriginal"><TopRight /></button>
      <button type="button" title="收起原页，保留引用" aria-label="收起原页" @click="emit('close')"><Close /></button>
    </header>
    <div class="page-controls">
      <button type="button" aria-label="上一页" :disabled="page <= 1" @click="go(page - 1)"><ArrowLeft /></button>
      <label>第 <input v-model="pageDraft" type="number" min="1" :max="pages" :disabled="!pages" aria-label="PDF 页码"
        @focus="selectPage" @click="selectPage" @keydown.enter.prevent="jump" @change="jump" /> / {{ pages || '…' }} 页</label>
      <button type="button" aria-label="下一页" :disabled="page >= pages" @click="go(page + 1)"><ArrowRight /></button>
      <div class="spacer"></div>
      <button type="button" aria-label="缩小原页" :disabled="zoom <= 75" @click="zoom -= 25"><Minus /></button>
      <button type="button" aria-label="适合页宽" @click="zoom = 100">{{ zoom }}%</button>
      <button type="button" aria-label="放大原页" :disabled="zoom >= 225" @click="zoom += 25"><Plus /></button>
    </div>
    <div ref="viewport" class="pdf-viewport" @scroll.passive="rememberScroll">
      <div v-if="error" class="reader-notice" role="alert">{{ error }} <el-button @click="load">重新加载</el-button></div>
      <p v-else-if="!ready" class="reader-notice" role="status">正在打开第 {{ page }} 页…</p>
      <div v-if="image && !error" ref="paper" class="pdf-paper" :style="{ width: zoom + '%' }" :class="{ ready, selecting }"
        @pointerdown="start" @pointermove="move" @pointerup="finish" @pointercancel="cancel" @lostpointercapture="cancel">
        <img :key="image" :src="image" :alt="file.fileName + ' 第 ' + page + ' 页'" draggable="false" @load="settle" @error="settle" />
        <div v-if="box" class="pdf-selection" :style="selectionStyle"></div>
        <div v-if="box && actions" class="pdf-bubble" :style="bubbleStyle" @pointerdown.stop>
          <button type="button" @click="actions = false; emit('explain')">讲讲这里</button>
          <button type="button" @click="actions = false; emit('hint')">给个提示</button>
          <button type="button" @click="actions = false; emit('focus')">自己问</button>
        </div>
      </div>
    </div>
    <footer>
      <p>{{ selecting ? '拖动鼠标框选文字、公式或图题，松开后提问。' : box ? '已选中第 ' + page + ' 页的一部分。再拖一下可以重选。' : '直接拖动框选内容，或选择提问范围。' }}</p>
      <div class="pdf-actions">
        <button type="button" :aria-pressed="whole" :disabled="!ready" @click="choose(true)">问整份 PDF</button>
        <button type="button" :aria-pressed="!whole && !box" :disabled="!ready" @click="choose(false)">问这一页</button>
        <button type="button" :aria-pressed="selecting || Boolean(box)" :disabled="!ready" @click="toggleSelection">
          {{ box ? '清除选区' : selecting ? '取消框选' : '框选提问' }}
        </button>
      </div>
    </footer>
    <div class="pdf-divider" tabindex="0" role="separator" aria-label="调整阅读区宽度" aria-orientation="vertical"
      :aria-valuenow="Math.round(width)" aria-valuemin="30" aria-valuemax="70"
      @pointerdown="beginResize" @pointermove="resize" @pointerup="resizing = false"
      @pointercancel="resizing = false" @lostpointercapture="resizing = false"
      @keydown.left.prevent="setWidth(width - 3)" @keydown.right.prevent="setWidth(width + 3)"
      @dblclick="setWidth(46)"></div>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight, Menu, Close, Minus, Plus, TopRight } from '@element-plus/icons-vue'
import type { Attachment } from '@/types'
import { pdfLocation, readPdfImage, readPdfOutline, type PdfHeading, type ReadingPosition } from '../coach-pdf'

const props = defineProps<{ files: Attachment[]; active: Attachment; position: ReadingPosition; visible: boolean }>()
const emit = defineEmits<{ close: []; focus: []; explain: []; hint: []; resize: []; original: [Attachment]; scope: [Attachment, ReadingPosition] }>()
const index = ref(Math.max(0, props.files.findIndex(item => pdfLocation(item)?.base === pdfLocation(props.active)?.base)))
const pane = ref<HTMLElement>()
const width = ref(props.position.width ?? 46), resizing = ref(false)
const actions = ref(false), selecting = ref(false)
function setWidth(value: number) {
  width.value = Math.min(70, Math.max(30, value))
  emit('resize')
}
function beginResize(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return
  e.preventDefault()
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  resizing.value = true
}
function resize(e: PointerEvent) {
  const bounds = pane.value?.parentElement?.getBoundingClientRect()
  if (resizing.value && bounds?.width) setWidth(100 * (e.clientX - bounds.left) / bounds.width)
}
const file = computed(() => props.files[index.value])
const location = computed(() => pdfLocation(file.value)!)
const page = ref(1), pages = ref(0), zoom = ref(100)
// Keep partially typed page numbers intact while chat tokens and scan progress update.
const pageDraft = ref<number | string>(1)
watch(page, number => { pageDraft.value = number }, { flush: 'sync' })
const viewport = ref<HTMLElement>(), paper = ref<HTMLElement>()
const contentsTrigger = ref<HTMLButtonElement>()
const contentsOpen = ref(false), outlineLoading = ref(false), outlineError = ref('')
const headings = ref<PdfHeading[]>([])
let outlineRequest: AbortController | undefined
function closeContents() {
  contentsOpen.value = false
  contentsTrigger.value?.focus()
}
function leaveContents(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) contentsOpen.value = false
}
async function toggleContents() {
  contentsOpen.value = !contentsOpen.value
  if (!contentsOpen.value || headings.value.length || outlineLoading.value) return
  outlineLoading.value = true
  outlineError.value = ''
  const { signal } = outlineRequest = new AbortController()
  try {
    const result = await readPdfOutline(location.value.base, signal)
    if (!signal.aborted) headings.value = result
  } catch {
    if (!signal.aborted) outlineError.value = '暂时无法读取目录。可用页码跳转，或稍后重试。'
  } finally { if (!signal.aborted) outlineLoading.value = false }
}
const ready = ref(false), error = ref(''), image = ref('')
const whole = ref(false), box = ref<number[]>()
const selectionStyle = computed(() => {
  if (!box.value) return {}
  const [l, t, r, b] = box.value
  return { left: l / 100 + '%', top: t / 100 + '%', width: (r - l) / 100 + '%', height: (b - t) / 100 + '%' }
})
const bubbleStyle = computed(() => box.value && ({
  left: 'clamp(0px, ' + box.value[0] / 100 + '%, calc(100% - 244px))',
  ...(box.value[3] > 8800 || (paper.value && viewport.value && box.value[3] / 10000 * paper.value.clientHeight + 52 > viewport.value.scrollTop + viewport.value.clientHeight && box.value[1] / 10000 * paper.value.clientHeight > viewport.value.scrollTop + 52) ? { bottom: (10000 - box.value[1]) / 100 + '%' } : { top: box.value[3] / 100 + '%' }),
}))
let controller: AbortController | undefined
let drag: { id: number; x: number; y: number; previous?: number[] } | undefined

let scrollTop = props.position.top, scrollLeft = props.position.left
let pendingFrame = 0
function rememberScroll() {
  if (!props.visible || !ready.value || !viewport.value?.clientHeight) return
  scrollTop = viewport.value.scrollTop
  scrollLeft = viewport.value.scrollLeft
  if (!pendingFrame) pendingFrame = requestAnimationFrame(() => { pendingFrame = 0; publish() })
}
function openOriginal() {
  emit('original', { ...file.value, url: location.value.base + '#page=' + page.value })
}
function publish() {
  if (drag) return
  const fragment = whole.value ? '' : '#page=' + page.value + (box.value ? '&box=' + box.value.join(',') : '')
  emit('scope', { ...file.value, url: location.value.base + fragment }, { page: page.value, zoom: zoom.value, top: scrollTop, left: scrollLeft, width: width.value })
}
function reset() {
  controller?.abort()
  if (image.value) URL.revokeObjectURL(image.value)
  drag = undefined
  actions.value = selecting.value = false
  image.value = ''
  ready.value = false
}
async function load() {
  reset()
  publish()
  error.value = ''
  const { signal } = controller = new AbortController()
  try {
    const base = location.value.base
    const { blob, pages: total } = await readPdfImage(base, page.value, signal, pages.value)
    if (signal.aborted) return
    pages.value = total
    image.value = URL.createObjectURL(blob)
  } catch (e: any) {
    if (!signal.aborted) error.value = e.response?.data?.message || '原页暂时打不开，请重试或重新选择 PDF。'
  }
}
watch(file, (_, previous) => {
  const start = previous ? location.value : pdfLocation(props.active)!
  outlineRequest?.abort()
  contentsOpen.value = outlineLoading.value = false
  headings.value = []
  pages.value = 0
  page.value = previous ? start.page : props.position.page
  box.value = start.box
  whole.value = start.whole
  zoom.value = previous ? 100 : props.position.zoom
  if (previous) scrollTop = scrollLeft = 0
  void load()
}, { immediate: true, flush: 'sync' })
watch(() => props.active.url, () => {
  if (pdfLocation(props.active)?.whole) {
    box.value = undefined
    actions.value = selecting.value = false
    whole.value = true
  }
})
watch([zoom, width], async () => {
  // Keep the same part of the paper in view as the image scales.
  const oldWidth = paper.value?.clientWidth
  const top = scrollTop, left = scrollLeft
  await nextTick()
  if (oldWidth && props.visible && paper.value?.clientWidth && ready.value) {
    const scale = paper.value.clientWidth / oldWidth
    scrollTop = top * scale
    scrollLeft = left * scale
    viewport.value?.scrollTo(scrollLeft, scrollTop)
  }
  publish()
})
watch(() => props.visible, visible => {
  if (visible) void nextTick(restorePosition)
  else { contentsOpen.value = actions.value = false; cancel() }
})
function restorePosition() {
  if (!props.visible || !viewport.value || !ready.value) return
  viewport.value.scrollTo(scrollLeft, scrollTop)
}
onUnmounted(() => { outlineRequest?.abort(); cancelAnimationFrame(pendingFrame); reset() })
function settle(event: Event) {
  const img = event.target as HTMLImageElement
  if (image.value !== img.src) return
  if (event.type === 'error' || !img.naturalWidth) { error.value = '原页显示失败。'; return }
  ready.value = true
  if (box.value && !scrollTop && paper.value && (paper.value.clientHeight * box.value[1] / 10000 > (viewport.value?.clientHeight || 0))) {
    scrollTop = Math.max(0, paper.value.clientHeight * box.value[1] / 10000 - 60)
  }
  void nextTick(restorePosition)
  publish()
}
function go(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > pages.value || n === page.value) return
  page.value = n
  scrollTop = scrollLeft = 0
  whole.value = true
  box.value = undefined
  void load()
}
function selectPage(event: Event) {
  const input = event.target as HTMLInputElement
  input.select()
}
function jump(event: Event) {
  go((event.target as HTMLInputElement).valueAsNumber)
  pageDraft.value = page.value
}
function toggleSelection() {
  if (box.value) return choose(false)
  selecting.value = !selecting.value
}
function choose(all: boolean) {
  actions.value = selecting.value = false
  whole.value = all
  box.value = undefined
  publish()
  emit('focus')
}
function point(e: PointerEvent) {
  const rect = paper.value!.getBoundingClientRect()
  const unit = (value: number) => Math.min(10000, Math.max(0, Math.round(value * 10000)))
  return [unit((e.clientX - rect.left) / rect.width), unit((e.clientY - rect.top) / rect.height)]
}
function start(e: PointerEvent) {
  if (!ready.value || e.button !== 0 || !e.isPrimary || !paper.value) return
  actions.value = false
  paper.value.setPointerCapture(e.pointerId)
  const [x, y] = point(e)
  drag = { x, y, id: e.pointerId, previous: box.value }
  publish()
}
function move(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return
  const [x, y] = point(e)
  box.value = [Math.min(x, drag.x), Math.min(y, drag.y), Math.max(x, drag.x), Math.max(y, drag.y)]
}
function cancel() {
  if (!drag) return
  box.value = drag.previous
  drag = undefined
  publish()
}
function finish(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return
  move(e)
  const [l, t, r, b] = box.value!
  if (r - l < 80 || b - t < 60) return cancel()
  drag = undefined
  whole.value = selecting.value = false
  actions.value = true
  publish()
  emit('focus')
}
</script>

<style scoped>
.pdf-reader { position: relative; flex: 0 0 clamp(min(335px, 44%), var(--pdf-width), max(44%, 100% - 450px)); min-width: 0; display: flex; flex-direction: column; background: var(--color-bg-card, white); color: var(--workspace-ink); border-right: 1px solid var(--workspace-line); }
.pdf-divider { position: absolute; z-index: 3; top: 0; bottom: 0; width: 11px; right: -6px; cursor: col-resize; touch-action: none; outline-offset: -2px; }
.pdf-divider::before, .pdf-divider::after { content: ''; position: absolute; left: 5px; height: 100%; width: 1px; background: var(--workspace-line); }
.pdf-divider::after { left: 3px; top: calc(50% - 24px); width: 5px; height: 48px; border-radius: 5px; background: var(--color-secondary); }
.pdf-divider:hover::before, .pdf-divider:focus-visible::before { background: var(--color-secondary); width: 3px; left: 4px; }

.selecting { outline: 2px dashed var(--color-secondary); }
header, .page-controls, .pdf-actions { display: flex; align-items: center; gap: 6px; }
header { padding: 12px 16px; border-bottom: 1px solid var(--workspace-line); }
header strong, select { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 15px; }
header button:first-child { color: var(--color-secondary-dark); margin-right: 4px; flex: none; }
svg { width: 17px; height: 17px; flex: none; }
button { display: inline-flex; align-items: center; justify-content: center; min-width: 32px; min-height: 32px; padding: 0 7px; border-radius: 8px; color: inherit; background: transparent; border: 1px solid transparent; cursor: pointer; font-size: 13px; }
button:disabled { cursor: default; opacity: .4; }
button:hover:not(:disabled), button[aria-pressed=true] { color: var(--color-secondary-dark); background: var(--color-secondary-bg); }
button[aria-pressed=true] { border-color: var(--color-secondary); font-weight: 600; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--color-focus-ring); }
.page-controls { padding: 7px 12px; font-size: 13px; font-variant-numeric: tabular-nums; }
.spacer { flex: 1; }
input, select { border-radius: 6px; border: 1px solid var(--workspace-line); background: transparent; color: inherit; font: inherit; height: 30px; }
input { width: 48px; text-align: center; appearance: textfield; }
input::-webkit-inner-spin-button, input::-webkit-outer-spin-button { appearance: none; }
.pdf-viewport { flex: 1; min-height: 0; overflow: auto; padding: 14px; background: var(--color-bg-secondary); overscroll-behavior: contain; }
.pdf-paper { margin: 0 auto; position: relative; cursor: crosshair; user-select: none; touch-action: none; visibility: hidden; box-shadow: 0 1px 6px rgb(0 0 0 / 10%); }
.pdf-paper.ready { visibility: visible; }
.pdf-paper img { display: block; width: 100%; pointer-events: none; }
.pdf-selection { position: absolute; pointer-events: none; box-sizing: border-box; border: 2px solid var(--color-secondary); border-radius: 4px; background: color-mix(in srgb, var(--color-secondary) 13%, transparent); }
footer { padding: 10px 16px 12px; border-top: 1px solid var(--workspace-line); }
footer p, .reader-notice { margin: 0 0 7px; line-height: 1.6; font-size: 13px; color: var(--workspace-muted); }
.reader-notice { padding: 24px; text-align: center; }
.pdf-actions { flex-wrap: wrap; }
.contents { flex: none; position: relative; }
.contents > button { gap: 6px; color: var(--coach-accent); }
.contents nav { position: absolute; z-index: 3; top: calc(100% + 6px); left: 0; width: min(310px, 34vw); max-height: min(56vh, 460px); overflow: auto; overscroll-behavior: contain; padding: 10px; background: var(--color-bg-card, white); border: 1px solid var(--workspace-line); border-radius: 14px; box-shadow: 0 12px 36px #15355720; }
.contents nav strong { display: block; padding: 5px 9px 9px; }
.contents nav p { margin: 4px 8px 10px; color: var(--workspace-muted); font-size: 13px; }
.contents nav button { display: flex; width: 100%; justify-content: space-between; gap: 12px; min-height: 40px; text-align: left; }
.contents nav button span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.contents nav small { flex: none; font-size: 12px; color: var(--workspace-muted); }
.contents nav button[aria-current] { color: var(--workspace-green); background: var(--workspace-tint); }
.pdf-bubble { display: flex; position: absolute; z-index: 1; max-width: 100%; flex-wrap: wrap; border-radius: 11px; gap: 2px; padding: 5px; white-space: nowrap; border: 1px solid var(--workspace-line); background: var(--color-bg-card, white); box-shadow: 0 6px 24px #12345124; }
.pdf-bubble button { color: var(--workspace-green); }
.pdf-bubble button:first-child { color: white; background: var(--workspace-green); }
.pdf-selection { border-color: var(--workspace-green); background: color-mix(in srgb, var(--workspace-green) 11%, transparent); }
.pdf-reader .pdf-viewport { background: var(--workspace-sidebar); }
.pdf-divider:hover, .pdf-divider:focus-visible { background: color-mix(in srgb, var(--workspace-green) 18%, transparent); }
</style>
