<template>
  <div class="practice-page">
    <button class="back-btn mobile-back-icon" :aria-label="returnToAiCoach ? '返回 AI 教练' : '返回自主学习'" @click="goBack">← {{ returnToAiCoach ? '返回 AI 教练' : '返回自主学习' }}</button>

    <div v-if="loading" class="loading">加载题目中...</div>

    <section v-if="!loading && (workspaceUnavailable || workspaceLoadFailed)" class="workspace-state" role="status">
      <h2>{{ workspaceLoadFailed ? '题目暂时不可用' : '当前学习步骤没有可安全呈现的题目' }}</h2>
      <p>{{ workspaceLoadFailed ? '请稍后重试，或返回自主学习继续其他步骤。' : '请从自主学习入口重新开始。' }}</p>
      <div class="workspace-actions">
        <button v-if="workspaceLoadFailed" class="back-btn" @click="loadPractice">重试</button>
        <button class="back-btn" @click="goBack">返回自主学习</button>
      </div>
    </section>

    <template v-if="!loading && isTargetedPractice && targetedWorkspace && !workspaceUnavailable && !workspaceLoadFailed">
      <template v-if="targetedWorkspace.stage === 'first_five' || targetedWorkspace.stage === 'last_three'">
        <div class="practice-topbar">
          <div class="topbar-stats">
            <span class="ts-item total">{{ targetedWorkspace.questions.length }} 题</span>
            <span class="ts-item done">✅ {{ targetedAnsweredCount }} 已完成</span>
            <span class="ts-item pending">⏳ {{ targetedWorkspace.questions.length - targetedAnsweredCount }} 未完成</span>
          </div>
          <div class="topbar-progress">
            <div class="tp-bar"><div class="tp-fill" :style="{ width: targetedProgressPercent + '%' }"></div></div>
            <span class="tp-text">{{ targetedProgressPercent }}%</span>
          </div>
        </div>

        <div class="question-list">
          <div class="question-card" v-for="(q, i) in targetedWorkspace.questions" :key="q.questionRef">
            <div class="q-number">第 {{ i + 1 }} 题 · {{ targetedTypeLabel(q.type) }}</div>
            <div class="q-title">{{ q.stem }}</div>
            <div v-if="isTargetedChoice(q)" class="q-options">
              <label class="q-option" v-for="opt in q.options" :key="opt.label"
                :class="{ selected: targetedAnswers[q.questionRef] === opt.label }"
                @click="selectTargetedAnswer(q.questionRef, opt.label)">
                <span class="opt-label">{{ opt.label }}</span>
                <span>{{ opt.content }}</span>
              </label>
            </div>
            <p v-else class="workspace-unsupported">当前客户端暂不支持此题型作答，请返回后更新学习端。</p>
          </div>
        </div>

        <div class="bottom-bar">
          <div class="bb-info">
            <span>已完成 <strong>{{ targetedAnsweredCount }}</strong> / {{ targetedWorkspace.questions.length }} 题</span>
            <span v-if="!targetedCanSubmit" class="bb-remain">还有 <strong>{{ targetedWorkspace.questions.length - targetedAnsweredCount }}</strong> 题未答</span>
          </div>
          <button class="bb-btn" :class="{ 'bb-btn-ready': targetedCanSubmit }" @click="submitTargetedPractice" :disabled="!targetedCanSubmit">
            {{ targetedCanSubmit ? '提交答案' : ('提交答案（' + (targetedWorkspace.questions.length - targetedAnsweredCount) + '题未答）') }}
          </button>
        </div>
      </template>

      <section v-else-if="targetedWorkspace.stage === 'awaiting_recheck'" class="workspace-state" role="status">
        <h2>强化复测已安排</h2>
        <p>本轮练习已保存，复测开放后可从今日学习继续。</p>
        <div class="workspace-actions"><button class="bb-btn bb-btn-ready" @click="goBack">返回自主学习</button></div>
      </section>

      <section v-else-if="targetedWorkspace.stage === 'completion_recovery'" class="workspace-state" role="status">
        <h2>继续完成强化学习</h2>
        <p>学习进度已保存，继续后将收口当前步骤。</p>
        <div class="workspace-actions"><button class="bb-btn bb-btn-ready" @click="continueTargetedPractice">继续</button></div>
      </section>

      <section v-else-if="targetedWorkspace.stage === 'completed'" class="workspace-state" role="status">
        <h2>强化学习已完成</h2>
        <p>本次学习已记录完成。</p>
        <div class="workspace-actions"><button class="bb-btn bb-btn-ready" @click="goBack">返回自主学习</button></div>
      </section>
    </template>

    <!-- 答题模式 -->
    <template v-if="!loading && !isTargetedPractice && !submitted && !workspaceUnavailable && !workspaceLoadFailed">
      <div class="practice-topbar">
        <div class="topbar-stats">
          <span class="ts-item total">{{ questions.length }} 题</span>
          <span class="ts-item done">✅ {{ answeredCount }} 已完成</span>
          <span class="ts-item pending">⏳ {{ questions.length - answeredCount }} 未完成</span>
        </div>
        <div class="topbar-progress">
          <div class="tp-bar"><div class="tp-fill" :style="{ width: progressPercent + '%' }"></div></div>
          <span class="tp-text">{{ progressPercent }}%</span>
        </div>
      </div>

      <div v-if="isTeacherTaskPractice && activeQuestion" class="teacher-task-practice">
        <p class="teacher-task-kicker">老师布置的练习 · 共 {{ questions.length }} 题 · 逐题完成</p>
        <div class="teacher-task-progress" aria-label="答题进度">
          <span>第 {{ activeQuestionIndex + 1 }} 题 / 共 {{ questions.length }} 题</span>
          <span>已完成 {{ answeredCount }} 题</span>
        </div>
        <article class="question-card teacher-task-question-card">
          <div class="q-number">第 {{ activeQuestionIndex + 1 }} 题 · {{ typeLabel(activeQuestion) }}</div>
          <div class="q-title">{{ activeQuestion.title }}</div>

          <div v-if="activeQuestion.options.length && (activeQuestion.type === 'single_choice' || activeQuestion.type === 'boolean')" class="q-options">
            <label class="q-option" v-for="opt in activeQuestion.options" :key="opt.label"
              :class="{ selected: answers[activeQuestion.id] === (opt.optionRef || opt.label) }"
              @click="selectAnswer(activeQuestion.id, opt.optionRef || opt.label)">
              <span class="opt-label">{{ opt.label }}</span>
              <span>{{ opt.content }}</span>
            </label>
          </div>

          <div v-else-if="activeQuestion.options?.length && activeQuestion.type === 'multiple_choice'" class="q-options">
            <label class="q-option q-option-checkbox" v-for="opt in activeQuestion.options" :key="opt.label"
              :class="{ selected: (multiAnswers[activeQuestion.id] || []).includes(opt.optionRef || opt.label) }"
              @click="toggleMultiAnswer(activeQuestion.id, opt.optionRef || opt.label)">
              <span class="opt-label opt-checkbox-label">{{ opt.label }}</span>
              <span>{{ opt.content }}</span>
            </label>
          </div>

          <div v-else-if="activeQuestion.type === 'fill_blank'" class="q-options">
            <el-input v-model="fillAnswers[activeQuestion.id]" :maxlength="activeQuestion.blank?.maxLength" placeholder="请输入答案" size="large" clearable @input="onFillInput(activeQuestion.id)" />
          </div>
        </article>
      </div>

      <div v-if="!isTeacherTaskPractice && questions.length > 0" class="answer-sheet">
        <span class="as-title">答题卡</span>
        <div class="as-grid">
          <span v-for="(q, i) in questions" :key="'as-' + q.id"
            class="as-item"
            :class="{ answered: isQuestionAnswered(q), current: activeQuestionIndex === i }"
            @click="scrollToQuestion(i)">
            {{ i + 1 }}
          </span>
        </div>
      </div>

      <div v-if="!isTeacherTaskPractice" class="question-list">
        <div class="question-card" v-for="(q, i) in questions" :key="q.id" :id="'q-' + q.id">
          <div class="q-number">
            第 {{ i + 1 }} 题 · {{ typeLabel(q) }}
            <span class="q-status-tag" :class="isQuestionAnswered(q) ? 'done' : ''">{{ isQuestionAnswered(q) ? '✅ 已答' : '⏳ 未答' }}</span>
          </div>
          <div class="q-title">{{ q.title }}</div>

          <div v-if="q.options.length && (q.type === 'single_choice' || q.type === 'boolean')" class="q-options">
            <label class="q-option" v-for="opt in q.options" :key="opt.label"
              :class="{ selected: answers[q.id] === (opt.optionRef || opt.label) }"
              @click="selectAnswer(q.id, opt.optionRef || opt.label)">
              <span class="opt-label">{{ opt.label }}</span>
              <span>{{ opt.content }}</span>
            </label>
          </div>

          <div v-else-if="q.options?.length && q.type === 'multiple_choice'" class="q-options">
            <label class="q-option q-option-checkbox" v-for="opt in q.options" :key="opt.label"
              :class="{ selected: (multiAnswers[q.id] || []).includes(opt.optionRef || opt.label) }"
              @click="toggleMultiAnswer(q.id, opt.optionRef || opt.label)">
              <span class="opt-label opt-checkbox-label">{{ opt.label }}</span>
              <span>{{ opt.content }}</span>
            </label>
          </div>

          <div v-else-if="q.type === 'fill_blank'" class="q-options">
            <el-input v-model="fillAnswers[q.id]" :maxlength="q.blank?.maxLength" placeholder="请输入答案" size="large" clearable @input="onFillInput(q.id)" />
          </div>
        </div>
      </div>

      <div class="bottom-bar">
        <div class="bb-info">
          <span>已完成 <strong>{{ answeredCount }}</strong> / {{ questions.length }} 题</span>
          <span v-if="!canSubmit" class="bb-remain">还有 <strong>{{ questions.length - answeredCount }}</strong> 题未完成</span>
        </div>
        <button v-if="isTeacherTaskPractice" class="bb-btn" :class="{ 'bb-btn-ready': canAdvanceTeacherTaskQuestion }" @click="advanceTeacherTaskQuestion" :disabled="!canAdvanceTeacherTaskQuestion">
          {{ activeQuestionIndex === questions.length - 1 ? '提交答案' : '下一题' }}
        </button>
        <button v-else class="bb-btn" :class="{ 'bb-btn-ready': canSubmit }" @click="submitAnswers" :disabled="!canSubmit">
          {{ canSubmit ? '提交答案' : ('提交答案（' + (questions.length - answeredCount) + '题未答）') }}
        </button>
      </div>
    </template>

    <!-- 结果模式 -->
    <template v-if="!loading && !isTargetedPractice && submitted && safeWorkspace">
      <div class="result-header">
        <template v-if="assessmentFeedback">
          <h2>{{ isTeacherTaskPractice ? '老师任务已提交' : '小测已批改' }}</h2>
          <p>答对 {{ assessmentFeedback.correct }} / {{ assessmentFeedback.total }} 题，得分 {{ assessmentFeedback.score }} 分。</p>
          <p>{{ assessmentNextStep }}</p>
        </template>
        <template v-else>
          <h2>答案已提交</h2>
          <p>本次答案已交由学习轮次处理，请返回学习路径继续下一步。</p>
        </template>
        <button v-if="returnToAiCoach" class="bb-btn bb-btn-ready" @click="goBack">返回 AI 教练继续</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import {
  decodeLearningAnswerWorkspace,
  decodeTargetedPracticeWorkspace,
  resolveLearningAnswerWorkspaceLocator,
  targetedPracticeAnswers,
  targetedPracticeSubmissionKey,
  isTargetedChoiceType,
  workspaceAnswers,
  workspaceSubmissionKey,
  decodeLearningRoundAssessmentFeedback,
  type LearningAnswerWorkspace,
  type LearningAnswerWorkspaceLocator,
  type LearningRoundAssessmentFeedback,
  type TargetedPracticeWorkspace,
} from '@/modules/learning-answer-workspace'

