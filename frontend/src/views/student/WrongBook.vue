<template>
  <div class="wrongbook-page" :class="{ 'detail-open': mobileDetail && selected }">
    <header class="book-header"><div><h1>错题本</h1><p>查看完整思路，独立检验，随时回看学习过程。</p></div><button class="primary upload" type="button" @click="uploadOpen = true">＋ 上传错题</button></header>
    <section v-if="savedQuestionId" class="saved-notice" role="status"><strong>已存入错题本</strong><p>{{ entryError ? '题目已保存，暂时无法进入辅导。你可以重试，不需要重新上传。' : enteringCoach ? '正在进入辅导…' : '随时可以回来继续学习。' }}</p><button v-if="entryError" type="button" class="secondary" @click="retrySavedCoach">重试进入辅导</button><button type="button" class="quiet" :disabled="enteringCoach" @click="savedQuestionId = null">留在错题本</button></section>
    <section class="book-toolbar" aria-label="筛选错题"><div class="subjects"><button v-for="subject in subjects" :key="subject" :aria-pressed="filterSubject === subject" :class="{ active: filterSubject === subject }" @click="filterSubject = subject">{{ subject || '全部学科' }}</button></div><div class="search-tools"><label class="search"><span class="sr-only">搜索题目、知识点或来源</span><input v-model="search" type="search" placeholder="搜索题目、知识点" /></label><button class="quiet" :disabled="loading" @click="load">刷新</button></div></section>
    <p v-if="loading" class="page-message" role="status">正在读取错题…</p>
    <div v-else-if="error" class="page-message" role="alert"><p>{{ error }}</p><button class="secondary" @click="load">重新加载</button></div>
    <div v-else class="book-workspace" :class="{ 'mobile-detail': mobileDetail && selected }">
      <aside class="question-list" aria-label="错题目录">
        <div class="list-controls"><nav class="statuses" aria-label="学习状态"><button v-for="status in statuses" :key="status.value" :class="{ active: filterStatus === status.value }" :aria-pressed="filterStatus === status.value" @click="filterStatus = status.value">{{ status.label }} <span>{{ count(status.value) }}</span></button></nav><div class="list-heading"><span>{{ filteredList.length }} 道错题</span><span>最近收录在前</span></div></div>
        <div v-if="!filteredList.length" class="list-empty"><h3>{{ wrongList.length ? '没有符合条件的题目' : '还没有收录错题' }}</h3><p>{{ wrongList.length ? '试试其他学科、状态或关键词。' : '上传一道不会的题，让 AI 教练陪你学会。' }}</p></div>
        <button v-for="(question, index) in filteredList" :key="question.id" class="question-row" :class="{ selected: selectedId === question.id }" :aria-pressed="selectedId === question.id" @click="selectedId = question.id; mobileDetail = true">
          <div class="row-meta"><span>{{ question.subject || '未分类' }} · {{ wrongQuestionTypeLabel(question.questionType) }}</span><span>{{ statusLabel(question) }}</span></div><div class="row-title"><span class="row-number">{{ String(index + 1).padStart(2, '0') }}</span><div class="rich-copy" v-html="renderRichMarkdown(question.title)" /></div><div class="row-foot"><span>{{ question.knowledgePoints.join(' · ') || '知识点待补充' }}</span><time>{{ formatDate(question.createdAt) }}</time></div>
        </button>
      </aside>
      <article v-if="selected" class="question-detail" aria-label="错题详情">
        <div class="detail-top"><button class="quiet back-button" @click="mobileDetail = false">← 返回列表</button><span>{{ selected.subject || '未分类' }} / {{ wrongQuestionTypeLabel(selected.questionType) }}</span><span class="status-pill">{{ statusLabel(selected) }}</span></div>
        <div class="detail-content">
          <div class="detail-heading"><h2>这道错题</h2><span>{{ formatDate(selected.createdAt) }} 收录</span></div>
          <div class="knowledge-tags"><span v-for="point in selected.knowledgePoints" :key="point">{{ point }}</span></div>
          <div class="question-stem rich-copy" v-html="renderRichMarkdown(selected.title)" />
          <div class="question-options"><div v-for="option in selected.options" :key="option.label"><strong>{{ option.label }}</strong><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></div></div>
          <div class="original-answer"><span>我当时的答案</span><div class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(selected.userAnswer, selected.options))" /></div>
          <section class="coaching-entry"><div><span class="entry-label">AI 学习教练</span><h3>{{ selected.isResolved ? '回顾解题思路，巩固薄弱点' : selected.coachingStarted ? '接着上次的思路，继续学' : '先看完整思路，哪里不懂再追问' }}</h3><p>完整学习地图 → 按需追问或解释 → 一道变式检验</p><p v-if="entryError" class="entry-error" role="alert">{{ entryError }}</p></div><button class="primary" @click="goCoach(selected.id)">{{ selected.isResolved ? '回顾这道题' : selected.coachingStarted ? '继续辅导' : '开始辅导' }} →</button></section>
          <p class="save-note">学习对话会自动保存，随时可以回来继续。</p><WrongQuestionLearningHistory :key="selected.id" :wrong-question-id="selected.id" />
        </div>
      </article>
      <div v-else class="detail-placeholder">选择一道错题，查看记录或开始辅导。</div>
    </div>
    <WrongQuestionUploadDialog :open="uploadOpen" @close="uploadOpen = false" @confirmed="onConfirmed" />
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { decodeWrongQuestionList, formatWrongQuestionAnswer, wrongQuestionTypeLabel, type WrongQuestionItem } from '@/modules/wrong-question-correction'
import { wrongQuestionCoachRoute } from '@/modules/wrong-question-coach-route'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import WrongQuestionUploadDialog from './components/WrongQuestionUploadDialog.vue'
import WrongQuestionLearningHistory from './components/WrongQuestionLearningHistory.vue'
import 'katex/dist/katex.min.css'
const route = useRoute(), router = useRouter()
const wrongList = ref<WrongQuestionItem[]>([]), selectedId = ref<number | null>(null)
const filterSubject = ref(typeof route.query.subject === 'string' ? route.query.subject : ''), search = ref('')
type Status = 'new' | 'learning' | 'review' | 'all'
const filterStatus = ref<Status>('all')
const statuses: { value: Status; label: string }[] = [{ value: 'new', label: '待学习' }, { value: 'learning', label: '学习中' }, { value: 'review', label: '待复习' }, { value: 'all', label: '全部' }]
const loading = ref(false), error = ref(''), entryError = ref(''), mobileDetail = ref(false), uploadOpen = ref(false)
const savedQuestionId = ref<unknown>(null), enteringCoach = ref(false)
const subjects = computed(() => ['', ...new Set(wrongList.value.map(q => q.subject).filter(Boolean))])
function statusOf(q: WrongQuestionItem): Status { return q.isResolved ? 'review' : q.coachingStarted ? 'learning' : 'new' }
function statusLabel(q: WrongQuestionItem) { return statuses.find(status => status.value === statusOf(q))!.label }
const matching = computed(() => wrongList.value.filter(q => (!filterSubject.value || q.subject === filterSubject.value) && [q.title, ...q.knowledgePoints, q.sourceCourseName, q.sourceLessonTitle].join(' ').toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())))
const filteredList = computed(() => matching.value.filter(q => filterStatus.value === 'all' || statusOf(q) === filterStatus.value))
const selected = computed(() => wrongList.value.find(q => q.id === selectedId.value))
function count(status: Status) { return matching.value.filter(q => status === 'all' || statusOf(q) === status).length }
watch(filteredList, list => { if (!list.some(q => q.id === selectedId.value)) selectedId.value = list[0]?.id ?? null; mobileDetail.value = false })
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }) }
async function goCoach(id: unknown) {
  entryError.value = ''
  const target = wrongQuestionCoachRoute(id)
  if (!target) { entryError.value = '这道题已保存，但未获得有效的辅导编号。请刷新错题本后再试。'; return false }
  try {
    const failure = await router.push({ ...target, state: { uploadConfirmed: savedQuestionId.value === id } })
    if (failure) { entryError.value = '暂时无法进入 AI 教练，请重试。'; return false }
    return true
  } catch { entryError.value = '暂时无法进入 AI 教练，请重试。'; return false }
}
let run = 0, disposed = false
async function load() {
  const requestRun = ++run, epoch = captureSessionEpoch()
  loading.value = true; error.value = ''
  try {
    const response: any = await request.get('/student/wrong-questions')
    if (disposed || requestRun !== run || !isSessionEpochCurrent(epoch)) return
    wrongList.value = decodeWrongQuestionList(response.data || response)
    if (!subjects.value.includes(filterSubject.value)) filterSubject.value = ''
  } catch { if (!disposed && requestRun === run) error.value = '错题暂时没有加载出来，请重试。' }
  finally { if (!disposed && requestRun === run) loading.value = false }
}
async function retrySavedCoach() {
  if (enteringCoach.value || !savedQuestionId.value) return
  enteringCoach.value = true
  try { await goCoach(savedQuestionId.value) } finally { enteringCoach.value = false }
}
async function onConfirmed(result: { wrongQuestionId?: unknown; startCoaching?: boolean }) {
  uploadOpen.value = false; savedQuestionId.value = result.wrongQuestionId; entryError.value = ''
  if (result.startCoaching !== false) {
    await retrySavedCoach()
    if (!entryError.value) return
  }
  filterStatus.value = 'all'; search.value = ''; filterSubject.value = ''; await load()
  if (typeof result.wrongQuestionId === 'number') { selectedId.value = result.wrongQuestionId; mobileDetail.value = true }
}

