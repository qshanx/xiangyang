<template>
  <div class="practice-page">
    <button class="back-btn" @click="goBack">← 返回课时</button>

    <GrowthFeedback
      :visible="showFeedback"
      subject="练习"
      :task="'课时 ' + lessonId + ' 练习'"
      task-type="practice"
      :source-id="lessonId"
      :correct-count="result.correct"
      :total-count="result.total"
      @close="showFeedback = false"
    />

    <div v-if="loading" class="loading">加载题目中...</div>

    <!-- 答题模式 -->
    <template v-if="!loading && !submitted">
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

          <div v-if="q.options?.length && (q.type === 'choice' || q.type === 'single_choice' || q.type === 'boolean' || !q.type)" class="q-options">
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

          <div v-else-if="q.type === 'true_false' || q.type === 'judgment'" class="q-options q-options-inline">
            <label class="q-option q-option-half" :class="{ selected: answers[q.id] === '正确' }" @click="selectAnswer(q.id, '正确')">
              <span class="opt-label">✔</span><span>正确</span>
            </label>
            <label class="q-option q-option-half" :class="{ selected: answers[q.id] === '错误' }" @click="selectAnswer(q.id, '错误')">
              <span class="opt-label">✘</span><span>错误</span>
            </label>
          </div>

          <div v-else-if="q.type === 'blank' || q.type === 'fill_blank' || detectFillBlank(q)" class="q-options">
            <el-input v-model="fillAnswers[q.id]" placeholder="请输入答案" size="large" clearable @input="onFillInput(q.id)" />
          </div>

          <div v-else-if="q.type === 'short_answer' || q.type === 'essay' || detectEssay(q)" class="q-options">
            <el-input v-model="essayAnswers[q.id]" type="textarea" :rows="4" placeholder="请输入你的回答" @input="onEssayInput(q.id)" />
          </div>

          <div v-else class="q-options">
            <el-input v-model="fillAnswers[q.id]" placeholder="请输入答案" size="large" @input="onFillInput(q.id)" />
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
    <template v-if="!loading && submitted && !safeWorkspace">
      <div class="result-header">
        <h2>📊 练习结果</h2>
        <div class="result-summary">
          <div class="result-big">{{ result.accuracy }}%</div>
          <div class="result-detail">正确 {{ result.correct }} / {{ result.total }} 题</div>
          <div class="result-bar-wrap"><div class="result-bar-fill" :style="{ width: result.accuracy+'%', background: result.accuracy >= 60 ? '#52B87A' : '#F56C6C' }"></div></div>
        </div>
      </div>

      <div class="question-list">
        <div class="question-card" v-for="(r, i) in result.results || []" :key="r.questionId"
          :class="r.isCorrect ? 'card-correct' : 'card-wrong'">
          <div class="q-number">
            第 {{ i + 1 }} 题
            <span :class="r.isCorrect ? 'tag-correct' : 'tag-wrong'">{{ r.isCorrect ? '✅ 正确' : '❌ 错误' }}</span>
          </div>
          <div class="q-title">{{ r.title }}</div>
          <!-- 有选项的题目 -->
          <div v-if="getOptions(r.questionId).length" class="q-options">
            <div class="q-option readonly"
              v-for="opt in getOptions(r.questionId)" :key="opt.label"
              :class="{
                'option-correct': opt.label === (r.correctAnswer || getCorrectAnswer(r.questionId)),
                'option-wrong': opt.label === r.userAnswer && !r.isCorrect,
                'option-selected': opt.label === r.userAnswer,
              }">
              <span class="opt-label">{{ opt.label }}</span>
              <span>{{ opt.content }}</span>
              <span v-if="opt.label === (r.correctAnswer || getCorrectAnswer(r.questionId))" class="opt-check">✓</span>
            </div>
          </div>
          <!-- 无选项的题目（填空/简答） -->
          <div v-else class="q-answer-display">
            <p><strong>我的答案：</strong><span :class="r.isCorrect ? 'text-correct' : 'text-wrong'">{{ r.userAnswer || '未作答' }}</span></p>
            <p v-if="!r.isCorrect"><strong>正确答案：</strong><span class="text-correct">{{ r.correctAnswer }}</span></p>
          </div>
          <div class="q-analysis">{{ r.analysis }}</div>
        </div>
      </div>

      <div class="submit-area">
        <button class="back-btn" @click="goBack">← 返回课时</button>
        <button v-if="nextLessonId" class="next-btn" @click="goNextLesson">继续下一课 →</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { ElMessage } from 'element-plus'
