<template>
<div class="five-step-page" v-if="progress">
  <header v-if="progress.currentStep !== 2" class="fs-hero">
    <div class="fs-hero-sun" aria-hidden="true"></div><div class="fs-hero-field" aria-hidden="true"></div>
    <div class="fs-hero-copy">
      <button class="fs-back mobile-back-icon" aria-label="返回课程目录" @click="goBack">← 返回课程目录</button>
      <div class="fs-title"><h2>{{ progress.lessonTitle }}</h2><span class="fs-attempt">第 {{ progress.attempt }} 轮学习</span></div>
    </div>
    <div class="fs-lesson-meta"><span>本课 5 步</span><span>进行到 {{ progress.currentStep }} / 5</span></div>
  </header>

  <ol v-if="progress.currentStep !== 2" class="fs-progress" aria-label="五步学习进度">
    <li v-for="item in progress.steps" :key="item.step" :class="['fs-step-chip', item.status, { current: item.step === progress.currentStep && progress.state === 'active' }]">
      <span class="fs-step-no">{{ item.step }}</span><span class="fs-step-name">{{ item.title }}</span><span class="fs-step-state">{{ stateLabel(item.status) }}</span>
    </li>
  </ol>

  <section class="fs-panel" v-if="progress.state === 'completed'">
    <h3>本课学习完成</h3><p>五个步骤全部完成，完成时间 {{ new Date(progress.completedAt || '').toLocaleString() }}。</p>
  </section>

  <section class="fs-panel" v-else-if="progress.currentStep === 1">
    <h3>课前小测</h3>
    <p class="fs-hint" v-if="progress.preClassReason === 'first_learning'">首次学习，暂无可复习内容。可以直接进入引导学习。</p>
    <template v-if="progress.preClassReason === 'first_learning'"><button class="fs-primary" @click="markNotApplicable" :disabled="busy">开始引导学习</button></template>
    <template v-else>
      <p class="fs-hint">先完成 3 道复习小测（2 道选择 + 1 道填空），回顾同课程上次学习内容。答错也可以继续学习。</p>
      <button v-if="!assessment" class="fs-primary" @click="startPreClass" :disabled="busy">开始课前小测</button>
      <QuizFlow v-else :assessment="assessment" :finished="quizFinished" @submitted="onQuizSubmitted" @done="finishQuiz" />
      <button v-if="quizFinished" class="fs-primary" @click="completeStep(1)" :disabled="busy">进入引导学习</button>
    </template>
  </section>

  <section class="fs-panel fs-guided-panel" v-else-if="progress.currentStep === 2">
    <header class="fs-guided-head"><button class="fs-thread-back mobile-back-icon" aria-label="返回课程" type="button" @click="goBack">← 返回课程</button><span>{{ progress.lessonTitle }}<template v-if="currentGuidedRelation"> · {{ currentGuidedRelation.name }}</template></span><small v-if="guidedProgress.length">{{ guidedProgress.filter(item => item.passed).length }} / {{ guidedProgress.length }}</small></header>
    <section v-if="!guidedRelations.length" class="fs-coach-thread fs-coach-pending" aria-label="与 AI 学习教练的对话">
      <div class="fs-messages fs-conversation" role="log" aria-label="学习对话">
        <article class="fs-message fs-message-coach" role="status"><div class="fs-coach-avatar" aria-hidden="true">AI</div><div class="fs-bubble"><p class="fs-message-name">AI 学习教练</p><p>{{ busy ? '正在准备第一个问题……' : '这节课的引导问题还没有准备好。' }}</p></div></article>
      </div>
      <div v-if="!busy" class="fs-coach-compose"><button class="fs-text-button fs-retry" type="button" @click="guard(loadGuidedRelations)">重新准备问题</button></div>
    </section>
    <template v-else>
      <template v-if="currentGuidedRelation">
          <section class="fs-coach-thread" aria-label="与 AI 学习教练的对话">
            <div class="fs-messages fs-conversation" role="log" aria-label="学习对话">
            <template v-for="item in currentGuidedTimeline" :key="item.id">
              <template v-if="item.kind === 'turn'">
                <article class="fs-message fs-message-student"><div class="fs-bubble"><p>{{ item.turn.message }}</p></div></article>
                <article class="fs-message fs-message-coach"><div class="fs-coach-avatar" aria-hidden="true">AI</div><div class="fs-bubble"><p class="fs-message-name">AI 学习教练</p><div class="fs-rich" v-html="renderRichMarkdown(item.turn.feedback)" /></div></article>
              </template>
              <template v-else>
                <article class="fs-message fs-message-coach fs-guided-prompt"><div class="fs-coach-avatar" aria-hidden="true">AI</div><div class="fs-bubble"><p class="fs-message-name">AI 学习教练</p><div class="fs-rich" v-html="renderRichMarkdown(item.explanation.prompt)" /></div></article>
                <article class="fs-message fs-message-coach fs-guided-explanation"><div class="fs-coach-avatar" aria-hidden="true">AI</div><div class="fs-bubble"><p class="fs-message-name">AI 学习教练</p><p class="fs-coach-lead">我们先把这一步想清楚。</p><div class="fs-rich" v-html="renderRichMarkdown(item.explanation.teaching)" /><div class="fs-example"><p class="fs-example-label">例子</p><div class="fs-rich" v-html="renderRichMarkdown(item.explanation.example)" /></div></div></article>
              </template>
            </template>
            <article v-if="!currentGuidedExplanation" class="fs-message fs-message-coach fs-guided-prompt"><div class="fs-coach-avatar" aria-hidden="true">AI</div><div class="fs-bubble"><p class="fs-message-name">AI 学习教练</p><div class="fs-rich" v-html="renderRichMarkdown(currentGuidedPrompt)" /><button class="fs-text-button" type="button" :disabled="busy" @click="showGuidedExplanation">看讲解</button></div></article>
            <article v-if="busy" class="fs-message fs-message-coach" role="status"><div class="fs-coach-avatar" aria-hidden="true">AI</div><div class="fs-bubble fs-typing">AI 教练正在阅读你的回答……</div></article>
            <div ref="conversationEnd" aria-hidden="true"></div>
            </div>
            <form class="fs-coach-compose" @submit.prevent="submitGuidedTurn">
              <label class="fs-sr-only" for="guided-answer">输入你的回答</label>
              <div class="fs-quick-actions"><button class="fs-text-button" type="button" @click="askForHelp" :disabled="busy">给点提示</button></div>
              <div class="fs-input-row"><textarea id="guided-answer" ref="guidedComposer" v-model="guidedAnswer" rows="1" maxlength="2000" placeholder="说说你的想法…" :disabled="busy" title="回车发送，Shift + 回车换行" @input="resizeGuidedComposer" @keydown.enter.exact.prevent="submitGuidedTurn" /><button class="fs-primary" type="submit" :disabled="busy || !guidedAnswer.trim()">{{ busy ? '回应中' : '发送' }}</button></div>
            </form>
          </section>
      </template>
      <template v-else>
        <p class="fs-success">本课知识点的理解与应用任务已完成。</p>
        <details class="fs-history"><summary>回顾本课学习内容</summary><article v-for="point in guidedRelations" :key="point.knowledgePointId"><h4>{{ point.name }}</h4><p v-if="hasGuidedExplanation(point.knowledgePointId)" class="fs-history-note">本次会话已查看讲解。</p><div class="fs-rich" v-html="renderRichMarkdown(point.teaching)" /><div class="fs-rich" v-html="renderRichMarkdown(point.example)" /></article></details>
        <div v-if="guidedFeedback" class="fs-rich" v-html="renderRichMarkdown(guidedFeedback)" />
        <button class="fs-primary" @click="completeStep(2)" :disabled="busy || !guidedReadyToAdvance">进入题型归纳</button>
      </template>
    </template>
  </section>

  <section class="fs-panel" v-else-if="progress.currentStep === 3">
    <h3>题型归纳</h3>
    <button v-if="!typeSummary" class="fs-primary" @click="loadTypeSummary" :disabled="busy">查看本课题型归纳</button>
    <div v-else class="fs-summary">
      <article v-for="item in typeSummary.types" :key="item.type" class="fs-summary-item">
        <h4>{{ typeLabel(item.type) }} · {{ item.count }} 题</h4>
        <p><strong>典型例题：</strong>{{ item.exampleStem || '题库待准备' }}</p>
        <p><strong>分步提示：</strong>先圈出题干中的条件和目标，再按知识点关系组织步骤。</p>
        <p><strong>完整解析：</strong>{{ item.exampleAnalysis || '题库待准备' }}</p>
        <p><strong>易错点提醒：</strong>核对单位、条件与每一步结论是否对应。</p>
      </article>
      <button class="fs-primary" @click="completeStep(3)" :disabled="busy">开始课后小测</button>
    </div>
  </section>

  <section class="fs-panel" v-else-if="progress.currentStep === 4">
    <h3>课后小测</h3>
    <p class="fs-hint">从本课固定题库取 3–5 题，不重复本轮课前小测题目。错题订正通过后才能进入反思。</p>
    <button v-if="!assessment" class="fs-primary" @click="startPostClass" :disabled="busy">开始课后小测</button>
    <template v-else>
      <QuizFlow :assessment="assessment" :finished="quizFinished" @submitted="onQuizSubmitted" @done="finishQuiz" />
      <div v-if="quizFinished" class="fs-actions">
        <p v-if="pendingWritten" class="fs-warning">简答题尚待判定。</p>
        <button v-if="pendingWritten" class="fs-secondary" @click="rubricReview" :disabled="busy">AI 判定简答题</button>
        <p v-if="hasIncorrect" class="fs-warning">有错题待订正，请到 <RouterLink to="/student/wrong-book" class="fs-link">错题本</RouterLink> 完成补讲与订正后，再回到这里继续。</p>
        <button class="fs-primary" @click="completeStep(4)" :disabled="busy">进入反思复盘</button>
      </div>
    </template>
  </section>

  <section class="fs-panel" v-else>
    <h3>反思复盘</h3><p class="fs-hint">写下卡点、易错点和下一次行动，形成完整闭环。</p>
    <label class="fs-label">这一课我卡在哪里？</label><textarea v-model="stuckPoints" rows="3" maxlength="2000" placeholder="还不确定的知识或步骤……" />
    <label class="fs-label">我容易在什么地方出错？</label><textarea v-model="errorPatterns" rows="3" maxlength="2000" placeholder="容易遗漏的条件、计算或书写问题……" />
    <label class="fs-label">下一次我要怎么做？</label><textarea v-model="nextAction" rows="3" maxlength="2000" placeholder="下一次具体采取的行动……" />
    <button class="fs-primary" @click="saveReflectionThenComplete" :disabled="busy || !stuckPoints.trim() || !errorPatterns.trim() || !nextAction.trim()">保存反思并完成本课</button>
  </section>

  <p v-if="error" class="fs-error">{{ error }}</p>
