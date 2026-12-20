<template>
  <div v-if="!hasContent || paused" class="coach-wait" role="status" :data-stage="stage">
    <div><span class="pulse" aria-hidden="true"></span>{{ label }}</div>
    <small v-if="slow && !hasContent">{{ material ? '可以先翻看原页，也可以在下方写下一问。' : '可以先在下方写下一问，或随时停止回复。' }}</small>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'

const props = defineProps<{
  stage?: 'material' | 'coach' | 'recovering'
  characters: number
  cards: number
  material: boolean
}>()
const hasContent = computed(() => props.characters > 0 || props.cards > 0)
const paused = ref(false), slow = ref(false)
const lookingUp = ref(false)
watch(() => props.stage, (stage, _, onCleanup) => {
  lookingUp.value = false
  if (stage !== 'material') return
  const timer = window.setTimeout(() => { lookingUp.value = true }, 450)
  onCleanup(() => window.clearTimeout(timer))
}, { immediate: true })
const label = computed(() => {
  if (props.stage === 'recovering') return '连接中断，正在恢复这次回复…'
  if (hasContent.value) return '还在等教练继续回复…'
  if (lookingUp.value) return '正在查阅学习资料…'
  return '正在等教练回答…'
})
const slowTimer = window.setTimeout(() => { slow.value = true }, 6000)
let pauseTimer: number | undefined
watch(() => [props.characters, props.cards], () => {
  paused.value = false
  window.clearTimeout(pauseTimer)
  if (hasContent.value) pauseTimer = window.setTimeout(() => { paused.value = true }, 4500)
}, { immediate: true })
onUnmounted(() => {
  window.clearTimeout(pauseTimer)
  window.clearTimeout(slowTimer)
})
</script>

<style scoped>
.coach-wait { padding: 5px 0; font-size: 14px; line-height: 1.7; color: var(--workspace-green); }
.coach-wait > div { display: flex; align-items: center; gap: 9px; }
.coach-wait small { display: block; margin: 4px 0 0 17px; font-size: 13px; color: var(--workspace-muted); }
.pulse { width: 8px; height: 8px; border-radius: 50%; background: currentColor; animation: glow 1.5s ease-in-out infinite; }
@keyframes glow { 50% { opacity: .4; } }
@media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
</style>
