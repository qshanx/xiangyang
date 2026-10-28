<template>
  <div ref="surface" class="camera-crop" @pointermove="move" @pointerup="finish" @pointercancel="cancel">
    <div class="camera-crop-frame" :style="frameStyle">
      <button type="button" class="camera-crop-move" aria-label="拖动拍摄范围" :disabled="disabled" @pointerdown="start($event, 'move')" @keydown="moveKey" />
      <button v-for="corner in corners" :key="corner.key" type="button" class="camera-crop-corner" :class="corner.key" :aria-label="corner.label" :disabled="disabled" @pointerdown="start($event, corner.key)" @keydown="resizeKey($event, corner.key)"><span /></button>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Rect } from '@/modules/photo-study'
const props = defineProps<{ modelValue: Rect; disabled: boolean; minSize?: number }>()
const emit = defineEmits<{ 'update:modelValue': [Rect] }>()
const surface = ref<HTMLElement | null>(null)
const corners = [{ key: 'tl', label: '调整拍摄范围左上角' }, { key: 'tr', label: '调整拍摄范围右上角' }, { key: 'bl', label: '调整拍摄范围左下角' }, { key: 'br', label: '调整拍摄范围右下角' }] as const
type Kind = 'move' | typeof corners[number]['key']
let gesture: { id: number; kind: Kind; x: number; y: number; width: number; height: number; rect: Rect } | null = null
const frameStyle = computed(() => ({ left: `${props.modelValue.x * 100}%`, top: `${props.modelValue.y * 100}%`, width: `${props.modelValue.width * 100}%`, height: `${props.modelValue.height * 100}%` }))
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
function adjust(rect: Rect, kind: Kind, dx: number, dy: number) {
  if (kind === 'move') return { ...rect, x: clamp(rect.x + dx, 0, 1 - rect.width), y: clamp(rect.y + dy, 0, 1 - rect.height) }
  const minimum = props.minSize ?? .15
  const left = kind.endsWith('l'), top = kind.startsWith('t')
  const x = left ? clamp(rect.x + dx, 0, rect.x + rect.width - minimum) : rect.x
  const y = top ? clamp(rect.y + dy, 0, rect.y + rect.height - minimum) : rect.y
  return { x, y, width: left ? rect.x + rect.width - x : clamp(rect.width + dx, minimum, 1 - x), height: top ? rect.y + rect.height - y : clamp(rect.height + dy, minimum, 1 - y) }
}
function start(event: PointerEvent, kind: Kind) {
  if (props.disabled || gesture || !surface.value) return
  const box = surface.value.getBoundingClientRect()
  event.preventDefault(); (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  gesture = { id: event.pointerId, kind, x: event.clientX, y: event.clientY, width: box.width, height: box.height, rect: { ...props.modelValue } }
}
function move(event: PointerEvent) {
  if (!gesture || event.pointerId !== gesture.id || props.disabled) return
  emit('update:modelValue', adjust(gesture.rect, gesture.kind, (event.clientX - gesture.x) / gesture.width, (event.clientY - gesture.y) / gesture.height))
}
function finish(event: PointerEvent) { if (gesture?.id === event.pointerId) gesture = null }
function cancel(event: PointerEvent) { if (gesture?.id === event.pointerId) { emit('update:modelValue', gesture.rect); gesture = null } }
function key(event: KeyboardEvent, kind: Kind) {
  if (props.disabled || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  emit('update:modelValue', adjust(props.modelValue, kind, event.key === 'ArrowLeft' ? -.01 : event.key === 'ArrowRight' ? .01 : 0, event.key === 'ArrowUp' ? -.01 : event.key === 'ArrowDown' ? .01 : 0))
}
function moveKey(event: KeyboardEvent) { key(event, 'move') }
function resizeKey(event: KeyboardEvent, kind: Kind) { key(event, kind) }
</script>
<style scoped>
.camera-crop{position:absolute;inset:0;overflow:hidden;pointer-events:none}.camera-crop-frame{position:absolute;box-sizing:border-box;border:2px solid #fff;box-shadow:0 0 0 100vmax #0007}.camera-crop-move{position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;cursor:move}.camera-crop button{pointer-events:auto;touch-action:none;color:#fff}.camera-crop-corner{position:absolute;width:44px;height:44px;border:0;background:transparent;display:grid;place-items:center;cursor:nwse-resize}.camera-crop-corner span{width:18px;height:18px;border:3px solid #fff;border-top:0;border-left:0;filter:drop-shadow(0 1px 2px #000)}.tl{left:-12px;top:-12px;transform:rotate(180deg)}.tr{right:-12px;top:-12px;transform:rotate(270deg)}.bl{left:-12px;bottom:-12px;transform:rotate(90deg)}.br{right:-12px;bottom:-12px}.camera-crop button:focus-visible{outline:3px solid var(--color-primary);outline-offset:2px}
</style>
