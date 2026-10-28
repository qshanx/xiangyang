<template>
  <section ref="dialog" class="single-crop" role="dialog" aria-modal="true" aria-labelledby="single-crop-title" @keydown="onKeydown">
    <header><ElButton native-type="button" :disabled="locked" aria-label="返回题图" @click="$emit('close')">← 返回</ElButton><h2 id="single-crop-title">框选单题，识别更准确</h2></header>
    <div ref="viewport" class="single-crop-viewport">
      <div class="single-crop-image" :style="frameStyle">
        <img :src="imageUrl" alt="待框选的题图" draggable="false" :style="imageStyle" />
        <PhotoCameraCrop v-model="rect" :min-size=".02" :disabled="locked || !!editingLocked" />
      </div>
    </div>
    <footer>
      <p role="status" aria-live="polite">{{ error || (waiting ? '图片正在保存，可以先调整选框' : '拖动四角，只保留要识别的这一题') }}</p>
      <div class="single-crop-actions"><ElButton native-type="button" :disabled="locked || editingLocked" @click="reset">重置选框</ElButton><ElButton type="primary" native-type="button" class="single-crop-confirm" :disabled="locked" @click="$emit('confirm', rotatedCropToSource(rect, turns))">{{ locked ? '正在准备题目…' : error ? '重试识别这一题' : '识别这一题' }}</ElButton><ElButton native-type="button" :disabled="locked || editingLocked" @click="rotate">旋转图片</ElButton></div>
    </footer>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ElButton } from 'element-plus'
import PhotoCameraCrop from './PhotoCameraCrop.vue'
import { rotatedCropToSource } from '@/modules/photo-camera-crop'
import type { Rect } from '@/modules/photo-study'
const props = defineProps<{ imageUrl: string; width: number; height: number; waiting: boolean; locked: boolean; editingLocked?: boolean; error: string }>()
defineEmits<{ confirm: [Rect]; close: [] }>()
const rect = ref<Rect>({ x: .08, y: .12, width: .84, height: .48 }), turns = ref(0)
const dialog = ref<HTMLElement | null>(null), viewport = ref<HTMLElement | null>(null), bounds = ref({ width: 1, height: 1 })
let observer: ResizeObserver | undefined
const odd = computed(() => turns.value % 2 === 1)
const scale = computed(() => Math.min(bounds.value.width / (odd.value ? props.height : props.width), bounds.value.height / (odd.value ? props.width : props.height)))
const frameStyle = computed(() => ({ width: `${(odd.value ? props.height : props.width) * scale.value}px`, height: `${(odd.value ? props.width : props.height) * scale.value}px` }))
const imageStyle = computed(() => ({ width: `${props.width * scale.value}px`, height: `${props.height * scale.value}px`, transform: `translate(-50%, -50%) rotate(${turns.value * 90}deg)` }))
function reset() { rect.value = { x: .08, y: .12, width: .84, height: .48 } }
function rotate() { turns.value = (turns.value + 1) % 4; reset() }
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Tab') return
  const buttons = [...(dialog.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])]
  const first = buttons[0], last = buttons.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
onMounted(() => { observer = new ResizeObserver(([entry]) => { if (entry) bounds.value = { width: entry.contentRect.width, height: entry.contentRect.height } }); if (viewport.value) observer.observe(viewport.value); dialog.value?.querySelector<HTMLButtonElement>('button')?.focus() })
onUnmounted(() => observer?.disconnect())
</script>
<style scoped>
.single-crop{position:fixed;inset:0;z-index:1050;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:16px;padding:env(safe-area-inset-top) 20px env(safe-area-inset-bottom);background:#101211;color:#fff;box-sizing:border-box;min-width:0}.single-crop header{display:flex;align-items:center;gap:20px;min-height:64px}.single-crop h2{color:inherit;font-size:20px;margin:0}.single-crop button{min-height:44px;font:inherit;cursor:pointer}.single-crop header button,.single-crop-actions>button:not(.single-crop-confirm){background:#292d2a;border:1px solid #727971;border-radius:12px;color:#fff;padding:10px 14px}.single-crop button:disabled{opacity:.55;cursor:wait}.single-crop button:focus-visible{outline:3px solid var(--color-primary);outline-offset:3px}.single-crop-viewport{display:flex;align-items:center;justify-content:center;min-height:0;min-width:0;overflow:hidden}.single-crop-image{position:relative;flex-shrink:0;overflow:hidden}.single-crop-image>img{position:absolute;left:50%;top:50%;max-width:none}.single-crop footer{padding-bottom:16px;text-align:center}.single-crop footer p{font-size:14px;line-height:1.5;min-height:21px}.single-crop-actions{display:flex;align-items:center;justify-content:center;gap:16px}.single-crop .el-button+.el-button{margin-left:0}.single-crop-confirm{min-height:56px;white-space:normal;height:auto;font-weight:700;padding:12px 24px;border-radius:28px}
@media(min-width:769px){.single-crop{grid-template-columns:minmax(0,1fr) 280px;grid-template-rows:auto minmax(0,1fr);padding:24px 40px;gap:24px}.single-crop header{grid-column:1/-1}.single-crop footer{align-self:center}.single-crop-actions{flex-direction:column}.single-crop-confirm{order:-1;width:100%}}
@media(max-width:430px){.single-crop{padding-left:12px;padding-right:12px;gap:8px}.single-crop h2{color:inherit;font-size:17px}.single-crop header{gap:12px}.single-crop-actions{gap:8px}.single-crop-actions>button{font-size:13px;padding:10px}.single-crop-confirm{flex:1}}
</style>