</div>
<div v-else class="five-step-page"><p class="fs-hint">{{ error || '加载中……' }}</p></div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { lessonFiveStepApi, type GuidedLessonHistory, type GuidedLessonPoint, type GuidedLessonProgress, type LessonQuestionTypeSummary } from '@/api/lesson-five-step'
import { learningAssessmentApi } from '@/api/learning-assessment'
import type { LessonFiveStepProgress } from '@/modules/lesson-five-step'
import type { LearningAssessment } from '@/modules/learning-assessment'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import QuizFlow from '@/views/student/components/LessonFiveStepQuizFlow.vue'

const route = useRoute(); const router = useRouter(); const lessonRef = computed(() => String(route.params.lessonRef || ''))
const progress = ref<LessonFiveStepProgress | null>(null); const assessment = ref<LearningAssessment | null>(null)
const quizFinished = ref(false); const pendingWritten = ref(false); const hasIncorrect = ref(false)
const guidedHistory = ref<GuidedLessonHistory[]>([])
const guidedRelations = ref<GuidedLessonPoint[]>([]); const guidedProgress = ref<GuidedLessonProgress[]>([])
const guidedPointIndex = ref(0); const guidedRelationIndex = ref<0 | 1>(0); const guidedAnswer = ref(''); const guidedFeedback = ref(''); const guidedNextPrompt = ref('')
const typeSummary = ref<LessonQuestionTypeSummary | null>(null); const stuckPoints = ref(''); const errorPatterns = ref(''); const nextAction = ref('')
const busy = ref(false); const error = ref('')
const conversationEnd = ref<HTMLElement | null>(null)
const guidedComposer = ref<HTMLTextAreaElement | null>(null)
type GuidedExplanation = { id: string; knowledgePointId: number; relationIndex: 0 | 1; prompt: string; teaching: string; example: string; afterTurnCount: number }
type GuidedTimelineItem = { id: string; kind: 'turn'; turn: GuidedLessonHistory } | { id: string; kind: 'explanation'; explanation: GuidedExplanation }
const guidedExplanations = ref<GuidedExplanation[]>([])
const currentGuidedRelation = computed(() => guidedRelations.value[guidedPointIndex.value] ?? null)
const currentGuidedHistory = computed(() => currentGuidedRelation.value
  ? guidedHistory.value.filter(turn => turn.knowledgePointId === currentGuidedRelation.value?.knowledgePointId)
  : [])