const unsubscribe = subscribeSessionEpoch(() => { ++run; wrongList.value = []; selectedId.value = null })
onMounted(load)
onUnmounted(() => { disposed = true; ++run; unsubscribe() })
</script>
<style scoped>
.wrongbook-page { width:100%; min-width:0; color:#34432e; container:wrongbook / inline-size; }
button,input { font:inherit; } button { cursor:pointer; } button:disabled { opacity:.55; cursor:default; }
button:focus-visible,input:focus-visible { outline:3px solid #548334; outline-offset:3px; }
.primary,.secondary,.quiet { border-radius:9px; padding:11px 16px; font-size:14px; font-weight:600; border:1px solid transparent; }
.primary { background:#bf6000; color:#fff; white-space:nowrap; }.primary:hover { background:#a64f00; }.secondary { background:#fff; border-color:#dce4d2; color:#526740; }.quiet { background:transparent; color:#63715b; }
.book-header { display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:18px; }.book-header h1 { margin:0; font-size:24px; color:#36581f; }.book-header p { margin:6px 0 0; font-size:13px; color:#63715b; }
.book-toolbar { display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:14px; }.subjects { display:flex; min-width:0; gap:3px; overflow-x:auto; }.subjects button { white-space:nowrap; min-height:38px; border:1px solid transparent; border-radius:8px; background:transparent; padding:6px 12px; color:#657458; font-size:14px; }.subjects button.active { background:#e9f0dc; color:#38541e; border-color:#cbdcb5; font-weight:600; }
.search-tools { display:flex; align-items:center; gap:6px; flex-shrink:0; }.search input { width:210px; padding:9px 12px; box-sizing:border-box; border:1px solid #dce4d2; border-radius:9px; color:#394d2d; background:#fff; font-size:13px; }.search-tools .quiet { padding:8px; font-size:13px; }
.book-workspace { display:grid; grid-template-columns:clamp(300px,30%,360px) minmax(0,1fr); gap:16px; height:max(440px,calc(100dvh - 245px)); }.question-list,.question-detail { min-width:0; background:#fff; border:1px solid #dfe5d8; border-radius:12px; overflow:auto; overscroll-behavior:contain; scrollbar-width:thin; }.list-controls { position:sticky; top:0; z-index:1; background:#fff; }.statuses { display:flex; padding:10px 8px 0; gap:2px; }.statuses button { flex:1; white-space:nowrap; padding:10px 2px; background:transparent; color:#63715b; border:0; border-bottom:2px solid transparent; font-size:12px; }.statuses button.active { border-color:#bf6000; color:#8c4900; background:#fffaf2; font-weight:600; }.statuses span { margin-left:3px; font-size:11px; }.list-heading { display:flex; justify-content:space-between; padding:11px 16px; font-size:12px; color:#68755f; border-bottom:1px solid #edf0e8; }
.question-row { display:block; width:100%; padding:15px 16px; text-align:left; border:0; border-bottom:1px solid #edf0e8; border-left:3px solid transparent; color:inherit; background:#fff; }.question-row:hover { background:#f8faf5; }.question-row.selected { background:#f4f8ec; border-left-color:#bf6000; }.row-meta,.row-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:12px; color:#68755f; }.row-title { display:flex; align-items:baseline; gap:10px; margin:12px 0; font-size:14px; line-height:1.65; }.row-number { flex-shrink:0; font-size:11px; color:#87917c; }.row-title .rich-copy { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }.row-foot > span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }.row-foot time { white-space:nowrap; }
.detail-top { display:flex; align-items:center; gap:12px; border-bottom:1px solid #edf0e8; padding:12px 24px; color:#63715b; font-size:12px; }.status-pill { margin-left:auto; border-radius:20px; background:#f1f5e9; padding:5px 10px; color:#58763f; }.detail-content { padding:24px 28px; max-width:900px; margin:auto; }.detail-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; }.detail-heading h2 { margin:0; font-size:17px; }.detail-heading > span { font-size:12px; color:#6c7863; }.knowledge-tags { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:18px; }.knowledge-tags span { padding:4px 8px; border-radius:5px; background:#f0f5e9; color:#52683f; font-size:12px; }.question-stem { font-size:18px; line-height:1.8; margin-bottom:20px; }.question-options { display:grid; gap:14px; }.question-options > div { display:flex; align-items:baseline; gap:14px; font-size:15px; }.question-options strong { color:#637c4f; }.original-answer { margin-top:24px; padding:14px 16px; background:#faf7f0; border-radius:8px; font-size:14px; }.original-answer > span { display:block; color:#7e715d; font-size:12px; margin-bottom:8px; }
.coaching-entry { margin-top:26px; padding:20px; border:1px solid #d7e1ca; background:#f7faf2; border-radius:12px; }.entry-label { color:#5e7a45; font-size:12px; font-weight:600; }.coaching-entry h3 { margin:8px 0; font-size:18px; }.coaching-entry p { margin:0 0 18px; color:#63715b; font-size:13px; line-height:1.8; }.coaching-entry .entry-error { margin-bottom:0; color:#a6402a; }.save-note { color:#6c7863; font-size:12px; margin:12px 0 0; }.page-message,.list-empty,.detail-placeholder { padding:40px 20px; text-align:center; color:#68755f; font-size:14px; }.list-empty p { font-size:13px; line-height:1.7; }
.rich-copy { overflow-wrap:anywhere; min-width:0; }.rich-copy :deep(p) { margin:0 0 .6em; }.rich-copy :deep(p:last-child) { margin:0; }.rich-copy :deep(img) { max-width:100%; }.rich-copy :deep(.katex-display),.rich-copy :deep(pre) { overflow-x:auto; max-width:100%; }.back-button { display:none; }.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
@container wrongbook (max-width:840px) { .book-header { gap:10px; }.book-header h1 { font-size:22px; }.book-header p { font-size:12px; line-height:1.6; max-width:220px; }.upload { padding:10px; font-size:13px; }.book-toolbar { display:block; }.subjects { margin-bottom:8px; }.subjects button { padding:7px 10px; }.search-tools { display:flex; }.search { flex:1; min-width:0; }.search input { width:100%; }.book-workspace { display:block; height:auto; }.question-list { overflow:visible; }.list-controls { position:static; border-radius:12px 12px 0 0; }.question-detail { display:none; overflow:visible; }.mobile-detail .question-list { display:none; }.mobile-detail .question-detail { display:block; }.detail-open .book-header,.detail-open .book-toolbar { display:none; }.detail-top { padding:12px 16px; }.detail-content { padding:20px 16px; }.back-button { display:block; padding:0; font-size:12px; }.detail-placeholder { display:none; }.coaching-entry { padding:16px; }.coaching-entry h3 { font-size:17px; }.coaching-entry .primary { width:100%; } }
.saved-notice { padding:16px; margin-bottom:16px; background:#eef5e5; border:1px solid #cadab8; border-radius:10px; color:#34432e; }.saved-notice p { font-size:14px; line-height:1.6; }.saved-notice button { margin-right:8px; }
</style>