const route = useRoute()
const router = useRouter()

type PracticeQuestion = {
  id: number
  type: LearningAnswerWorkspace['questions'][number]['inputKind']
  title: string
  options: ReadonlyArray<{ optionRef: string; label: string; content: string }>
  blank: { maxLength: number } | null
}

const loading = ref(true)
const questions = ref<PracticeQuestion[]>([])
const answers = ref<Record<number, string>>({})        // 单选/判断的答案
const multiAnswers = ref<Record<number, string[]>>({}) // 多选的答案
const fillAnswers = ref<Record<number, string>>({})    // 填空/输入框的答案
const submitted = ref(false)
const assessmentFeedback = ref<LearningRoundAssessmentFeedback | null>(null)
const safeWorkspace = ref<LearningAnswerWorkspace | null>(null)
const workspaceLocator = ref<LearningAnswerWorkspaceLocator | null>(null)
const workspaceOwnerRef = computed(() => workspaceLocator.value?.ownerRef ?? null)
const workspaceKind = computed(() => workspaceLocator.value?.workspaceKind ?? null)
const returnToAiCoach = computed(() => route.query.returnTo === 'ai-coach')
const isTeacherTaskPractice = computed(() => typeof route.query.taskRef === 'string' && /^daily-task:[1-9]\d*$/.test(route.query.taskRef))
const isTargetedPractice = computed(() => workspaceKind.value === 'targeted_practice')
const targetedWorkspace = ref<TargetedPracticeWorkspace | null>(null)
const targetedAnswers = ref<Record<string, string>>({})
const workspaceUnavailable = ref(false)
const workspaceLoadFailed = ref(false)
const activeQuestionIndex = ref(0)
let workspaceLoadRun = 0

