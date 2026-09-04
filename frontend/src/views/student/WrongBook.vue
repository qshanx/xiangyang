<template>
  <StudentPageHeader class="wrongbook-page" :class="{ 'detail-open': mobileDetail && selected }" title="错题本" description="找到没弄懂的地方，再独立做一遍。">
    <section class="review-summary" aria-label="订正概览">
      <div><p class="eyebrow">每次弄懂一道，向前一步</p><h2 v-if="loadState === 'ready'">还有 <strong>{{ totalPending }}</strong> 道题待订正</h2><h2 v-else>你的错题，集中回看</h2><p>练习中收录的错题会保留在这里，订正后仍可回顾。</p></div>
      <button type="button" class="primary" :disabled="loadState !== 'ready' || !totalPending || submitting" @click="beginPending">开始订正 <span aria-hidden="true">→</span></button>
    </section>

    <section class="book-toolbar" aria-label="筛选错题">
      <div class="subjects"><button v-for="subject in subjects" :key="subject" type="button" :aria-pressed="filterSubject === subject" :class="{ active: filterSubject === subject }" :disabled="submitting" @click="changeSubject(subject)">{{ subject || '全部学科' }}</button></div>
      <div class="toolbar-bottom">
        <div class="statuses"><button v-for="status in statuses" :key="status.value" type="button" :aria-pressed="filterStatus === status.value" :class="{ active: filterStatus === status.value }" :disabled="submitting" @click="changeStatus(status.value)">{{ status.label }} <span>{{ loadState === 'ready' ? statusCount(status.value) : '—' }}</span></button></div>
        <label class="search"><span class="sr-only">搜索题目、知识点或来源</span><input v-model="search" type="search" placeholder="搜索题目、知识点或来源" :disabled="submitting" /></label>
        <button type="button" class="quiet refresh" :disabled="submitting || loadState === 'loading'" @click="loadWrongQuestions">刷新</button>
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
          <div class="row-foot"><span>{{ question.knowledgePoints.join(' · ') || question.sourceLessonTitle || '知识点待补充' }}</span><time>{{ formatDate(question.createdAt) }}</time></div>
        </button>
      </aside>

      <article v-if="selected" class="question-detail" aria-label="错题详情">
        <div class="detail-top"><button type="button" class="quiet back-button" :disabled="submitting" @click="mobileDetail = false">← 返回列表</button><span>{{ selected.subject || '未分类' }} / {{ wrongQuestionTypeLabel(selected.questionType) }}</span><span class="status-pill" :class="{ resolved: selected.isResolved }">{{ selected.isResolved ? '已订正' : '待订正' }}</span></div>
        <div class="detail-content">
          <div class="question-heading"><h2>{{ reviewState !== 'idle' ? '再独立做一遍' : '这道题，哪里没弄懂？' }}</h2><span v-if="selected.createdAt">{{ formatDate(selected.createdAt) }} 收录</span></div>
          <div class="question-stem rich-copy" v-html="renderRichMarkdown(reviewQuestion?.title || selected.title || '题目内容暂缺')" />

          <template v-if="reviewState === 'idle'">
            <ol v-if="selected.options.length" class="read-options"><li v-for="option in selected.options" :key="option.label"><span class="option-letter">{{ option.label }}</span><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></li></ol>
            <div class="original-answer"><span>原作答</span><div class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(selected.userAnswer, selected.options))" /></div>
            <div class="detail-actions"><button type="button" class="primary" @click="startReview(selected)">{{ selected.isResolved ? '再练一次' : '重新练习' }}</button><button type="button" class="secondary" :aria-expanded="showAnalysis" @click="showAnalysis = !showAnalysis">{{ showAnalysis ? '收起解析' : '查看解析' }}</button></div>
            <section v-if="showAnalysis" class="analysis-panel" aria-label="答案与解析"><h3>正确答案</h3><div class="rich-copy" v-html="renderRichMarkdown(selected.correctAnswer ? formatWrongQuestionAnswer(selected.correctAnswer, selected.options) : '暂未提供答案')" /><h3>题目解析</h3><div class="rich-copy" v-html="renderRichMarkdown(selected.analysis || '这道题暂未提供解析。')" /><button type="button" class="secondary" :disabled="aiState === 'loading'" @click="askAiAnalysis(selected)">{{ aiState === 'loading' ? '正在分析…' : aiState === 'failed' ? '重试 AI 分析' : 'AI 深度分析' }}</button><p v-if="aiState === 'failed'" role="alert">AI 分析暂时不可用，请稍后重试。</p><div v-if="aiAnalysis" class="ai-analysis rich-copy" v-html="renderRichMarkdown(aiAnalysis)" /></section>
          </template>

          <section v-else class="review-workspace" aria-label="重新练习">
            <p v-if="reviewState === 'loading'" role="status">正在加载题目…</p>
            <div v-else-if="reviewState === 'failed'" role="alert"><p>题目加载失败，请重试。</p><button type="button" class="secondary" @click="startReview(selected)">重新加载题目</button></div>
            <form v-else-if="!reviewResult && reviewQuestion" @submit.prevent="submitReview">
              <fieldset :disabled="submitting"><legend class="sr-only">填写本次答案</legend>
                <div v-if="reviewQuestion.options.length" class="answer-options"><p class="answer-help">{{ reviewQuestion.type === 'multiple_choice' ? '选择所有符合题意的选项' : '选择一个答案' }}</p><label v-for="option in reviewQuestion.options" :key="option.label" class="answer-option" :class="{ chosen: reviewQuestion.type === 'multiple_choice' ? chosenAnswers.includes(option.label) : singleAnswer === option.label }"><input v-if="reviewQuestion.type === 'multiple_choice'" v-model="chosenAnswers" type="checkbox" :value="option.label" /><input v-else v-model="singleAnswer" type="radio" name="correction-answer" :value="option.label" /><span class="option-letter">{{ option.label }}</span><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></label></div>
                <label v-else class="text-answer">本次答案<textarea v-model="textAnswer" rows="5" placeholder="填写最终答案" /></label>
              </fieldset>
              <p v-if="multiAnswer.unsupported" class="error-message" role="alert">这道题的多选答案格式暂不支持提交，请先返回详情回顾。</p>
              <p v-if="submitError" class="error-message" role="alert">{{ submitError }}</p>
              <div class="detail-actions"><button type="submit" class="primary" :disabled="submitting || !answer.trim()">{{ submitting ? '正在提交…' : submitError ? '重试提交' : '提交答案' }}</button><button type="button" class="quiet" :disabled="submitting" @click="resetReview">暂不练习</button></div>
            </form>
            <div v-if="reviewResult" class="review-result" aria-live="polite"><h3 :class="reviewResult.isCorrect ? 'result-correct' : 'result-wrong'">{{ reviewResult.isCorrect ? '这次答对了' : '还差一点，再看看思路' }}</h3><p>{{ reviewResult.resolved ? '本题已订正，之后仍可在「已订正」中回顾。' : reviewResult.isCorrect ? '这次作答正确，本题当前仍为待订正。' : '本题仍在待订正中，你可以看完解析后再试一次。' }}</p><h4>本次作答</h4><div class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(answer, reviewQuestion?.options || []))" /><h4>正确答案</h4><div class="rich-copy" v-html="renderRichMarkdown(reviewResult.correctAnswer ? formatWrongQuestionAnswer(reviewResult.correctAnswer, reviewQuestion?.options || []) : '暂未提供答案')" /><h4>解析</h4><div class="rich-copy" v-html="renderRichMarkdown(reviewResult.analysis || '暂未提供解析')" /><div class="detail-actions"><button type="button" class="primary" @click="nextQuestion">{{ nextPending ? '下一道待订正' : '返回错题本' }}</button><button type="button" class="secondary" @click="startReview(selected)">再做一次</button></div></div>
            <button v-if="reviewState === 'loading' || reviewState === 'failed'" type="button" class="quiet" @click="resetReview">返回详情</button>
          </section>

          <section v-if="reviewState === 'idle'" class="question-context" aria-label="题目来源"><h3>题目档案</h3><dl><template v-if="selected.knowledgePoints.length"><dt>知识点</dt><dd>{{ selected.knowledgePoints.join('、') }}</dd></template><template v-if="selected.sourceCourseName"><dt>来源课程</dt><dd>{{ selected.sourceCourseName }}</dd></template><template v-if="selected.sourceLessonTitle"><dt>来源课时</dt><dd>{{ selected.sourceLessonTitle }}</dd></template><template v-if="selected.errorReason && selected.errorReason !== '练习错误'"><dt>已记录错因</dt><dd>{{ selected.errorReason }}</dd></template></dl><p v-if="!selected.knowledgePoints.length && !selected.sourceCourseName && !selected.sourceLessonTitle">这道题暂未提供来源信息。</p></section>
        </div>
      </article>
      <div v-else class="detail-placeholder"><p>从左侧选择一道题，开始回顾。</p></div>
    </div>
  </StudentPageHeader>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import request from '@/api/request'
