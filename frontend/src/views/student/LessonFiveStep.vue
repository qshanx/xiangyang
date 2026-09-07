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

  <section class="fs-panel" v-else-if="progress.currentStep === 2">
    <h3>第 2 步 · 引导学习</h3>
    <p class="fs-hint">AI 每次只引导一个关键关系。每个知识点连续答对两次后才会通过。</p>
    <button v-if="!guidedRelations.length" class="fs-primary" @click="loadGuidedRelations" :disabled="busy">开始 AI 引导</button>
    <template v-else-if="currentGuidedRelation">
      <div class="fs-guide-card">
        <p class="fs-guide-meta">知识点：{{ currentGuidedRelation.name }} · 关键关系 {{ guidedRelationIndex + 1 }}/2</p>
        <p class="fs-guide-question">请用自己的话说明这个知识点中的关键关系。</p>
        <p v-if="guidedNextPrompt" class="fs-guide-followup">{{ guidedNextPrompt }}</p>
        <textarea v-model="guidedAnswer" rows="4" maxlength="2000" placeholder="写下你的理解……" />
        <p v-if="guidedFeedback" class="fs-feedback">{{ guidedFeedback }}</p>
        <button class="fs-primary" @click="submitGuidedTurn" :disabled="busy || !guidedAnswer.trim()">提交回答</button>
      </div>
      <p class="fs-hint">已通过 {{ guidedProgress.filter(item => item.passed).length }}/{{ guidedRelations.length }} 个知识点。</p>
    </template>
    <template v-else>
      <p class="fs-success">全部知识点已完成两次关键关系表达。</p>
      <button class="fs-primary" @click="completeStep(2)" :disabled="busy || !guidedReadyToAdvance">进入题型归纳</button>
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
import { lessonFiveStepApi, type GuidedLessonPoint, type GuidedLessonProgress, type LessonQuestionTypeSummary } from '@/api/lesson-five-step'
import { learningAssessmentApi } from '@/api/learning-assessment'
import type { LessonFiveStepProgress } from '@/modules/lesson-five-step'
import type { LearningAssessment } from '@/modules/learning-assessment'
import QuizFlow from '@/views/student/components/LessonFiveStepQuizFlow.vue'

const route = useRoute(); const router = useRouter(); const lessonRef = computed(() => String(route.params.lessonRef || ''))
const progress = ref<LessonFiveStepProgress | null>(null); const assessment = ref<LearningAssessment | null>(null)
const quizFinished = ref(false); const pendingWritten = ref(false); const hasIncorrect = ref(false)
const guidedRelations = ref<GuidedLessonPoint[]>([]); const guidedProgress = ref<GuidedLessonProgress[]>([])
const guidedPointIndex = ref(0); const guidedRelationIndex = ref<0 | 1>(0); const guidedAnswer = ref(''); const guidedFeedback = ref(''); const guidedNextPrompt = ref('')
const typeSummary = ref<LessonQuestionTypeSummary | null>(null); const stuckPoints = ref(''); const errorPatterns = ref(''); const nextAction = ref('')
const busy = ref(false); const error = ref('')
const currentGuidedRelation = computed(() => guidedRelations.value[guidedPointIndex.value] ?? null)
const guidedReadyToAdvance = computed(() => guidedProgress.value.length === guidedRelations.value.length && guidedProgress.value.every(item => item.passed))

