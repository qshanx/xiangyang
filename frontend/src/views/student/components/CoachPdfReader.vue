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
      <div class="page-controls">
        <button type="button" aria-label="上一页" :disabled="page <= 1" @click="go(Math.min(page - 1, pages || page))"><ArrowLeft /></button>
        <label>第 <input ref="pageInput" :value="pageDraft ?? page" type="number" min="1" :max="pages || 9999999" required aria-label="PDF 页码"
          @focus="selectPage" @click="selectPage" @input="editPage" @keydown.enter.prevent="jump" @change="jump"
          @keydown.esc.prevent="cancelPage" @blur="pageDraft = undefined" /> / {{ pages || '…' }} 页</label>
        <button type="button" aria-label="下一页" :disabled="!!pages && page >= pages" @click="go(page + 1)"><ArrowRight /></button>
        <div class="spacer"></div>
        <button type="button" aria-label="缩小原页" :disabled="zoom <= 75" @click="zoom -= 25"><Minus /></button>
        <button type="button" class="fit-width" aria-label="适合页宽" title="适合页宽，随分栏调整" :aria-pressed="zoom === 100" @click="zoom = 100">{{ zoom }}%</button>
        <button type="button" aria-label="放大原页" :disabled="zoom >= 225" @click="zoom += 25"><Plus /></button>
      </div>
      <button type="button" title="在新窗口打开完整 PDF" aria-label="在新窗口打开完整 PDF" @click="openOriginal"><TopRight /></button>
      <button type="button" title="收起原页，保留引用" aria-label="收起原页" @click="emit('close')"><Close /></button>
    </header>
    <div ref="viewport" class="pdf-viewport" tabindex="0" aria-label="连续阅读 PDF" @scroll.passive="onScroll">
      <div class="pdf-stack" :style="stackStyle">
        <div v-for="row in windowPages" :key="row.n" class="pdf-sheet" :data-page="row.n" :style="row.style"
          :class="{ 'pdf-paper': page === row.n, ready: page === row.n ? ready : row.image?.ready, selecting: page === row.n && selecting }"
          @pointerdown="start($event, row.n)" @pointermove="move" @pointerup="finish" @pointercancel="cancel" @lostpointercapture="cancel">
          <img v-if="row.image?.url" :key="row.image.url" :src="row.image.url" :alt="file.fileName + ' 第 ' + row.n + ' 页'"
            draggable="false" @load="settle(row.n, $event)" @error="settle(row.n, $event)" />
          <div v-if="row.image?.error" class="reader-notice" role="alert" @pointerdown.stop>
            {{ row.image.error }}
            <button v-if="row.image.limit" type="button" @click="pageInput?.focus()">重新输入页码</button>
            <button v-else type="button" @click="retry(row.n)">重新加载第 {{ row.n }} 页</button>
          </div>
          <p v-else-if="!row.image?.ready" class="reader-notice">正在打开第 {{ row.n }} 页…<span v-if="page === row.n && mode !== 'whole'">可以先写问题，页面打开后再发送。</span></p>
          <div v-if="page === row.n && citationBox" class="pdf-citation-highlight" role="img" aria-label="教练引用区域" :style="regionStyle(citationBox)"></div>
          <div v-if="page === row.n && ready && box" class="pdf-selection" :style="regionStyle(box)"></div>
        </div>
      </div>
    </div>
    <footer>
      <div v-if="box && actions" class="pdf-bubble">
        <button type="button" @click="actions = false; emit('explain')">讲讲这里</button>
        <button type="button" @click="actions = false; emit('hint')">给个提示</button>
        <button type="button" aria-label="自己问" @click="actions = false; emit('focus')">自己问</button>
        <button type="button" aria-label="清除选区" @click="choosePage()">取消</button>
      </div>
      <p v-else-if="selecting" role="status">拖动框选，松开后再提问</p>
      <div v-show="!box || !actions" class="pdf-actions">
        <button type="button" :aria-pressed="mode === 'whole'" @click="chooseWhole">问整份 PDF</button>
        <button type="button" :aria-pressed="mode === 'page' && !box" :disabled="!ready" @click="choosePage(true)">只问本页</button>
        <button type="button" :aria-pressed="selecting || Boolean(box)" :disabled="!ready" @click="toggleSelection">
          {{ box ? '清除选区' : selecting ? '取消框选' : '框选提问' }}
        </button>
        <button v-if="mode !== 'follow' && !box" type="button" @click="choosePage()">跟随阅读</button>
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
import { computed, onUnmounted, ref, toRef, watch } from 'vue'
import { ArrowLeft, ArrowRight, Menu, Close, Minus, Plus, TopRight } from '@element-plus/icons-vue'
import type { Attachment } from '@/types'
import { locatePdfQuote, pdfLocation, readPdfOutline, type PdfHighlight, type readPdfImage, type PdfHeading, type ReadingPosition } from '../coach-pdf'
import { usePdfPages } from '../coach-pdf-pages'

