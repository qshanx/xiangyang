<template>
<div class="five-step-page" v-if="progress">
  <header class="fs-header">
    <button class="fs-back" @click="goBack">← 返回课程</button>
    <div class="fs-title"><h2>{{ progress.lessonTitle }}</h2><span class="fs-attempt">第 {{ progress.attempt }} 轮</span></div>
  </header>

  <ol class="fs-progress" aria-label="五步学习进度">
    <li v-for="item in progress.steps" :key="item.step" :class="['fs-step-chip', item.status, { current: item.step === progress.currentStep && progress.state === 'active' }]">
      <span class="fs-step-no">{{ item.step }}</span><span class="fs-step-name">{{ item.title }}</span><span class="fs-step-state">{{ stateLabel(item.status) }}</span>
    </li>
  </ol>

  <section class="fs-panel" v-if="progress.state === 'completed'">
    <h3>🎉 本课学习完成</h3><p>五个步骤全部完成，完成时间 {{ new Date(progress.completedAt || '').toLocaleString() }}。</p>
  </section>

  <section class="fs-panel" v-else-if="progress.currentStep === 1">
    <h3>第 1 步 · 课前小测</h3>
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
    <div class="fs-guided-intro">
      <div><p class="fs-eyebrow">AI 学习教练</p><h3>第 2 步 · 引导学习</h3></div>
      <p class="fs-hint">先理解一个关系，再解决一个关键问题。</p>
    </div>
    <div v-if="!guidedRelations.length" class="fs-coach-empty" role="status">
      <div class="fs-coach-avatar" aria-hidden="true">AI</div>
      <div><strong>AI 学习教练</strong><p>{{ busy ? '正在阅读本课内容，准备第一轮对话……' : '我会先讲清一个概念、举一个例子，再和你一步步练习。' }}</p></div>
    </div>
    <button v-if="!guidedRelations.length && !busy" class="fs-primary" @click="guard(loadGuidedRelations)">开始和 AI 教练学习</button>
    <template v-if="guidedRelations.length">
      <template v-if="currentGuidedRelation">
      <div class="fs-coach-layout">
        <aside class="fs-learning-rail" aria-label="本课学习路线">
          <p class="fs-rail-label">本课学习路线</p>
          <ol class="fs-learning-map"><li v-for="(point, index) in guidedProgress" :key="point.knowledgePointId" :class="{ passed: point.passed, current: point.knowledgePointId === currentGuidedRelation?.knowledgePointId }"><span class="fs-map-number">{{ String(index + 1).padStart(2, '0') }}</span><span><strong>{{ point.name }}</strong><small>{{ point.passed ? '已完成' : point.knowledgePointId === currentGuidedRelation?.knowledgePointId ? '正在学习' : '下一站' }}</small></span></li></ol>
        </aside>
          <section class="fs-coach-thread" aria-label="与 AI 学习教练的对话">
            <div class="fs-thread-head"><span>正在学习</span><strong>{{ currentGuidedRelation.name }}</strong></div>
            <article class="fs-message fs-message-coach fs-opening-message">
              <div class="fs-coach-avatar" aria-hidden="true">AI</div>
              <div class="fs-bubble fs-teaching-card"><p class="fs-message-name">AI 学习教练</p>
                <div class="fs-rich" v-html="renderRichMarkdown(currentGuidedRelation.teaching)" />
                <div class="fs-example"><p class="fs-example-label">例子</p><div class="fs-rich" v-html="renderRichMarkdown(currentGuidedRelation.example)" /></div>
              </div>
            </article>
            <template v-for="(turn, index) in currentGuidedHistory" :key="`${turn.knowledgePointId}-${index}`">
              <article class="fs-message fs-message-student"><div class="fs-bubble"><p class="fs-message-name">我的回答</p><p>{{ turn.message }}</p></div></article>
              <article class="fs-message fs-message-coach"><div class="fs-coach-avatar" aria-hidden="true">AI</div><div class="fs-bubble"><p class="fs-message-name">AI 学习教练</p><div class="fs-rich" v-html="renderRichMarkdown(turn.feedback)" /></div></article>
            </template>
            <article class="fs-current-task"><div><p class="fs-task-kicker">{{ guidedRelationIndex === 0 ? '轮到你思考' : '再往前一步' }}</p><div class="fs-rich" v-html="renderRichMarkdown(currentGuidedRelation.questions[guidedRelationIndex])" /></div></article>
            <article v-if="busy" class="fs-message fs-message-coach" role="status"><div class="fs-coach-avatar" aria-hidden="true">AI</div><div class="fs-bubble fs-typing">AI 教练正在阅读你的回答……</div></article>
            <div class="fs-coach-compose">
              <div class="fs-compose-heading"><label class="fs-label" for="guided-answer">写下你的想法</label><span>卡住也可以直接说</span></div>
              <textarea id="guided-answer" v-model="guidedAnswer" rows="3" maxlength="2000" placeholder="写下你的判断和理由；不懂的地方也可以直接告诉教练。" :disabled="busy" />
              <div class="fs-actions"><button class="fs-secondary" @click="askForHelp" :disabled="busy">给我一个提示</button><button class="fs-primary" @click="submitGuidedTurn" :disabled="busy || !guidedAnswer.trim()">{{ busy ? 'AI 教练正在回应……' : '发送回答' }}</button></div>
            </div>
          </section>
      </div>
      </template>
      <template v-else>
        <p class="fs-success">本课知识点的理解与应用任务已完成。</p>
        <details class="fs-history"><summary>回顾本课学习内容</summary><article v-for="point in guidedRelations" :key="point.knowledgePointId"><h4>{{ point.name }}</h4><div class="fs-rich" v-html="renderRichMarkdown(point.teaching)" /><div class="fs-rich" v-html="renderRichMarkdown(point.example)" /></article></details>
        <div v-if="guidedFeedback" class="fs-rich" v-html="renderRichMarkdown(guidedFeedback)" />
        <button class="fs-primary" @click="completeStep(2)" :disabled="busy || !guidedReadyToAdvance">进入题型归纳</button>
      </template>
    </template>
  </section>

  <section class="fs-panel" v-else-if="progress.currentStep === 3">
    <h3>第 3 步 · 题型归纳</h3>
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
    <h3>第 4 步 · 课后小测</h3>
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
    <h3>第 5 步 · 反思复盘</h3><p class="fs-hint">写下卡点、易错点和下一次行动，形成完整闭环。</p>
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
import { computed, onMounted, ref } from 'vue'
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
const currentGuidedRelation = computed(() => guidedRelations.value[guidedPointIndex.value] ?? null)
const currentGuidedHistory = computed(() => currentGuidedRelation.value
  ? guidedHistory.value.filter(turn => turn.knowledgePointId === currentGuidedRelation.value?.knowledgePointId)
  : [])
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
  guidedHistory.value = result.history || []; guidedRelations.value = result.knowledgePoints; guidedProgress.value = result.progress; progress.value = { ...progress.value, revision: result.revision }
  const nextPointIndex = result.progress.findIndex(item => !item.passed)
  guidedPointIndex.value = nextPointIndex < 0 ? result.knowledgePoints.length : nextPointIndex
  guidedRelationIndex.value = nextPointIndex < 0 ? 0 : result.progress[nextPointIndex].nextRelationIndex
  const last = guidedHistory.value[guidedHistory.value.length - 1]
  if (!guidedAnswer.value && last && !last.correct && !last.message.startsWith('我还不懂')) guidedAnswer.value = last.message
  guidedFeedback.value = last?.feedback || ''; guidedNextPrompt.value = last && !last.correct ? last.nextPrompt : ''
}
function askForHelp() { sendGuidedMessage('我还不懂，请结合刚才的讲解帮助我。', false) }
function submitGuidedTurn() { sendGuidedMessage(guidedAnswer.value.trim(), true) }
function sendGuidedMessage(message: string, clearDraft: boolean) { if (busy.value || !message) return; guard(async () => {
  if (!progress.value || !currentGuidedRelation.value) return
  const result = await lessonFiveStepApi.guidedTurn(lessonRef.value, { knowledgePointId: currentGuidedRelation.value.knowledgePointId, relationIndex: guidedRelationIndex.value, message, expectedRevision: progress.value.revision })
  guidedHistory.value.push({ knowledgePointId: currentGuidedRelation.value.knowledgePointId, relationIndex: guidedRelationIndex.value, message, feedback: result.feedback, nextPrompt: result.nextPrompt, correct: result.correct })
  progress.value = { ...progress.value, revision: result.revision }; guidedProgress.value = [...result.progress]; guidedFeedback.value = result.feedback; guidedNextPrompt.value = result.correct ? '' : result.nextPrompt; if (clearDraft && result.correct) guidedAnswer.value = ''
  const nextPointIndex = result.progress.findIndex(item => !item.passed)
  guidedPointIndex.value = nextPointIndex < 0 ? guidedRelations.value.length : nextPointIndex
  guidedRelationIndex.value = nextPointIndex < 0 ? 0 : result.progress[nextPointIndex].nextRelationIndex
  if (nextPointIndex >= guidedRelations.value.length && nextPointIndex >= 0) await loadGuidedRelations()
  if (result.correct && guidedRelationIndex.value === 0) guidedNextPrompt.value = ''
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
</style>