function workspaceEndpointKind(kind: LearningAnswerWorkspace['workspaceKind']): string {
  return kind === 'micro_assessment' ? 'micro-assessment' : kind === 'variant_practice' ? 'variant-practice' : kind === 'spaced_retest' ? 'spaced-retest' : kind
}

function typeLabel(q: PracticeQuestion): string {
  if (q.type === 'multiple_choice') return '多选题'
  if (q.type === 'fill_blank') return '填空题'
  return q.type === 'boolean' ? '判断题' : '单选题'
}

function isQuestionAnswered(q: PracticeQuestion): boolean {
  if (q.type === 'multiple_choice') return (multiAnswers.value[q.id]?.length || 0) > 0
  if (q.type === 'fill_blank') return (fillAnswers.value[q.id] || '').trim().length > 0
  return answers.value[q.id] !== undefined && answers.value[q.id] !== ''
}

const answeredCount = computed(() => questions.value.filter(q => isQuestionAnswered(q)).length)
const canSubmit = computed(() => answeredCount.value === questions.value.length)
const activeQuestion = computed(() => questions.value[activeQuestionIndex.value] ?? null)
const canAdvanceTeacherTaskQuestion = computed(() => activeQuestion.value !== null && isQuestionAnswered(activeQuestion.value))

function selectAnswer(qid: number, label: string) {
  answers.value = { ...answers.value, [qid]: label }
}

