<template>
  <div class="wrongbook-page" :class="{ 'detail-open': mobileDetail && selected }">
    <section class="book-toolbar" aria-label="筛选错题">
      <div v-if="loadState === 'ready'" class="book-stats" aria-label="错题概况"><div><span>收录总数</span><strong>{{ wrongList.length }}</strong></div><div><span>待订正</span><strong>{{ wrongList.filter(question => !question.isResolved).length }}</strong></div><div><span>已订正</span><strong>{{ wrongList.filter(question => question.isResolved).length }}</strong></div></div>
      <div class="command-bar">
        <div class="correction-summary"><span v-if="loadState === 'ready'">{{ filterSubject || '全部学科' }} · {{ currentStatusLabel }}</span><span v-else>错题</span><strong>{{ loadState === 'ready' ? filteredList.length : '—' }}</strong><span>题</span></div>
        <div class="header-actions">
        <label class="search"><span class="sr-only">搜索题目、知识点或来源</span><input v-model="search" type="search" placeholder="搜索题目、知识点或来源" :disabled="submitting" /></label>
        <button type="button" class="quiet refresh" :disabled="submitting || loadState === 'loading'" @click="loadWrongQuestions">刷新</button><button type="button" class="primary upload" :disabled="submitting" @click="uploadOpen = true">上传错题</button>
          <button type="button" class="primary start-correction" :disabled="loadState !== 'ready' || !filteredList.length || submitting" @click="beginPractice">{{ filterStatus === 'resolved' ? '开始回顾' : '开始订正' }} <span aria-hidden="true">→</span></button>
        </div>
      </div>
      <div class="filter-row">
        <div class="subjects"><button v-for="subject in subjects" :key="subject" type="button" :aria-pressed="filterSubject === subject" :class="{ active: filterSubject === subject }" :disabled="submitting" @click="changeSubject(subject)">{{ subject || '全部学科' }}</button></div>
        <div class="statuses" role="group" aria-label="订正状态"><button v-for="status in statuses" :key="status.value" type="button" :aria-pressed="filterStatus === status.value" :class="{ active: filterStatus === status.value }" :disabled="submitting" @click="changeStatus(status.value)">{{ status.label }} <span>{{ loadState === 'ready' ? statusCount(status.value) : '—' }}</span></button></div>
      </div>
    </section>

    <div v-if="loadState === 'loading'" class="page-message" role="status">正在读取错题…</div>
    <div v-else-if="loadState === 'failed'" class="page-message" role="alert"><h2>错题暂时没有加载出来</h2><p>请检查网络后重试。</p><button type="button" class="primary" @click="loadWrongQuestions">重新加载</button></div>
    <div v-else class="book-workspace" :class="{ 'mobile-detail': mobileDetail && selected }">
      <aside class="question-list" aria-label="错题目录">
        <div class="list-heading"><strong>{{ filteredList.length }} 道错题</strong><span>最近收录在前</span></div>
        <div v-if="!filteredList.length" class="list-empty"><h3>{{ wrongList.length ? '没有符合条件的题目' : '还没有收录错题' }}</h3><p>{{ wrongList.length ? '试试其他学科、状态或关键词。' : '完成练习后，判错的题目会显示在这里。' }}</p></div>
        <button v-for="(question, index) in filteredList" :key="question.id" type="button" class="question-row" :class="{ selected: selectedId === question.id }" :aria-pressed="selectedId === question.id" :disabled="submitting" @click="selectQuestion(question.id, true)">
          <div class="row-meta"><span>{{ question.subject || '未分类' }} · {{ wrongQuestionTypeLabel(question.questionType) }}</span><span class="state-dot" :class="{ resolved: question.isResolved }">{{ question.isResolved ? '已订正' : '待订正' }}</span></div>
          <div class="row-title"><span class="row-number">{{ String(index + 1).padStart(2, '0') }}</span><span class="rich-copy" v-html="renderRichMarkdown(question.title || '题目内容暂缺')" /></div>
          <div class="row-foot"><span>{{ knowledgePointLabel(question) }}</span><time>{{ formatDate(question.createdAt) }}</time></div>
        </button>
      </aside>

      <article v-if="selected" class="question-detail" aria-label="错题详情">
        <div class="detail-top"><button type="button" class="quiet back-button" :disabled="submitting" @click="returnToList">← 返回列表</button><span>{{ selected.subject || '未分类' }} / {{ wrongQuestionTypeLabel(selected.questionType) }}</span><span class="status-pill" :class="{ resolved: selected.isResolved }">{{ selected.isResolved ? '已订正' : '待订正' }}</span></div>
        <div class="detail-content">
          <div ref="detailHeading" class="question-heading" tabindex="-1"><h2>再独立做一遍</h2><div v-if="selected.createdAt || selected.hasSourceImage" class="question-heading-actions"><span v-if="selected.createdAt">{{ formatDate(selected.createdAt) }} 收录</span><button v-if="selected.hasSourceImage" type="button" class="quiet source-image-button" :aria-expanded="showSourceImage" @click="showSourceImage = !showSourceImage">{{ showSourceImage ? '收起原图' : '查看原题' }}</button></div></div>
          <section class="knowledge-context" :class="`status-${selected.knowledgePointStatus}`" aria-label="关联知识点">
            <div class="knowledge-context-heading"><span>关联知识点</span><strong>{{ selected.knowledgePointStatus === 'matched' ? '已关联' : selected.knowledgePointStatus === 'pending' ? '待确认' : '待补充' }}</strong></div>
            <div v-if="selected.knowledgePoints.length" class="knowledge-chips"><span v-for="point in selected.knowledgePoints" :key="point">{{ point }}</span></div>
            <p>{{ selected.knowledgePointStatus === 'matched' ? '已从题库知识点目录关联，可据此回看同类题。' : selected.knowledgePointStatus === 'pending' ? '题目识别到了这些知识点，后台核对后会自动归档。' : '暂未关联知识点；不影响先完成这道题，需要时可查看原题核对。' }}</p>
          </section>
          <WrongQuestionSourceImage v-if="showSourceImage && selected.hasSourceImage" :key="selected.id" :wrong-question-id="selected.id" :has-source-image="selected.hasSourceImage" />
          <div class="question-stem rich-copy" v-html="renderRichMarkdown(selected.title || reviewQuestion?.title || '题目内容暂缺')" />

          <section v-if="uploadedTraining" class="uploaded-training" aria-label="上传错题变式训练">
            <p class="training-kicker">AI 变式训练 · 第 {{ uploadedTraining.attempt }} 轮</p><h3>完成 5 题，全部答对才算掌握</h3>
            <form @submit.prevent="submitUploadedTraining">
              <fieldset :disabled="trainingBusy"><article v-for="(item, index) in uploadedTraining.questions" :key="item.id" class="training-card"><strong>变式 {{ index + 1 }}</strong><div class="rich-copy" v-html="renderRichMarkdown(item.title)" /><div v-if="item.options.length" class="answer-options"><label v-for="option in item.options" :key="option.label" class="answer-option" :class="{ chosen: uploadedAnswers[item.id] === option.label }"><input v-model="uploadedAnswers[item.id]" type="radio" :name="`uploaded-${item.id}`" :value="option.label" /><span class="option-letter">{{ option.label }}</span><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></label></div><label v-else class="text-answer">答案<textarea v-model="uploadedAnswers[item.id]" rows="3" /></label></article></fieldset>
              <p v-if="trainingMessage" class="training-message" :class="{ success: trainingMastered }">{{ trainingMessage }}</p><button type="submit" class="primary" :disabled="trainingBusy || !allUploadedAnswered">{{ trainingBusy ? '正在判定…' : '提交本轮训练' }}</button>
            </form>
          </section>

          <section v-if="!uploadedTraining" class="review-workspace" aria-label="重新练习">
            <p v-if="reviewState === 'loading'" role="status">正在加载题目…</p>
            <div v-else-if="reviewState === 'failed'" role="alert"><p>题目加载失败，请重试。</p><button type="button" class="secondary" @click="startReview(selected)">重新加载题目</button></div>
            <form v-else-if="!reviewResult && reviewQuestion" @submit.prevent="submitReview">
              <fieldset :disabled="submitting"><legend class="sr-only">填写本次答案</legend>
                <div v-if="displayedOptions.length" class="answer-options"><p class="answer-help">{{ displayedQuestionType === 'multiple_choice' ? '选择所有符合题意的选项' : '选择一个答案' }}</p><label v-for="option in displayedOptions" :key="option.label" class="answer-option" :class="{ chosen: displayedQuestionType === 'multiple_choice' ? chosenAnswers.includes(option.label) : singleAnswer === option.label }"><input v-if="displayedQuestionType === 'multiple_choice'" v-model="chosenAnswers" type="checkbox" :value="option.label" /><input v-else v-model="singleAnswer" type="radio" name="correction-answer" :value="option.label" /><span class="option-letter">{{ option.label }}</span><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></label></div>
                <label v-else class="text-answer">本次答案<textarea v-model="textAnswer" rows="5" placeholder="填写最终答案" /></label>
              </fieldset>
              <p v-if="multiAnswer.unsupported" class="error-message" role="alert">这道题的多选答案格式暂不支持提交，请先返回列表选择其他题目。</p>
              <p v-if="submitError" class="error-message" role="alert">{{ submitError }}</p>
              <div class="detail-actions practice-actions"><button type="submit" class="primary" :disabled="submitting || !answer.trim()">{{ submitting ? '正在提交…' : submitError ? '重试提交' : '提交答案' }}</button><button type="button" class="quiet" :disabled="submitting" @click="returnToList">返回列表</button></div>
            </form>
            <div v-if="reviewResult" class="review-result" aria-live="polite">
              <h3 :class="reviewResult.isCorrect ? 'result-correct' : 'result-wrong'">{{ reviewResult.isCorrect ? '这次答对了' : '还差一点，再看看思路' }}</h3>
              <p>{{ reviewResult.resolved ? '本题已订正，之后仍可在「已订正」中回顾。' : reviewResult.isCorrect ? '这次作答正确，本题当前仍为待订正。' : '本题仍在待订正中，你可以看完解析后再试一次。' }}</p>
              <dl class="answer-comparison" aria-label="作答对照">
                <div><dt>本次作答</dt><dd class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(answer, reviewQuestion?.options || []))" /></div>
                <div class="correct-answer"><dt>正确答案</dt><dd class="rich-copy" v-html="renderRichMarkdown(reviewResult.correctAnswer ? formatWrongQuestionAnswer(reviewResult.correctAnswer, reviewQuestion?.options || []) : '暂未提供答案')" /></div>
                <div class="original-answer"><dt>原作答</dt><dd class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(selected.userAnswer, selected.options))" /></div>
              </dl>
              <p v-if="selected.errorReason && selected.errorReason !== '练习错误'">已记录错因：{{ selected.errorReason }}</p>
              <section v-if="showAnalysis" class="analysis-panel" aria-label="答案与解析">
                <h3>题目解析</h3><div class="rich-copy" v-html="renderRichMarkdown(reviewResult.analysis || '这道题暂未提供解析。')" />
                <button type="button" class="secondary" :disabled="aiState === 'loading'" @click="askAiAnalysis(selected)">{{ aiState === 'loading' ? '正在分析…' : aiState === 'failed' ? '重试 AI 分析' : 'AI 深度分析' }}</button>
                <p v-if="aiState === 'failed'" role="alert">AI 分析暂时不可用，请稍后重试。</p><div v-if="aiAnalysis" class="ai-analysis rich-copy" v-html="renderRichMarkdown(aiAnalysis)" />
              </section>
              <div class="detail-actions practice-actions result-actions">
                <button type="button" class="secondary" :aria-expanded="showAnalysis" @click="showAnalysis = !showAnalysis">{{ showAnalysis ? '收起解析' : '查看解析' }}</button>
                <button type="button" class="quiet" @click="startReview(selected)">再做一次</button>
                <button type="button" class="primary" @click="nextQuestion">{{ nextInFilter ? '下一题' : '返回列表' }}<span v-if="nextInFilter" aria-hidden="true"> →</span></button>
              </div>
            </div>
            <button v-if="reviewState === 'loading' || reviewState === 'failed'" type="button" class="quiet" @click="returnToList">返回列表</button>
          </section>

          <details v-if="!reviewResult && (selected.sourceCourseName || selected.sourceLessonTitle)" class="question-context" aria-label="题目来源"><summary>题目来源</summary><dl><template v-if="selected.sourceCourseName"><dt>来源课程</dt><dd>{{ selected.sourceCourseName }}</dd></template><template v-if="selected.sourceLessonTitle"><dt>来源课时</dt><dd>{{ selected.sourceLessonTitle }}</dd></template></dl></details>
        </div>
      </article>
      <div v-else class="detail-placeholder"><p>从左侧选择一道题，开始回顾。</p></div>
    </div>
  </div>
  <WrongQuestionUploadDialog :open="uploadOpen" @close="uploadOpen = false" @confirmed="onUploadConfirmed" />
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { wrongQuestionCoachRoute } from '@/modules/wrong-question-coach-route'
import WrongQuestionUploadDialog from './components/WrongQuestionUploadDialog.vue'
import WrongQuestionSourceImage from './components/WrongQuestionSourceImage.vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { encodeLegacyMultiChoiceAnswer, decodeReviewOutcome, decodeReviewQuestion, decodeWrongQuestionList, formatWrongQuestionAnswer, wrongQuestionTypeLabel, type ReviewOutcome, type ReviewQuestion, type WrongQuestionItem } from '@/modules/wrong-question-correction'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import 'katex/dist/katex.min.css'

