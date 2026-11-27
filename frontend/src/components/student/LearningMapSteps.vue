<template>
  <section ref="readingPanel" class="map-reading" aria-label="学习地图阅读方式" tabindex="-1">
    <template v-if="stepMode && (accordion ? steps?.length : currentStep)">
      <ol v-if="accordion" class="folded-steps">
        <li v-for="(step, index) in steps" :key="index">
          <h3>
            <ElButton
              native-type="button"
              class="step-toggle"
              :aria-expanded="position === index"
              :aria-controls="`${stepPanelId}-${index}`"
              @click="toggleFoldedStep(index, $event)"
            >
              <span class="step-title" v-html="renderRichInline(foldedTitle(step))" />
              <span class="step-indicator" aria-hidden="true">{{ position === index ? '−' : '+' }}</span>
            </ElButton>
          </h3>
          <div v-show="position === index" :id="`${stepPanelId}-${index}`" class="step-panel">
            <div v-if="position === index" class="rich-copy" v-html="renderRichMarkdown(step.content)" />
          </div>
        </li>
      </ol>
      <template v-else-if="currentStep">
        <p class="step-position" role="status">第 {{ position + 1 }} / {{ steps!.length }} 步</p>
        <h3 v-html="renderRichInline(currentStep.title)" />
        <div class="rich-copy" v-html="renderRichMarkdown(currentStep.content)" />
      </template>
      <ElButton v-if="accordion" native-type="button" class="step-return" @click="stepMode = false">返回学习地图</ElButton>
      <nav v-else class="step-actions" aria-label="解题步骤">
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
import { computed, nextTick, ref, useId, watch } from 'vue'
import { ElButton } from 'element-plus'
import { renderRichInline, renderRichMarkdown } from '@/utils/richMarkdown'
const props = defineProps<{ content: string; steps?: Array<{ title: string; content: string }>; disabled?: boolean; loadSteps?: () => Promise<void>; storageKey?: string; entryTarget?: HTMLElement | null; accordion?: boolean }>()
const stepMode = ref(false), position = ref(0), loading = ref(false), unavailable = ref(false)
const readingPanel = ref<HTMLElement | null>(null)
const stepPanelId = useId()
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
        && saved.position >= -1 && saved.position < 20 && (!props.steps?.length || saved.position < props.steps.length)) {
        position.value = props.accordion ? saved.position : Math.max(0, saved.position)
        stepMode.value = saved.stepMode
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
watch(() => props.accordion, accordion => {
  if (!accordion && position.value === -1) position.value = 0
})
function foldedTitle(step: { title: string; content: string }) {
  // Saved steps can predate the key-reasoning titles. Reuse a short prose
  // sentence when one is already available, without requesting a new map.
  const title = step.title
  const generic = /^(?:第\s*[0-9一二三四五六七八九十]+\s*步|步骤\s*\d+|题目与目标|明确题目条件|题目条件与选项)[：:。]?$/u
  if (!generic.test(title.trim())) return title
  const cue = step.content.trim().split(/[\r\n。！？]/u, 1)[0].trim()
  if (!cue || cue.length > 100 || /[\$`\[\]<>\\]/.test(cue) || /^(?:#|>|[-*+]\s|\d+[.)、]\s)/.test(cue)) return title
  return cue
}

async function toggleFoldedStep(index: number, event: MouseEvent) {
  const header = event.currentTarget as HTMLButtonElement | null
  position.value = position.value === index ? -1 : index
  await nextTick()
  header?.scrollIntoView({ block: 'nearest' })
}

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
    position.value = props.accordion ? -1 : 0
    stepMode.value = true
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
.map-reading{min-width:0}.step-position,.step-hint{color:var(--color-text-secondary);font-size:.9rem}.step-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}.step-entry,.step-return{margin-top:.75rem}.rich-copy{overflow-wrap:anywhere;min-width:0}.rich-copy :deep(.katex-display){max-width:100%;overflow-x:auto;overflow-y:hidden}.rich-copy :deep(img){max-width:100%;height:auto}
.step-entry,.map-reading .step-return,.map-reading .step-actions .el-button{--el-button-outline-color:var(--color-focus-ring);display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;height:auto;margin-left:0;padding:8px 12px;border:1px solid var(--color-control-border);border-radius:var(--radius-button);color:var(--color-secondary-dark);background:var(--color-bg-card);font:inherit;cursor:pointer;transition-property:background-color,border-color,color}
.step-entry:not(:disabled):hover,.map-reading .step-actions .el-button:not(:disabled):hover{background:var(--color-secondary-bg)}
.step-entry:focus-visible,.map-reading .step-return:focus-visible,.map-reading .step-actions button:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}
.step-entry:disabled,.map-reading .step-actions .el-button:disabled{cursor:not-allowed;opacity:.5}
.folded-steps {
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--color-control-border);
  border-radius: var(--radius-button);
}
.folded-steps li + li { border-top: 1px solid var(--color-control-border); }
.folded-steps h3 { margin: 0; font: inherit; }
.map-reading .step-toggle {
  display: flex;
  width: 100%;
  min-height: 44px;
  height: auto;
  padding: 8px 12px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-text-primary);
  font: inherit;
  text-align: left;
  white-space: normal;
}
.step-toggle :deep(> span) { display: flex; align-items: center; gap: .75rem; width: 100%; min-width: 0; }
.step-title { flex: 1; min-width: 0; overflow-wrap: anywhere; font-weight: 650; }
.step-indicator { color: var(--color-text-secondary); }
.map-reading .step-toggle:hover, .map-reading .step-toggle[aria-expanded='true'] { background: var(--color-secondary-bg); }
.map-reading .step-toggle:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: -3px; }
.step-panel { padding: .75rem 12px; }
</style>
