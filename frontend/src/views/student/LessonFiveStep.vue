<template>
<div class="five-step-page" v-if="progress">
  <header class="fs-header">
    <button class="fs-back" @click="goBack">← 返回课程</button>
    <div class="fs-title">
      <h2>{{ progress.lessonTitle }}</h2>
      <span class="fs-attempt">第 {{ progress.attempt }} 轮</span>
    </div>
  </header>

  <ol class="fs-progress" aria-label="五步学习进度">
    <li v-for="item in progress.steps" :key="item.step" :class="['fs-step-chip', item.status, { current: item.step === progress.currentStep && progress.state === 'active' }]">
      <span class="fs-step-no">{{ item.step }}</span>
      <span class="fs-step-name">{{ item.title }}</span>
      <span class="fs-step-state">{{ stateLabel(item.status) }}</span>
    </li>
  </ol>

  <section class="fs-panel" v-if="progress.state === 'completed'">
    <h3>🎉 本课学习完成</h3>
    <p>五个步骤全部完成，完成时间 {{ new Date(progress.completedAt || '').toLocaleString() }}。</p>
  </section>

  <!-- 第一步：课前小测 -->
  <section class="fs-panel" v-else-if="progress.currentStep === 1">
    <h3>第 1 步 · 课前小测</h3>
    <p class="fs-hint" v-if="progress.preClassReason === 'first_learning'">首次学习，暂无可复习内容。可以直接进入引导学习。</p>
    <template v-if="progress.preClassReason === 'first_learning'">
      <button class="fs-primary" @click="markNotApplicable" :disabled="busy">开始引导学习</button>
    </template>
    <template v-else>
      <p class="fs-hint">先完成 3 道复习小测（2 道选择 + 1 道填空），回顾上次学过的内容。答错也可以继续学习。</p>
      <button v-if="!assessment" class="fs-primary" @click="startPreClass" :disabled="busy">开始课前小测</button>
      <QuizFlow v-else :assessment="assessment" :finished="quizFinished" @submitted="onQuizSubmitted" @done="finishQuiz" />
      <button v-if="quizFinished" class="fs-primary" @click="completeStep(1)" :disabled="busy">进入引导学习</button>
    </template>
  </section>

  <!-- 第二步：引导学习 -->
  <section class="fs-panel" v-else-if="progress.currentStep === 2">
    <h3>第 2 步 · 引导学习</h3>
    <p class="fs-hint">跟着 AI 老师逐个知识点学习；每个知识点连续两次讲对关键关系才算通过。全部知识点通过后回到这里继续。</p>
    <div class="fs-actions">
      <button class="fs-secondary" @click="goAiTeacher">跟 AI 学这一课</button>
      <button class="fs-primary" @click="completeStep(2)" :disabled="busy">我已完成全部知识点</button>
    </div>
  </section>

  <!-- 第三步：题型归纳 -->
  <section class="fs-panel" v-else-if="progress.currentStep === 3">
    <h3>第 3 步 · 题型归纳</h3>
    <div class="fs-summary">
      <p>本课固定题库覆盖以下题型：</p>
      <ul>
        <li>选择题：考查概念辨析与计算，注意排除干扰项</li>
        <li>填空题：考查关键结论，注意单位与书写完整</li>
        <li>简答题：考查过程表达，按评分标准分步作答</li>
      </ul>
      <p class="fs-hint">易错点：审题圈出关键词；计算题先列式再算；简答题写清步骤。</p>
    </div>
    <button class="fs-primary" @click="completeStep(3)" :disabled="busy">我已了解题型与易错点，开始课后小测</button>
  </section>

  <!-- 第四步：课后小测 -->
  <section class="fs-panel" v-else-if="progress.currentStep === 4">
    <h3>第 4 步 · 课后小测</h3>
    <p class="fs-hint">完成 3–5 道课后小测验证本课学习结果。错题需要补讲订正通过后才能进入反思复盘。</p>
    <button v-if="!assessment" class="fs-primary" @click="startPostClass" :disabled="busy">开始课后小测</button>
    <template v-else>
      <QuizFlow :assessment="assessment" :finished="quizFinished" @submitted="onQuizSubmitted" @done="finishQuiz" />
      <div v-if="quizFinished" class="fs-actions">
        <p v-if="pendingWritten" class="fs-warning">简答题正在等待 AI 判定，请稍后回来刷新。</p>
        <p v-if="hasIncorrect" class="fs-warning">有错题待订正：去 <RouterLink to="/student/wrong-book" class="fs-link">错题本</RouterLink> 完成补讲与订正后，回到这里继续。</p>
        <button class="fs-primary" @click="completeStep(4)" :disabled="busy">进入反思复盘</button>
      </div>
    </template>
  </section>

  <!-- 第五步：反思复盘 -->
  <section class="fs-panel" v-else>
    <h3>第 5 步 · 反思复盘</h3>
    <p class="fs-hint">写下本课的卡点、易错点和下一次行动，形成完整闭环。</p>
    <label class="fs-label">我学会了什么</label>
    <textarea v-model="learned" rows="3" maxlength="2000" placeholder="本课掌握的关键内容……" />
    <label class="fs-label">我还不确定什么（卡点/易错点）</label>
    <textarea v-model="uncertain" rows="3" maxlength="2000" placeholder="还没完全懂的地方……" />
    <div class="fs-actions">
      <button class="fs-primary" @click="saveReflectionThenComplete" :disabled="busy || !learned.trim() || !uncertain.trim()">保存反思并完成本课</button>
    </div>
  </section>

  <p v-if="error" class="fs-error">{{ error }}</p>