function toggleMultiAnswer(qid: number, label: string) {
  const current = multiAnswers.value[qid] || []
  const idx = current.indexOf(label)
  if (idx >= 0) current.splice(idx, 1)
  else current.push(label)
  multiAnswers.value = { ...multiAnswers.value, [qid]: current }
}

function onFillInput(qid: number) {
  fillAnswers.value = { ...fillAnswers.value }
}

function advanceTeacherTaskQuestion() {
  if (!canAdvanceTeacherTaskQuestion.value) return
  if (activeQuestionIndex.value < questions.value.length - 1) {
    activeQuestionIndex.value += 1
    return
  }
  void submitAnswers()
}

async function submitAnswers() {
  if (!canSubmit.value) return
  const workspace = safeWorkspace.value
  const locator = workspaceLocator.value
  const run = workspaceLoadRun
  try {
    if (!workspace || !locator || locator.workspaceKind === 'targeted_practice'
      || workspace.workspaceKind !== locator.workspaceKind || workspace.locator.ownerRef !== locator.ownerRef) {
      workspaceUnavailable.value = true
      return
    }
    const values: Record<number, string | readonly string[]> = {}
    for (const question of workspace.questions) {
      values[question.ordinal] = question.inputKind === 'multiple_choice'
        ? [...(multiAnswers.value[question.ordinal] || [])]
        : question.inputKind === 'fill_blank'
          ? (fillAnswers.value[question.ordinal] || '')
          : (answers.value[question.ordinal] || '')
    }
    const endpointKind = workspaceEndpointKind(locator.workspaceKind)
    const response = await request.post(`/student/learning-answer-workspaces/${endpointKind}/${encodeURIComponent(locator.ownerRef)}`, {
      expectedRoundVersion: workspace.ownerVersion,
      answers: workspaceAnswers(workspace, values),
    }, { headers: { 'Idempotency-Key': workspaceSubmissionKey(workspace) } })
    const feedback = locator.workspaceKind === 'micro_assessment'
      ? decodeLearningRoundAssessmentFeedback(response.data)
      : null
    if (run !== workspaceLoadRun) return
    assessmentFeedback.value = feedback
    submitted.value = true
  } catch {
    if (run === workspaceLoadRun) workspaceLoadFailed.value = true
  }
}

