<template>
  <div class="coach-page">
    <p v-if="uploadConfirmed" class="upload-confirmed" role="status">题目已存入错题本。{{ !snapshot && !loading ? '辅导暂时未能打开，请重试加载，无需重新上传。' : '可以随时返回继续学习。' }}</p>
    <header class="coach-header"><button class="quiet" @click="back">← 错题本</button><div><h1>错题辅导</h1><p>先看完整思路，哪里不懂再追问。</p></div><span class="saved-note">{{ snapshot?.phase === 'review' ? '学习记录已保存' : '对话自动保存' }}</span></header>
    <nav class="phase-steps" aria-label="学习进度"><span v-for="(step, index) in steps" :key="step.phase" :class="{ active: snapshot?.phase === step.phase, done: phaseIndex > index }" :aria-current="snapshot?.phase === step.phase ? 'step' : undefined"><b>{{ index + 1 }}</b>{{ step.label }}</span></nav>
    <div v-if="loading" class="page-status" role="status">正在恢复这道题的学习记录…</div>
    <div v-else-if="!snapshot" class="page-status" role="alert"><p>{{ error || '暂时无法读取这道错题。' }}</p><button class="primary" @click="recoverLoad">{{ loadFailure.action === 'login' ? '重新登录' : loadFailure.action === 'back' ? '返回错题本' : '重新加载' }}</button><button v-if="loadFailure.action !== 'back'" class="quiet" @click="back">返回错题本</button></div>
    <div v-else class="coach-workspace">
      <aside class="source-panel" aria-label="当前错题"><details><summary>当前错题 <span>{{ snapshot.question.subject }} · {{ wrongQuestionTypeLabel(snapshot.question.type) }}</span></summary><div class="source-content"><div class="tags"><span v-for="point in snapshot.question.knowledgePoints" :key="point">{{ point }}</span></div><div class="source-title rich-copy" v-html="renderRichMarkdown(snapshot.question.title)" /><details class="original-image"><summary>查看原题图片</summary><WrongQuestionSourceImage :key="id" :wrong-question-id="id" :has-source-image="snapshot.question.hasSourceImage" :diagram="snapshot.question.diagram" /></details><div class="source-options"><div v-for="option in snapshot.question.options" :key="option.label"><strong>{{ option.label }}</strong><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></div></div><div class="old-answer"><span>我当时的答案</span><div class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(snapshot.question.userAnswer, snapshot.question.options))" /></div></div></details></aside>
      <section class="learning-panel" aria-label="AI 教练引导">
        <div ref="conversation" class="conversation" aria-label="学习对话">
          <div class="messages" role="log" aria-label="辅导对话">
            <article class="message assistant learning-map" :aria-label="learningMapLabel"><span class="speaker">{{ learningMapLabel }}</span><template v-if="snapshot.learningMap || streamedMap || answerPreview"><div v-if="answerPreview && !snapshot.learningMap && !streamedMap" class="answer-preview rich-copy" v-html="renderRichMarkdown('## 最终答案\n\n' + answerPreview)" /><div v-if="snapshot.learningMap || streamedMap" class="rich-copy" v-html="snapshot.learningMap ? renderRichMarkdown(snapshot.learningMap.content) : renderStreamingMarkdown(streamedMap)" /></template><template v-else><p>{{ busy ? (isSimpleQuestion ? '正在整理必要步骤…' : '正在为你整理完整解题思路…') : (isSimpleQuestion ? '先一起看这道题的必要步骤。' : '先一起看看这道题的完整思路。') }}</p><button v-if="!busy" class="secondary" @click="prepareMap">{{ isSimpleQuestion ? '查看讲解' : '查看完整解题' }}</button></template></article>
            <article v-for="(message, index) in snapshot.messages" :key="index" class="message" :class="message.role"><span class="speaker">{{ message.role === 'assistant' ? 'AI 学习教练' : '我' }}</span><div class="rich-copy" v-html="renderRichMarkdown(message.content)" /></article>
            <article v-if="streamedReply" class="message assistant" aria-label="正在回复"><span class="speaker">AI 学习教练 · 正在回复</span><div class="rich-copy" v-html="renderStreamingMarkdown(streamedReply)" /></article>
          </div>
          <p v-if="historyError" class="history-error" role="alert">之前的练习暂时未能读取。<button class="quiet" @click="loadPracticeHistory">重新读取</button></p>
          <article v-for="practice in practiceHistory" :key="practice.attempt" class="message practice-record" :aria-label="'第 ' + practice.attempt + ' 次练习记录'"><span class="speaker">AI 学习教练 · 第 {{ practice.attempt }} 次变式</span><section v-for="(result, index) in practice.results" :key="index"><div class="rich-copy" v-html="renderRichMarkdown(result.title || '')" /><WrongQuestionGeometryDiagram v-if="result.diagram" :diagram="result.diagram" /><div class="submitted-answer rich-copy" v-html="renderRichMarkdown('我的答案：' + result.answer)" /><p>{{ result.correct ? '答对了' : '再检查一下' }}</p><details><summary>答案与解析</summary><div class="rich-copy" v-html="renderRichMarkdown('参考答案：' + result.correctAnswer + '\n\n' + result.analysis)" /></details></section></article>
          <p v-if="busy" class="thinking" role="status">{{ busyLabel }} 已等待 {{ elapsedSeconds }} 秒</p>
          <section v-if="snapshot.phase === 'practice'" class="message assistant practice-panel" aria-label="变式练习">
            <template v-if="!snapshot.training">
              <section v-if="!practiceHistory.length && snapshot.results?.some(item => !item.correct)" aria-label="上一题反馈"><h2>先看看这次卡在哪里</h2><article v-for="result in snapshot.results" :key="result.questionId"><div class="rich-copy" v-html="renderRichMarkdown(result.title || '')" /><div class="rich-copy" v-html="renderRichMarkdown('你的答案：' + result.answer)" /><div class="rich-copy" v-html="renderRichMarkdown('参考答案：' + result.correctAnswer)" /><div class="rich-copy" v-html="renderRichMarkdown(result.analysis)" /></article><p>看过解析后，用一道同类新题再检验一次。</p></section>
              <template v-else><h2>独立做一道，检验关键方法</h2><p>答对就结束本轮；答错先看解析，再做一道同类新题。</p></template>
              <button class="primary" :disabled="busy" @click="preparePractice">{{ snapshot.results?.length ? '再做一道同类新题' : '开始一道变式' }}</button>
            </template>
            <template v-else><div class="practice-heading"><h2>独立检验</h2><span>第 {{ snapshot.training.attempt }} 次练习</span></div><div v-if="currentPractice" class="practice-question"><div class="rich-copy" v-html="renderRichMarkdown(currentPractice.title)" /><WrongQuestionGeometryDiagram v-if="currentPractice.diagram" :diagram="currentPractice.diagram" /><fieldset :disabled="busy"><legend class="sr-only">填写变式答案</legend><div v-if="currentPractice.options.length" class="answer-options"><label v-for="option in currentPractice.options" :key="option.label" :class="{ chosen: selectedOption(option.label) }"><input :checked="selectedOption(option.label)" :type="currentPractice.type === 'multiple_choice' ? 'checkbox' : 'radio'" :name="'practice-' + currentPractice.id" :value="option.label" @change="chooseOption(option.label)" /><strong>{{ option.label }}</strong><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></label></div><label v-else class="field">你的答案<textarea v-model="answers[currentPractice.id]" rows="3" maxlength="4000" placeholder="写下答案或解题理由" /></label></fieldset></div><div class="practice-actions"><button class="primary" :disabled="busy || conflict || !currentPractice || !answers[currentPractice.id]?.trim()" @click="submitPractice">提交这道题</button></div></template>
            <button class="quiet return-guide" :disabled="busy" @click="askForHelp">我还没弄懂，继续引导</button>
          </section>
          <section v-if="snapshot.phase === 'review'" class="reflection-panel"><h2>{{ hasPracticeMistakes ? '本轮练习已完成' : '本轮练习已通过' }}</h2><p>{{ hasPracticeMistakes ? '先回看需要巩固的题目，再写下这次的卡点和下次检查方法。错题会保持待巩固状态。' : '把这次的收获记下来，下次复习时再独立做一遍。' }}</p><details v-if="!practiceHistory.length && snapshot.results?.length"><summary>查看本轮答案与解析</summary><article v-for="(result, index) in snapshot.results" :key="result.questionId"><h3>变式 {{ index + 1 }} · {{ result.correct ? '正确' : '再巩固' }}</h3><div class="rich-copy" v-html="renderRichMarkdown('答案：' + result.correctAnswer)" /><div class="rich-copy" v-html="renderRichMarkdown(result.analysis)" /></article></details><label class="field">我的反思与下次行动<textarea v-model="reflection" rows="4" maxlength="2000" placeholder="这次错在哪里？下次准备怎样检查？" :disabled="busy" /></label><p v-if="reflectionSaved" class="saved-reflection" role="status">反思已保存，可以返回错题本。</p><div class="practice-actions"><button class="secondary" @click="back">返回错题本</button><button class="primary" :disabled="busy || !reflection.trim() || reflectionSaved" @click="saveReflection">{{ reflectionSaved ? '已保存' : '保存反思' }}</button></div></section>
        </div>
        <div v-if="error" class="error-bar" role="alert">{{ error }} <button v-if="conflict" class="quiet" @click="load">同步进度</button></div>
        <section v-if="isDialogue && snapshot.dialoguePractice" class="message dialogue-status" aria-label="对话练习进度">
          <strong>{{ snapshot.dialoguePractice.target || '正在准备练习' }}</strong>
          <p>{{ snapshot.dialoguePractice.status === 'complete' ? snapshot.dialoguePractice.conclusion : snapshot.dialoguePractice.status === 'paused' ? '练习已暂停，可以继续提问。' : '直接在下面回答，也可以说说哪里卡住了。' }}</p>
          <p v-if="snapshot.dialoguePractice.progress">连续独立答对 {{ snapshot.dialoguePractice.progress.correctStreak }}/2 道 · 本轮已评估 {{ snapshot.dialoguePractice.progress.assessed }}/5 道</p>
          <button v-if="snapshot.dialoguePractice.canContinue" type="button" class="quiet" :disabled="busy || !!snapshot.dialoguePending" @click="continueDialogue">继续出题</button>
          <button v-if="snapshot.dialoguePractice.status !== 'complete'" type="button" class="quiet" :disabled="busy" @click="dialogueControl(snapshot.dialoguePractice.status === 'paused' ? 'dialogue_resume' : 'dialogue_pause')">{{ snapshot.dialoguePractice.status === 'paused' ? '继续练习' : '暂停练习' }}</button>
        </section>
        <div v-if="snapshot.dialoguePending && !busy" class="error-bar" role="status">上一条练习请求尚未处理完成，回答已保留。<button class="quiet" @click="retryDialogue">重试练习请求</button><button v-if="!snapshot.dialoguePractice" class="quiet" @click="dialogueControl('dialogue_pause')">先暂停</button></div>
        <form v-if="isDialogue" class="composer" @submit.prevent="send"><label class="sr-only" for="coach-message">{{ snapshot.phase === 'explain' ? '用自己的话解释关键理由' : '给教练发消息' }}</label><textarea id="coach-message" ref="composerInput" v-model="input" rows="1" maxlength="4000" :disabled="busy || !!snapshot.dialoguePending" :placeholder="snapshot.phase === 'explain' ? '用自己的话讲讲为什么这样做…' : '哪里不懂，直接问…'" @input="resizeComposer" @keydown="handleComposerKeydown" /><div class="composer-actions"><button v-if="!snapshot.dialoguePractice || snapshot.dialoguePractice.status === 'complete'" type="button" class="quiet" :disabled="busy || conflict || !!snapshot.dialoguePending" @click="dialogueControl('dialogue_start')">针对这里练一下</button><button v-if="snapshot.phase === 'guide'" type="button" class="quiet" :disabled="busy || conflict" @click="advance('explain')">我来讲一遍</button><button type="button" class="quiet" :disabled="busy || conflict" @click="advance('practice')">开始变式 →</button><button type="submit" class="primary send-button" :disabled="busy || !input.trim()">{{ busy ? '思考中…' : '发送' }}</button></div></form>
      </section>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { wrongQuestionLoadFailure, type WrongQuestionLoadFailure } from '@/modules/wrong-question-load-failure'
