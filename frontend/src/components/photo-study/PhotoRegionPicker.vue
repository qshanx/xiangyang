<template>
  <section class="region-picker" aria-label="题目区域" :class="{ 'manual-picker': manualSingle || simple, 'simple-picker': simple }">
    <div class="region-stage" ref="stage" @pointermove="movePointer" @pointerup="endPointer" @pointercancel="cancelPointer">
      <img v-if="imageUrl" :src="imageUrl" alt="当前题图" draggable="false" />
      <button v-for="item in visibleRegions" :key="`${item.candidate.id}-${item.index}`" type="button" class="region-box" :class="{ active: item.candidate.id === candidateId && region?.index === item.index }" :style="regionStyle(item.candidate, item.index)" :aria-label="activateOnSelect ? `核对第 ${candidates.indexOf(item.candidate) + 1} 题` : `选择第 ${candidates.indexOf(item.candidate) + 1} 题的第 ${item.index + 1} 个区域`" :disabled="saving" :aria-pressed="item.candidate.id === candidateId && region?.index === item.index" @click="clickRegion($event, item.candidate.id, item.index)" @pointerdown="startRegionPointer($event, item.candidate.id, item.index)">
        <span v-if="!simple && !manualSingle">{{ candidates.indexOf(item.candidate) + 1 }}</span>
      </button>
      <template v-if="simple"><span v-for="item in visibleRegions" :key="`number-${item.candidate.id}-${item.index}`" class="region-index" :class="{ active: item.candidate.id === candidateId }" :style="{ top: `clamp(0px, ${regionStyle(item.candidate, item.index).top}, calc(100% - 24px))` }" aria-hidden="true">{{ candidates.indexOf(item.candidate) + 1 }}</span></template>
      <template v-if="currentRect && currentCandidate">
        <button v-if="!manualSingle && !simple" type="button" class="gesture-handle move" :style="handleStyle('move')" aria-label="拖动题框" :disabled="editingDisabled" @pointerdown="startPointer($event, 'move')"><Rank /></button>
        <button type="button" class="gesture-handle resize" :style="handleStyle('resize')" aria-label="调整题框大小" :disabled="editingDisabled" @pointerdown="startPointer($event, 'resize')"><FullScreen /></button>
        <button v-for="corner in manualSingle || simple ? corners : []" :key="corner" type="button" class="gesture-handle corner" :class="corner" :style="handleStyle(corner)" :aria-label="cornerLabels[corner]" :disabled="editingDisabled" @pointerdown="startPointer($event, corner)"><span aria-hidden="true"></span></button>
      </template>
    </div>
    <div v-if="simple" class="simple-actions" :class="{ 'simple-empty': !visibleRegions.length }" aria-label="手动调整题框">
      <button type="button" data-testid="photo-manual-add" :disabled="saving" @click="$emit('add-region')">＋ 手动加框</button>
      <button v-if="canSplitCurrent" type="button" data-testid="photo-split-candidate" :disabled="editingDisabled" @click="$emit('split-region', currentCandidate!.id)">拆成两题</button>
      <p v-if="currentCandidate">模型框不对时：先拆分或加框，再拖动边框微调；不需要的题取消收录即可。</p>
      <p v-else>在原图上新增题框后，拖动边框调整范围。</p>
    </div>
    <div v-if="!manualSingle && !simple" class="region-tools">
      <div class="region-heading"><strong>题目范围</strong><span v-if="saving || draft" role="status">未保存</span><span v-else>已保存</span></div>
      <p v-if="!currentCandidate">选择题框，或手动添加题目区域。</p>
      <template v-else><div v-if="pageRegions.length > 1" class="region-buttons" role="group" aria-label="当前题的材料区域"><button v-for="(_, index) in pageRegions" :key="index" type="button" :aria-pressed="activeRegionIndex === index" :disabled="saving" @click="activeRegionIndex = index">区域 {{ index + 1 }}</button></div><div class="region-fields"><label v-for="field in fields" :key="field.key">{{ field.label }}<input type="number" min="0" :max="field.max" :value="currentRect?.[field.key]" :disabled="editingDisabled" @change="changeField(field.key, $event)" /></label></div></template>
      <div class="region-buttons"><button v-if="!manualSingle" type="button" :disabled="saving" @click="$emit('add-region')">添加题目区域</button><button v-if="!manualSingle && currentCandidate" type="button" :disabled="editingDisabled" @click="!editingDisabled && $emit('add-material', currentCandidate.id)">添加本页材料区域</button></div>
      <p v-if="currentCandidate?.wrongQuestionId || currentCandidate?.sessionId">此题已有学习或收录记录，题目范围仅供查看。需要修改时请使用纠正识别。</p><p v-else-if="currentCandidate">可拖动题框，也可用上方数字调整；选中题框后方向键移动，按 Shift 加方向键调整大小。</p>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { FullScreen, Rank } from '@element-plus/icons-vue'