const currentGuidedPrompt = computed(() => guidedNextPrompt.value || currentGuidedRelation.value?.questions[guidedRelationIndex.value] || '')
const currentGuidedExplanation = computed(() => currentGuidedRelation.value && guidedExplanations.value.find(item => item.knowledgePointId === currentGuidedRelation.value?.knowledgePointId && item.relationIndex === guidedRelationIndex.value && item.prompt === currentGuidedPrompt.value && item.afterTurnCount === currentGuidedHistory.value.length))
const currentGuidedTimeline = computed<GuidedTimelineItem[]>(() => {
  const explanations = currentGuidedRelation.value ? guidedExplanations.value.filter(item => item.knowledgePointId === currentGuidedRelation.value?.knowledgePointId) : []
  const timeline: GuidedTimelineItem[] = []
  for (let index = 0; index <= currentGuidedHistory.value.length; index++) {
    for (const explanation of explanations.filter(item => item.afterTurnCount === index)) timeline.push({ id: explanation.id, kind: 'explanation', explanation })
    const turn = currentGuidedHistory.value[index]
    if (turn) timeline.push({ id: `turn-${turn.knowledgePointId}-${index}-${turn.message}`, kind: 'turn', turn })
  }
  return timeline
})
const guidedReadyToAdvance = computed(() => guidedProgress.value.length === guidedRelations.value.length && guidedProgress.value.every(item => item.passed))

function numericId(value: string, prefix: string) { const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value); if (!match) throw new Error('ref_invalid'); return Number(match[1]) }
function stateLabel(status: string) { return status === 'completed' ? '已完成' : status === 'not_applicable' ? '不适用' : status === 'in_progress' ? '进行中' : '待开始' }
function typeLabel(type: string) { return ({ choice: '选择题', single_choice: '单选题', multiple_choice: '多选题', true_false: '判断题', fill_blank: '填空题', written_response: '简答题' } as Record<string, string>)[type] || '练习题' }