import GrowthFeedback from '@/components/GrowthFeedback.vue'
import { decodeLearningAnswerWorkspace, workspaceAnswers, workspaceSubmissionKey, type LearningAnswerWorkspace } from '@/modules/learning-answer-workspace'

const route = useRoute()
const router = useRouter()
const lessonId = Number(route.params.id)
const startTime = Date.now()
const practiceSource = (route.query.source as string) || 'sync'
const practiceTypeMap: Record<string, string> = { sync: 'sync_practice', special: 'special_practice', smart: 'smart_practice' }
const practiceType = practiceTypeMap[practiceSource] || 'sync_practice'
const retestTaskRef = typeof route.query.retestTaskRef === 'string'
  && /^daily-task:[1-9]\d*$/.test(route.query.retestTaskRef)
  ? route.query.retestTaskRef
  : null
const retestCycleRef = typeof route.query.retestCycleRef === 'string'
  && /^learning-evidence:[1-9]\d*$/.test(route.query.retestCycleRef)
  ? route.query.retestCycleRef
  : null
const reinforcementTaskRef = typeof route.query.reinforcementTaskRef === 'string'
  && /^daily-task:[1-9]\d*$/.test(route.query.reinforcementTaskRef)
  ? route.query.reinforcementTaskRef
  : null
const reinforcementKnowledgePointRef = typeof route.query.reinforcementKnowledgePointRef === 'string'
  && /^knowledge-point:[1-9]\d*$/.test(route.query.reinforcementKnowledgePointRef)
  ? route.query.reinforcementKnowledgePointRef
  : null
const reinforcementMode = reinforcementTaskRef !== null || reinforcementKnowledgePointRef !== null

const loading = ref(true)
const questions = ref<any[]>([])
const answers = ref<Record<number, string>>({})        // 单选/判断的答案
const multiAnswers = ref<Record<number, string[]>>({}) // 多选的答案
const fillAnswers = ref<Record<number, string>>({})    // 填空/输入框的答案
const essayAnswers = ref<Record<number, string>>({})   // 简答的答案
const submitted = ref(false)
const result = ref<any>({ total: 0, correct: 0, accuracy: 0, results: [] })
const nextLessonId = ref<number | null>(null)
const optionsCache = ref<Record<number, any[]>>({})
const showFeedback = ref(false)
const safeWorkspace = ref<LearningAnswerWorkspace | null>(null)
const workspaceRoundRef = typeof route.query.roundRef === 'string' && /^learning-round:[1-9]\d*$/.test(route.query.roundRef)
  ? route.query.roundRef : null
const workspaceKind = route.query.workspaceKind === 'correction' || route.query.workspaceKind === 'variant_practice'
  ? route.query.workspaceKind
  : 'micro_assessment'

function typeLabel(q: any): string {
  if (q.type === 'multiple_choice') return '多选题'
  if (q.type === 'true_false' || q.type === 'judgment') return '判断题'
  if (q.type === 'blank' || q.type === 'fill_blank') return '填空题'
  if (q.type === 'short_answer' || q.type === 'essay') return '简答题'
  if (q.type === 'choice' || q.type === 'single_choice') return '单选题'
  if (q.options?.length) return '单选题'
  if (detectFillBlank(q)) return '填空题'
  if (detectEssay(q)) return '简答题'
  return '输入题'
}

function detectFillBlank(q: any): boolean {
  if (q.options?.length) return false
  if (q.type === 'blank' || q.type === 'fill_blank') return true
  const t = (q.title || '').toLowerCase()
  return t.includes('填空') || t.includes('____') || t.includes('（）')
}
function detectEssay(q: any): boolean {
  if (q.options?.length) return false
  if (q.type === 'short_answer' || q.type === 'essay') return true
  const t = (q.title || '').toLowerCase()
  return t.includes('简答') || t.includes('说明') || t.includes('分析') || t.includes('为什么') || t.includes('谈谈')
}

function getAnswerFor(qid: number): string {
  if (answers.value[qid] !== undefined) return answers.value[qid]
  if (multiAnswers.value[qid]?.length) return multiAnswers.value[qid].sort().join(',')
  if (fillAnswers.value[qid] !== undefined) return fillAnswers.value[qid]
  if (essayAnswers.value[qid] !== undefined) return essayAnswers.value[qid]
  return ''
}