import { isLearningRoundReleased } from '@/config/learning-round-release'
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
const selectedId = ref<number | null>(null)
const mobileDetail = ref(false)
const showAnalysis = ref(false)
const statuses: { value: Status; label: string }[] = [{ value: 'pending', label: '待订正' }, { value: 'resolved', label: '已订正' }, { value: 'all', label: '全部' }]
const subjects = computed(() => ['', ...new Set(wrongList.value.map(q => q.subject).filter(Boolean))])
const totalPending = computed(() => wrongList.value.filter(q => !q.isResolved).length)
const subjectQuestions = computed(() => wrongList.value.filter(q => !filterSubject.value || q.subject === filterSubject.value))
const filteredList = computed(() => subjectQuestions.value.filter(q => (filterStatus.value === 'all' || q.isResolved === (filterStatus.value === 'resolved')) && [q.title, q.sourceCourseName, q.sourceLessonTitle, ...q.knowledgePoints].join(' ').toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())))
const selected = computed(() => wrongList.value.find(q => q.id === selectedId.value))
const nextPending = computed(() => wrongList.value.find(q => !q.isResolved && q.id !== selectedId.value && (!filterSubject.value || q.subject === filterSubject.value)))
const reviewState = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')
const reviewQuestion = ref<ReviewQuestion | null>(null)
const singleAnswer = ref('')
const chosenAnswers = ref<string[]>([])
const textAnswer = ref('')
const multiAnswer = computed(() => {
  if (reviewQuestion.value?.type !== 'multiple_choice') return { answer: '', unsupported: false }
  try {
    return { answer: encodeLegacyMultiChoiceAnswer(chosenAnswers.value, reviewQuestion.value.options, selected.value?.correctAnswer || ''), unsupported: false }
  } catch { return { answer: '', unsupported: true } }
})
const answer = computed(() => reviewQuestion.value?.type === 'multiple_choice' ? multiAnswer.value.answer : !reviewQuestion.value?.options.length ? textAnswer.value : singleAnswer.value)
const reviewResult = ref<ReviewOutcome | null>(null)
const submitting = ref(false)
const submitError = ref('')
const aiState = ref<'idle' | 'loading' | 'failed'>('idle')
const aiAnalysis = ref('')
const submissionKeys = new Map<string, string>()
let listRun = 0
let reviewRun = 0
let aiRun = 0
let disposed = false