const props = defineProps<{
  files: Attachment[]; active: Attachment; position: ReadingPosition; visible: boolean; readPage: typeof readPdfImage
  highlight?: PdfHighlight
}>()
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
const page = ref(1), zoom = ref(props.position.zoom)
const pageInput = ref<HTMLInputElement>()
// A focused edit belongs to the reader, even while another page scrolls into view.
const pageDraft = ref<string>()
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
const mode = ref<'whole' | 'page' | 'follow'>('follow'), box = ref<number[]>()
let drag: { id: number; x: number; y: number; paper: HTMLElement; previous?: number[] } | undefined
const { viewport, pages, ready, windowPages, stackStyle, reset, go, onScroll, retry, settle, position, reveal } =
  usePdfPages(computed(() => location.value.base), toRef(props, 'visible'), zoom, page, changePage, publish, props.readPage)

const activeMark = computed(() => {
  const mark = props.highlight
  if (props.visible && mark?.base === location.value.base && mark.page === page.value) return mark
})
const located = ref<number[]>()
watch(activeMark, (mark, _, cleanup) => {
  located.value = undefined
  if (!mark?.quote) return
  const controller = new AbortController()
  cleanup(() => controller.abort())
  void locatePdfQuote(mark, controller.signal).then(bounds => {
    if (!controller.signal.aborted && activeMark.value === mark) located.value = bounds
  }).catch(() => { /* A citation without exact coordinates still opens the page. */ })
}, { immediate: true })
const citationBox = computed(() => {
  if (!ready.value || !activeMark.value) return
  const bounds = activeMark.value.box ?? located.value
  if (Array.isArray(bounds) && bounds.length === 4 && bounds.every(n => Number.isInteger(n) && n >= 0 && n <= 10000)
    && bounds[0] < bounds[2] && bounds[1] < bounds[3]) return bounds
})
let shown: typeof props.highlight
watch([activeMark, citationBox], ([mark, bounds], _, cleanup) => {
  if (!mark || !bounds || shown === mark) return
  shown = mark
  actions.value = false
  reveal(bounds)
  if (mark.quote) {
    const timer = window.setTimeout(() => { located.value = undefined }, 2800)
    cleanup(() => window.clearTimeout(timer))
  }
}, { flush: 'post' })
function regionStyle([l, t, r, b]: number[]) {
  return { left: l / 100 + '%', top: t / 100 + '%', width: (r - l) / 100 + '%', height: (b - t) / 100 + '%' }
}
function openOriginal() {
  emit('original', { ...file.value, url: location.value.base + '#page=' + page.value })
}
function publish() {
  if (drag) return
  const fragment = box.value || mode.value === 'page' ? '#page=' + page.value + (box.value ? '&box=' + box.value.join(',') : '') : ''
  emit('scope', { ...file.value, url: location.value.base + fragment },
    { page: page.value, zoom: zoom.value, width: width.value, follow: mode.value !== 'whole', ...position() })
}
function changePage() {
  drag = undefined
  actions.value = selecting.value = false
  box.value = undefined
  if (mode.value !== 'whole') mode.value = 'follow'
}
watch(file, (_, previous) => {
  const start = previous ? location.value : pdfLocation(props.active)!
  pageDraft.value = undefined
  shown = undefined
  outlineRequest?.abort()
  outlineError.value = ''
  contentsOpen.value = outlineLoading.value = false
  headings.value = []
  changePage()
  box.value = previous ? undefined : start.box
  mode.value = previous ? 'follow' : !start.whole && !start.following ? 'page' : props.position.follow === false ? 'whole' : 'follow'
  if (previous) zoom.value = 100
  reset(previous ? start.page : props.position.page, previous ? 0 : props.position.left, previous ? 0 : props.position.top)
}, { immediate: true, flush: 'sync' })
// A citation within the mounted edition is a navigation command. Keep the
// reader (and its authorized page images) alive, exactly as for a manual jump.
watch(() => props.position.page, target => {
  if (target === page.value || props.position.pageState !== 'loading') return
  pageDraft.value = undefined
  go(target)
})
watch(() => props.position.follow, follow => {
  if (follow === false) { changePage(); mode.value = 'whole' }
})
watch(width, publish)
watch(() => props.visible, visible => {
  if (!visible) { contentsOpen.value = actions.value = false; pageDraft.value = undefined; cancel() }
})
onUnmounted(() => outlineRequest?.abort())
function selectPage(event: Event) {
  const input = event.target as HTMLInputElement
  pageDraft.value = input.value
  input.select()
}
function editPage(event: Event) {
  pageDraft.value = (event.target as HTMLInputElement).value
}
function cancelPage(event: Event) {
  pageDraft.value = undefined
  const input = event.target as HTMLInputElement
  input.value = String(page.value)
  input.blur()
}
function jump(event: Event) {
  if (event.type === 'change' && pageDraft.value === undefined) return
  const input = event.target as HTMLInputElement
  if (input.validity.valid) go(input.valueAsNumber)
  else if (event.type === 'keydown') return input.reportValidity()
  pageDraft.value = undefined
  input.value = String(page.value)
}
function toggleSelection() {
  if (box.value) return choosePage()
  selecting.value = !selecting.value
}
function chooseWhole() {
  changePage()
  mode.value = 'whole'
  publish()
  emit('focus')
}
function choosePage(limit = false) {
  changePage()
  mode.value = limit ? 'page' : 'follow'
  publish()
  emit('focus')
}
function point(e: PointerEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const unit = (value: number) => Math.min(10000, Math.max(0, Math.round(value * 10000)))
  return [unit((e.clientX - rect.left) / rect.width), unit((e.clientY - rect.top) / rect.height)]
}
function start(e: PointerEvent, n: number) {
  const paper = e.currentTarget as HTMLElement
  if (!paper.classList.contains('ready') || e.button !== 0 || !e.isPrimary) return
  if (page.value !== n) go(n, false)
  actions.value = false
  paper.setPointerCapture(e.pointerId)
  const [x, y] = point(e)
  drag = { x, y, id: e.pointerId, paper, previous: box.value }
}
function move(e: PointerEvent) {
  if (drag?.id !== e.pointerId || drag.paper !== e.currentTarget) return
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
  mode.value = 'page'
  selecting.value = false
  actions.value = true
  publish()
  emit('focus')
}
</script>