async function refresh() {
  busy.value = true
  try {
    progress.value = await lessonFiveStepApi.read(lessonRef.value); assessment.value = null; quizFinished.value = false; pendingWritten.value = false; hasIncorrect.value = false; error.value = ''
    if (progress.value.currentStep === 2) await loadGuidedRelations()
    if (progress.value.currentStep === 3) await loadTypeSummary()
  } catch (reason: any) { error.value = reason?.response?.data?.message || reason?.message || '加载失败' } finally { busy.value = false }
}
async function guard(action: () => Promise<void>) {
  busy.value = true; error.value = ''
  try { await action() } catch (reason: any) { error.value = reason?.response?.data?.message || reason?.message || '操作失败'; if (error.value.includes('刷新后重试') || error.value.includes('已更新')) await refresh() } finally { busy.value = false }
}
function markNotApplicable() { guard(async () => { if (progress.value) progress.value = await lessonFiveStepApi.markPreClassNotApplicable(lessonRef.value, progress.value.revision) }) }
function completeStep(step: number) { guard(async () => { if (!progress.value) return; progress.value = await lessonFiveStepApi.complete(lessonRef.value, step, progress.value.revision); assessment.value = null; quizFinished.value = false; if (progress.value.currentStep === 3) await loadTypeSummary() }) }
function startPreClass() { guard(async () => { if (!progress.value?.preClassKnowledgePointRef) throw new Error('课前复习知识点缺失'); assessment.value = await learningAssessmentApi.createPreClass({ lessonId: numericId(lessonRef.value, 'lesson'), knowledgePointId: numericId(progress.value.preClassKnowledgePointRef, 'knowledge-point') }) }) }
async function loadGuidedRelations() {
  if (!progress.value || progress.value.currentStep !== 2) return
  const result = await lessonFiveStepApi.guidedRelations(lessonRef.value)
  if (result.knowledgePoints.length === 0) {
    await router.replace({ name: 'StudentAiTeacher', query: { lessonRef: lessonRef.value, lessonCoach: 'five-step' } })
    return
  }
  guidedHistory.value = result.history || []; guidedRelations.value = result.knowledgePoints; guidedProgress.value = result.progress; progress.value = { ...progress.value, revision: result.revision }
  const nextPointIndex = result.progress.findIndex(item => !item.passed)
  guidedPointIndex.value = nextPointIndex < 0 ? result.knowledgePoints.length : nextPointIndex
  guidedRelationIndex.value = nextPointIndex < 0 ? 0 : result.progress[nextPointIndex].nextRelationIndex
  const last = guidedHistory.value[guidedHistory.value.length - 1]
  if (!guidedAnswer.value && last && !last.correct && !last.message.startsWith('我还不懂')) guidedAnswer.value = last.message
  guidedFeedback.value = last?.feedback || ''; guidedNextPrompt.value = last && !last.correct ? last.nextPrompt : ''
  scrollGuidedConversation()
}
function scrollGuidedConversation() { void nextTick(() => conversationEnd.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) }
function resizeGuidedComposer() { const element = guidedComposer.value; if (element) { element.style.height = 'auto'; element.style.height = Math.min(element.scrollHeight, 120) + 'px' } }
function showGuidedExplanation() {
  if (!currentGuidedRelation.value || !currentGuidedPrompt.value || currentGuidedExplanation.value) return
  const relation = currentGuidedRelation.value
  const afterTurnCount = currentGuidedHistory.value.length
  guidedExplanations.value.push({ id: `explanation-${relation.knowledgePointId}-${guidedRelationIndex.value}-${afterTurnCount}`, knowledgePointId: relation.knowledgePointId, relationIndex: guidedRelationIndex.value, prompt: currentGuidedPrompt.value, teaching: relation.teaching, example: relation.example, afterTurnCount })
  scrollGuidedConversation()
}
function hasGuidedExplanation(knowledgePointId: number) { return guidedExplanations.value.some(item => item.knowledgePointId === knowledgePointId) }
function askForHelp() { sendGuidedMessage('我还不懂，请给我一点提示。', false) }
function submitGuidedTurn() { sendGuidedMessage(guidedAnswer.value.trim(), true) }
function sendGuidedMessage(message: string, clearDraft: boolean) { if (busy.value || !message) return; guard(async () => {
  if (!progress.value || !currentGuidedRelation.value) return
  const activeKnowledgePointId = currentGuidedRelation.value.knowledgePointId
  const activeRelationIndex = guidedRelationIndex.value
  const result = await lessonFiveStepApi.guidedTurn(lessonRef.value, { knowledgePointId: activeKnowledgePointId, relationIndex: activeRelationIndex, message, expectedRevision: progress.value.revision })
  guidedHistory.value.push({ knowledgePointId: activeKnowledgePointId, relationIndex: activeRelationIndex, message, feedback: result.feedback, nextPrompt: result.nextPrompt, correct: result.correct })
  progress.value = { ...progress.value, revision: result.revision }; guidedProgress.value = [...result.progress]; guidedFeedback.value = result.feedback; guidedNextPrompt.value = result.correct ? '' : result.nextPrompt; if (clearDraft) guidedAnswer.value = ''
  const nextPointIndex = result.progress.findIndex(item => !item.passed)
  guidedPointIndex.value = nextPointIndex < 0 ? guidedRelations.value.length : nextPointIndex
  guidedRelationIndex.value = nextPointIndex < 0 ? 0 : result.progress[nextPointIndex].nextRelationIndex
  if (nextPointIndex >= guidedRelations.value.length && nextPointIndex >= 0) await loadGuidedRelations()
  if (result.correct && guidedRelationIndex.value === 0) guidedNextPrompt.value = ''
  void nextTick(resizeGuidedComposer)
  scrollGuidedConversation()
}) }
async function loadTypeSummary() { if (progress.value?.currentStep === 3) typeSummary.value = await lessonFiveStepApi.questionTypeSummary(lessonRef.value) }
function startPostClass() { guard(async () => { assessment.value = await lessonFiveStepApi.startLessonPostClass(lessonRef.value) }) }
function onQuizSubmitted(result: { writtenReviewRequired: boolean; items: Array<{ status: string }> }) { pendingWritten.value = result.writtenReviewRequired; hasIncorrect.value = result.items.some(item => item.status === 'incorrect') }
function finishQuiz() { quizFinished.value = true }
function rubricReview() { guard(async () => { if (!assessment.value) return; const result = await learningAssessmentApi.rubricReview(assessment.value.assessmentRef); pendingWritten.value = result.writtenReviewRequired; hasIncorrect.value = result.items.some(item => item.status === 'incorrect') }) }
function saveReflectionThenComplete() { guard(async () => { if (!progress.value) return; await lessonFiveStepApi.saveReflection(lessonRef.value, { stuckPoints: stuckPoints.value.trim(), errorPatterns: errorPatterns.value.trim(), nextAction: nextAction.value.trim() }); progress.value = await lessonFiveStepApi.complete(lessonRef.value, 5, progress.value.revision) }) }
function goBack() { router.push({ name: 'StudentLearningCourses' }) }
onMounted(refresh)
</script>