</div>
<div v-else class="five-step-page"><p class="fs-hint">{{ error || '加载中……' }}</p></div>
</template>

<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { lessonFiveStepApi } from '@/api/lesson-five-step'
import { learningAssessmentApi } from '@/api/learning-assessment'
import type { LessonFiveStepProgress } from '@/modules/lesson-five-step'
import type { LearningAssessment } from '@/modules/learning-assessment'
import request from '@/api/request'
import QuizFlow from '@/views/student/components/LessonFiveStepQuizFlow.vue'

const route = useRoute()
const router = useRouter()
const lessonRef = computed(() => String(route.params.lessonRef || ''))

const progress = ref<LessonFiveStepProgress | null>(null)
const assessment = ref<LearningAssessment | null>(null)
const quizFinished = ref(false)
const pendingWritten = ref(false)
const hasIncorrect = ref(false)
const learned = ref('')
const uncertain = ref('')
const busy = ref(false)
const error = ref('')

function numericId(ref: string, prefix: string): number {
  const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(ref)
  if (!match) throw new Error('ref_invalid')
  return Number(match[1])
}

function stateLabel(status: string) {
  if (status === 'completed') return '已完成'
  if (status === 'not_applicable') return '不适用'
  if (status === 'in_progress') return '进行中'
  return '待开始'
}

async function refresh() {
  busy.value = true
  try {
    progress.value = await lessonFiveStepApi.read(lessonRef.value)
    assessment.value = null
    quizFinished.value = false
    pendingWritten.value = false
    hasIncorrect.value = false
    error.value = ''
  } catch (e: any) {
    error.value = e?.message || '加载失败'
  }
  busy.value = false
}

async function guard(action: () => Promise<void>) {
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e: any) {
    error.value = e?.response?.data?.message || e?.message || '操作失败'
    if (error.value.includes('刷新后重试') || error.value.includes('已更新')) await refresh()
  }
  busy.value = false
}

function markNotApplicable() {
  guard(async () => {
    if (!progress.value) return
    progress.value = await lessonFiveStepApi.markPreClassNotApplicable(lessonRef.value, progress.value.revision)
  })
}

function completeStep(step: number) {
  guard(async () => {
    if (!progress.value) return
    progress.value = await lessonFiveStepApi.complete(lessonRef.value, step, progress.value.revision)
    assessment.value = null
    quizFinished.value = false
  })
}