function numericId(value: string, prefix: string) { const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value); if (!match) throw new Error('ref_invalid'); return Number(match[1]) }
function stateLabel(status: string) { return status === 'completed' ? '已完成' : status === 'not_applicable' ? '不适用' : status === 'in_progress' ? '进行中' : '待开始' }
function typeLabel(type: string) { return type === 'choice' ? '选择题' : type === 'fill_blank' ? '填空题' : type === 'written_response' ? '简答题' : type }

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
  guidedRelations.value = result.knowledgePoints; guidedProgress.value = result.progress; progress.value = { ...progress.value, revision: result.revision }
  const nextPointIndex = result.progress.findIndex(item => !item.passed)
  guidedPointIndex.value = nextPointIndex < 0 ? result.knowledgePoints.length : nextPointIndex
  guidedRelationIndex.value = nextPointIndex < 0 ? 0 : result.progress[nextPointIndex].nextRelationIndex
  guidedAnswer.value = ''; guidedFeedback.value = ''; guidedNextPrompt.value = ''
}
function submitGuidedTurn() { guard(async () => {
  if (!progress.value || !currentGuidedRelation.value) return
  const result = await lessonFiveStepApi.guidedTurn(lessonRef.value, { knowledgePointId: currentGuidedRelation.value.knowledgePointId, relationIndex: guidedRelationIndex.value, message: guidedAnswer.value.trim(), expectedRevision: progress.value.revision })
  progress.value = { ...progress.value, revision: result.revision }; guidedProgress.value = [...result.progress]; guidedFeedback.value = result.feedback; guidedNextPrompt.value = result.nextPrompt; guidedAnswer.value = ''
  const nextPointIndex = result.progress.findIndex(item => !item.passed)
  guidedPointIndex.value = nextPointIndex < 0 ? guidedRelations.value.length : nextPointIndex
  guidedRelationIndex.value = nextPointIndex < 0 ? 0 : result.progress[nextPointIndex].nextRelationIndex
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
.five-step-page { max-width: 760px; margin: 0 auto; padding: 24px 16px 64px; }.fs-header { display: flex; align-items: center; gap: 16px; margin-bottom: 16px; }.fs-back { border: none; background: none; color: #4f7942; cursor: pointer; font-size: 14px; }.fs-title { display: flex; align-items: baseline; gap: 10px; }.fs-title h2 { margin: 0; font-size: 20px; }.fs-attempt { color: #8a9a84; font-size: 13px; }
.fs-progress { list-style: none; display: flex; gap: 8px; padding: 0; margin: 0 0 20px; flex-wrap: wrap; }.fs-step-chip { flex: 1; min-width: 120px; border: 1px solid #dce5d8; border-radius: 10px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; background: #fbfdfa; }.fs-step-chip.completed { border-color: #4f7942; background: #eef6ec; }.fs-step-chip.not_applicable { border-style: dashed; }.fs-step-chip.current { box-shadow: 0 0 0 2px #b7d4ae; }.fs-step-no, .fs-step-state { font-size: 12px; color: #6b7f64; }.fs-step-name { font-weight: 600; font-size: 14px; }
.fs-panel { background: #fff; border: 1px solid #e3ebe0; border-radius: 14px; padding: 20px; margin-bottom: 16px; }.fs-panel h3 { margin: 0 0 8px; font-size: 17px; }.fs-hint { color: #5b6b55; font-size: 14px; }.fs-warning, .fs-error { color: #a33; font-size: 14px; }.fs-success { color: #2f6d3b; font-size: 14px; }.fs-primary, .fs-secondary { border-radius: 999px; border: 1px solid #4f7942; padding: 8px 20px; font-size: 14px; cursor: pointer; }.fs-primary { background: #4f7942; color: #fff; }.fs-secondary { background: #fff; color: #4f7942; }.fs-primary:disabled, .fs-secondary:disabled { opacity: .5; cursor: default; }.fs-actions { display: flex; align-items: center; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
.fs-label { display: block; margin: 12px 0 6px; font-size: 14px; font-weight: 600; } textarea { width: 100%; border: 1px solid #d7e1d3; border-radius: 8px; padding: 8px 10px; font-size: 14px; box-sizing: border-box; }.fs-link { color: #4f7942; }.fs-guide-card, .fs-summary-item { border: 1px solid #dce5d8; border-radius: 10px; padding: 16px; margin: 12px 0; background: #fbfdfa; }.fs-guide-meta { color: #4f7942; font-size: 13px; margin: 0 0 8px; }.fs-guide-question { font-weight: 600; }.fs-guide-followup, .fs-feedback { color: #5b6b55; font-size: 14px; }.fs-summary-item h4 { margin: 0 0 8px; }.fs-summary-item p { font-size: 14px; white-space: pre-wrap; }
</style>