type Status = 'pending' | 'resolved' | 'all'
const route = useRoute()
const router = useRouter()
const wrongList = ref<WrongQuestionItem[]>([])
const loadState = ref<'loading' | 'ready' | 'failed'>('loading')
const filterSubject = ref(typeof route.query.subject === 'string' ? route.query.subject : '')
const filterStatus = ref<Status>('pending')
const search = ref('')
const uploadOpen = ref(false)
const selectedId = ref<number | null>(null)
const mobileDetail = ref(false)
const showAnalysis = ref(false)
const showSourceImage = ref(false)
const statuses: { value: Status; label: string }[] = [{ value: 'pending', label: '待订正' }, { value: 'resolved', label: '已订正' }, { value: 'all', label: '全部' }]
const subjects = computed(() => ['', ...new Set(wrongList.value.map(q => q.subject).filter(Boolean))])
const subjectQuestions = computed(() => wrongList.value.filter(q => !filterSubject.value || q.subject === filterSubject.value))
const matchingQuestions = computed(() => subjectQuestions.value.filter(q => [q.title, q.sourceCourseName, q.sourceLessonTitle, ...q.knowledgePoints].join(' ').toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())))
const filteredList = computed(() => matchingQuestions.value.filter(q => filterStatus.value === 'all' || q.isResolved === (filterStatus.value === 'resolved')))
const currentStatusLabel = computed(() => statuses.find(status => status.value === filterStatus.value)!.label)
const selected = computed(() => wrongList.value.find(q => q.id === selectedId.value))
const nextInFilter = computed(() => {
  const index = wrongList.value.findIndex(q => q.id === selectedId.value)
  const visibleIds = new Set(filteredList.value.map(q => q.id))
  return wrongList.value.slice(index + 1).find(q => q.id !== selectedId.value && visibleIds.has(q.id))
    || wrongList.value.slice(0, Math.max(0, index)).find(q => visibleIds.has(q.id))
})
const detailHeading = ref<HTMLElement | null>(null)
const reviewState = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')
const reviewQuestion = ref<ReviewQuestion | null>(null)
const singleAnswer = ref('')
const chosenAnswers = ref<string[]>([])
const textAnswer = ref('')
const displayedOptions = computed(() => selected.value?.options.length ? selected.value.options : reviewQuestion.value?.options || [])
const displayedQuestionType = computed(() => selected.value?.questionType || reviewQuestion.value?.type || '')
const multiAnswer = computed(() => {
  if (displayedQuestionType.value !== 'multiple_choice') return { answer: '', unsupported: false }
  try {
    return { answer: encodeLegacyMultiChoiceAnswer(chosenAnswers.value, displayedOptions.value, selected.value?.correctAnswer || ''), unsupported: false }
  } catch { return { answer: '', unsupported: true } }
})
const answer = computed(() => displayedQuestionType.value === 'multiple_choice' ? multiAnswer.value.answer : !displayedOptions.value.length ? textAnswer.value : singleAnswer.value)
const reviewResult = ref<ReviewOutcome | null>(null)
const submitting = ref(false)
const submitError = ref('')
const aiState = ref<'idle' | 'loading' | 'failed'>('idle')
const aiAnalysis = ref('')
const uploadedTraining = ref<{ attempt: number; questions: Array<{ id: number; title: string; options: Array<{ label: string; content: string }> }> } | null>(null)
const uploadedAnswers = ref<Record<number, string>>({})
const trainingBusy = ref(false)
const trainingMessage = ref('')
const trainingMastered = ref(false)
const allUploadedAnswered = computed(() => !!uploadedTraining.value && uploadedTraining.value.questions.every(item => uploadedAnswers.value[item.id]?.trim()))
const submissionKeys = new Map<string, string>()
let listRun = 0
let reviewRun = 0
let aiRun = 0
let disposed = false