import WrongQuestionSourceImage from './components/WrongQuestionSourceImage.vue'
import WrongQuestionGeometryDiagram from './components/WrongQuestionGeometryDiagram.vue'
import { useRequestElapsed } from '@/composables/useRequestElapsed'
import { captureSessionEpoch, isSessionEpochCurrent } from '@/modules/auth-session'
import { formatWrongQuestionAnswer, wrongQuestionTypeLabel } from '@/modules/wrong-question-correction'
import { renderRichMarkdown, renderStreamingMarkdown } from '@/utils/richMarkdown'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
import 'katex/dist/katex.min.css'
type PracticeQuestion = { id: number; title: string; type: string; diagram?: GeometryDiagram; options: Array<{ label: string; content: string }> }
type Snapshot = { dialoguePractice?: { status: 'active' | 'paused' | 'complete'; target: string; conclusion?: string; draftAnswer?: string; canContinue?: boolean; progress?: { correctStreak: number; assessed: number } }; dialoguePending?: { requestId: string; message: string; action: string }; learningMap?: { content: string; recordedAt: string }; wrongQuestionId: number; version: number; manualAdvance?: boolean; phase: 'guide' | 'explain' | 'practice' | 'review'; messages: Array<{ role: 'assistant' | 'user'; content: string }>; question: { hasSourceImage?: boolean; diagram?: GeometryDiagram; title: string; type: string; subject: string; difficulty: number; options: PracticeQuestion['options']; knowledgePoints: string[]; userAnswer: string }; training: { attempt: number; questions: PracticeQuestion[] } | null; reflection?: string; results?: Array<{ questionId: number; title?: string; answer?: string; correct: boolean; correctAnswer: string; analysis: string }> }
const router = useRouter(), route = useRoute()
const uploadConfirmed = window.history.state?.uploadConfirmed === true
const id = Number(route.params.id), base = '/student/wrong-questions/' + id + '/coaching'
const snapshot = ref<Snapshot | null>(null), loading = ref(true), busy = ref(false), error = ref(''), conflict = ref(false), streamedMap = ref(''), answerPreview = ref('')
const streamedReply = ref('')
let activeStream: AbortController | null = null
const loadFailure = ref<WrongQuestionLoadFailure>({ message: '', action: 'retry' })
const { elapsedSeconds } = useRequestElapsed(busy)
type PracticeRecord = { attempt: number; results: Array<{ title?: string; answer: string; correct: boolean; correctAnswer: string; analysis: string; diagram?: GeometryDiagram }> }
const practiceHistory = ref<PracticeRecord[]>([]), historyError = ref(false)
const composerInput = ref<HTMLTextAreaElement | null>(null)
function resizeComposer() { const el = composerInput.value; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px' } }
const input = ref(''), reflection = ref(''), busyLabel = ref('教练正在看你的思路…')
watch(input, () => { void nextTick(resizeComposer) })
const answers = ref<Record<number, string>>({}), conversation = ref<HTMLElement | null>(null)
const steps = [{ phase: 'guide', label: '学习地图' }, { phase: 'explain', label: '费曼（可选）' }, { phase: 'practice', label: '变式练习' }, { phase: 'review', label: '反思回顾' }]
const reflectionSaved = computed(() => !!snapshot.value?.reflection && reflection.value.trim() === snapshot.value.reflection)
const hasPracticeMistakes = computed(() => snapshot.value?.results?.some(result => !result.correct) || false)
const isDialogue = computed(() => snapshot.value?.phase === 'guide' || snapshot.value?.phase === 'explain')
const isSimpleQuestion = computed(() => snapshot.value?.question.difficulty !== 3)
const learningMapLabel = computed(() => isSimpleQuestion.value ? 'AI 学习教练' : 'AI 学习教练 · 完整解题')
const phaseIndex = computed(() => steps.findIndex(step => step.phase === snapshot.value?.phase))
const currentPractice = computed(() => snapshot.value?.training?.questions[0])

let loadInFlight = false
let disposed = false, requestId = '', requestText = '', advanceRequestId = '', advanceKey = '', answerRequestId = '', answerKey = ''
function back() { void router.push('/student/wrong-book') }
function recoverLoad() {
  if (loadFailure.value.action === 'back') return back()
  if (loadFailure.value.action === 'login') { void router.push({ path: '/login', query: { redirect: route.fullPath } }); return }
  void load()
}
function apply(response: any) {
  const value = response.data || response
  if (value.wrongQuestionId !== id || !Array.isArray(value.messages) || !value.question || !steps.some(step => step.phase === value.phase)) throw new Error('invalid_response')
  if (value.training?.attempt !== snapshot.value?.training?.attempt) { answers.value = {} }
  snapshot.value = value
  if (value.dialoguePending) { input.value = value.dialoguePending.message; requestId = value.dialoguePending.requestId; requestText = value.dialoguePending.message }
  reflection.value = value.reflection || reflection.value
}
async function scrollConversation(toEnd = false) { await nextTick(); if (conversation.value) conversation.value.scrollTop = toEnd ? conversation.value.scrollHeight : 0; resizeComposer() }
let historyRequest = 0
async function loadPracticeHistory() {
  const epoch = captureSessionEpoch(), sequence = ++historyRequest
  try {
    const response = await request.get(base + '/history', { timeout: 30000 })
    if (disposed || !isSessionEpochCurrent(epoch) || sequence !== historyRequest) return
    const value = response.data || response
    if (value.wrongQuestionId !== id || !Array.isArray(value.practices)) throw new Error('invalid_response')
    practiceHistory.value = value.practices; historyError.value = false
  } catch { if (!disposed && isSessionEpochCurrent(epoch) && sequence === historyRequest) historyError.value = true }
}
async function load() {
  if (busy.value || loadInFlight) return
  loadInFlight = true
  loading.value = true; error.value = ''; conflict.value = false
  const epoch = captureSessionEpoch()
  try { if (!Number.isSafeInteger(id) || id < 1) throw new Error('invalid_id'); const response = await request.get(base, { timeout: 30000 }); if (!disposed && isSessionEpochCurrent(epoch)) { apply(response); void loadPracticeHistory().then(() => scrollConversation(snapshot.value?.phase !== 'guide')) } }
  catch (e) { if (!disposed) { loadFailure.value = wrongQuestionLoadFailure(e); error.value = loadFailure.value.message } }
  finally { loadInFlight = false; if (!disposed) loading.value = false }
  if (!disposed && snapshot.value && !snapshot.value.learningMap) await prepareMap()
}
async function post(path: string, body: any, label: string) {
  if (busy.value) return false
  busy.value = true; error.value = ''; conflict.value = false; busyLabel.value = label
  const epoch = captureSessionEpoch()
  try { const response = await request.post(base + path, body, { timeout: 100000 }); if (disposed || !isSessionEpochCurrent(epoch)) return false; apply(response); if (path === '/single-practice/answer') await loadPracticeHistory(); await scrollConversation(path !== '/map'); return true }
  catch (e: any) { if (!disposed && isSessionEpochCurrent(epoch)) { conflict.value = e?.response?.status === 409; error.value = e?.response?.data?.message || '暂时没有收到结果，你的输入已保留，请重试。' }; return false }
  finally { if (!disposed) busy.value = false }
}
async function dialogueControl(action: string) {
  if (!snapshot.value || busy.value) return
  const pending = snapshot.value.dialoguePending
  const body = pending && action !== 'dialogue_pause' ? { ...pending, version: snapshot.value.version } : { action, message: action === 'dialogue_start' ? (input.value.trim() || '请根据前面的对话，针对我需要掌握的知识出题练习。') : '', requestId: crypto.randomUUID(), version: snapshot.value.version }
  if (await post('/action', body, '教练正在整理练习…')) { input.value = action === 'dialogue_resume' ? (snapshot.value.dialoguePractice?.draftAnswer || '') : ''; requestId = ''; requestText = '' }
  else await load()
}
async function continueDialogue() { input.value = '继续练习，请换一个角度检验这个知识点。'; await send() }
async function retryDialogue() { await dialogueControl(snapshot.value?.dialoguePending?.action || 'dialogue_start') }
async function send() {
  if (!snapshot.value || !input.value.trim() || busy.value) return
  if (snapshot.value.dialoguePending) { await retryDialogue(); return }
  if (requestText !== input.value.trim() || !requestId) { requestText = input.value.trim(); requestId = crypto.randomUUID() }
  busy.value = true; error.value = ''; conflict.value = false; streamedReply.value = ''; busyLabel.value = '教练正在看你的思路…'
  const epoch = captureSessionEpoch(), cancellation = new AbortController()
  activeStream = cancellation
  const timeout = setTimeout(() => cancellation.abort(), 100_000)
  try {
    const token = localStorage.getItem('xy-token') || localStorage.getItem('token') || sessionStorage.getItem('xy-token') || ''
    const response = await fetch(`${(import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')}${base}/action/stream`, {
      method: 'POST', signal: cancellation.signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ action: 'chat', message: requestText, requestId, version: snapshot.value.version }),
    })
    if (!response.ok) throw new Error(await learningMapError(response))
    const completed = await readLearningMapStream(response, content => {
      if (!disposed && isSessionEpochCurrent(epoch)) { streamedReply.value += content; busyLabel.value = '教练正在回复…'; void scrollConversation(true) }
    }, () => {})
    if (!disposed && isSessionEpochCurrent(epoch)) {
      apply(completed); input.value = ''; requestId = ''; requestText = ''; await scrollConversation(true)
    }
  } catch (e: any) {
    if (!disposed && isSessionEpochCurrent(epoch)) { conflict.value = e?.status === 409; error.value = cancellation.signal.aborted ? '等待超时，你的输入已保留，请重试。' : e?.message || '回复未完成，你的输入已保留，请重试。' }
  } finally {
    clearTimeout(timeout)
    if (activeStream === cancellation) activeStream = null
    if (!disposed) { streamedReply.value = ''; busy.value = false }
  }
  if (!disposed && error.value && snapshot.value?.dialoguePractice?.status === 'active') await load()
}
async function advance(action: 'explain' | 'practice') {
  if (!snapshot.value || !isDialogue.value || busy.value || conflict.value) return
  const body = { action, version: snapshot.value.version, message: input.value.trim() }
  const key = JSON.stringify(body)
  if (advanceKey !== key || !advanceRequestId) { advanceKey = key; advanceRequestId = crypto.randomUUID() }
  if (await post('/action', { ...body, requestId: advanceRequestId }, '正在保存并进入下一步…')) {
    input.value = ''; requestId = ''; requestText = ''; advanceRequestId = ''; advanceKey = ''
  }
}
function handleComposerKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  event.preventDefault()
  void send()
}
async function askForHelp() { input.value = '我还没完全弄懂，请结合刚才的练习说明关键方法。'; await send() }
async function prepareMap() {
  if (busy.value || !snapshot.value || snapshot.value.learningMap) return
  busy.value = true; error.value = ''; conflict.value = false; busyLabel.value = '正在整理完整学习地图…'; streamedMap.value = ''; answerPreview.value = ''
  const epoch = captureSessionEpoch()
  try {
    const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
    const token = localStorage.getItem('xy-token') || localStorage.getItem('token') || sessionStorage.getItem('xy-token') || ''
    const response = await fetch(`${baseUrl}${base}/map/stream`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!response.ok) throw new Error(await learningMapError(response))
    const completed = await readLearningMapStream(response, content => {
      if (!disposed && isSessionEpochCurrent(epoch)) {
        streamedMap.value += content
        void scrollConversation(true)
      }
    }, content => {
      if (!disposed && isSessionEpochCurrent(epoch)) {
        answerPreview.value = content
        busyLabel.value = '已给出最终答案，正在补充完整解题…'
        void scrollConversation(true)
      }
    })
    if (!disposed && isSessionEpochCurrent(epoch)) {
      apply(completed)
      streamedMap.value = ''
      answerPreview.value = ''
      await scrollConversation(true)
    }
  } catch (e: any) {
    if (!disposed && isSessionEpochCurrent(epoch)) {
      streamedMap.value = ''
      answerPreview.value = ''
      error.value = e instanceof Error && e.message ? e.message : '完整解题暂时未生成完成，请重试。'
    }
  } finally { if (!disposed) busy.value = false }
}

