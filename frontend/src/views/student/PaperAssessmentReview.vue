<template>
  <div class="paper-review-page">
    <button class="back-button mobile-back-icon" aria-label="返回上传页" type="button" @click="router.back()">返回上传页</button>
    <PageHeader title="从试卷中选 3 题批改" description="请核对识别文字、填写你的答案，并从安全建议中选择 3 道题。不会自动批改整份试卷。" />

    <section v-if="invalidAttempt" class="state-card" role="status">试卷编号无效，请返回课时后重新上传。</section>
    <section v-else-if="state.status === 'loading'" class="state-card" aria-busy="true">正在加载试卷核对内容。</section>
    <section v-else-if="state.status === 'failed'" class="state-card" role="status">试卷核对内容暂时无法加载。<button type="button" class="secondary-button" @click="resource.refresh">重新加载</button></section>
    <template v-else>
      <section v-if="state.view.state === 'ocr_pending'" class="state-card">试卷仍在识别中，请稍后重新加载。<button type="button" class="secondary-button" @click="resource.refresh">重新加载</button></section>
      <section v-else-if="state.view.state === 'ocr_failed'" class="state-card">识别未完成，请返回上传更清晰的试卷。</section>
      <section v-else-if="state.view.state === 'confirmed'" class="state-card">这份试卷已确认批改。学习结果将继续进入既有学习闭环。</section>
      <template v-else>
        <section v-if="state.view.recovery" class="state-card">试卷确认正在安全处理中，请稍后重新加载。</section>
        <section class="review-summary" aria-live="polite">
          <strong>已选 {{ selectedCount }} / 3 题</strong>
          <span>每题需先保存核对文字和本人答案，再选择一个建议。</span>
        </section>
        <p v-if="actionError" class="action-error" role="status">操作未完成，请刷新后重试。</p>
        <ol class="candidate-list">
          <li v-for="(candidate, index) in state.view.candidates" :key="candidate.candidateRef" class="candidate-card">
            <div class="candidate-heading"><h2>候选 {{ index + 1 }}</h2><span>{{ candidate.clarity === 'clear' ? '识别清晰' : '建议核对' }}<template v-if="candidate.page">，第 {{ candidate.page }} 页</template></span></div>
            <label>识别文字<textarea v-model="drafts[candidate.candidateRef].text" :disabled="actionRunning || Boolean(state.view.recovery)" maxlength="4000"></textarea></label>
            <label>我的答案<input v-model="drafts[candidate.candidateRef].answer" :disabled="actionRunning || Boolean(state.view.recovery)" maxlength="4000" /></label>
            <button type="button" class="secondary-button" :disabled="actionRunning || Boolean(state.view.recovery) || !canReview(candidate)" @click="saveCandidate(candidate)">保存核对</button>
            <fieldset :disabled="actionRunning || Boolean(state.view.recovery) || !candidate.answer"><legend>安全匹配建议</legend><p v-if="candidate.suggestions.length === 0" class="muted">这道题暂不能自动批改。</p><label v-for="suggestion in candidate.suggestions" :key="suggestion.suggestionRef" class="suggestion"><input v-model="selections[candidate.candidateRef]" type="radio" :value="suggestion.suggestionRef" @change="selectionSubmitted = false" /><span><strong>{{ suggestion.sourceLabel }}</strong><span>{{ suggestion.stem }}</span><span class="suggestion-options"><span v-for="option in suggestion.options" :key="option.label">{{ option.label }}. {{ option.content }}</span></span></span></label></fieldset>
          </li>
        </ol>
        <section class="confirm-card"><p>确认后将只批改已选 3 题，并进入既有结果与订正路径。</p><div><button type="button" class="secondary-button" :disabled="actionRunning || Boolean(state.view.recovery) || selectedCount !== 3 || !allSelectedAnswers" @click="fixSelection">固定 3 题</button><button type="button" class="primary-button" :disabled="actionRunning || Boolean(state.view.recovery) || !selectionSubmitted" @click="confirm">确认并批改</button></div></section>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { createStudentPaperAssessmentResource, type PaperAssessmentCandidate } from '@/modules/student-paper-assessment'

const route = useRoute()
const router = useRouter()
const attemptId = Number(route.params.attemptId)
const invalidAttempt = !Number.isSafeInteger(attemptId) || attemptId < 1
const resource = createStudentPaperAssessmentResource(attemptId)
const state = resource.state
const drafts = reactive<Record<string, { text: string; answer: string }>>({})
const selections = reactive<Record<string, string>>({})
const actionRunning = ref(false)
const actionError = ref(false)
const selectionSubmitted = ref(false)
let active = true

watch(state, value => {
  if (value.status !== 'loaded') return
  for (const candidate of value.view.candidates) {
    const existing = drafts[candidate.candidateRef]
    drafts[candidate.candidateRef] = existing || { text: candidate.text, answer: candidate.answer }
  }
})

const selectedCount = computed(() => Object.values(selections).filter(Boolean).length)
const allSelectedAnswers = computed(() => Object.entries(selections).every(([candidateRef, suggestionRef]) => Boolean(suggestionRef) && Boolean(drafts[candidateRef]?.answer.trim())))