<style scoped>
.five-step-page { max-width: 1040px; margin: 0 auto; padding: 30px 24px 72px; color: #253425; }
.fs-header { display: flex; align-items: center; gap: 18px; margin: 0 0 20px; }.fs-back { border: 0; background: none; color: #537749; cursor: pointer; font-size: 14px; padding: 4px 0; }.fs-title { display: flex; align-items: baseline; gap: 10px; }.fs-title h2 { margin: 0; font-size: 22px; letter-spacing: -.02em; }.fs-attempt { color: #80907a; font-size: 13px; }
.fs-progress { list-style: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; padding: 6px; margin: 0 0 24px; border: 1px solid #dfe9dc; border-radius: 16px; background: rgba(255, 255, 255, .72); }.fs-step-chip { min-width: 0; min-height: 58px; padding: 10px 12px; border: 1px solid transparent; border-radius: 11px; display: grid; grid-template-columns: auto 1fr; grid-template-rows: 1fr auto; column-gap: 8px; background: transparent; }.fs-step-chip.current { border-color: #aacda0; background: #f1f8ee; box-shadow: inset 0 0 0 1px #d8ead3; }.fs-step-chip.completed { background: #f8fbf7; }.fs-step-chip.not_applicable { opacity: .62; }.fs-step-no { color: #76916d; font-size: 12px; line-height: 1.45; }.fs-step-name { align-self: center; font-size: 14px; font-weight: 650; }.fs-step-state { grid-column: 2; color: #7f8d7a; font-size: 12px; }
.fs-panel { background: #fff; border: 1px solid #e2ebe0; border-radius: 18px; padding: 26px; margin-bottom: 16px; box-shadow: 0 12px 28px rgba(71, 103, 63, .045); }.fs-panel h3 { margin: 0; font-size: 20px; letter-spacing: -.02em; }.fs-hint { color: #64705f; font-size: 14px; line-height: 1.7; }.fs-warning, .fs-error { color: #a33; font-size: 14px; }.fs-success { color: #2f6d3b; font-size: 14px; }.fs-primary, .fs-secondary { min-height: 38px; border-radius: 10px; border: 1px solid #4f7942; padding: 8px 16px; font-size: 14px; font-weight: 650; cursor: pointer; transition: background .16s ease, border-color .16s ease; }.fs-primary { background: #4f7942; color: #fff; }.fs-primary:hover:not(:disabled) { background: #426838; }.fs-secondary { background: #fff; color: #416b37; border-color: #c8dac2; }.fs-secondary:hover:not(:disabled) { border-color: #7da775; background: #f6faf4; }.fs-primary:disabled, .fs-secondary:disabled { opacity: .5; cursor: default; }.fs-actions { display: flex; align-items: center; justify-content: flex-end; gap: 10px; margin-top: 12px; flex-wrap: wrap; }
.fs-label { display: block; margin: 12px 0 6px; font-size: 14px; font-weight: 650; } textarea { width: 100%; border: 1px solid #cfddca; border-radius: 11px; padding: 11px 12px; color: #253425; font: inherit; font-size: 14px; line-height: 1.65; box-sizing: border-box; resize: vertical; outline: none; }.fs-coach-compose textarea:focus { border-color: #75a56a; box-shadow: 0 0 0 3px rgba(117, 165, 106, .15); }.fs-link { color: #4f7942; }.fs-guide-card, .fs-summary-item { border: 1px solid #dce5d8; border-radius: 12px; padding: 16px; margin: 12px 0; background: #fbfdfa; }.fs-guide-meta { color: #4f7942; font-size: 13px; margin: 0 0 8px; }.fs-guide-question { font-weight: 600; }.fs-guide-followup, .fs-feedback { color: #5b6b55; font-size: 14px; }.fs-summary-item h4 { margin: 0 0 8px; }.fs-summary-item p { font-size: 14px; white-space: pre-wrap; }
.fs-rich { line-height: 1.85; overflow-wrap: anywhere; }.fs-rich :deep(.katex-display) { overflow-x: auto; overflow-y: hidden; }.fs-history { margin: 16px 0; }.fs-history article { border-bottom: 1px solid #e3ebe0; padding: 8px 0; }
.fs-guided-panel { padding: 0; overflow: hidden; }.fs-guided-intro { display: flex; align-items: end; justify-content: space-between; gap: 20px; padding: 25px 28px 20px; border-bottom: 1px solid #e8eee6; }.fs-guided-intro .fs-hint { margin: 0; text-align: right; }.fs-eyebrow { margin: 0 0 5px; color: #5d8752; font-size: 12px; font-weight: 750; letter-spacing: .08em; }.fs-coach-empty { display: flex; align-items: flex-start; gap: 12px; margin: 20px 28px; padding: 18px; border: 1px solid #dce9d7; border-radius: 14px; background: #f7fbf5; }.fs-coach-empty p { margin: 4px 0 0; color: #5b6b55; font-size: 14px; line-height: 1.7; }.fs-coach-empty + .fs-primary { margin: 0 28px 24px; }
.fs-coach-layout { display: grid; grid-template-columns: 214px minmax(0, 1fr); }.fs-learning-rail { padding: 22px 18px; background: #f7faf5; border-right: 1px solid #e5ede2; }.fs-rail-label { margin: 0 0 13px; color: #65785f; font-size: 12px; font-weight: 750; letter-spacing: .06em; }.fs-learning-map { list-style: none; display: grid; gap: 7px; margin: 0; padding: 0; }.fs-learning-map li { display: flex; align-items: flex-start; gap: 9px; padding: 9px 8px; border-radius: 10px; color: #71806d; }.fs-learning-map li.current { color: #315f29; background: #e9f4e5; }.fs-learning-map li.passed { color: #55784c; }.fs-map-number { flex: 0 0 auto; color: #85a27d; font-size: 11px; font-weight: 750; line-height: 1.65; }.fs-learning-map strong, .fs-learning-map small { display: block; }.fs-learning-map strong { font-size: 13px; line-height: 1.45; }.fs-learning-map small { margin-top: 2px; font-size: 11px; color: #81927c; }
.fs-coach-thread { min-width: 0; padding: 23px 28px 28px; }.fs-thread-head { display: flex; align-items: baseline; gap: 9px; margin-bottom: 18px; padding-bottom: 13px; border-bottom: 1px solid #edf1eb; }.fs-thread-head span { padding: 3px 7px; border-radius: 999px; color: #4d7542; background: #ebf5e7; font-size: 11px; font-weight: 750; }.fs-thread-head strong { font-size: 15px; }
.fs-coach-avatar { flex: 0 0 auto; display: grid; place-items: center; width: 31px; height: 31px; border-radius: 10px; color: #3f7136; background: #e5f1e1; font-size: 11px; font-weight: 800; letter-spacing: -.04em; }.fs-message { display: flex; align-items: flex-start; gap: 10px; margin: 14px 0; }.fs-message-student { justify-content: flex-end; }.fs-bubble { max-width: min(85%, 620px); padding: 12px 14px; border: 1px solid #e1e9de; border-radius: 5px 13px 13px; background: #fff; font-size: 14px; box-shadow: 0 3px 10px rgba(54, 79, 48, .025); }.fs-message-student .fs-bubble { border-color: #c6dfbf; border-radius: 13px 5px 13px 13px; background: #eff8ec; }.fs-bubble p:last-child { margin-bottom: 0; }.fs-message-name { margin: 0 0 6px; color: #4b743f; font-size: 12px; font-weight: 750; }.fs-opening-message { margin-top: 0; }.fs-teaching-card { max-width: none; border-color: #d8e7d3; background: #fbfdf9; }.fs-example { margin-top: 14px; padding: 11px 12px; border-left: 3px solid #96bd8d; background: #f3f8f0; }.fs-example-label { margin: 0 0 4px; color: #527d47; font-size: 12px; font-weight: 750; }.fs-current-task { display: flex; gap: 12px; margin: 20px 0 0 41px; padding: 15px 16px; border: 1px solid #8eb985; border-radius: 13px; background: #f2f9ef; font-size: 14px; }.fs-task-kicker { margin: 0 0 6px; color: #47763b; font-size: 12px; font-weight: 750; }.fs-current-task :deep(p:last-child) { margin-bottom: 0; }.fs-typing { color: #5b6b55; }
.fs-coach-compose { margin: 22px -4px 0; padding: 16px; border: 1px solid #dfead9; border-radius: 14px; background: #fff; box-shadow: 0 8px 22px rgba(65, 99, 56, .05); }.fs-compose-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }.fs-compose-heading .fs-label { margin: 0 0 8px; }.fs-compose-heading span { color: #81907c; font-size: 12px; }.fs-coach-compose textarea { min-height: 84px; background: #fcfefb; }
@media (max-width: 760px) { .five-step-page { padding: 20px 14px 56px; }.fs-progress { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 3px; padding: 4px; }.fs-step-chip { min-height: 60px; padding: 7px 5px; display: block; }.fs-step-name { display: block; margin-top: 3px; font-size: 12px; }.fs-step-state { display: none; }.fs-guided-intro { align-items: flex-start; flex-direction: column; gap: 8px; padding: 20px 18px 16px; }.fs-guided-intro .fs-hint { text-align: left; }.fs-coach-layout { grid-template-columns: 1fr; }.fs-learning-rail { padding: 13px 18px; border-right: 0; border-bottom: 1px solid #e5ede2; }.fs-learning-map { grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); }.fs-learning-map li { padding: 7px; }.fs-coach-thread { padding: 20px 18px; }.fs-current-task { margin-left: 0; }.fs-bubble { max-width: 88%; }.fs-actions { justify-content: stretch; }.fs-actions button { flex: 1 1 auto; min-height: 42px; } }
@media (max-width: 460px) { .fs-header { align-items: flex-start; flex-direction: column; gap: 8px; }.fs-title { flex-wrap: wrap; }.fs-step-name { font-size: 11px; word-break: break-all; }.fs-step-no { font-size: 11px; }.fs-coach-empty { margin: 16px 18px; }.fs-coach-empty + .fs-primary { margin: 0 18px 18px; }.fs-compose-heading { align-items: flex-start; flex-direction: column; gap: 0; } }

/* Meadow 学生端：保留五步业务流，统一到“今日学习”页的视觉语言。 */
.five-step-page { max-width: 1200px; padding: 18px 24px 56px; color: var(--color-text-primary); }
.fs-hero { position: relative; display: flex; min-height: 112px; align-items: center; justify-content: space-between; gap: 24px; margin: 0 0 12px; padding: 18px 22px; overflow: hidden; border: 1px solid var(--color-border); border-radius: var(--radius-xl); background: var(--gradient-hero); }
.fs-hero-sun { position: absolute; top: -76px; right: 108px; width: 168px; height: 168px; border-radius: 50%; background: radial-gradient(circle at 40% 35%, #FFD76E, #FFB400 55%, #FF8A00); opacity: .28; pointer-events: none; }
.fs-hero-field { position: absolute; right: 0; bottom: 0; left: 0; height: 42px; background: radial-gradient(55% 150% at 25% 140%, rgba(124,181,24,.26), transparent 72%), radial-gradient(55% 120% at 80% 150%, rgba(140,198,63,.32), transparent 70%); pointer-events: none; }
.fs-hero-copy, .fs-lesson-meta { position: relative; z-index: 1; }.fs-hero-copy { min-width: 0; }.fs-back { display: inline-flex; align-items: center; min-height: 24px; padding: 0; color: var(--color-secondary-dark); font-size: 13px; font-weight: var(--font-weight-semibold); }.fs-back:hover { color: var(--color-brand-ink); }
.fs-title { display: flex; align-items: baseline; gap: 10px; margin-top: 4px; }.fs-title h2 { color: var(--color-brand-ink); font-size: 27px; line-height: 1.2; }.fs-attempt { color: var(--color-text-secondary); font-size: 13px; }.fs-lesson-meta { display: flex; gap: 8px; }.fs-lesson-meta span { padding: 6px 9px; color: var(--color-text-secondary); border: 1px solid rgba(223,238,203,.95); border-radius: var(--radius-sm); background: rgba(255,255,255,.78); font-size: 12px; white-space: nowrap; }
.fs-progress { gap: 0; margin: 0 0 14px; padding: 6px 10px; border-color: var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-card); }.fs-step-chip { position: relative; min-height: 42px; padding: 8px 5px; grid-template-columns: 21px minmax(0, 1fr); grid-template-rows: 1fr; align-items: center; column-gap: 6px; border-radius: var(--radius-md); }.fs-step-chip + .fs-step-chip::before { position: absolute; top: 50%; left: -1px; width: 2px; height: 14px; background: #DFEECB; content: ''; }.fs-step-chip.current { border-color: transparent; background: transparent; box-shadow: none; }.fs-step-chip.completed { background: transparent; }.fs-step-no { display: grid; width: 20px; height: 20px; place-items: center; color: #91A18B; border: 1px solid #D8E7CD; border-radius: 50%; background: #fff; font-size: 10px; font-weight: 750; line-height: 1; }.fs-step-name { color: var(--color-text-secondary); font-size: 13px; font-weight: var(--font-weight-semibold); }.fs-step-state { display: none; }.fs-step-chip.completed .fs-step-no { color: #fff; border-color: var(--color-secondary); background: var(--color-secondary); }.fs-step-chip.completed .fs-step-no::after { content: '✓'; }.fs-step-chip.completed .fs-step-no { font-size: 0; }.fs-step-chip.completed .fs-step-no::after { font-size: 12px; }.fs-step-chip.completed .fs-step-name { color: var(--color-secondary-dark); }.fs-step-chip.current .fs-step-no { color: #fff; border-color: var(--color-primary); background: var(--color-primary); }.fs-step-chip.current .fs-step-name { color: var(--color-brand-ink); }
.fs-panel { padding: 22px; border-color: var(--color-border); border-radius: var(--radius-lg); box-shadow: 0 10px 26px rgba(124,181,24,.12); }.fs-panel h3 { color: var(--color-brand-ink); font-size: 19px; }.fs-hint { color: var(--color-text-secondary); }.fs-primary, .fs-secondary { min-height: 38px; border-radius: var(--radius-md); font-weight: var(--font-weight-semibold); }.fs-primary { border-color: var(--color-primary); background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary-dark)); box-shadow: 0 6px 14px rgba(255,138,0,.22); }.fs-primary:hover:not(:disabled) { background: var(--color-primary-dark); box-shadow: 0 8px 18px rgba(255,138,0,.3); transform: translateY(-1px); }.fs-secondary { color: var(--color-secondary-dark); border-color: var(--color-border); background: #fff; }.fs-secondary:hover:not(:disabled) { color: var(--color-brand-ink); border-color: var(--color-secondary); background: var(--color-secondary-bg); }.fs-primary:active:not(:disabled), .fs-secondary:active:not(:disabled) { transform: translateY(1px); }
.fs-guided-panel { border-color: var(--color-secondary); }.fs-guided-intro { padding: 18px 22px 14px; border-bottom-color: #EAF2E1; }.fs-guided-intro .fs-hint { font-size: 13px; }.fs-eyebrow { color: var(--color-secondary-dark); letter-spacing: 0; }.fs-coach-empty { margin: 18px 22px; padding: 15px; border-color: #DDECD1; border-radius: var(--radius-md); background: var(--color-secondary-bg); }.fs-coach-empty + .fs-primary { margin: 0 22px 20px; }
.fs-coach-thread { padding: 20px 22px 22px; }.fs-thread-head { gap: 8px; margin-bottom: 15px; padding-bottom: 12px; border-bottom-color: #EAF2E1; }.fs-thread-head span { color: var(--color-secondary-dark); background: var(--color-secondary-bg); }.fs-thread-head strong { color: var(--color-text-primary); }.fs-thread-head small { color: var(--color-text-secondary); font-size: 12px; }
.fs-coach-avatar { color: var(--color-brand-blue-dark); background: var(--color-brand-blue-bg); }.fs-message { margin: 12px 0; }.fs-bubble { border-color: #DDECD1; box-shadow: none; color: var(--color-text-primary); }.fs-message-student .fs-bubble { border-color: #CDE5C5; background: var(--color-secondary-bg); }.fs-message-name { color: var(--color-brand-blue-dark); }.fs-message-student .fs-message-name { color: var(--color-secondary-dark); }.fs-teaching-card { border-color: #DDECD1; background: #fff; }.fs-example { border-left-color: #96BD8D; background: #F3F8F0; }.fs-example-label, .fs-task-kicker { color: var(--color-secondary-dark); }.fs-current-task { margin-top: 16px; border-color: #FFE0A0; border-radius: var(--radius-md); background: #FFF9EB; }.fs-coach-compose { margin: 16px 0 0; border-color: #DDECD1; border-radius: var(--radius-md); box-shadow: none; }.fs-coach-compose textarea { border-color: #D8E7CD; background: #FCFEFB; }.fs-coach-compose textarea:focus { border-color: var(--color-brand-blue); box-shadow: 0 0 0 3px rgb(57 123 62 / .12); }.fs-compose-heading span { color: var(--color-text-secondary); }
.fs-summary-item { border-color: #DDECD1; border-radius: var(--radius-md); background: #FCFEFB; }.fs-summary-item h4 { color: var(--color-brand-ink); }.fs-link { color: var(--color-secondary-dark); }
.fs-current-task { gap: 10px; margin: 12px 0 0; padding: 0; border: 0; border-radius: 0; background: transparent; font-size: 14px; }.fs-current-task .fs-bubble { max-width: min(85%, 620px); }.fs-coach-compose { padding: 10px; }.fs-coach-compose textarea { min-height: 54px; }.fs-text-button { min-height: 32px; padding: 0 8px; color: var(--color-secondary-dark); border: 0; border-radius: var(--radius-sm); background: transparent; font: inherit; font-size: 12px; cursor: pointer; }.fs-text-button:hover:not(:disabled) { color: var(--color-brand-ink); background: var(--color-secondary-bg); }.fs-text-button:disabled { opacity: .5; cursor: default; }
@media (max-width: 760px) { .five-step-page { padding: 16px 14px 48px; }.fs-hero { min-height: auto; align-items: flex-start; flex-direction: column; gap: 12px; padding: 18px; border-radius: var(--radius-lg); }.fs-hero-sun { top: -86px; right: -24px; }.fs-lesson-meta { flex-wrap: wrap; }.fs-progress { overflow-x: auto; grid-template-columns: repeat(5, minmax(88px, 1fr)); }.fs-step-chip { min-height: 38px; }.fs-guided-intro { padding: 18px; }.fs-coach-thread { padding: 18px; }.fs-current-task { margin-left: 0; } }
@media (max-width: 460px) { .fs-title { align-items: flex-start; flex-direction: column; gap: 2px; }.fs-title h2 { font-size: 23px; }.fs-panel { padding: 18px; }.fs-lesson-meta span { font-size: 11px; }.fs-thread-head { align-items: flex-start; flex-wrap: wrap; }.fs-coach-empty { margin: 16px 18px; }.fs-coach-empty + .fs-primary { margin: 0 18px 18px; } }
.five-step-page { max-width: none; width: 100%; box-sizing: border-box; padding: 0; }
.fs-hero { min-height: 0; padding: 12px 18px; }
.fs-title h2 { font-size: 23px; }
.fs-guided-panel { padding: 0; }
.fs-coach-thread { display: flex; flex-direction: column; height: max(360px, calc(100dvh - 340px)); padding: 0; }
.fs-thread-head { flex-shrink: 0; padding: 10px 18px; margin: 0; }
.fs-messages { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 18px; overscroll-behavior: contain; }
.fs-coach-compose { flex-shrink: 0; margin: 0; border: 0; border-top: 1px solid var(--color-border); border-radius: 0; padding: 10px 18px; }
.fs-coach-compose textarea { resize: none; }
.fs-primary { color: var(--color-text-primary); }
</style>

<style scoped>
/* 复用错题本的单列对话流：进入即对话，讲解也作为教练消息出现。 */
.fs-hero { background: var(--color-bg-card); border-radius: 12px; padding: 10px 16px; }
.fs-hero-sun, .fs-hero-field { display: none; }
.fs-title h2 { font-size: 20px; }
.fs-progress { padding: 3px 8px; border-radius: 10px; }
.fs-guided-panel { overflow: hidden; padding: 0; border-color: var(--color-border); border-radius: 12px; background: #fff; box-shadow: none; }
.fs-coach-pending .fs-messages { min-height: 116px; }
.fs-coach-pending .fs-coach-compose { padding: 10px 18px; }
.fs-retry { margin: 0; color: #557448; border-color: #d3e2c6; background: #fff; }
.fs-coach-thread { display: block; height: auto; min-height: 0; padding: 0; }
.fs-guided-head { display: flex; align-items: center; gap: 10px; min-height: 48px; margin: 0; padding: 0 18px; border-bottom: 1px solid #e5ecdf; }
.fs-thread-back { flex: 0 0 auto; min-height: 44px; padding: 0; color: #58784a; border: 0; background: transparent; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.fs-thread-back:hover { color: #365d2d; }
.fs-guided-head span, .fs-guided-head small { color: #7b9072; font-size: 12px; }
.fs-guided-head span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fs-guided-head small { flex: 0 0 auto; }
.fs-messages, .fs-conversation { display: block; min-height: 0; overflow: visible; padding: 18px clamp(16px, 3vw, 40px); background: #fff; scrollbar-width: thin; }
.fs-message { display: flex; width: 100%; max-width: 720px; box-sizing: border-box; align-items: flex-start; gap: 10px; margin: 0 0 14px; color: #34432e; font-size: 15px; line-height: 1.7; }
.fs-coach-avatar { display: grid; flex: 0 0 auto; width: 32px; height: 32px; place-items: center; color: #5c853b; border-radius: 10px; background: #edf6e4; font-size: 11px; font-weight: 800; }
.fs-bubble { max-width: min(85%, 640px); padding: 11px 13px; color: #34432e; border: 1px solid #dfe9d8; border-radius: 4px 13px 13px; background: #fff; box-shadow: none; }
.fs-message-name { margin: 0 0 5px; color: #527d47; font-size: 12px; font-weight: 750; }
.fs-bubble p:last-child { margin-bottom: 0; }
.fs-example { margin-top: 10px; padding: 10px 12px; border-left: 3px solid #95ba77; background: #f2f7ec; }
.fs-example-label { margin: 0 0 4px; color: #557b45; font-size: 12px; font-weight: 750; }
.fs-coach-lead { margin: 0 0 8px; color: #5b6f51; }
.fs-message-student { width: auto; max-width: min(88%, 640px); margin-left: auto; padding: 0; border-radius: 12px 12px 2px 12px; background: #f1f5e8; }
.fs-message-student .fs-bubble { max-width: none; padding: 11px 14px; border: 0; border-radius: inherit; background: transparent; }
.fs-guided-prompt .fs-bubble { border-color: #d9e8cb; background: #fbfef8; }
.fs-typing { color: #68775c; }
.fs-coach-compose { display: block; margin: 0; padding: 10px 18px; border: 0; border-top: 1px solid #e5ecdf; border-radius: 0; background: #fcfdf9; box-shadow: none; }
.fs-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.fs-quick-actions { display: flex; gap: 6px; margin: 0 0 6px; }
.fs-text-button { min-height: 44px; padding: 0 12px; color: #58784a; border: 1px solid #d9e6ce; border-radius: 999px; background: #f8fbf5; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
.fs-text-button:hover:not(:disabled) { color: #365d2d; background: #edf2e4; }
.fs-text-button:disabled { opacity: .5; cursor: default; }
.fs-input-row { display: flex; align-items: center; gap: 6px; min-height: 48px; padding: 4px; border: 1px solid #bcd3aa; border-radius: 10px; background: #fff; }
.fs-input-row:focus-within { border-color: #6b9d47; box-shadow: 0 0 0 3px rgb(107 157 71 / 12%); }
.fs-input-row textarea { flex: 1; min-width: 0; min-height: 40px; max-height: 120px; padding: 9px 4px; border: 0; background: transparent; resize: none; }
.fs-input-row textarea:focus { box-shadow: none; }
.fs-input-row .fs-primary { min-height: 40px; padding: 8px 16px; border: 0; background: #bf6000; color: #fff; box-shadow: none; }
@media(max-width:560px) { .fs-conversation { padding: 16px 14px; }.fs-message { font-size: 14px; }.fs-bubble { max-width: calc(100% - 42px); }.fs-message-student { max-width: 88%; }.fs-coach-compose { padding: 10px 14px; }.fs-input-row .fs-primary { padding: 8px 12px; } }
</style>