function unwrap(value: unknown): unknown {
  return typeof value === 'object' && value !== null && 'data' in value ? value.data : value
}
function current(epoch: number) { return !disposed && isSessionEpochCurrent(epoch) }
function statusCount(status: Status) { return subjectQuestions.value.filter(q => status === 'all' || q.isResolved === (status === 'resolved')).length }
function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
}
function resetReview() {
  ++reviewRun
  reviewState.value = 'idle'
  reviewQuestion.value = null
  singleAnswer.value = ''
  chosenAnswers.value = []
  textAnswer.value = ''
  reviewResult.value = null
  submitError.value = ''
  submissionKeys.clear()
}
function selectQuestion(id: number | null, openMobile = false) {
  if (submitting.value) return
  resetReview()
  ++aiRun
  aiState.value = 'idle'
  aiAnalysis.value = ''
  showAnalysis.value = false
  selectedId.value = id
  mobileDetail.value = openMobile && id !== null
}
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
function beginPending() {
  filterSubject.value = ''
  filterStatus.value = 'pending'
  search.value = ''
  const question = wrongList.value.find(q => !q.isResolved)
  if (question) { selectQuestion(question.id, true); void startReview(question) }
}
async function startReview(question: WrongQuestionItem) {
  if (submitting.value) return
  const wrongQuestionRef = `wrong-question:${question.id}`
  if (isLearningRoundReleased) {
    await router.push({ name: 'StudentAiTeacher', query: { wrongQuestionRef } })
    return
  }
  resetReview()
  showAnalysis.value = false
  const run = ++reviewRun
  const epoch = captureSessionEpoch()
  reviewState.value = 'loading'
  try {
    const response = await request.get(`/student/questions/${question.questionId}`)
    if (!current(epoch) || run !== reviewRun || selectedId.value !== question.id) return
    reviewQuestion.value = decodeReviewQuestion(unwrap(response), question.questionId)
    reviewState.value = 'ready'
  } catch {
    if (current(epoch) && run === reviewRun) reviewState.value = 'failed'
  }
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
  const next = nextPending.value
  if (next) {
    filterStatus.value = 'pending'
    search.value = ''
    selectQuestion(next.id, true)
  } else { syncSelection(); mobileDetail.value = false }
}
async function askAiAnalysis(question: WrongQuestionItem) {
  if (aiState.value === 'loading') return
  const run = ++aiRun
  const epoch = captureSessionEpoch()
  aiState.value = 'loading'
  aiAnalysis.value = ''
  try {
    const response = await request.post(`/student/wrong-questions/${question.id}/ai-analysis`, { questionTitle: question.title, questionType: question.questionType, userAnswer: question.userAnswer, correctAnswer: question.correctAnswer, options: question.options, analysis: question.analysis })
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
.wrongbook-page { max-width: 1280px; color: var(--color-text-primary); }
button, input, textarea { font: inherit; }
button { cursor: pointer; }
button:disabled { cursor: default; opacity: .55; }
button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 3px solid #4f7d26; outline-offset: 3px; }
.primary, .secondary, .quiet { border-radius: 10px; padding: 10px 17px; font-weight: 600; font-size: 14px; border: 1px solid transparent; }
.primary { background: #ee8500; color: #fff; }
.primary:hover:not(:disabled) { background: #cf7100; }
.secondary { background: #fff; border-color: #dbe4d0; color: #526740; }
.quiet { background: transparent; color: #68765d; }
.review-summary { display: flex; justify-content: space-between; align-items: center; gap: 24px; padding: 24px 28px; background: #fff; border: 1px solid #e3eadb; border-radius: 16px; margin-bottom: 24px; }
.review-summary .eyebrow { font-size: 12px; color: #758368; letter-spacing: 1px; margin: 0 0 8px; }
.review-summary h2 { margin: 0; font-size: 24px; font-weight: 600; }
.review-summary h2 strong { color: #b96600; font-size: 32px; }
.review-summary p { margin: 8px 0 0; font-size: 13px; color: #6c7963; }
.review-summary .primary { white-space: nowrap; }
.review-summary .primary span { margin-left: 20px; }
.subjects { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
.subjects button { border: 1px solid transparent; border-radius: 8px; background: transparent; padding: 8px 14px; color: #657458; font-size: 14px; }
.subjects button.active { background: #e9f0dc; color: #38541e; border-color: #cbdcb5; font-weight: 600; }
.toolbar-bottom { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.statuses { display: flex; gap: 20px; margin-right: auto; }
.statuses button { padding: 10px 1px; color: #758267; background: transparent; border: 0; border-bottom: 2px solid transparent; font-size: 14px; }
.statuses button.active { border-color: #e98a0b; color: #805010; font-weight: 600; }
.statuses span { margin-left: 5px; font-size: 12px; }
.search input { width: 240px; box-sizing: border-box; padding: 9px 12px; border: 1px solid #dce4d2; background: #fff; border-radius: 9px; color: #394d2d; font-size: 13px; }
.refresh { padding: 7px; font-size: 13px; }
.book-workspace { display: grid; grid-template-columns: minmax(280px, .85fr) minmax(0, 1.6fr); gap: 20px; align-items: start; }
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
.question-heading { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
.question-heading h2 { font-size: 16px; font-weight: 600; margin: 0; }
.question-heading > span { margin-left: auto; font-size: 11px; color: #88937d; white-space: nowrap; }
.question-stem { font-size: 17px; line-height: 1.85; margin-bottom: 20px; }
.rich-copy { overflow-wrap: anywhere; min-width: 0; }
.rich-copy :deep(p) { margin: 0 0 .65em; }
.rich-copy :deep(p:last-child) { margin-bottom: 0; }
.rich-copy :deep(img) { max-width: 100%; height: auto; }
.rich-copy :deep(pre), .rich-copy :deep(.katex-display) { overflow-x: auto; max-width: 100%; }
.read-options { list-style: none; padding: 0; display: grid; gap: 10px; margin: 0 0 24px; }
.read-options li { display: flex; gap: 12px; padding: 10px 13px; border: 1px solid #e7ecdf; border-radius: 8px; font-size: 14px; line-height: 1.6; }
.option-letter { flex: 0 0 18px; font-weight: 600; color: #687e51; }
.original-answer { display: flex; gap: 18px; padding: 15px; background: #fcf5ef; border-radius: 9px; font-size: 14px; color: #976040; }
.original-answer > span { flex-shrink: 0; color: #8f7c6c; font-size: 12px; padding-top: 2px; }
.detail-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 22px; }
.analysis-panel { margin-top: 24px; padding: 18px; border-radius: 10px; background: #f5f8ef; font-size: 14px; line-height: 1.8; }
.analysis-panel h3, .question-context h3 { font-size: 13px; margin: 14px 0 10px; }
.analysis-panel h3:first-child { margin-top: 0; }
.analysis-panel button { margin-top: 18px; }
.ai-analysis { margin-top: 18px; border-top: 1px solid #dce5cf; padding-top: 16px; }
.question-context { border-top: 1px solid #edf0e8; padding-top: 10px; margin-top: 28px; font-size: 12px; color: #76826a; }
.question-context dl { display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 8px 14px; line-height: 1.7; }
.question-context dt { color: #8e9883; }
.question-context dd { margin: 0; overflow-wrap: anywhere; }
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
@media (max-width: 1050px) { .book-workspace { grid-template-columns: minmax(240px, .85fr) minmax(0, 1.4fr); gap: 12px; } .detail-content { padding: 20px; } .search input { width: 210px; } }
@media (max-width: 760px) {
  .review-summary { padding: 18px; gap: 12px; align-items: flex-start; flex-direction: column; margin-bottom: 18px; }
  .review-summary h2 { font-size: 21px; }
  .review-summary h2 strong { font-size: 28px; }
  .review-summary .primary { padding: 9px 15px; }
  .subjects { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 4px; }
  .subjects button { white-space: nowrap; padding: 7px 10px; }
  .toolbar-bottom { gap: 10px; }
  .statuses { flex: 1; min-width: 0; gap: 22px; order: 0; }
  .refresh { order: 1; }
  .search { width: 100%; order: 2; }
  .search input { width: 100%; }
  .detail-open .review-summary, .detail-open .book-toolbar { display: none; }
  .book-workspace { display: block; }
  .question-detail { display: none; position: static; }
  .mobile-detail .question-list { display: none; }
  .mobile-detail .question-detail { display: block; }
  .back-button { display: inline-block; padding: 0; font-size: 12px; }
  .detail-top { padding: 14px 16px; flex-wrap: wrap; }
  .detail-content { padding: 18px 16px; }
  .question-heading { align-items: flex-start; }
  .question-heading > span { font-size: 10px; }
  .question-stem { font-size: 16px; }
  .detail-placeholder { display: none; }
  .original-answer { gap: 12px; }
}
</style>