function unwrap(value: unknown): unknown {
  return typeof value === 'object' && value !== null && 'data' in value ? value.data : value
}
function current(epoch: number) { return !disposed && isSessionEpochCurrent(epoch) }
function statusCount(status: Status) { return matchingQuestions.value.filter(q => status === 'all' || q.isResolved === (status === 'resolved')).length }
function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
}
function knowledgePointLabel(question: WrongQuestionItem) {
  if (question.knowledgePoints.length) return question.knowledgePointStatus === 'pending'
    ? `${question.knowledgePoints.join(' · ')} · 待确认`
    : question.knowledgePoints.join(' · ')
  return question.sourceLessonTitle || '知识点待补充'
}
function resetReview() {
  ++aiRun
  aiState.value = 'idle'
  aiAnalysis.value = ''
  showAnalysis.value = false
  showSourceImage.value = false
  ++reviewRun
  reviewState.value = 'idle'
  reviewQuestion.value = null
  singleAnswer.value = ''
  chosenAnswers.value = []
  textAnswer.value = ''
  reviewResult.value = null
  submitError.value = ''
  submissionKeys.clear()
  uploadedTraining.value = null
  uploadedAnswers.value = {}
  trainingMessage.value = ''
  trainingMastered.value = false
}
function selectQuestion(id: number | null, openMobile = false) {
  if (submitting.value) return
  resetReview()
  selectedId.value = id
  mobileDetail.value = openMobile && id !== null
  if (selected.value) void startReview(selected.value)
  if (openMobile) revealQuestion()
}
function revealQuestion() {
  void nextTick(() => {
    detailHeading.value?.scrollIntoView({ block: 'start' })
    detailHeading.value?.focus({ preventScroll: true })
  })
}
function returnToList() { selectQuestion(null) }
function syncSelection() { selectQuestion(filteredList.value[0]?.id ?? null) }
function changeSubject(subject: string) { filterSubject.value = subject; syncSelection() }
function changeStatus(status: Status) { filterStatus.value = status; syncSelection() }
watch(search, syncSelection, { flush: 'sync' })