function canReview(candidate: Pick<PaperAssessmentCandidate, 'candidateRef'>) {
  const draft = drafts[candidate.candidateRef]
  return Boolean(draft?.text.trim() && draft.answer.trim())
}

async function saveCandidate(candidate: Pick<PaperAssessmentCandidate, 'candidateRef'>) {
  const draft = drafts[candidate.candidateRef]
  if (!draft || !canReview(candidate)) return
  await action(async () => {
    await resource.review(candidate, draft.text, draft.answer)
    for (const candidateRef of Object.keys(selections)) delete selections[candidateRef]
    selectionSubmitted.value = false
  })
}

async function fixSelection() {
  if (selectedCount.value !== 3 || !allSelectedAnswers.value) return
  const choices = Object.entries(selections).filter(([, suggestionRef]) => Boolean(suggestionRef)).map(([candidateRef, suggestionRef]) => ({ candidateRef, suggestionRef, answer: drafts[candidateRef].answer }))
  await action(async () => {
    await resource.select(choices)
    if (active) selectionSubmitted.value = true
  })
}

async function confirm() {
  if (!selectionSubmitted.value) return
  await action(async () => {
    await resource.confirm()
    if (active) selectionSubmitted.value = false
  })
}

async function action(command: () => Promise<void>) {
  actionRunning.value = true
  actionError.value = false
  try { await command() } catch { if (active) actionError.value = true } finally { if (active) actionRunning.value = false }
}

onMounted(() => { if (!invalidAttempt) resource.refresh() })
onUnmounted(() => { active = false; resource.dispose() })
</script>

<style scoped>
.paper-review-page { max-width: 960px; }.back-button, .secondary-button, .primary-button { min-height: 38px; border-radius: var(--radius-button); padding: 8px 14px; font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); cursor: pointer; }.back-button, .secondary-button { border: 1px solid var(--color-border); background: var(--color-bg-card); color: var(--color-text-regular); }.back-button { margin-bottom: var(--space-lg); }.primary-button { border: 1px solid var(--color-primary); background: var(--color-primary); color: #fff; }.primary-button:disabled, .secondary-button:disabled { cursor: not-allowed; opacity: .6; }.primary-button:focus-visible, .secondary-button:focus-visible, .back-button:focus-visible { outline: 3px solid rgba(30, 155, 224, .45); outline-offset: 2px; }.state-card, .review-summary, .candidate-card, .confirm-card { border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); background: var(--color-bg-card); box-shadow: var(--shadow-sm); }.state-card { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); padding: var(--space-xl); color: var(--color-text-regular); }.review-summary { display: flex; gap: var(--space-md); align-items: baseline; margin-bottom: var(--space-lg); padding: var(--space-md); color: var(--color-text-secondary); }.review-summary strong { color: var(--color-text-primary); }.action-error { color: var(--color-danger); }.candidate-list { display: grid; gap: var(--space-lg); margin: 0; padding: 0; list-style: none; }.candidate-card { padding: var(--space-lg); }.candidate-heading { display: flex; justify-content: space-between; gap: var(--space-md); align-items: baseline; }.candidate-heading h2 { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-lg); }.candidate-heading span, .muted { color: var(--color-text-secondary); font-size: var(--font-size-sm); }.candidate-card > label { display: grid; gap: var(--space-xs); margin-top: var(--space-md); color: var(--color-text-primary); font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); }.candidate-card textarea, .candidate-card input { width: 100%; box-sizing: border-box; border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 9px; color: var(--color-text-regular); font: inherit; font-weight: var(--font-weight-normal); }.candidate-card textarea { min-height: 96px; resize: vertical; }.candidate-card > .secondary-button { margin-top: var(--space-md); } fieldset { display: grid; gap: var(--space-sm); margin: var(--space-lg) 0 0; padding: var(--space-md); border: 1px solid var(--color-border-light); border-radius: var(--radius-md); } legend { color: var(--color-text-primary); font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); }.suggestion { display: flex; gap: var(--space-sm); align-items: flex-start; padding: var(--space-sm); border-radius: var(--radius-md); background: var(--color-bg-secondary); cursor: pointer; }.suggestion > span, .suggestion-options { display: grid; gap: 3px; color: var(--color-text-regular); font-size: var(--font-size-sm); }.suggestion strong { color: var(--color-primary-dark); }.suggestion-options { margin-top: var(--space-xs); color: var(--color-text-secondary); }.confirm-card { display: flex; justify-content: space-between; gap: var(--space-md); align-items: center; margin-top: var(--space-lg); padding: var(--space-lg); }.confirm-card p { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-sm); line-height: 1.6; }.confirm-card div { display: flex; flex-wrap: wrap; gap: var(--space-sm); flex: 0 0 auto; } @media (max-width: 640px) { .candidate-card, .state-card, .confirm-card { padding: var(--space-md); }.state-card, .review-summary, .confirm-card { align-items: stretch; flex-direction: column; }.confirm-card div { display: grid; }.confirm-card button { width: 100%; }.candidate-heading { align-items: flex-start; flex-direction: column; } }
</style>
