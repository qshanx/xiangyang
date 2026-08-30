<template>
  <div class="practice-page">
    <button class="back-btn" @click="goBack">← 返回自主学习</button>

    <div v-if="loading" class="loading">加载题目中...</div>

    <section v-if="!loading && (workspaceUnavailable || workspaceLoadFailed)" class="workspace-state" role="status">
      <h2>{{ workspaceLoadFailed ? '题目暂时不可用' : '当前学习步骤没有可安全呈现的题目' }}</h2>
      <p>{{ workspaceLoadFailed ? '请稍后重试，或返回自主学习继续其他步骤。' : '请从自主学习入口重新开始。' }}</p>
      <div class="workspace-actions">
        <button v-if="workspaceLoadFailed" class="back-btn" @click="loadPractice">重试</button>
        <button class="back-btn" @click="goBack">返回自主学习</button>
      </div>
    </section>

    <!-- 答题模式 -->
    <template v-if="!loading && !submitted && !workspaceUnavailable && !workspaceLoadFailed">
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

      <div class="answer-sheet" v-if="questions.length > 0">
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

      <div class="question-list">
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
        <button class="bb-btn" :class="{ 'bb-btn-ready': canSubmit }" @click="submitAnswers" :disabled="!canSubmit">
          {{ canSubmit ? '提交答案' : ('提交答案（' + (questions.length - answeredCount) + '题未答）') }}
        </button>
      </div>
    </template>

    <!-- 结果模式 -->
    <template v-if="!loading && submitted && safeWorkspace">
      <div class="result-header"><h2>已提交微测</h2><p>本次答案已交由学习轮次处理，请返回学习路径继续下一步。</p></div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { decodeLearningAnswerWorkspace, resolveLearningAnswerWorkspaceLocator, workspaceAnswers, workspaceSubmissionKey, type LearningAnswerWorkspace } from '@/modules/learning-answer-workspace'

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
const safeWorkspace = ref<LearningAnswerWorkspace | null>(null)
const workspaceLocator = resolveLearningAnswerWorkspaceLocator({ routeName: route.name, params: route.params, query: route.query })
const workspaceRoundRef = workspaceLocator?.ownerRef ?? null
const workspaceKind = workspaceLocator?.workspaceKind ?? null
const workspaceUnavailable = ref(false)
const workspaceLoadFailed = ref(false)

function workspaceEndpointKind(kind: LearningAnswerWorkspace['workspaceKind']): string {
  return kind === 'variant_practice' ? 'variant-practice' : kind === 'spaced_retest' ? 'spaced-retest' : kind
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

async function submitAnswers() {
  if (!canSubmit.value) return
  try {
    if (!safeWorkspace.value || !workspaceRoundRef || !workspaceKind) {
      workspaceUnavailable.value = true
      return
    }
    const values: Record<number, string | readonly string[]> = {}
    for (const question of safeWorkspace.value.questions) {
      values[question.ordinal] = question.inputKind === 'multiple_choice'
        ? [...(multiAnswers.value[question.ordinal] || [])]
        : question.inputKind === 'fill_blank'
          ? (fillAnswers.value[question.ordinal] || '')
          : (answers.value[question.ordinal] || '')
    }
    const endpointKind = workspaceEndpointKind(workspaceKind)
    await request.post(`/student/learning-answer-workspaces/${endpointKind}/${encodeURIComponent(workspaceRoundRef)}`, {
      expectedRoundVersion: safeWorkspace.value.ownerVersion,
      answers: workspaceAnswers(safeWorkspace.value, values),
    }, { headers: { 'Idempotency-Key': workspaceSubmissionKey(safeWorkspace.value) } })
    submitted.value = true
  } catch {
    workspaceLoadFailed.value = true
  }
}

function goBack() {
  router.push('/student/learn')
}

async function loadPractice() {
  loading.value = true
  workspaceUnavailable.value = false
  workspaceLoadFailed.value = false
  try {
    if (workspaceRoundRef && workspaceKind) {
      const endpointKind = workspaceEndpointKind(workspaceKind)
      const response = await request.get(`/student/learning-answer-workspaces/${endpointKind}/${encodeURIComponent(workspaceRoundRef)}`)
      const workspace = decodeLearningAnswerWorkspace(response.data || response)
      if (workspace.workspaceKind !== workspaceKind) throw new Error('workspace_kind_mismatch')
      safeWorkspace.value = workspace
      questions.value = workspace.questions.map(question => ({
        id: question.ordinal, type: question.inputKind, title: question.prompt,
        options: 'options' in question ? question.options : [],
        blank: 'blanks' in question ? { maxLength: question.blanks[0].maxLength } : null,
      }))
      loading.value = false
      return
    }
    workspaceUnavailable.value = true
    loading.value = false
    return
  } catch {
    workspaceLoadFailed.value = true
    questions.value = []
  }
  loading.value = false
}

const activeQuestionIndex = ref(0)
const progressPercent = computed(() => questions.value.length > 0 ? Math.round(answeredCount.value / questions.value.length * 100) : 0)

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


onMounted(() => { loadPractice() })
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
</style>