async function loadWrongQuestions() {
  if (submitting.value) return
  const run = ++listRun
  const epoch = captureSessionEpoch()
  loadState.value = 'loading'
  selectQuestion(null)
  try {
    const response = await request.get('/student/wrong-questions')
    if (!current(epoch) || run !== listRun) return
    wrongList.value = decodeWrongQuestionList(unwrap(response))
    if (!subjects.value.includes(filterSubject.value)) filterSubject.value = ''
    loadState.value = 'ready'
    syncSelection()
  } catch {
    if (!current(epoch) || run !== listRun) return
    wrongList.value = []
    loadState.value = 'failed'
  }
}
function beginPractice() {
  if (submitting.value || loadState.value !== 'ready') return
  const question = filteredList.value.find(q => q.id === selectedId.value) || filteredList.value[0]
  if (!question) return
  if (selectedId.value !== question.id) selectQuestion(question.id, true)
  else {
    mobileDetail.value = true
    if (reviewState.value === 'idle') void startReview(question)
    revealQuestion()
  }
}
async function onUploadConfirmed(result?: { wrongQuestionId?: number | string; startCoaching?: boolean }) {
  uploadOpen.value = false
  const destination = wrongQuestionCoachRoute(result?.wrongQuestionId)
  if (result?.startCoaching !== false && destination) {
    await router.push(destination)
    return
  }
  await loadWrongQuestions()
  if (destination) selectQuestion(Number(destination.params.id), true)
  else ElMessage.error('未收到有效的错题编号，请在错题本中查看。')
}
async function startReview(question: WrongQuestionItem) {
  if (submitting.value) return
  resetReview()
  const run = ++reviewRun
  const epoch = captureSessionEpoch()
  reviewState.value = 'loading'
  try {
    const response = await request.get(`/student/questions/${question.questionId}`)
    if (!current(epoch) || run !== reviewRun || selectedId.value !== question.id) return
    reviewQuestion.value = decodeReviewQuestion(unwrap(response), question.questionId)
    reviewState.value = 'ready'
    void loadUploadedTraining(question.id)
  } catch {
    if (current(epoch) && run === reviewRun) reviewState.value = 'failed'
  }
}
async function loadUploadedTraining(wrongQuestionId: number) {
  try {
    const value = unwrap(await request.get(`/student/wrong-questions/${wrongQuestionId}/upload-training`)) as any
    if (selectedId.value !== wrongQuestionId || !value || !Array.isArray(value.questions) || value.questions.length !== 5) return
    uploadedTraining.value = value
    uploadedAnswers.value = {}
  } catch { /* Regular wrong questions do not have an upload-training set. */ }
}
async function submitUploadedTraining() {
  const wrong = selected.value
  if (!wrong || !uploadedTraining.value || trainingBusy.value || !allUploadedAnswered.value) return
  trainingBusy.value = true
  trainingMessage.value = ''
  try {
    const outcome = unwrap(await request.post(`/student/wrong-questions/${wrong.id}/upload-training`, { answers: uploadedTraining.value.questions.map(item => ({ questionId: item.id, answer: uploadedAnswers.value[item.id] })) })) as any
    trainingMastered.value = outcome?.mastered === true
    trainingMessage.value = trainingMastered.value ? '5 题全部正确，这道错题已标记为已掌握。' : '本轮已记录，AI 已生成下一轮 5 题，请继续练习。'
    await loadWrongQuestions()
    if (!trainingMastered.value) await loadUploadedTraining(wrong.id)
  } catch { trainingMastered.value = false; trainingMessage.value = '提交失败，答案仍保留，请重试。' } finally { trainingBusy.value = false }
}
async function submitReview() {
  const question = selected.value
  if (submitting.value || reviewResult.value || !answer.value.trim() || !question || reviewState.value !== 'ready') return
  const epoch = captureSessionEpoch()
  const run = reviewRun
  const submittedAnswer = answer.value
  let key = submissionKeys.get(submittedAnswer)
  if (!key) { key = crypto.randomUUID(); submissionKeys.set(submittedAnswer, key) }
  submitting.value = true
  submitError.value = ''
  try {
    const response = await request.post(`/student/wrong-questions/${question.id}/review`, { answer: submittedAnswer }, { headers: { 'Idempotency-Key': key } })
    if (!current(epoch) || run !== reviewRun || selectedId.value !== question.id) return
    const outcome = decodeReviewOutcome(unwrap(response))
    reviewResult.value = outcome
    question.isResolved = outcome.resolved
    question.wrongCount = outcome.wrongCount
    submissionKeys.clear()
  } catch {
    if (current(epoch) && run === reviewRun) submitError.value = '暂未收到提交结果，你的答案已保留，请重试。'
  } finally {
    if (!disposed && run === reviewRun) submitting.value = false
  }
}
function nextQuestion() {
  const next = nextInFilter.value
  if (next) selectQuestion(next.id, true)
  else returnToList()
}
async function askAiAnalysis(question: WrongQuestionItem) {
  if (!reviewResult.value || selectedId.value !== question.id || aiState.value === 'loading') return
  const run = ++aiRun
  const epoch = captureSessionEpoch()
  aiState.value = 'loading'
  aiAnalysis.value = ''
  try {
    const response = await request.post(`/student/wrong-questions/${question.id}/ai-analysis`, { questionTitle: question.title, questionType: question.questionType, userAnswer: answer.value, correctAnswer: reviewResult.value.correctAnswer, options: reviewQuestion.value?.options || question.options, analysis: reviewResult.value.analysis })
    if (!current(epoch) || run !== aiRun || selectedId.value !== question.id) return
    const result = unwrap(response)
    if (!result || typeof result !== 'object' || !('analysis' in result) || typeof result.analysis !== 'string' || !result.analysis.trim()) throw new Error('empty_analysis')
    aiAnalysis.value = result.analysis
    aiState.value = 'idle'
  } catch {
    if (current(epoch) && run === aiRun) aiState.value = 'failed'
  }
}
const unsubscribe = subscribeSessionEpoch(() => {
  ++listRun
  submitting.value = false
  selectQuestion(null)
  wrongList.value = []
  loadState.value = 'loading'
})
onMounted(loadWrongQuestions)
onUnmounted(() => { disposed = true; ++listRun; ++reviewRun; ++aiRun; unsubscribe() })
</script>

