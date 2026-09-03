<template>
  <section class="assessment-answer-card" aria-label="可保存答题卡">
    <header class="assessment-heading">
      <div>
        <p class="eyebrow">题库作答</p>
        <h2>{{ title }}</h2>
        <p v-if="description">{{ description }}</p>
      </div>
      <button type="button" class="back-button" @click="emit('close')">返回学习</button>
    </header>

    <section v-if="state === 'loading'" class="assessment-state" aria-busy="true">正在读取答题卡…</section>
    <section v-else-if="state === 'failed'" class="assessment-state" role="status">
      <h3>暂时无法打开答题卡</h3>
      <p>{{ errorMessage }}</p>
      <button type="button" class="secondary-button" @click="load">重新尝试</button>
    </section>

    <template v-else-if="assessment">
      <div class="assessment-summary">
        <strong>{{ assessment.questions.length }} 道题</strong>
        <span>已作答 {{ answeredCount }} / {{ assessment.questions.length }}</span>
        <span>{{ assessment.questions[0]?.sourceLabel || '课程题库' }}</span>
      </div>
      <nav class="question-nav" aria-label="题目导航">
        <button v-for="(_, index) in assessment.questions" :key="index" type="button" :class="{ answered: answerFor(index).trim() }" @click="scrollToQuestion(index)">第 {{ index + 1 }} 题</button>
      </nav>

      <div class="question-list">
        <article v-for="(question, index) in assessment.questions" :id="`assessment-question-${index}`" :key="question.questionRef" class="question-card">
          <div class="question-meta">第 {{ index + 1 }} 题 · {{ typeLabel(question.type) }}</div>
          <h3>{{ question.stem }}</h3>
          <div v-if="isChoice(question.type)" class="option-list" :class="{ multiple: question.type === 'multiple_choice' }">
            <button v-for="option in question.options" :key="option.label" type="button" class="option" :class="{ selected: choiceSelected(index, option.label) }" :disabled="assessment.state === 'completed'" @click="toggleChoice(index, question.type, option.label)">
              <span>{{ option.label }}</span><span>{{ option.content }}</span>
            </button>
          </div>
          <input v-else-if="question.type === 'fill_blank'" v-model="answers[index]" class="answer-input" :disabled="assessment.state === 'completed'" placeholder="请输入答案" @blur="saveDraft" />
          <textarea v-else v-model="answers[index]" class="answer-textarea" :disabled="assessment.state === 'completed'" maxlength="20000" placeholder="写出公式、推导或计算过程" @blur="saveDraft" />

          <section v-if="resultFor(question.questionRef)" class="review-card" :class="resultFor(question.questionRef)?.status">
            <strong>{{ reviewTitle(resultFor(question.questionRef)?.status) }}</strong>
            <p v-if="resultFor(question.questionRef)?.status === 'incorrect'">正确答案：{{ resultFor(question.questionRef)?.correctAnswer }}</p>
            <p v-if="resultFor(question.questionRef)?.status === 'pending_rubric_review'">已保存你的解题过程，老师会结合过程给出针对性反馈。</p>
          </section>
        </article>
      </div>

      <footer v-if="assessment.state === 'in_progress'" class="submit-bar">
        <div><span>还有 {{ assessment.questions.length - answeredCount }} 题未作答</span><p v-if="submissionError" class="submit-error">{{ submissionError }}</p></div>
        <button type="button" class="primary-button" :disabled="answeredCount !== assessment.questions.length || submitting" @click="submit">{{ submitting ? '批改中…' : '提交并批改' }}</button>
      </footer>
      <section v-else-if="assessment.outcome" class="assessment-result">
        <p class="eyebrow">本次测试结果</p>
        <h3>客观题答对 {{ assessment.outcome.objectiveScore }}</h3>
        <p v-if="incorrectCount">有 {{ incorrectCount }} 道客观题需要复盘。返回学习后，老师会读取本次结果并继续引导。</p>
        <p v-else>客观题掌握良好，继续完成本课的归纳和反思吧。</p>
        <p v-if="assessment.outcome.writtenReviewRequired">解答题已保存，等待过程性批改。</p>
        <button v-if="completionActionLabel" type="button" class="primary-button completion-button" @click="emit('continue')">{{ completionActionLabel }}</button>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { learningAssessmentApi } from '@/api/learning-assessment'
import { type LearningAssessment, type LearningAssessmentQuestionType } from '@/modules/learning-assessment'