function startPreClass() {
  guard(async () => {
    if (!progress.value?.preClassKnowledgePointRef) throw new Error('课前复习知识点缺失')
    assessment.value = await learningAssessmentApi.createPreClass({
      lessonId: numericId(lessonRef.value, 'lesson'),
      knowledgePointId: numericId(progress.value.preClassKnowledgePointRef, 'knowledge-point'),
    })
  })
}

function startPostClass() {
  guard(async () => {
    if (!progress.value?.latestCompletedRoundRef) throw new Error('请先完成引导学习')
    assessment.value = await learningAssessmentApi.createPostClass({
      learningRoundId: numericId(progress.value.latestCompletedRoundRef, 'learning-round'),
    })
  })
}

function onQuizSubmitted(result: { writtenReviewRequired: boolean; items: Array<{ status: string }> }) {
  pendingWritten.value = result.writtenReviewRequired
  hasIncorrect.value = result.items.some(item => item.status === 'incorrect')
}

function finishQuiz() {
  quizFinished.value = true
}

function saveReflectionThenComplete() {
  guard(async () => {
    if (!progress.value?.latestCompletedRoundRef) throw new Error('请先完成引导学习')
    const roundId = numericId(progress.value.latestCompletedRoundRef, 'learning-round')
    await request.post(`/student/learning-rounds/${roundId}/reflection`, { learned: learned.value.trim(), uncertain: uncertain.value.trim() })
    progress.value = await lessonFiveStepApi.complete(lessonRef.value, 5, progress.value.revision)
  })
}

function goAiTeacher() {
  router.push({ name: 'StudentAiTeacher', query: { lessonRef: lessonRef.value } })
}

function goBack() {
  router.push({ name: 'StudentLearningCourses' })
}

onMounted(refresh)
</script>

<style scoped>
.five-step-page { max-width: 760px; margin: 0 auto; padding: 24px 16px 64px; }
.fs-header { display: flex; align-items: center; gap: 16px; margin-bottom: 16px; }
.fs-back { border: none; background: none; color: #4f7942; cursor: pointer; font-size: 14px; }
.fs-title { display: flex; align-items: baseline; gap: 10px; }
.fs-title h2 { margin: 0; font-size: 20px; }
.fs-attempt { color: #8a9a84; font-size: 13px; }
.fs-progress { list-style: none; display: flex; gap: 8px; padding: 0; margin: 0 0 20px; flex-wrap: wrap; }
.fs-step-chip { flex: 1; min-width: 120px; border: 1px solid #dce5d8; border-radius: 10px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; background: #fbfdfa; }
.fs-step-chip.completed { border-color: #4f7942; background: #eef6ec; }
.fs-step-chip.not_applicable { border-style: dashed; }
.fs-step-chip.current { box-shadow: 0 0 0 2px #b7d4ae; }
.fs-step-no { font-size: 12px; color: #8a9a84; }
.fs-step-name { font-weight: 600; font-size: 14px; }
.fs-step-state { font-size: 12px; color: #6b7f64; }
.fs-panel { background: #fff; border: 1px solid #e3ebe0; border-radius: 14px; padding: 20px; margin-bottom: 16px; }
.fs-panel h3 { margin: 0 0 8px; font-size: 17px; }
.fs-hint { color: #5b6b55; font-size: 14px; }
.fs-warning { color: #b8860b; font-size: 14px; }
.fs-error { color: #c0392b; font-size: 14px; }
.fs-primary, .fs-secondary { border-radius: 999px; border: 1px solid #4f7942; padding: 8px 20px; font-size: 14px; cursor: pointer; }
.fs-primary { background: #4f7942; color: #fff; }
.fs-secondary { background: #fff; color: #4f7942; }
.fs-primary:disabled, .fs-secondary:disabled { opacity: 0.5; cursor: default; }
.fs-actions { display: flex; align-items: center; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
.fs-label { display: block; margin: 12px 0 6px; font-size: 14px; font-weight: 600; }
textarea { width: 100%; border: 1px solid #d7e1d3; border-radius: 8px; padding: 8px 10px; font-size: 14px; box-sizing: border-box; }
.fs-link { color: #4f7942; }
.fs-summary ul { margin: 8px 0; padding-left: 20px; font-size: 14px; }
</style>