function isQuestionAnswered(q: any): boolean {
  if (q.type === 'multiple_choice') return (multiAnswers.value[q.id]?.length || 0) > 0
  if (q.type === 'blank' || q.type === 'fill_blank') return (fillAnswers.value[q.id] || '').trim().length > 0
  if (q.type === 'short_answer' || q.type === 'essay') return (essayAnswers.value[q.id] || '').trim().length > 0
  if (!q.type || q.type === 'choice' || q.type === 'single_choice' || q.type === 'true_false' || q.type === 'judgment') {
    return answers.value[q.id] !== undefined && answers.value[q.id] !== ''
  }
  // fallback: check any answer source
  return getAnswerFor(q.id).length > 0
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
function onEssayInput(qid: number) {
  essayAnswers.value = { ...essayAnswers.value }
}

function getOptions(qid: number) {
  return optionsCache.value[qid] || []
}

function getCorrectAnswer(qid: number): string {
  const r = result.value.results.find((x: any) => x.questionId === qid)
  return r?.correctAnswer || ''
}

function getDisplayAnswer(qid: number): string {
  if (answers.value[qid] !== undefined) return answers.value[qid]
  if (multiAnswers.value[qid]?.length) return multiAnswers.value[qid].sort().join(',')
  return fillAnswers.value[qid] !== undefined ? fillAnswers.value[qid] : (essayAnswers.value[qid] || '')
}

async function submitAnswers() {
  if (!canSubmit.value) return
  try {
    if (safeWorkspace.value && workspaceRoundRef) {
      const values: Record<number, string | readonly string[]> = {}
      for (const question of safeWorkspace.value.questions) {
        values[question.ordinal] = question.inputKind === 'multiple_choice'
          ? [...(multiAnswers.value[question.ordinal] || [])]
          : question.inputKind === 'fill_blank'
            ? (fillAnswers.value[question.ordinal] || '')
            : (answers.value[question.ordinal] || '')
      }
      const endpointKind = workspaceKind === 'variant_practice' ? 'variant-practice' : workspaceKind
      await request.post(`/student/learning-answer-workspaces/${endpointKind}/${encodeURIComponent(workspaceRoundRef)}`, {
        expectedRoundVersion: safeWorkspace.value.ownerVersion,
        answers: workspaceAnswers(safeWorkspace.value, values),
      }, { headers: { 'Idempotency-Key': workspaceSubmissionKey(safeWorkspace.value) } })
      submitted.value = true
      return
    }
    const ansList = questions.value.map(q => ({
      questionId: q.id,
      answer: getAnswerFor(q.id),
    }))
    const elapsedMinutes = Math.max(1, Math.floor((Date.now() - startTime) / 60000))
    const res = retestTaskRef
      ? await request.post(`/student/lessons/${lessonId}/spaced-retest`, {
        taskId: Number(retestTaskRef.replace(/^daily-task:/, '')),
        answers: ansList,
      })
      : reinforcementMode
        ? await request.post(`/student/lessons/${lessonId}/reinforcement-practice`, {
          taskId: Number(reinforcementTaskRef!.replace(/^daily-task:/, '')),
          knowledgePointId: Number(reinforcementKnowledgePointRef!.replace(/^knowledge-point:/, '')),
          answers: ansList,
        })
      : await request.post('/student/practice/submit', {
        lessonId,
        answers: ansList,
        durationMinutes: elapsedMinutes,
        practiceType,
      })
    const data = res.data || res
    result.value = retestTaskRef ? decodeRetestResult(data)
      : reinforcementMode ? decodeReinforcementResult(data) : data
    submitted.value = true
    showFeedback.value = true
    try { sessionStorage.setItem('gf_done_practice_' + lessonId, String(Date.now())); sessionStorage.setItem('gf_done_practice', String(Date.now())) } catch {}
  } catch {
    ElMessage.error('提交失败，请重试')
  }
}

function goBack() {
  router.push('/student/lesson/' + lessonId)
}

function goNextLesson() {
  if (nextLessonId.value) router.push('/student/lesson/' + nextLessonId.value)
}

async function loadPractice() {
  loading.value = true
  try {
    if (workspaceRoundRef) {
      const endpointKind = workspaceKind === 'variant_practice' ? 'variant-practice' : workspaceKind
      const response = await request.get(`/student/learning-answer-workspaces/${endpointKind}/${encodeURIComponent(workspaceRoundRef)}`)
      const workspace = decodeLearningAnswerWorkspace(response.data || response)
      safeWorkspace.value = workspace
      questions.value = workspace.questions.map(question => ({
        id: question.ordinal, type: question.inputKind, title: question.prompt,
        options: 'options' in question ? question.options : [],
      }))
      loading.value = false
      return
    }
    if (retestTaskRef && (!retestCycleRef || reinforcementMode)) throw new Error('missing_retest_cycle')
    if (reinforcementMode && (!reinforcementTaskRef || !reinforcementKnowledgePointRef)) throw new Error('missing_reinforcement_scope')
    const res = retestTaskRef
      ? await request.get(`/student/lessons/${lessonId}/spaced-retest`, {
        params: {
          taskId: Number(retestTaskRef.replace(/^daily-task:/, '')),
          cycleId: Number(retestCycleRef!.replace(/^learning-evidence:/, '')),
        },
      })
      : reinforcementMode
        ? await request.get(`/student/lessons/${lessonId}/reinforcement-practice`, {
          params: {
            taskId: Number(reinforcementTaskRef!.replace(/^daily-task:/, '')),
            knowledgePointId: Number(reinforcementKnowledgePointRef!.replace(/^knowledge-point:/, '')),
          },
        })
      : await request.get('/student/lessons/' + lessonId + '/practice')
    const data = res.data || res
    questions.value = retestTaskRef ? decodeRetestQuestions(data)
      : reinforcementMode ? decodeReinforcementQuestions(data) : data || []
    // Cache options for result display
    for (const q of questions.value) {
      optionsCache.value[q.id] = q.options || []
    }
  } catch {
    ElMessage.error('加载题目失败')
    questions.value = []
  }
  loading.value = false
}

function decodeRetestQuestions(value: any) {
  if (!value || value.view !== 'spaced_retest_questions' || !Array.isArray(value.questions)
    || value.questions.length !== 3) throw new Error('invalid_retest_questions')
  return value.questions.map((question: any) => {
    if (!question || !/^question:[1-9]\d*$/.test(question.questionRef)
      || typeof question.type !== 'string' || typeof question.stem !== 'string'
      || !Array.isArray(question.options)
      || !question.options.every((option: any) => option && typeof option.label === 'string' && typeof option.content === 'string'
        && Object.keys(option).length === 2)
      || !['questionRef', 'type', 'stem', 'options'].every(key => key in question)
      || Object.keys(question).length !== 4) throw new Error('invalid_retest_question')
    return { id: Number(question.questionRef.replace(/^question:/, '')), type: question.type,
      title: question.stem, options: question.options }
  })
}

function decodeReinforcementQuestions(value: any) {
  if (!value || value.view !== 'reinforcement_practice_questions'
    || !/^lesson:[1-9]\d*$/.test(value.lessonRef)
    || !/^daily-task:[1-9]\d*$/.test(value.taskRef)
    || !/^knowledge-point:[1-9]\d*$/.test(value.knowledgePointRef)
    || !Array.isArray(value.questions) || value.questions.length !== 3
    || Object.keys(value).length !== 5) throw new Error('invalid_reinforcement_questions')
  return value.questions.map((question: any) => {
    if (!question || !/^question:[1-9]\d*$/.test(question.questionRef)
      || typeof question.type !== 'string' || typeof question.stem !== 'string'
      || !Array.isArray(question.options)
      || !question.options.every((option: any) => option && typeof option.label === 'string' && typeof option.content === 'string' && Object.keys(option).length === 2)
      || !['questionRef', 'type', 'stem', 'options'].every(key => key in question)
      || Object.keys(question).length !== 4) throw new Error('invalid_reinforcement_question')
    return { id: Number(question.questionRef.replace(/^question:/, '')), type: question.type, title: question.stem, options: question.options }
  })
}

function decodeRetestResult(value: any) {
  const retest = value?.retest
  if (!retest || retest.total !== 3 || !Number.isInteger(retest.correct) || retest.correct < 0 || retest.correct > 3
    || !Number.isInteger(retest.score) || retest.score !== Math.round(retest.correct / retest.total * 100)
    || !Array.isArray(retest.items) || retest.items.length !== 3) throw new Error('invalid_retest_result')
  const results = retest.items.map((item: any) => {
    if (!item || !/^question:[1-9]\d*$/.test(item.questionRef) || typeof item.correct !== 'boolean'
      || (item.title !== undefined && typeof item.title !== 'string')
      || (item.type !== undefined && typeof item.type !== 'string')
      || (item.userAnswer !== undefined && typeof item.userAnswer !== 'string')
      || (item.correctAnswer !== undefined && typeof item.correctAnswer !== 'string')
      || (item.analysis !== undefined && item.analysis !== null && typeof item.analysis !== 'string')) {
      throw new Error('invalid_retest_item')
    }
    return { questionId: Number(item.questionRef.replace(/^question:/, '')), isCorrect: item.correct,
      title: item.title || '', userAnswer: item.userAnswer, correctAnswer: item.correctAnswer, analysis: item.analysis }
  })
  return { total: retest.total, correct: retest.correct, accuracy: retest.score, results }
}

function decodeReinforcementResult(value: any) {
  const reinforcement = value?.reinforcement
  if (!reinforcement || !/^daily-task:[1-9]\d*$/.test(reinforcement.taskRef)
    || reinforcement.total !== 3 || !Number.isInteger(reinforcement.correct)
    || reinforcement.correct < 0 || reinforcement.correct > 3
    || !Number.isInteger(reinforcement.score) || reinforcement.score !== Math.round(reinforcement.correct / reinforcement.total * 100)
    || !Array.isArray(reinforcement.items) || reinforcement.items.length !== 3) throw new Error('invalid_reinforcement_result')
  const results = reinforcement.items.map((item: any) => {
    if (!item || !/^question:[1-9]\d*$/.test(item.questionRef) || typeof item.correct !== 'boolean'
      || (item.title !== undefined && typeof item.title !== 'string')
      || (item.type !== undefined && typeof item.type !== 'string')
      || (item.userAnswer !== undefined && typeof item.userAnswer !== 'string')
      || (item.correctAnswer !== undefined && typeof item.correctAnswer !== 'string')
      || (item.analysis !== undefined && item.analysis !== null && typeof item.analysis !== 'string')) throw new Error('invalid_reinforcement_item')
    return { questionId: Number(item.questionRef.replace(/^question:/, '')), isCorrect: item.correct,
      title: item.title || '', userAnswer: item.userAnswer, correctAnswer: item.correctAnswer, analysis: item.analysis }
  })
  return { total: reinforcement.total, correct: reinforcement.correct, accuracy: reinforcement.score, results }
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
.question-card.card-correct { border-left: 4px solid #52B87A; }
.question-card.card-wrong { border-left: 4px solid #F56C6C; }
.q-number { font-size: 13px; color: #909399; margin-bottom: 8px; display: flex; align-items: center; gap: 8px; }
.q-status-tag { font-size: 11px; padding: 1px 8px; border-radius: 8px; background: #F9FAFB; }
.q-status-tag.done { background: #F0FAF4; color: #52B87A; }
.tag-correct { color: #52B87A; font-size: 12px; }
.tag-wrong { color: #F56C6C; font-size: 12px; }
.q-title { font-size: 15px; font-weight: 500; color: #303133; margin-bottom: 12px; line-height: 1.6; }
.q-options { display: flex; flex-direction: column; gap: 8px; }
.q-option { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1px solid #E4E7ED; border-radius: 8px; cursor: pointer; font-size: 14px; transition: all 0.15s; }
.q-option:hover { border-color: #FFB84D; }
.q-option.selected { border-color: #FFB84D; background: #FFFBF5; }
.q-option.readonly { cursor: default; }
.q-option-checkbox .opt-checkbox-label { border-radius: 4px; }
.q-options-inline { display: flex; flex-direction: row; gap: 8px; }
.q-option-half { flex: 1; justify-content: center; }
.option-correct { border-color: #52B87A; background: #F0FAF4; }
.option-wrong { border-color: #F56C6C; background: #FEF0F0; }
.opt-label { width: 24px; height: 24px; border-radius: 50%; border: 1px solid #E4E7ED; display: flex; align-items: center; justify-content: center; font-size: 12px; flex-shrink: 0; }
.q-option.selected .opt-label { background: #FFB84D; color: #fff; border-color: #FFB84D; }
.option-correct .opt-label { background: #52B87A; color: #fff; border-color: #52B87A; }
.option-wrong .opt-label { background: #F56C6C; color: #fff; border-color: #F56C6C; }
.opt-check { color: #52B87A; margin-left: auto; font-weight: bold; }
.q-analysis { margin-top: 8px; padding: 10px 14px; background: #F9FAFB; border-radius: 8px; font-size: 14px; color: #606266; line-height: 1.6; }
.q-answer-display { padding: 8px 0; }
.q-answer-display p { margin: 4px 0; font-size: 14px; }
.text-correct { color: #52B87A; font-weight: 500; }
.text-wrong { color: #F56C6C; font-weight: 500; }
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
.result-summary { margin-top: var(--space-md); }
.result-big { font-size: 48px; font-weight: bold; color: var(--color-primary); }
.result-detail { font-size: var(--font-size-sm); color: var(--color-text-secondary); margin: 4px 0 var(--space-md); }
.result-bar-wrap { height: 10px; background: #F0F0F0; border-radius: 5px; overflow: hidden; max-width: 400px; margin: 0 auto; }
.result-bar-fill { height: 100%; border-radius: 5px; transition: width 0.8s; }
</style>