const targetedAnsweredCount = computed(() => targetedWorkspace.value?.questions.filter(question => Boolean(targetedAnswers.value[question.questionRef])).length ?? 0)
const targetedCanSubmit = computed(() => {
  const workspace = targetedWorkspace.value
  return Boolean(workspace && (workspace.stage === 'first_five' || workspace.stage === 'last_three')
    && workspace.questions.every(isTargetedChoice)
    && targetedAnsweredCount.value === workspace.questions.length)
})
const targetedProgressPercent = computed(() => {
  const total = targetedWorkspace.value?.questions.length ?? 0
  return total ? Math.round(targetedAnsweredCount.value / total * 100) : 0
})

function selectTargetedAnswer(questionRef: string, answer: string) {
  targetedAnswers.value = { ...targetedAnswers.value, [questionRef]: answer }
}

function isTargetedChoice(question: TargetedPracticeWorkspace['questions'][number]) {
  return isTargetedChoiceType(question.type)
}

function targetedTypeLabel(type: string) {
  if (type === 'multiple_choice') return '多选题'
  if (type === 'fill_blank') return '填空题'
  return type === 'true_false' ? '判断题' : isTargetedChoiceType(type) ? '单选题' : '暂不支持的题型'
}

async function submitTargetedPractice() {
  const workspace = targetedWorkspace.value
  const ownerRef = workspaceOwnerRef.value
  const run = workspaceLoadRun
  if (!workspace || !ownerRef || workspace.locator.ownerRef !== ownerRef || !targetedCanSubmit.value) return
  try {
    await request.post(`/student/learning-answer-workspaces/targeted-practice/${encodeURIComponent(ownerRef)}`, {
      answers: targetedPracticeAnswers(workspace, targetedAnswers.value),
    }, { headers: { 'Idempotency-Key': targetedPracticeSubmissionKey(workspace) } })
    if (run !== workspaceLoadRun) return
    await loadPractice()
  } catch {
    if (run === workspaceLoadRun) workspaceLoadFailed.value = true
  }
}