async function learningMapError(response: Response) {
  try {
    const body = await response.json()
    return typeof body?.message === 'string' ? body.message : '完整解题暂时未生成完成，请重试。'
  } catch { return '完整解题暂时未生成完成，请重试。' }
}

async function readLearningMapStream(response: Response, onDelta: (content: string) => void, onAnswerPreview: (content: string) => void) {
  if (!response.body) throw new Error('回复连接未建立，请重试。')
  const reader = response.body.getReader(), decoder = new TextDecoder(); let buffered = '', result: any = null
  const consume = (frame: string) => {
    const lines = frame.split('\n'), event = lines.find(line => line.startsWith('event:'))?.slice(6).trim() || 'message'
    const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n')
    if (!data) return
    const payload = JSON.parse(data)
    if (event === 'answer_preview' && typeof payload?.content === 'string') { onAnswerPreview(payload.content); return }
    if (event === 'delta' && typeof payload?.content === 'string') { onDelta(payload.content); return }
    if (event === 'done') { result = payload; return }
    if (event === 'error') throw Object.assign(new Error(typeof payload?.message === 'string' ? payload.message : '回复未完成，请重试。'), { status: payload?.status })
  }
  try {
  while (true) {
    const next = await reader.read()
    buffered += decoder.decode(next.value || new Uint8Array(), { stream: !next.done }).replace(/\r\n/g, '\n')
    const frames = buffered.split('\n\n'); buffered = frames.pop() || ''
    for (const frame of frames) consume(frame)
    if (next.done) break
  }
  if (buffered) consume(buffered)
  if (!result) throw new Error('回复未正常完成，你的输入已保留，请重试。')
  return result
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
}
async function preparePractice() { await post('/single-practice', {}, '正在准备与你的错因对应的练习…') }
function selectedOption(label: string) { return !!currentPractice.value && (answers.value[currentPractice.value.id] || '').split(',').includes(label) }
function chooseOption(label: string) {
  const q = currentPractice.value; if (!q) return
  if (q.type !== 'multiple_choice') { answers.value[q.id] = label; return }
  const selected = new Set((answers.value[q.id] || '').split(',').filter(Boolean))
  if (selected.has(label)) selected.delete(label); else selected.add(label)
  answers.value[q.id] = [...selected].sort().join(',')
}
async function submitPractice() {
  const q = currentPractice.value; if (!q || !snapshot.value?.training || !answers.value[q.id]?.trim()) return
  const body = { version: snapshot.value.version, attempt: snapshot.value.training.attempt, questionId: q.id, answer: answers.value[q.id].trim() }
  const key = JSON.stringify(body)
  if (key !== answerKey || !answerRequestId) { answerKey = key; answerRequestId = crypto.randomUUID() }
  if (await post('/single-practice/answer', { ...body, requestId: answerRequestId }, '正在核对这道题的答案…')) { answerRequestId = ''; answerKey = '' }
}
async function saveReflection() { await post('/reflection', { reflection: reflection.value }, '正在保存你的反思…') }
onMounted(() => { void load() })
onUnmounted(() => { disposed = true; activeStream?.abort() })
</script>
<style scoped>
.coach-page { box-sizing:border-box; display:flex; flex-direction:column; width:100%; height:100dvh; max-width:1040px; margin:auto; padding:16px 24px; color:#34432e; }button,input,textarea { font:inherit; }button { cursor:pointer; }button:disabled { opacity:.55; cursor:default; }button:focus-visible,textarea:focus-visible,input:focus-visible,summary:focus-visible { outline:3px solid #548334; outline-offset:3px; }.primary,.secondary,.quiet { border:1px solid transparent; border-radius:9px; padding:10px 15px; font-size:14px; font-weight:600; }.primary { background:#bf6000; color:white; }.primary:hover:not(:disabled) { background:#a64f00; }.secondary { background:white; border-color:#d4dfc8; color:#526740; }.quiet { background:transparent; color:#63715b; }
.coach-header { display:flex; align-items:center; gap:18px; margin-bottom:12px; }.coach-header h1 { margin:0; font-size:22px; color:#36581f; }.coach-header p { margin:5px 0 0; font-size:12px; color:#63715b; }.saved-note { margin-left:auto; color:#6c7863; font-size:12px; }.phase-steps { display:flex; align-items:center; gap:24px; margin-bottom:10px; padding:8px 12px; border:1px solid #dfe7d5; border-radius:10px; background:#fff; }.phase-steps > span { display:flex; align-items:center; gap:8px; color:#738069; font-size:13px; }.phase-steps b { display:grid; place-items:center; width:24px; height:24px; border-radius:50%; background:#f0f4e9; font-size:12px; }.phase-steps .active { color:#965000; font-weight:600; }.phase-steps .active b { background:#fff0d9; }.phase-steps .done { color:#56763d; }
.coach-workspace { display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr); gap:10px; flex:1; min-height:0; }.source-panel { margin-bottom:22px; padding:16px; background:#f7faf2; border:1px solid #d7e1ca; border-radius:10px; line-height:1.85; }.learning-map summary { cursor:pointer; font-weight:600; }.learning-map .rich-copy { margin-top:14px; }.learning-panel { border:1px solid #dfe5d8; border-radius:12px; background:#fff; min-width:0; }.source-panel { overflow:auto; max-height:30dvh; margin:0; padding:10px 16px; scrollbar-width:thin; }.source-panel summary { cursor:pointer; font-weight:600; font-size:15px; }.source-panel summary > span { display:inline; color:#738069; font-size:12px; font-weight:400; margin:0 0 0 10px; }.source-content { margin-top:18px; }.tags { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }.tags > span { padding:4px 8px; border-radius:5px; background:#f0f5e9; color:#52683f; font-size:12px; }.source-title { font-size:17px; line-height:1.8; }.source-options { display:grid; gap:14px; margin-top:18px; }.source-options > div { display:flex; align-items:baseline; gap:12px; font-size:14px; }.old-answer { margin-top:24px; padding:12px; background:#faf7f0; border-radius:8px; font-size:14px; }.old-answer > span { display:block; font-size:12px; color:#7e715d; margin-bottom:6px; }.source-note { display:none; margin:22px 0 0; color:#6c7863; font-size:12px; line-height:1.8; }
.learning-panel { display:flex; flex-direction:column; min-height:0; overflow:hidden; }.conversation { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding:24px; scrollbar-width:thin; }.messages { display:flex; flex-direction:column; gap:24px; }.message { max-width:100%; font-size:15px; line-height:1.85; }.speaker { display:block; margin-bottom:8px; color:#637f4e; font-size:12px; font-weight:600; }.message.user { align-self:flex-end; max-width:88%; padding:12px 16px; border-radius:12px 12px 2px 12px; background:#f1f5e8; }.message.user .speaker { color:#68775c; }.thinking { color:#63715b; padding:12px 0; font-size:13px; }.composer { padding:12px 18px; border-top:1px solid #e6eadf; background:#fcfdf9; }.composer > label { display:block; margin-bottom:10px; font-size:13px; font-weight:600; }.composer textarea,.field textarea { display:block; box-sizing:border-box; width:100%; resize:vertical; padding:12px; border:1px solid #cbd7bf; border-radius:9px; color:#34432e; background:#fff; font-size:15px; line-height:1.6; }.composer > div { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:12px; }.composer > div > span { font-size:11px; color:#75826a; }.error-bar { padding:12px 24px; font-size:13px; color:#b13c2a; background:#fff8f4; }

.practice-panel,.reflection-panel { margin-top:24px; border-top:1px solid #e6eadf; padding-top:22px; }.practice-panel h2,.reflection-panel h2 { margin:0 0 10px; font-size:18px; }.practice-panel p,.reflection-panel p { color:#63715b; font-size:13px; line-height:1.8; }.practice-heading { display:flex; justify-content:space-between; gap:12px; align-items:center; }.practice-heading span { color:#6c7863; font-size:12px; }.practice-progress { display:flex; gap:8px; margin:10px 0 20px; }.practice-progress > span { display:grid; place-items:center; width:28px; height:28px; border-radius:7px; border:1px solid #dce5d1; font-size:12px; }.practice-progress .answered { background:#edf4e2; }.practice-progress .active { border-color:#bf6000; color:#9a5100; }.practice-question { font-size:16px; line-height:1.8; }fieldset { min-width:0; border:0; margin:20px 0 0; padding:0; }.answer-options { display:grid; gap:10px; }.answer-options label { display:flex; align-items:baseline; gap:10px; padding:12px; border:1px solid #dce5d1; border-radius:9px; cursor:pointer; font-size:14px; }.answer-options label.chosen { background:#fff7e8; border-color:#bf6000; }.answer-options input { accent-color:#bf6000; }.practice-actions { display:flex; justify-content:space-between; gap:12px; margin-top:20px; }.return-guide { margin-top:16px; padding-left:0; }.field { display:grid; gap:8px; margin-top:20px; font-size:13px; }.reflection-panel details { margin:18px 0; font-size:13px; }.reflection-panel summary { cursor:pointer; padding:8px 0; }.reflection-panel details article { margin-top:14px; line-height:1.8; }.reflection-panel h3 { font-size:14px; }.saved-reflection { color:#527d32; }.page-status { padding:50px 20px; text-align:center; }
.rich-copy { min-width:0; overflow-wrap:anywhere; }.rich-copy :deep(p) { margin:0 0 .65em; }.rich-copy :deep(p:last-child) { margin:0; }.rich-copy :deep(img) { max-width:100%; }.rich-copy :deep(.katex-display),.rich-copy :deep(pre) { max-width:100%; overflow-x:auto; }.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
 .learning-map { margin:0; padding:0; background:transparent; border:0; }
.learning-map .rich-copy { margin-top:0; }.conversation { padding:24px 32px; }.message { max-width:760px; }.practice-record { margin:28px 0; padding:18px; background:#f8faf5; border:1px solid #e3e9dc; border-radius:12px; }.practice-record summary { cursor:pointer; font-size:13px; }.practice-record details .rich-copy { margin-top:12px; }.submitted-answer { color:#63715b; }.original-image { margin-top:12px; }.source-content { margin-top:12px; }.original-image :deep(img) { max-height:180px; object-fit:contain; }.source-options { margin-top:12px; }.old-answer { margin-top:12px; }
.composer { padding:10px 16px; }.composer textarea { min-height:46px; max-height:120px; resize:none; padding:10px 12px; overflow-y:auto; }.composer > .composer-actions { justify-content:flex-start; gap:8px; margin-top:6px; }.composer-actions .quiet { font-size:12px; padding:8px 10px; }.composer-actions .send-button { margin-left:auto; padding:8px 16px; }.history-error { color:#a54b2d; font-size:13px; }
/* Present a solution as a proof a student can read from top to bottom. */
.composer textarea:focus-visible { outline:2px solid #548334; outline-offset:0; border-color:transparent; }
.message .rich-copy { line-height:1.95; }
.learning-map .rich-copy { max-width:720px; font-size:16px; }
.message .rich-copy :deep(h2) { margin:2.4em 0 .85em; padding-bottom:.55em; border-bottom:1px solid #dce5d2; font-size:1.45em; line-height:1.4; color:#36581f; letter-spacing:.01em; }
.message .rich-copy :deep(h3) { margin:2em 0 .85em; padding:0 0 .55em 12px; border-bottom:1px solid #e5ebde; border-left:3px solid #8aa96e; font-size:1.18em; line-height:1.5; color:#344b2c; }
.message .rich-copy :deep(h4) { margin:1.5em 0 .65em; font-size:1em; line-height:1.6; color:#4d6840; }
.message .rich-copy :deep(> :first-child) { margin-top:0; }
.message .rich-copy :deep(p) { margin:0 0 1.15em; }
.message .rich-copy :deep(ol),.message .rich-copy :deep(ul) { margin:.9em 0 1.35em; padding-left:1.75em; }
.message .rich-copy :deep(li) { margin:.75em 0; padding-left:.3em; }
.message .rich-copy :deep(li::marker) { color:#607d50; font-weight:600; }
.message .rich-copy :deep(.katex-display) { margin:1.45em 0; padding:.65em 1em; overflow-x:auto; overflow-y:hidden; border-radius:8px; background:#f8faf4; }
.message .rich-copy :deep(hr) { border:0; border-top:1px solid #dce5d2; margin:2em 0; }
@media (max-width:640px) { .coach-page { padding:10px; }.coach-header { gap:8px; }.coach-header h1 { font-size:18px; }.coach-header > .quiet { padding:8px 0; font-size:12px; }.saved-note { display:none; }.phase-steps { justify-content:space-between; gap:4px; padding:8px; }.phase-steps > span { gap:4px; font-size:11px; }.phase-steps b { width:20px; height:20px; }.source-panel { padding:8px 12px; }.source-panel summary { font-size:13px; }.source-panel summary > span { font-size:11px; }.conversation { padding:18px 14px; }.composer { padding:8px 10px; }.composer-actions .quiet { padding:8px 6px; }.message { font-size:14px; }.practice-actions button { padding:10px 12px; } }
.upload-confirmed { padding:12px 16px; border:1px solid #cadab8; border-radius:8px; background:#eef5e5; color:#34432e; font-size:14px; line-height:1.6; }
</style>
