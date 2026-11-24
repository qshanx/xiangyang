<template>
  <section class="scope-picker" aria-label="识别范围">
    <div class="scope-header"><strong>选择识别范围</strong><span>拖动边框，松开后自动识别</span></div>
    <div class="scope-stage"><div ref="imageBox" class="image-box"><img :src="imageUrl" alt="本页原图" draggable="false" /><div class="selection" :style="selectionStyle" @pointerdown="start" @pointermove="move" @pointerup="finish" @pointercancel="finish"><i v-for="corner in corners" :key="corner" :class="corner" :data-corner="corner" /></div><button v-for="item in questionRegions" :key="item.key" type="button" class="question-region" :class="{ active: item.id === candidateId }" :style="rectStyle(item.rect)" :aria-label="`选择第 ${item.number} 题`" :disabled="disabled" @click="$emit('select', item.id)" /></div></div>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CandidateView, Rect, Region } from '@/modules/photo-study'
const props = defineProps<{ imageUrl: string; width: number; height: number; value: Rect; disabled: boolean; error: string; resetKey: number; candidates: CandidateView[]; candidateId: string | null; pageId: string; questionFrames?: Array<{ candidateId: string; regions: Region[] }> }>()
const emit = defineEmits<{ (event: 'change', value: Rect): void; (event: 'select', id: string): void }>()
const imageBox = ref<HTMLElement | null>(null), draft = ref<Rect>({ ...props.value })
const corners = ['tl', 'tr', 'bl', 'br']
let drag: { startX: number; startY: number; width: number; height: number; corner: string; original: Rect } | null = null
watch([() => props.value.x, () => props.value.y, () => props.value.width, () => props.value.height], ([x, y, width, height]) => {
  if (!drag) draft.value = { x, y, width, height }
})
watch(() => props.resetKey, () => { drag = null; draft.value = { ...props.value } })
function rectStyle(rect: Rect) { return { left: `${rect.x / props.width * 100}%`, top: `${rect.y / props.height * 100}%`, width: `${rect.width / props.width * 100}%`, height: `${rect.height / props.height * 100}%` } }
const selectionStyle = computed(() => rectStyle(draft.value))
const questionRegions = computed(() => props.candidates.flatMap((candidate, index) => (props.questionFrames?.find(frame => frame.candidateId === candidate.id)?.regions || []).filter(region => region.pageId === props.pageId).map((region, regionIndex) => ({ key: `${candidate.id}-${regionIndex}`, id: candidate.id, number: index + 1, rect: region.rect }))))
function start(event: PointerEvent) { if (props.disabled || !imageBox.value) return; event.preventDefault(); const box = imageBox.value.getBoundingClientRect(); drag = { startX: event.clientX, startY: event.clientY, width: box.width, height: box.height, corner: (event.target as HTMLElement).dataset.corner || 'move', original: { ...draft.value } }; (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId) }
function move(event: PointerEvent) {
  if (!drag) return
  const dx = Math.round((event.clientX - drag.startX) / drag.width * props.width), dy = Math.round((event.clientY - drag.startY) / drag.height * props.height), o = drag.original
  let left = o.x, top = o.y, right = o.x + o.width, bottom = o.y + o.height
  if (drag.corner === 'move') { left = Math.max(0, Math.min(props.width - o.width, o.x + dx)); top = Math.max(0, Math.min(props.height - o.height, o.y + dy)); right = left + o.width; bottom = top + o.height }
  else { if (drag.corner.includes('l')) left = Math.max(0, Math.min(right - 1, o.x + dx)); if (drag.corner.includes('r')) right = Math.min(props.width, Math.max(left + 1, o.x + o.width + dx)); if (drag.corner.includes('t')) top = Math.max(0, Math.min(bottom - 1, o.y + dy)); if (drag.corner.includes('b')) bottom = Math.min(props.height, Math.max(top + 1, o.y + o.height + dy)) }
  draft.value = { x: left, y: top, width: right - left, height: bottom - top }
}
function finish() { if (!drag) return; const previous = drag.original; drag = null; if (JSON.stringify(previous) !== JSON.stringify(draft.value)) emit('change', { ...draft.value }) }
</script>
<style scoped>
.scope-picker{min-width:0}.scope-header{display:flex;gap:8px;justify-content:space-between;align-items:baseline;margin-bottom:10px}.scope-header span{font-size:12px;color:var(--color-text-secondary)}.scope-stage{display:flex;justify-content:center;align-items:center;min-width:0;background:var(--color-bg-secondary);border-radius:10px;overflow:hidden}.image-box{position:relative;line-height:0;max-width:100%;user-select:none;touch-action:none}.image-box img{display:block;max-width:100%;height:auto;max-height:calc(100vh - 245px);object-fit:contain;pointer-events:none}.selection{position:absolute;border:2px solid white;background:#ffffff08;box-shadow:0 0 0 2000px #17241c55;cursor:move;touch-action:none}.selection i{position:absolute;width:14px;height:14px;border-radius:3px;background:#fff}.tl{top:-7px;left:-7px;cursor:nwse-resize}.tr{top:-7px;right:-7px;cursor:nesw-resize}.bl{bottom:-7px;left:-7px;cursor:nesw-resize}.br{bottom:-7px;right:-7px;cursor:nwse-resize}[role=alert]{color:var(--el-color-danger);font-size:13px}
.question-region{position:absolute;z-index:1;border:1px solid #ffffffb8;border-radius:6px;background:transparent;cursor:pointer}.question-region.active{border:3px solid #fff}.question-region:focus-visible{outline:3px solid #2d7745;outline-offset:2px}.selection i{z-index:2}
</style>