async function continueTargetedPractice() {
  const workspace = targetedWorkspace.value
  const ownerRef = workspaceOwnerRef.value
  const run = workspaceLoadRun
  if (!workspace || !ownerRef || workspace.locator.ownerRef !== ownerRef || workspace.stage !== 'completion_recovery') return
  try {
    await request.post(`/student/learning-answer-workspaces/targeted-practice/${encodeURIComponent(ownerRef)}`, {
      answers: [],
    }, { headers: { 'Idempotency-Key': targetedPracticeSubmissionKey(workspace) } })
    if (run !== workspaceLoadRun) return
    await loadPractice()
  } catch {
    if (run === workspaceLoadRun) workspaceLoadFailed.value = true
  }
}

function goBack() {
  const lessonRef = route.query.lessonRef
  const taskRef = route.query.taskRef
  if (returnToAiCoach.value) {
    const query: Record<string, string> = {}
    if (typeof lessonRef === 'string' && /^lesson:[1-9]\d*$/.test(lessonRef)) query.lessonRef = lessonRef
    if (typeof taskRef === 'string' && /^daily-task:[1-9]\d*$/.test(taskRef)) query.taskRef = taskRef
    void router.push({
      name: 'StudentAiTeacher',
      query,
    })
    return
  }
  router.push('/student/learn')
}

async function loadPractice() {
  const run = ++workspaceLoadRun
  const locator = workspaceLocator.value
  resetWorkspaceState()
  loading.value = true
  try {
    if (locator) {
      if (locator.workspaceKind === 'targeted_practice') {
        const response = await request.get(`/student/learning-answer-workspaces/targeted-practice/${encodeURIComponent(locator.ownerRef)}`)
        const workspace = decodeTargetedPracticeWorkspace(response.data || response)
        if (workspace.locator.ownerRef !== locator.ownerRef) throw new Error('workspace_owner_mismatch')
        if (run !== workspaceLoadRun) return
        targetedWorkspace.value = workspace
        return
      }
      const endpointKind = workspaceEndpointKind(locator.workspaceKind)
      const response = await request.get(`/student/learning-answer-workspaces/${endpointKind}/${encodeURIComponent(locator.ownerRef)}`)
      const workspace = decodeLearningAnswerWorkspace(response.data || response)
      if (workspace.workspaceKind !== locator.workspaceKind || workspace.locator.ownerRef !== locator.ownerRef) throw new Error('workspace_locator_mismatch')
      if (run !== workspaceLoadRun) return
      safeWorkspace.value = workspace
      questions.value = workspace.questions.map(question => ({
        id: question.ordinal, type: question.inputKind, title: question.prompt,
        options: 'options' in question ? question.options : [],
        blank: 'blanks' in question ? { maxLength: question.blanks[0].maxLength } : null,
      }))
      return
    }
    if (run !== workspaceLoadRun) return
    workspaceUnavailable.value = true
    return
  } catch {
    if (run !== workspaceLoadRun) return
    workspaceLoadFailed.value = true
  } finally {
    if (run === workspaceLoadRun) loading.value = false
  }
}

function resetWorkspaceState() {
  questions.value = []
  answers.value = {}
  multiAnswers.value = {}
  fillAnswers.value = {}
  submitted.value = false
  assessmentFeedback.value = null
  safeWorkspace.value = null
  targetedWorkspace.value = null
  targetedAnswers.value = {}
  workspaceUnavailable.value = false
  workspaceLoadFailed.value = false
  activeQuestionIndex.value = 0
}