<style scoped>
.wrongbook-page { width: 100%; min-width: 0; color: var(--color-text-primary); display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-items: center; container: wrongbook / inline-size; }
.book-toolbar, .book-workspace, .page-message { grid-column: 1 / -1; }
button, input, textarea { font: inherit; }
button { cursor: pointer; }
button:disabled { cursor: default; opacity: .55; }
button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 3px solid #4f7d26; outline-offset: 3px; }
.primary, .secondary, .quiet { border-radius: 10px; padding: 10px 17px; font-weight: 600; font-size: 14px; border: 1px solid transparent; }
.primary { background: #ee8500; color: #fff; }
.primary:hover:not(:disabled) { background: #cf7100; }
.secondary { background: #fff; border-color: #dbe4d0; color: #526740; }
.quiet { background: transparent; color: #68765d; }
.book-toolbar { display: grid; gap: 10px; padding-bottom: 14px; border-bottom: 1px solid #dfe5d8; }
.book-stats { display: flex; align-items: center; gap: 24px; padding-bottom: 10px; border-bottom: 1px solid var(--color-border-light, #edf0e8); }
.book-stats > div { display: flex; align-items: baseline; gap: 8px; white-space: nowrap; }
.book-stats span { color: var(--color-text-secondary); font-size: 13px; }
.book-stats strong { font-size: 20px; font-weight: 600; line-height: 1.4; font-variant-numeric: tabular-nums; }
.book-stats > div:nth-child(2) strong { color: #ab623a; }
.book-stats > div:nth-child(3) strong { color: var(--accent, #397b3e); }
.command-bar, .filter-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-width: 0; }
.correction-summary { display: flex; align-items: baseline; gap: 6px; color: #657458; font-size: 14px; white-space: nowrap; }
.correction-summary strong { color: #a65d08; font-size: 22px; line-height: 1; }
.header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; }
.header-actions .primary, .header-actions .quiet { white-space: nowrap; }
.start-correction { padding: 9px 14px; }
.start-correction span { margin-left: 10px; }
.subjects { display: flex; gap: 8px; flex-wrap: wrap; min-width: 0; }
.subjects button { border: 1px solid transparent; border-radius: 8px; background: transparent; padding: 6px 12px; color: #657458; font-size: 14px; }
.subjects button.active { background: #e9f0dc; color: #38541e; border-color: #cbdcb5; font-weight: 600; }
.statuses { display: flex; gap: 4px; flex-shrink: 0; padding: 4px; border: 1px solid #dfe5d8; border-radius: 12px; background: #f1f4ef; }
.statuses button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 8px 12px; white-space: nowrap; color: #63715b; background: transparent; border: 1px solid transparent; border-radius: 8px; font-size: 14px; transition: background-color .16s ease, color .16s ease, box-shadow .16s ease, transform .16s ease; }
.statuses button:hover:not(:disabled) { background: #e1e9d7; color: #38541e; }
.statuses button.active { background: #fff; border-color: #cbdcb5; color: #38541e; font-weight: 600; box-shadow: 0 1px 3px #34432e14; }
.statuses button:active:not(:disabled) { transform: scale(.97); }
.statuses span { min-width: 18px; padding: 2px 5px; border-radius: 5px; background: #34432e0a; color: inherit; font-size: 12px; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) { .statuses button { transition: none; }.statuses button:active:not(:disabled) { transform: none; } }
.search input { width: 240px; box-sizing: border-box; padding: 9px 12px; border: 1px solid #dce4d2; background: #fff; border-radius: 9px; color: #394d2d; font-size: 13px; }
.refresh { padding: 7px; font-size: 13px; }
.book-workspace { display: grid; grid-template-columns: clamp(240px, 24%, 300px) minmax(0, 1fr); gap: 16px; align-items: start; }
.question-list { min-width: 0; background: #fff; border: 1px solid #e0e8d8; border-radius: 14px; overflow: hidden; }
.list-heading { display: flex; justify-content: space-between; padding: 16px 18px; font-size: 12px; border-bottom: 1px solid #edf0e8; }
.list-heading span { color: #87917c; }
.question-row { display: block; width: 100%; padding: 18px; text-align: left; border: 0; border-bottom: 1px solid #edf0e8; border-left: 3px solid transparent; color: inherit; background: #fff; }
.question-row:last-child { border-bottom: 0; }
.question-row:hover:not(:disabled) { background: #f9fbf5; }
.question-row.selected { background: #f4f8ec; border-left-color: #e88a0b; }
.row-meta, .row-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: #7d8971; }
.state-dot { white-space: nowrap; color: #9b660e; }
.state-dot::before { content: ''; display: inline-block; width: 5px; height: 5px; border-radius: 50%; background: currentColor; margin-right: 5px; vertical-align: middle; }
.state-dot.resolved { color: #5d8241; }
.row-title { display: flex; align-items: baseline; gap: 10px; margin: 12px 0; font-size: 14px; line-height: 1.65; }
.row-number { font-size: 11px; color: #9ba48f; flex: 0 0 auto; }
.row-title .rich-copy { min-width: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.row-foot > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-foot time { white-space: nowrap; }
.question-detail { background: #fff; border: 1px solid #dfe7d6; border-radius: 14px; min-width: 0; position: sticky; top: 18px; }
.detail-top { display: flex; align-items: center; gap: 12px; border-bottom: 1px solid #edf0e8; padding: 16px 24px; font-size: 12px; color: #7d8972; }
.status-pill { margin-left: auto; border-radius: 20px; background: #fff2db; color: #9a620a; padding: 4px 9px; white-space: nowrap; }
.status-pill.resolved { background: #edf5e5; color: #527436; }
.detail-content { padding: 24px; }
.question-heading { scroll-margin-top: 18px; outline: none; display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
.question-heading h2 { font-size: 16px; font-weight: 600; margin: 0; }
.question-heading-actions { margin-left: auto; display: flex; align-items: center; gap: 12px; }
.question-heading-actions > span { font-size: 11px; color: #88937d; white-space: nowrap; }
.source-image-button { padding: 6px 0; font-size: 12px; white-space: nowrap; }
.knowledge-context { margin: 0 0 20px; padding: 14px 16px; border: 1px solid #dbe8cf; border-left: 4px solid #6d9a43; border-radius: 10px; background: #f7faf3; }
.knowledge-context.status-pending { border-color: #efd9aa; border-left-color: #d5901e; background: #fffaf0; }
.knowledge-context.status-missing { border-color: #e4e8df; border-left-color: #a6afa0; background: #fafbf9; }
.knowledge-context-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: #445a34; font-size: 13px; font-weight: 700; }
.knowledge-context-heading strong { border-radius: 999px; padding: 3px 8px; background: #e7f1dd; color: #47702b; font-size: 11px; white-space: nowrap; }
.status-pending .knowledge-context-heading strong { background: #fff0d6; color: #956117; }
.status-missing .knowledge-context-heading strong { background: #edf0ea; color: #73806d; }
.knowledge-chips { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
.knowledge-chips span { border-radius: 999px; padding: 4px 9px; background: #fff; border: 1px solid #cfe0bd; color: #47692f; font-size: 12px; line-height: 1.4; }
.status-pending .knowledge-chips span { border-color: #ecd29d; color: #8a641f; }
.knowledge-context p { margin: 9px 0 0; color: #718065; font-size: 12px; line-height: 1.7; }
.question-stem { font-size: 17px; line-height: 1.85; margin-bottom: 20px; }
.rich-copy { overflow-wrap: anywhere; min-width: 0; }
.rich-copy :deep(p) { margin: 0 0 .65em; }
.rich-copy :deep(p:last-child) { margin-bottom: 0; }
.rich-copy :deep(img) { max-width: 100%; height: auto; }
.rich-copy :deep(pre), .rich-copy :deep(.katex-display) { overflow-x: auto; max-width: 100%; }
.option-letter { flex: 0 0 18px; font-weight: 600; color: #687e51; }
.answer-comparison { margin: 18px 0; border: 1px solid #e0e8d8; border-radius: 10px; overflow: hidden; }
.answer-comparison > div { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 14px; padding: 12px 16px; }
.answer-comparison > div + div { border-top: 1px solid #e0e8d8; }
.answer-comparison dt { color: #68765d; font-size: 12px; }
.answer-comparison dd { margin: 0; }
.answer-comparison .correct-answer { background: #f2f7eb; }
.answer-comparison .original-answer { color: #976040; background: #fcf5ef; }
.detail-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 22px; }
.practice-actions { background: #fff; padding: 12px 0; border-top: 1px solid #e0e8d8; }
.result-actions .primary { margin-left: auto; }
.analysis-panel { margin-top: 24px; padding: 18px; border-radius: 10px; background: #f5f8ef; font-size: 14px; line-height: 1.8; }
.analysis-panel h3, .question-context h3 { font-size: 13px; margin: 14px 0 10px; }
.analysis-panel h3:first-child { margin-top: 0; }
.analysis-panel button { margin-top: 18px; }
.ai-analysis { margin-top: 18px; border-top: 1px solid #dce5cf; padding-top: 16px; }
.uploaded-training { margin: 0 0 24px; padding: 18px; border: 1px solid #d7e4c9; border-radius: 12px; background: #f5f9ee; }
.uploaded-training h3 { margin: 4px 0 14px; font-size: 16px; }.training-kicker { margin: 0; color: #66854d; font-size: 12px; font-weight: 700; }.training-card { display: grid; gap: 10px; margin: 12px 0; padding: 14px; border: 1px solid #dfe7d6; border-radius: 10px; background: #fff; }.training-card > strong { color: #6c8058; font-size: 12px; }.training-message { color: #a04d31; }.training-message.success { color: #4b7b2a; }
.question-context { border-top: 1px solid #edf0e8; padding-top: 10px; margin-top: 28px; font-size: 12px; color: #76826a; }
.question-context summary { cursor: pointer; font-weight: 600; padding: 6px 0; }
.question-context dl { display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 8px 14px; line-height: 1.7; }
.question-context dt { color: #8e9883; }
.question-context dd { margin: 0; overflow-wrap: anywhere; }
.question-context small { display: block; margin-top: 4px; color: #9a782a; }
.page-message, .list-empty, .detail-placeholder { text-align: center; padding: 50px 20px; color: #7b8970; }
.page-message h2, .list-empty h3 { font-size: 17px; }
.page-message p, .list-empty p { font-size: 13px; line-height: 1.8; }
.review-workspace fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
.answer-help { font-size: 12px; color: #819172; margin: 0 0 12px; }
.answer-options { display: grid; gap: 10px; }
.answer-option { display: flex; align-items: baseline; gap: 10px; border: 1px solid #dfe7d6; border-radius: 10px; padding: 13px; cursor: pointer; font-size: 14px; line-height: 1.7; }
.answer-option.chosen { background: #fff7e8; border-color: #e5a142; }
.answer-option input { accent-color: #dc8100; flex: 0 0 auto; }
.text-answer { display: grid; gap: 10px; font-size: 13px; }
.text-answer textarea { box-sizing: border-box; width: 100%; padding: 14px; border: 1px solid #cfdcc0; border-radius: 10px; resize: vertical; font-size: 15px; color: #394b2d; }
.review-result { font-size: 14px; line-height: 1.8; }
.review-result h3 { font-size: 20px; margin-top: 0; }
.review-result h4 { margin-bottom: 8px; }
.result-correct { color: #4b7b2a; }
.result-wrong, .error-message { color: #b05430; }
.back-button { display: none; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@container wrongbook (max-width: 840px) {
  .book-stats { justify-content: space-between; gap: 8px; }
  .book-stats > div { gap: 4px; }
  .book-stats span { font-size: 12px; }
  .book-stats strong { font-size: 18px; }
  .command-bar { align-items: flex-start; gap: 10px; }
  .correction-summary { padding-top: 8px; }
  .header-actions { flex: 1; flex-wrap: wrap; }
  .subjects { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 4px; }
  .subjects button { white-space: nowrap; padding: 7px 10px; }
  .filter-row { display: block; }
  .subjects { margin-bottom: 8px; }
  .statuses { width: 100%; box-sizing: border-box; }
  .statuses button { flex: 1; min-width: 0; min-height: 44px; padding: 8px 6px; }
  .search { flex-basis: 100%; order: 3; }
  .search input { width: 100%; }
  .detail-open .book-toolbar { display: none; }
  .book-workspace { display: block; }
  .question-detail { display: none; position: static; }
  .mobile-detail .question-list { display: none; }
  .mobile-detail .question-detail { display: block; }
  .back-button { display: inline-block; padding: 0; font-size: 12px; }
  .detail-top { padding: 14px 16px; flex-wrap: wrap; }
  .detail-content { padding: 18px 16px; }
  .question-heading { align-items: flex-start; }
  .question-heading-actions > span { font-size: 10px; }
  .question-stem { font-size: 16px; }
  .detail-placeholder { display: none; }
  .answer-comparison > div { gap: 10px; padding: 10px 12px; }
  .result-actions { gap: 6px; }
  .result-actions button { padding: 9px 10px; }
}
</style>