<style scoped>
.pdf-reader { position: relative; container-type: inline-size; flex: 0 0 clamp(min(335px, 44%), var(--pdf-width), max(44%, 100% - 450px)); min-width: 0; display: flex; flex-direction: column; background: var(--color-bg-card, white); color: var(--workspace-ink); border-right: 1px solid var(--workspace-line); }
.pdf-divider { position: absolute; z-index: 3; top: 0; bottom: 0; width: 11px; right: -6px; cursor: col-resize; touch-action: none; outline-offset: -2px; }
.pdf-divider::before, .pdf-divider::after { content: ''; position: absolute; left: 5px; height: 100%; width: 1px; background: var(--workspace-line); }
.pdf-divider::after { left: 3px; top: calc(50% - 24px); width: 5px; height: 48px; border-radius: 5px; background: var(--color-secondary); }
.pdf-divider:hover::before, .pdf-divider:focus-visible::before { background: var(--color-secondary); width: 3px; left: 4px; }

.selecting { outline: 2px dashed var(--color-secondary); }
header, footer, .page-controls, .pdf-actions, .pdf-bubble { display: flex; align-items: center; gap: 3px; }
header, footer { flex: none; padding: 4px 9px; }
header { border-bottom: 1px solid var(--workspace-line); }
header > strong, select { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 14px; }
svg { width: 17px; height: 17px; flex: none; }
button { display: inline-flex; align-items: center; justify-content: center; min-width: 32px; min-height: 32px; padding: 0 6px; border-radius: 8px; color: inherit; background: transparent; border: 1px solid transparent; cursor: pointer; font-size: 13px; }
button:disabled { cursor: default; opacity: .4; }
button:hover:not(:disabled), button[aria-pressed=true] { color: var(--color-secondary-dark); background: var(--color-secondary-bg); }
button[aria-pressed=true] { border-color: var(--color-secondary); font-weight: 600; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--color-focus-ring); }
.page-controls { flex: none; gap: 1px; font-size: 13px; font-variant-numeric: tabular-nums; }
.spacer { flex: 1; margin: 0 4px; }
@container (min-width: 480px) {
  .fit-width::after { content: '适合页宽'; margin-left: 5px; font-size: 12px; }
}
input, select { border-radius: 6px; border: 1px solid var(--workspace-line); background: transparent; color: inherit; font: inherit; height: 30px; }
input { width: 43px; text-align: center; appearance: textfield; }
input::-webkit-inner-spin-button, input::-webkit-outer-spin-button { appearance: none; }
.pdf-viewport { flex: 1; min-height: 0; overflow: auto; scrollbar-gutter: stable; overscroll-behavior: contain; overflow-anchor: none; }
.pdf-viewport:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: -2px; }
.pdf-stack { position: relative; }
.pdf-sheet { position: absolute; left: 50%; transform: translateX(-50%); background: white; box-shadow: 0 1px 6px rgb(0 0 0 / 10%); }
.pdf-sheet.ready { cursor: crosshair; user-select: none; touch-action: none; }
.pdf-sheet img { display: block; width: 100%; height: 100%; pointer-events: none; }
.pdf-selection, .pdf-citation-highlight { position: absolute; pointer-events: none; box-sizing: border-box; border: 2px solid var(--workspace-green); border-radius: 4px; background: color-mix(in srgb, var(--workspace-green) 11%, transparent); }
.pdf-citation-highlight { border-style: dashed; background: color-mix(in srgb, var(--workspace-green) 6%, transparent); }
footer { border-top: 1px solid var(--workspace-line); justify-content: center; }
footer p, .reader-notice { margin: 0; line-height: 1.6; font-size: 13px; color: var(--workspace-muted); }
.reader-notice { padding: 24px; text-align: center; }
.reader-notice button { color: var(--workspace-green); text-decoration: underline; }
.page-controls label { white-space: nowrap; }
.pdf-actions, .pdf-bubble { flex-wrap: wrap; justify-content: center; white-space: nowrap; }
.contents { flex: none; position: relative; }
.contents > button { gap: 6px; color: var(--coach-accent); }
.contents nav { position: absolute; z-index: 3; top: calc(100% + 6px); left: 0; width: min(310px, 34vw); max-height: min(56vh, 460px); overflow: auto; overscroll-behavior: contain; padding: 10px; background: var(--color-bg-card, white); border: 1px solid var(--workspace-line); border-radius: 14px; box-shadow: 0 12px 36px #15355720; }
.contents nav strong { display: block; padding: 5px 9px 9px; }
.contents nav p { margin: 4px 8px 10px; color: var(--workspace-muted); font-size: 13px; }
.contents nav button { display: flex; width: 100%; justify-content: space-between; gap: 12px; min-height: 40px; text-align: left; }
.contents nav button span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.contents nav small { flex: none; font-size: 12px; color: var(--workspace-muted); }
.contents nav button[aria-current] { color: var(--workspace-green); background: var(--workspace-tint); }
.pdf-bubble button { color: var(--workspace-green); }
.pdf-bubble button:first-child { color: white; background: var(--workspace-green); }
.pdf-reader .pdf-viewport { background: var(--workspace-sidebar); }
.pdf-divider:hover, .pdf-divider:focus-visible { background: color-mix(in srgb, var(--workspace-green) 18%, transparent); }
@container (max-width: 540px) {
  header { flex-wrap: wrap; row-gap: 0; }
  .page-controls { order: 1; flex-basis: 100%; }
  footer p { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
@container (max-width: 360px) {
  header, footer { padding-inline: 5px; }
  footer button { padding-inline: 4px; }
}
</style>