const progressPercent = computed(() => questions.value.length > 0 ? Math.round(answeredCount.value / questions.value.length * 100) : 0)
const assessmentNextStep = computed(() => assessmentFeedback.value?.nextAction === 'correction'
  ? '下一步：先订正错题，再完成针对性变式练习。'
  : assessmentFeedback.value?.nextAction === 'reteach'
    ? '下一步：回到学习路径，重新理解本节关键方法。'
    : '下一步：用自己的话复述本节核心方法。')

function scrollToQuestion(index: number) {
  activeQuestionIndex.value = index
  const q = questions.value[index]
  if (!q) return
  const el = document.getElementById('q-' + q.id)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    el.style.transition = 'box-shadow 0.3s'
    el.style.boxShadow = '0 0 0 3px #FFB84D'
    setTimeout(() => { el.style.boxShadow = '' }, 1500)
  }
}


watch(() => route.fullPath, () => {
  workspaceLocator.value = resolveLearningAnswerWorkspaceLocator({ routeName: route.name, params: route.params, query: route.query })
  void loadPractice()
}, { immediate: true })
</script>

<style scoped>
.practice-page { max-width: 860px; margin: 0 auto; }
.practice-page .loading { text-align: center; padding: 60px; color: var(--color-text-secondary); }
.workspace-state { padding: 40px 24px; border-radius: 10px; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.06); text-align: center; }
.workspace-state h2 { margin: 0 0 8px; font-size: 18px; }
.workspace-state p { margin: 0 0 20px; color: var(--color-text-secondary); }
.workspace-actions { display: flex; justify-content: center; gap: 12px; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; color: var(--color-text-secondary); margin-bottom: var(--space-lg); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.practice-topbar { background: #fff; border-radius: 10px; padding: 14px 18px; margin-bottom: 12px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.topbar-stats { display: flex; gap: 16px; margin-bottom: 8px; }
.ts-item { font-size: 13px; }
.ts-item.total { font-weight: 600; color: #303133; }
.ts-item.done { color: #52B87A; }
.ts-item.pending { color: #E6A23C; }
.topbar-progress { display: flex; align-items: center; gap: 8px; }
.tp-bar { flex: 1; height: 6px; background: #F0F0F0; border-radius: 3px; overflow: hidden; }
.tp-fill { height: 100%; border-radius: 3px; background: linear-gradient(90deg, #FFB84D, #FF9A3C); transition: width 0.4s; }
.tp-text { font-size: 12px; font-weight: 600; color: #FFB84D; min-width: 32px; text-align: right; }
.answer-sheet { background: #fff; border-radius: 10px; padding: 12px 16px; margin-bottom: 12px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.as-title { font-size: 12px; color: #909399; display: block; margin-bottom: 8px; font-weight: 500; }
.as-grid { display: flex; flex-wrap: wrap; gap: 6px; }
.as-item { width: 32px; height: 32px; border-radius: 6px; border: 1px solid #E4E7ED; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #909399; cursor: pointer; transition: all 0.15s; background: #fff; }
.as-item:hover { border-color: #FFB84D; color: #FFB84D; }
.as-item.answered { background: #FFFBF5; border-color: #FFB84D; color: #E6A030; font-weight: 600; }
.as-item.current { background: #FFB84D; border-color: #FFB84D; color: #fff; font-weight: 600; }
.question-list { padding-bottom: 80px; }
.question-card { background: #fff; border-radius: 10px; padding: 18px; margin-bottom: 12px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.teacher-task-practice { padding-bottom: 80px; }
.teacher-task-kicker { margin: 4px 0 12px; color: #48673d; font-size: 15px; font-weight: 700; }
.teacher-task-progress { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 12px; color: #718a69; font-size: 13px; }
.teacher-task-question-card { min-height: 360px; padding: 28px 32px; border: 1px solid #d6e9c7; box-shadow: 0 8px 24px rgba(69, 103, 48, .08); }
.teacher-task-question-card .q-number { color: #759467; font-weight: 650; }
.teacher-task-question-card .q-title { margin: 18px 0 24px; color: #294326; font-size: 22px; font-weight: 700; line-height: 1.65; }
.teacher-task-question-card .q-options { gap: 14px; }
.teacher-task-question-card .q-option { min-height: 68px; padding: 14px 18px; border-color: #cfe3b3; border-radius: 12px; color: #385732; font-size: 17px; }
.teacher-task-question-card .q-option:hover, .teacher-task-question-card .q-option.selected { border-color: #9fc676; background: #f6fbee; }
.teacher-task-question-card .opt-label { width: 30px; height: 30px; border-color: #b9d89a; font-size: 14px; }
.teacher-task-question-card .q-option.selected .opt-label { background: #77a94d; border-color: #77a94d; }
.q-number { font-size: 13px; color: #909399; margin-bottom: 8px; display: flex; align-items: center; gap: 8px; }
.q-status-tag { font-size: 11px; padding: 1px 8px; border-radius: 8px; background: #F9FAFB; }
.q-status-tag.done { background: #F0FAF4; color: #52B87A; }
.q-title { font-size: 15px; font-weight: 500; color: #303133; margin-bottom: 12px; line-height: 1.6; }
.q-options { display: flex; flex-direction: column; gap: 8px; }
.q-option { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1px solid #E4E7ED; border-radius: 8px; cursor: pointer; font-size: 14px; transition: all 0.15s; }
.q-option:hover { border-color: #FFB84D; }
.q-option.selected { border-color: #FFB84D; background: #FFFBF5; }
.q-option-checkbox .opt-checkbox-label { border-radius: 4px; }
.opt-label { width: 24px; height: 24px; border-radius: 50%; border: 1px solid #E4E7ED; display: flex; align-items: center; justify-content: center; font-size: 12px; flex-shrink: 0; }
.q-option.selected .opt-label { background: #FFB84D; color: #fff; border-color: #FFB84D; }
.bottom-bar { position: fixed; bottom: 0; left: 0; right: 0; background: #fff; border-top: 1px solid #E8ECF0; padding: 10px 20px; display: flex; align-items: center; justify-content: space-between; z-index: 100; box-shadow: 0 -2px 8px rgba(0,0,0,0.06); max-width: 860px; margin: 0 auto; }
.bb-info { font-size: 13px; color: #909399; }
.bb-remain { margin-left: 8px; color: #E6A23C; }
.bb-btn { padding: 10px 28px; border: none; border-radius: 8px; font-size: 14px; font-weight: 500; cursor: pointer; opacity: 0.6; background: #E4E7ED; color: #909399; transition: all 0.2s; }
.bb-btn-ready { opacity: 1; background: linear-gradient(135deg, #FFB84D, #FF9A3C); color: #fff; }
.bb-btn-ready:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(255,184,77,0.4); }
.bb-btn:disabled { cursor: not-allowed; }
.submit-area { display: flex; gap: var(--space-md); align-items: center; margin: var(--space-lg) 0; }
.submit-btn { padding: 12px 32px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-button); font-size: var(--font-size-md); cursor: pointer; }
.submit-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.next-btn { padding: 10px 28px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-button); font-size: var(--font-size-sm); cursor: pointer; margin-left: auto; }
.result-header { margin-bottom: var(--space-lg); text-align: center; }
.result-header h2 { font-size: var(--font-size-xl); color: var(--color-text-primary); }
@media (max-width: 640px) {
  .teacher-task-question-card { min-height: 0; padding: 22px 18px; }
  .teacher-task-question-card .q-title { font-size: 19px; }
  .teacher-task-question-card .q-option { min-height: 60px; font-size: 16px; }
  .teacher-task-progress { flex-wrap: wrap; }
}
</style>
