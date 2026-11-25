<template>
  <section ref="readingPanel" class="map-reading" aria-label="学习地图阅读方式" tabindex="-1">
    <template v-if="stepMode && currentStep">
      <p class="step-position" role="status">第 {{ position + 1 }} / {{ steps!.length }} 步</p>
      <h3 v-html="renderRichInline(currentStep.title)" />
      <div class="rich-copy" v-html="renderRichMarkdown(currentStep.content)" />
      <nav class="step-actions" aria-label="解题步骤">
        <ElButton native-type="button" :disabled="position === 0" @click="position--">上一步</ElButton>
        <ElButton native-type="button" :disabled="position === steps!.length - 1" @click="position++">下一步</ElButton>
        <ElButton native-type="button" @click="stepMode = false">返回学习地图</ElButton>
      </nav>
    </template>
    <template v-else>
      <slot />
      <Teleport :to="entryTarget || 'body'" :disabled="!entryTarget">
        <ElButton native-type="button" class="step-entry" :disabled="disabled || loading" @click="begin">{{ loading ? '正在整理步骤…' : '一步一步解题' }}</ElButton>
      </Teleport>
    </template>
    <p v-if="unavailable && !stepMode" class="step-hint" role="status">这道题暂时保留完整讲解。你可以在下方问教练具体哪一步不明白。</p>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ElButton } from 'element-plus'
import { renderRichInline, renderRichMarkdown } from '@/utils/richMarkdown'
const props = defineProps<{ content: string; steps?: Array<{ title: string; content: string }>; disabled?: boolean; loadSteps?: () => Promise<void>; storageKey?: string; entryTarget?: HTMLElement | null }>()
const stepMode = ref(false), position = ref(0), loading = ref(false), unavailable = ref(false)
const readingPanel = ref<HTMLElement | null>(null)
const currentStep = computed(() => props.steps?.[position.value])
let restoring = false, readingGeneration = 0
// This is tab-local reading position, not a learning phase or completion fact.
watch([() => props.storageKey, () => props.content], ([storageKey], [previousKey, previousContent]) => {
  // Saving the same map can normalize escaped newlines while its steps load.
  if (loading.value && storageKey && storageKey === previousKey && typeof previousContent === 'string'
    && props.content.replace(/\\n(?![A-Za-z])/g, '\n') === previousContent.replace(/\\n(?![A-Za-z])/g, '\n')) return
  readingGeneration++; restoring = true
  stepMode.value = false; position.value = 0; unavailable.value = false; loading.value = false
  if (props.storageKey) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(props.storageKey) || 'null')
      if (saved?.content === props.content && typeof saved.stepMode === 'boolean' && Number.isSafeInteger(saved.position)
        && saved.position >= 0 && saved.position < 20 && (!props.steps?.length || saved.position < props.steps.length)) {
        position.value = saved.position; stepMode.value = saved.stepMode
      }
    } catch { /* Unavailable storage must not prevent reading the full map. */ }
  }
  restoring = false
}, { immediate: true, flush: 'sync' })
watch([stepMode, position], () => {
  if (restoring || !props.storageKey) return
  try { sessionStorage.setItem(props.storageKey, JSON.stringify({ content: props.content, stepMode: stepMode.value, position: position.value })) } catch { /* Reading remains usable without persistence. */ }
}, { flush: 'sync' })
watch(() => props.steps?.length, length => {
  if (length && position.value >= length) { stepMode.value = false; position.value = 0 }
})
async function begin() {
  if (props.disabled || loading.value) return
  const generation = readingGeneration
  unavailable.value = false
  if (!props.steps?.length && props.loadSteps) {
    loading.value = true
    try { await props.loadSteps(); await nextTick() } catch { /* Keep the original explanation visible. */ }
    finally { if (generation === readingGeneration) loading.value = false }
  }
  if (generation !== readingGeneration) return
  if (props.steps?.length) {
    position.value = 0; stepMode.value = true
    if (props.entryTarget) {
      await nextTick()
      readingPanel.value?.focus({ preventScroll: true })
      readingPanel.value?.scrollIntoView({ block: 'start' })
    }
  }
  else unavailable.value = true
}
</script>
<style scoped>
.map-reading{min-width:0}.step-position,.step-hint{color:var(--color-text-secondary);font-size:.9rem}.step-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}.step-entry{margin-top:.75rem}.rich-copy{overflow-wrap:anywhere;min-width:0}.rich-copy :deep(.katex-display){max-width:100%;overflow-x:auto;overflow-y:hidden}.rich-copy :deep(img){max-width:100%;height:auto}
.step-entry,.map-reading .step-actions .el-button{--el-button-outline-color:var(--color-focus-ring);display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;height:auto;margin-left:0;padding:8px 12px;border:1px solid var(--color-control-border);border-radius:var(--radius-button);color:var(--color-secondary-dark);background:var(--color-bg-card);font:inherit;cursor:pointer;transition-property:background-color,border-color,color}
.step-entry:not(:disabled):hover,.map-reading .step-actions .el-button:not(:disabled):hover{background:var(--color-secondary-bg)}
.step-entry:focus-visible,.map-reading .step-actions button:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}
.step-entry:disabled,.map-reading .step-actions .el-button:disabled{cursor:not-allowed;opacity:.5}
</style>