const props = defineProps<{ assessmentRef: string; title: string; description?: string; completionActionLabel?: string }>()
const emit = defineEmits<{ close: []; completed: [assessmentRef: string]; continue: [] }>()
const state = ref<'loading' | 'ready' | 'failed'>('loading')
const assessment = ref<LearningAssessment>()
const answers = ref<string[]>([])
const submitting = ref(false)
const errorMessage = ref('')
const submissionError = ref('')
const answeredCount = computed(() => assessment.value ? assessment.value.questions.filter((_, index) => answerFor(index).trim()).length : 0)
const incorrectCount = computed(() => assessment.value?.outcome?.items.filter(item => item.status === 'incorrect').length || 0)
let loadRun = 0
type DraftQueue = {
  revision: number
  savedRevision: number
  answers: Array<{ questionRef: string; answer: string }>
  saving?: Promise<void>
}
const draftQueues = new Map<string, DraftQueue>()

function answerFor(index: number) { return answers.value[index] || '' }
function isChoice(type: LearningAssessmentQuestionType) { return ['choice', 'single_choice', 'multiple_choice', 'true_false'].includes(type) }
function typeLabel(type: LearningAssessmentQuestionType) { return ({ choice: '选择题', single_choice: '选择题', multiple_choice: '多选题', true_false: '判断题', fill_blank: '填空题', written_response: '解答题' })[type] }
function choiceSelected(index: number, label: string) { return assessment.value?.questions[index]?.type === 'multiple_choice' ? answerFor(index).split(',').includes(label) : answerFor(index) === label }
function toggleChoice(index: number, type: LearningAssessmentQuestionType, label: string) {
  if (assessment.value?.state === 'completed') return
  if (type !== 'multiple_choice') { answers.value[index] = label; answers.value = [...answers.value]; void saveDraft(); return }
  const selected = answerFor(index).split(',').filter(Boolean)
  const current = selected.indexOf(label)
  if (current >= 0) selected.splice(current, 1)
  else selected.push(label)
  answers.value[index] = selected.join(',')
  answers.value = [...answers.value]
  void saveDraft()
}
function scrollToQuestion(index: number) { document.getElementById(`assessment-question-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
function resultFor(questionRef: string) { return assessment.value?.outcome?.items.find(item => item.questionRef === questionRef) }
function reviewTitle(status: 'correct' | 'incorrect' | 'pending_rubric_review' | undefined) { return status === 'correct' ? '✓ 回答正确' : status === 'pending_rubric_review' ? '已提交过程，等待批改' : '需要复盘' }
function hydrateAnswers(next: LearningAssessment) {
  const restored = new Map((next.answers || []).map(answer => [answer.questionRef, answer.answer]))
  answers.value = next.questions.map(question => restored.get(question.questionRef) || '')
}
async function load() {
  const run = ++loadRun
  state.value = 'loading'; errorMessage.value = ''; submissionError.value = ''
  assessment.value = undefined
  answers.value = []
  try {
    const next = await learningAssessmentApi.read(props.assessmentRef)
    if (run !== loadRun) return
    assessment.value = next
    hydrateAnswers(next)
    state.value = 'ready'
  } catch (error: any) {
    if (run !== loadRun) return
    errorMessage.value = error?.response?.data?.message || error?.message || '答题卡暂时无法读取，请稍后重试。'
    state.value = 'failed'
  }
}
async function saveDraft() {
  const current = assessment.value
  if (!current || current.state !== 'in_progress') return
  const assessmentRef = current.assessmentRef
  const queue = draftQueues.get(assessmentRef) || { revision: 0, savedRevision: 0, answers: [] }
  queue.revision += 1
  queue.answers = current.questions.map((question, index) => ({ questionRef: question.questionRef, answer: answerFor(index).trim() })).filter(answer => answer.answer)
  draftQueues.set(assessmentRef, queue)
  if (!queue.saving) queue.saving = flushDrafts(assessmentRef, queue).finally(() => { queue.saving = undefined })
  return queue.saving
}
async function flushDrafts(assessmentRef: string, queue: DraftQueue) {
  while (queue.savedRevision < queue.revision) {
    const revision = queue.revision
    try {
      const saved = await learningAssessmentApi.saveDraft(assessmentRef, queue.answers)
      if (assessment.value?.assessmentRef === assessmentRef && assessment.value.state === 'in_progress') assessment.value = saved
      queue.savedRevision = revision
    } catch {
      // The answer remains on screen; a later edit or the final submit retries the same snapshot.
      return
    }
  }
}
async function submit() {
  const current = assessment.value
  if (!current || current.state !== 'in_progress' || answeredCount.value !== current.questions.length || submitting.value) return
  submitting.value = true; submissionError.value = ''
  try {
    await saveDraft()
    if (assessment.value?.assessmentRef !== current.assessmentRef) return
    const result = await learningAssessmentApi.submit(current.assessmentRef, current.questions.map((question, index) => ({ questionRef: question.questionRef, answer: answerFor(index) })))
    assessment.value = Object.freeze({ ...current, state: 'completed', outcome: result })
    emit('completed', current.assessmentRef)
  } catch (error: any) {
    submissionError.value = error?.response?.data?.message || error?.message || '提交失败，请重试。'
  } finally { submitting.value = false }
}

watch(() => props.assessmentRef, () => { void load() }, { immediate: true })
</script>

<style scoped>
.assessment-answer-card { min-height: 0; overflow: auto; padding: 24px clamp(16px, 4vw, 48px) 34px; background: #f8fcf4; }.assessment-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; max-width: 920px; margin: 0 auto 18px; }.assessment-heading h2,.assessment-heading p,.assessment-state h3,.assessment-state p,.question-card h3,.assessment-result h3,.assessment-result p { margin: 0; }.assessment-heading h2 { color: #294326; font-size: 24px; line-height: 1.4; }.assessment-heading p:not(.eyebrow) { margin-top: 6px; color: #70846a; }.eyebrow,.question-meta { color: #63942a; font-size: 13px; font-weight: 800; }.back-button,.secondary-button,.primary-button { min-height: 38px; border-radius: 10px; padding: 8px 13px; font: inherit; font-weight: 800; cursor: pointer; }.back-button,.secondary-button { border: 1px solid #cde1bc; background: #fff; color: #46752b; }.primary-button { border: 0; background: #5e971f; color: #fff; }.primary-button:disabled { cursor: not-allowed; opacity: .52; }.assessment-state,.assessment-summary,.question-nav,.question-list,.submit-bar,.assessment-result { max-width: 920px; margin-left: auto; margin-right: auto; }.assessment-state,.assessment-result { border: 1px solid #d8e9ca; border-radius: 16px; padding: 24px; background: #fff; color: #5d7357; }.assessment-state h3,.assessment-result h3 { color: #294326; font-size: 20px; }.assessment-state p { margin: 8px 0 18px; line-height: 1.65; }.assessment-summary { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; border: 1px solid #d8e9ca; border-radius: 12px; padding: 12px 16px; background: #fff; color: #6e8567; }.assessment-summary strong { color: #335a28; }.question-nav { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }.question-nav button { border: 1px solid #d6e5ca; border-radius: 8px; padding: 7px 10px; background: #fff; color: #6e8567; cursor: pointer; }.question-nav button.answered { border-color: #85b95b; background: #eff8e5; color: #477a20; }.question-list { display: grid; gap: 14px; margin-top: 14px; }.question-card { scroll-margin-top: 16px; border: 1px solid #d8e9ca; border-radius: 16px; padding: 22px; background: #fff; }.question-card h3 { margin-top: 8px; color: #294326; font-size: 18px; line-height: 1.6; white-space: pre-wrap; }.option-list { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }.option { display: inline-grid; grid-template-columns: auto auto; gap: 8px; align-items: center; min-width: 96px; border: 1px solid #d6e5ca; border-radius: 12px; padding: 11px 14px; background: #fff; color: #365a30; text-align: left; font: inherit; cursor: pointer; }.option > span:first-child { color: #609222; font-weight: 800; }.option.selected { border-color: #eea03c; background: #fff7e9; color: #995a0d; }.option.selected > span:first-child { color: #ba6900; }.option:disabled { cursor: default; }.answer-input,.answer-textarea { box-sizing: border-box; display: block; width: min(680px, 100%); margin-top: 18px; border: 1px solid #cfe1c1; border-radius: 10px; padding: 12px; color: #294326; font: inherit; }.answer-textarea { min-height: 138px; resize: vertical; }.review-card { margin-top: 16px; border: 1px solid #b9dca0; border-radius: 10px; padding: 12px; background: #f6fced; color: #466c31; }.review-card.incorrect { border-color: #f2bd70; background: #fff6e7; color: #7a5b20; }.review-card.pending_rubric_review { border-color: #b9d1e5; background: #f3f9ff; color: #35617e; }.review-card p { margin: 6px 0 0; line-height: 1.55; }.submit-bar { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-top: 16px; border: 1px solid #d8e9ca; border-radius: 13px; padding: 12px 15px; background: #fffffff2; box-shadow: 0 -8px 22px #42712910; color: #6e8567; }.submit-error { margin: 5px 0 0; color: #a9531a; }.assessment-result { margin-top: 18px; }.assessment-result p:not(.eyebrow) { margin-top: 8px; line-height: 1.6; color: #60765a; }.completion-button { margin-top: 16px; } @media (max-width: 640px) { .assessment-answer-card { padding: 16px; }.assessment-heading,.submit-bar { align-items: stretch; flex-direction: column; }.back-button,.primary-button,.secondary-button { width: 100%; }.question-card { padding: 17px; }.assessment-heading h2 { font-size: 21px; } }
</style>
