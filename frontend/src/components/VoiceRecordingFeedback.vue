<template>
  <Teleport to="body">
    <div class="voice-recording-feedback" :style="{ bottom: bottom + 'px', height: height + 'px', left: left + 'px', width: width + 'px' }" role="status" aria-live="polite">
      <div class="voice-recording-feedback__content">
        <p>{{ keyboardHeld ? '正在听，松开空格结束' : '正在听，松开结束' }}</p>
        <div class="voice-recording-feedback__dots" aria-hidden="true"><i /><i /><i /></div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const props = defineProps<{ keyboardHeld: boolean; anchor?: HTMLElement | null }>()
const bottom = ref(0)
const height = ref(200)
const left = ref(0)
const width = ref(window.innerWidth)
const viewport = window.visualViewport
const mobileViewport = window.matchMedia('(max-width: 768px)')
function updateViewport() {
  const visibleHeight = viewport?.height ?? window.innerHeight
  bottom.value = Math.max(0, window.innerHeight - visibleHeight - (viewport?.offsetTop ?? 0))
  const composer = props.anchor?.closest('.input-area, .composer')?.getBoundingClientRect()
  if (mobileViewport.matches && composer) bottom.value = Math.max(bottom.value, window.innerHeight - composer.bottom)
  height.value = Math.min(220, visibleHeight, Math.max(140, visibleHeight * 0.24))
  width.value = Math.min(720, window.innerWidth)
  const anchor = props.anchor?.getBoundingClientRect()
  const center = mobileViewport.matches || !anchor ? window.innerWidth / 2 : anchor.left + anchor.width / 2
  left.value = Math.max(0, Math.min(window.innerWidth - width.value, center - width.value / 2))
}
onMounted(() => {
  updateViewport()
  viewport?.addEventListener('resize', updateViewport)
  viewport?.addEventListener('scroll', updateViewport)
  window.addEventListener('resize', updateViewport)
})
onUnmounted(() => {
  viewport?.removeEventListener('resize', updateViewport)
  viewport?.removeEventListener('scroll', updateViewport)
  window.removeEventListener('resize', updateViewport)
})
</script>

<style scoped>
.voice-recording-feedback {
  position: fixed;
  z-index: 1100;
  width: 100%;
  max-width: 720px;
  overflow: hidden;
  isolation: isolate;
  mask-image: linear-gradient(to right, transparent, black 14%, black 86%, transparent);
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 20px max(24px, env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.voice-recording-feedback::before {
  content: '';
  position: absolute;
  inset: 0 -12% -30%;
  z-index: -1;
  background: var(--gradient-voice-recording);
  filter: blur(22px);
  animation: voice-glow-breathe 3s ease-in-out infinite alternate;
}
.voice-recording-feedback__content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
}
.voice-recording-feedback p {
  margin: 0;
  padding: 0;
  color: var(--color-voice-recording-label);
  font-size: var(--font-size-lg);
  font-weight: 600;
  line-height: 1.5;
  text-align: center;
}
.voice-recording-feedback__dots { display: flex; gap: 8px; }
.voice-recording-feedback__dots i {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: var(--color-voice-recording-foreground);
  animation: voice-dot-breathe 1.2s ease-in-out infinite;
}
.voice-recording-feedback__dots i:nth-child(2) { animation-delay: 0.16s; }
.voice-recording-feedback__dots i:nth-child(3) { animation-delay: 0.32s; }
@keyframes voice-glow-breathe {
  from { transform: translateY(8%) scale(0.96); opacity: 0.85; }
  to { transform: translateY(0) scale(1.04); opacity: 1; }
}
@keyframes voice-dot-breathe {
  0%, 100% { transform: translateY(0); opacity: 0.65; }
  50% { transform: translateY(-4px); opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .voice-recording-feedback::before, .voice-recording-feedback__dots i { animation: none; }
}
</style>