import { displayedImageBounds, naturalRectToDisplay, type CandidateView, type Rect } from '@/modules/photo-study'
const props = defineProps<{ page: { id: string; width: number; height: number }; imageUrl: string; candidates: CandidateView[]; candidateId: string | null; saving: boolean; manualSingle?: boolean; simple?: boolean; activateOnSelect?: boolean }>()
const emit = defineEmits<{ 'select-candidate': [string]; 'activate-candidate': [string]; 'change-region': [string, number, Rect]; 'add-region': []; 'split-region': [string]; 'add-material': [string] }>()
const stage = ref<HTMLElement | null>(null), size = ref({ width: 0, height: 0 }), draft = ref<Rect | null>(null), activeRegionIndex = ref(0)
let observer: ResizeObserver | null = null
const currentCandidate = computed(() => props.candidates.find(item => item.id === props.candidateId) || null)
const editingDisabled = computed(() => props.saving || !!currentCandidate.value?.wrongQuestionId || !!currentCandidate.value?.sessionId)
const canSplitCurrent = computed(() => !!currentCandidate.value && currentCandidate.value.regions.filter(region => region.pageId === props.page.id && (!region.role || region.role === 'stem')).length === 1 && currentCandidate.value.regions.length === 1)
const pageRegions = computed(() => currentCandidate.value?.regions.map((region, index) => ({ ...region, index })).filter(region => region.pageId === props.page.id) || [])
const region = computed(() => pageRegions.value[activeRegionIndex.value])
const currentRect = computed(() => draft.value || region.value?.rect || null)
const visibleRegions = computed(() => props.candidates.filter(candidate => props.simple || !props.manualSingle || candidate.id === props.candidateId).flatMap(candidate => candidate.regions.map((region, index) => ({ candidate, region, index })).filter(item => item.region.pageId === props.page.id)))
const bounds = computed(() => {
  const image = displayedImageBounds(props.page.width, props.page.height, size.value.width || 1, size.value.height || 1)
  return props.simple ? { ...image, left: image.left + 32 } : image
})
const fields = computed<Array<{ key: keyof Rect; label: string; max: number }>>(() => [
  { key: 'x', label: '左', max: props.page.width - 1 }, { key: 'y', label: '上', max: props.page.height - 1 },
  { key: 'width', label: '宽', max: props.page.width }, { key: 'height', label: '高', max: props.page.height },
])
watch([() => props.candidateId, () => props.page.id], () => { activeRegionIndex.value = 0; draft.value = null })
watch(() => pageRegions.value.length, count => { activeRegionIndex.value = Math.max(0, Math.min(activeRegionIndex.value, count - 1)) })
watch(() => region.value?.rect, () => { draft.value = null })
function clamp(rect: Rect): Rect {
  const x = Math.max(0, Math.min(props.page.width - 1, Math.round(rect.x)))
  const y = Math.max(0, Math.min(props.page.height - 1, Math.round(rect.y)))
  return { x, y, width: Math.max(1, Math.min(props.page.width - x, Math.round(rect.width))), height: Math.max(1, Math.min(props.page.height - y, Math.round(rect.height))) }
}
function regionStyle(candidate: CandidateView, index: number) {
  const rect = candidate.id === props.candidateId && region.value?.index === index && currentRect.value ? currentRect.value : candidate.regions[index].rect
  const shown = naturalRectToDisplay(rect, bounds.value, props.page.width, props.page.height)
  return { left: `${shown.x}px`, top: `${shown.y}px`, width: `${shown.width}px`, height: `${shown.height}px` }
}
function selectRegion(candidateId: string, index: number) { emit('select-candidate', candidateId); const pageIndex = props.candidates.find(item => item.id === candidateId)?.regions.slice(0, index + 1).filter(item => item.pageId === props.page.id).length || 1; void nextTick(() => { activeRegionIndex.value = pageIndex - 1 }) }
let suppressedClick: string | null = null
function clickRegion(event: MouseEvent, candidateId: string, index: number) {
  if (props.saving) return
  if (event.detail && suppressedClick === candidateId) { suppressedClick = null; return }
  suppressedClick = null
  selectRegion(candidateId, index)
  if (props.activateOnSelect) emit('activate-candidate', candidateId)
}
async function startRegionPointer(event: PointerEvent, candidateId: string, index: number) {
  if (props.saving || event.button !== 0) return
  suppressedClick = null
  selectRegion(candidateId, index)
  const target = event.currentTarget as HTMLElement
  const candidate = props.candidates.find(item => item.id === candidateId)
  if (!candidate || candidate.sessionId || candidate.wrongQuestionId) return
  target.setPointerCapture(event.pointerId)
  await nextTick()
  // A parent may reject selection while its voice/learning request is in flight.
  if (props.candidateId !== candidateId || region.value?.index !== index || props.saving) return
  startPointer(event, 'move', target)
}
const corners = ['top-left', 'top-right', 'bottom-left'] as const
const cornerLabels = { 'top-left': '调整题框左上角', 'top-right': '调整题框右上角', 'bottom-left': '调整题框左下角' }
type GestureKind = 'move' | 'resize' | typeof corners[number]
function handleStyle(type: GestureKind) {
  const shown = naturalRectToDisplay(currentRect.value!, bounds.value, props.page.width, props.page.height)
  return { left: `${type === 'move' || type === 'top-left' || type === 'bottom-left' ? shown.x : shown.x + shown.width - 44}px`, top: `${type === 'move' || type === 'top-left' || type === 'top-right' ? shown.y : shown.y + shown.height - 44}px` }
}
function save(rect: Rect) { if (!editingDisabled.value && currentCandidate.value && region.value) emit('change-region', currentCandidate.value.id, region.value.index, clamp(rect)); draft.value = null }
function changeField(field: keyof Rect, event: Event) { if (editingDisabled.value || !currentRect.value) return; const value = Number((event.target as HTMLInputElement).value); if (Number.isFinite(value)) save({ ...currentRect.value, [field]: value }) }
let gesture: { pointer: number; kind: GestureKind; startX: number; startY: number; rect: Rect; moved: boolean; candidateId: string } | null = null
function startPointer(event: PointerEvent, kind: GestureKind, target = event.currentTarget as HTMLElement) {
  if (editingDisabled.value || !currentRect.value) return
  target.setPointerCapture(event.pointerId)
  gesture = { pointer: event.pointerId, kind, startX: event.clientX, startY: event.clientY, rect: { ...currentRect.value }, moved: false, candidateId: currentCandidate.value!.id }
}
function movePointer(event: PointerEvent) {
  if (editingDisabled.value || !gesture || gesture.pointer !== event.pointerId) return
  if (!gesture.moved && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < 4) return
  gesture.moved = true
  event.preventDefault()
  const dx = Math.round((event.clientX - gesture.startX) * props.page.width / bounds.value.width)
  const dy = Math.round((event.clientY - gesture.startY) * props.page.height / bounds.value.height)
  const rect = gesture.rect
  if (gesture.kind === 'move') {
    draft.value = { ...rect, x: Math.max(0, Math.min(props.page.width - rect.width, rect.x + dx)), y: Math.max(0, Math.min(props.page.height - rect.height, rect.y + dy)) }
    return
  }
  const left = gesture.kind === 'top-left' || gesture.kind === 'bottom-left'
  const top = gesture.kind === 'top-left' || gesture.kind === 'top-right'
  const x = left ? Math.max(0, Math.min(rect.x + rect.width - 1, rect.x + dx)) : rect.x
  const y = top ? Math.max(0, Math.min(rect.y + rect.height - 1, rect.y + dy)) : rect.y
  draft.value = clamp({ x, y, width: left ? rect.x + rect.width - x : rect.width + dx, height: top ? rect.y + rect.height - y : rect.height + dy })
}
function endPointer(event: PointerEvent) { if (!gesture || gesture.pointer !== event.pointerId) return; if (gesture.moved) { suppressedClick = gesture.candidateId; if (draft.value) save(draft.value) }; gesture = null }
function cancelPointer(event: PointerEvent) { if (gesture?.pointer === event.pointerId) { draft.value = null; gesture = null } }
function keydown(event: KeyboardEvent) {
  if (editingDisabled.value || !currentRect.value || !stage.value?.contains(document.activeElement) || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
  const delta = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1
  const axis = event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? (event.shiftKey ? 'width' : 'x') : (event.shiftKey ? 'height' : 'y')
  event.preventDefault(); save({ ...currentRect.value, [axis]: currentRect.value[axis] + delta * (event.altKey ? 10 : 1) })
}
onMounted(() => { observer = new ResizeObserver(entries => { const box = entries[0]?.contentRect; if (box) size.value = { width: box.width, height: box.height } }); if (stage.value) observer.observe(stage.value); stage.value?.addEventListener('keydown', keydown) })
onUnmounted(() => { observer?.disconnect(); stage.value?.removeEventListener('keydown', keydown) })
</script>
<style scoped>
.region-picker{display:grid;gap:16px;min-width:0}.region-stage{position:relative;width:100%;aspect-ratio:4/3;max-height:70vh;background:#111;overflow:hidden;border-radius:12px}.region-stage img{width:100%;height:100%;object-fit:contain}.region-box{position:absolute;border:2px solid var(--color-primary);background:#ff950033;color:#fff;text-align:left;cursor:pointer;min-width:24px;min-height:24px}.region-box.active{z-index:2;border-width:3px;touch-action:none;cursor:move}.region-box span{display:inline-grid;place-items:center;background:var(--color-primary);color:#111;min-width:26px;height:26px;font-weight:700}.gesture-handle{position:absolute;z-index:3;display:grid;place-items:center;width:44px;height:44px;border:2px solid #fff;border-radius:8px;background:var(--color-primary);color:#111;touch-action:none;cursor:grab}.gesture-handle svg{width:22px;height:22px}.region-tools{background:var(--color-bg-card);border:1px solid var(--color-border);border-radius:12px;padding:16px}.region-heading{display:flex;justify-content:space-between}.region-heading span{color:var(--color-text-secondary)}.region-fields{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:12px 0}.region-fields label{display:grid;gap:4px}.region-fields input{box-sizing:border-box;width:100%;min-height:44px;padding:8px;border:1px solid var(--color-control-border);border-radius:8px;font:inherit}.region-buttons{display:flex;flex-wrap:wrap;gap:8px}.region-buttons button{min-height:44px;padding:0 12px;border:1px solid var(--color-control-border);border-radius:8px;background:var(--color-bg-card);color:var(--color-text-primary);font:inherit;cursor:pointer}.region-tools p{font-size:13px;color:var(--color-text-secondary)}.region-box:disabled{cursor:wait}.region-box:disabled,.gesture-handle:disabled{opacity:.6}button:focus-visible,input:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}
@media(max-width:390px){.region-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}
.manual-picker .region-stage{aspect-ratio:auto;height:clamp(240px,calc(100svh - 240px),560px);max-height:none}
.manual-picker .region-box{touch-action:none;cursor:move;padding:0}
.manual-picker .gesture-handle{background:transparent;border:0;border-radius:0;color:var(--color-primary);cursor:nwse-resize}
.manual-picker .gesture-handle.resize svg{display:none}
.manual-picker .gesture-handle.resize::after,.manual-picker .corner span{content:'';width:18px;height:18px;border:3px solid currentColor;border-top:0;border-left:0;filter:drop-shadow(0 1px 1px #333)}
.manual-picker .top-left span{transform:rotate(180deg)}
.manual-picker .top-right span{transform:rotate(270deg)}
.manual-picker .bottom-left span{transform:rotate(90deg)}
.manual-picker .top-right,.manual-picker .bottom-left{cursor:nesw-resize}
.simple-picker{gap:8px}
.simple-picker .region-stage{box-sizing:border-box;padding-left:32px;background:var(--color-bg-secondary);border:1px solid var(--color-border);height:clamp(280px,calc(100svh - 260px),560px)}
.simple-picker .region-box{touch-action:none;background:transparent;border-color:var(--color-control-border)}
.simple-picker .region-box.active{border-color:var(--color-primary);background:color-mix(in srgb,var(--color-primary) 8%,transparent)}
.region-index{position:absolute;left:4px;display:grid;place-items:center;box-sizing:border-box;width:24px;height:24px;border-radius:5px;background:var(--color-bg-card);color:var(--color-text-primary);border:1px solid var(--color-control-border);font-size:13px;font-weight:700;pointer-events:none}
.region-index.active{background:var(--color-primary);border-color:var(--color-primary);color:var(--color-text-on-bright)}
.simple-picker .gesture-handle.resize::after,.simple-picker .corner span{filter:none}
.simple-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.simple-actions button{min-height:44px;padding:0 12px;border:1px solid var(--color-control-border);border-radius:8px;background:var(--color-bg-card);color:var(--color-text-primary);font:inherit;cursor:pointer}.simple-actions p{flex-basis:100%;margin:0;color:var(--color-text-secondary);font-size:13px;line-height:1.5}.simple-picker .gesture-handle:disabled,.simple-actions button:disabled{opacity:.55;cursor:default}
@media(max-width:767px){.simple-picker .region-stage{height:clamp(240px,calc(100svh - 290px),480px)}}
</style>
