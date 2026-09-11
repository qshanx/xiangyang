<template>
  <div class="coach-page" :style="{ height: viewportHeight + 'px' }">
    <header class="coach-header"><div><button class="quiet return-link" @click="back">← 错题本</button><p class="coach-kicker">这道题的学习书</p><h1>和教练一起，把这道题学会</h1></div><span class="saved-note">已自动保存</span></header>
    <p v-if="uploadConfirmed" class="upload-confirmed">题目已存入错题本，可以随时回来。</p>
    <nav class="phase-steps" aria-label="四步学习目录">
      <button class="quiet" aria-label="上一学习阶段" :disabled="busy || phaseIndex === 0" @click="navigateStage(steps[phaseIndex - 1].phase)">‹</button>
      <button v-for="(step, index) in steps" :key="step.phase" :class="{ active: viewPhase === step.phase }" :aria-current="viewPhase === step.phase ? 'step' : undefined" :disabled="busy" @click="navigateStage(step.phase)"><b>{{ index + 1 }}</b>{{ step.label }}</button>
      <button class="quiet" aria-label="下一学习阶段" :disabled="busy || phaseIndex === 3" @click="navigateStage(steps[phaseIndex + 1].phase)">›</button>
    </nav>
    <div v-if="loading" class="page-status" role="status">正在恢复学习记录…</div>
    <div v-else-if="!snapshot" class="page-status" role="alert"><p>{{ error }}</p><button class="primary" @click="recoverLoad">重新加载</button></div>
    <div v-else class="coach-workspace">
      <aside class="source-panel"><details :open="wideScreen"><summary><span>原题与我的答案</span><small>随时对照</small></summary><div class="source-content">
        <small>{{ snapshot.question.subject }} · {{ wrongQuestionTypeLabel(snapshot.question.type) }}</small>
        <div class="rich-copy source-title" v-html="renderRichMarkdown(snapshot.question.title)" />
        <div class="source-options"><div v-for="option in snapshot.question.options" :key="option.label"><strong>{{ option.label }}</strong><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></div></div>
        <details class="original-image"><summary>原题图片</summary><WrongQuestionSourceImage :key="id" :wrong-question-id="id" :has-source-image="snapshot.question.hasSourceImage" :diagram="snapshot.question.diagram" /></details>
        <div class="old-answer">我当时的答案<div class="rich-copy" v-html="renderRichMarkdown(formatWrongQuestionAnswer(snapshot.question.userAnswer, snapshot.question.options))" /></div>
      </div></details></aside>
      <section class="learning-panel" aria-label="同一教练对话">
        <header class="dialogue-header"><div class="coach-avatar" aria-hidden="true">✦</div><div><strong>AI 学习教练</strong><span>{{ currentStageHint }}</span></div><button v-if="viewPhase !== 'guide'" type="button" class="text-action" :disabled="busy" @click="navigateStage('guide')">回看讲解</button></header>
        <div ref="conversation" class="conversation" role="log" aria-label="学习对话">
          <article v-if="viewPhase === 'guide'" class="message assistant current-turn"><span class="turn-label">这一页 · 讲清楚错在哪</span><div v-if="snapshot.learningMap || streamedMap" class="rich-copy map-copy" :class="{ expanded: mapExpanded }" v-html="snapshot.learningMap ? renderRichMarkdown(snapshot.learningMap.content) : renderStreamingMarkdown(streamedMap)" /><button v-if="snapshot.learningMap && !mapExpanded" type="button" class="text-action expand-map" @click="mapExpanded = true">展开完整讲解</button><button v-else-if="!snapshot.learningMap && !streamedMap" class="secondary" :disabled="busy" @click="prepareMap">查看讲解</button></article>
          <article v-if="activeDialogueMessage" class="message" :class="activeDialogueMessage.role"><span v-if="activeDialogueMessage.role === 'assistant'" class="turn-label">当前对话</span><div class="rich-copy" v-html="renderRichMarkdown(activeDialogueMessage.content)" /><WrongQuestionSourceImage v-if="activeDialogueMessage.imageId" :wrong-question-id="id" :coaching-image-id="activeDialogueMessage.imageId" /><section v-if="roundFor(activeDialogueMessage.roundId)" class="question-card" aria-label="练习题卡"><div class="rich-copy" v-html="renderRichMarkdown(roundFor(activeDialogueMessage.roundId)!.prompt)" /><CoachAnswerOptions v-if="roundFor(activeDialogueMessage.roundId)!.options.length" v-model="dialogueAnswers[activeDialogueMessage.roundId!]" :options="roundFor(activeDialogueMessage.roundId)!.options" :multiple="roundFor(activeDialogueMessage.roundId)!.multiple" :disabled="busy || roundFor(activeDialogueMessage.roundId)!.closed" /><template v-if="!roundFor(activeDialogueMessage.roundId)!.closed"><template v-if="roundFor(activeDialogueMessage.roundId)!.responseMode !== 'open' && !roundFor(activeDialogueMessage.roundId)!.options.length"><p>这道旧题缺少结构化选项，原文已保留。</p><button class="secondary" :disabled="busy" @click="adjustQuestion('换一道')">换一道完整题目</button></template><template v-else><p v-if="!roundFor(activeDialogueMessage.roundId)!.options.length">在下方输入答案或解题过程，再提交。</p><button class="primary" :disabled="busy || !dialogueAnswer(activeDialogueMessage.roundId)" @click="submitDialogueAnswer(activeDialogueMessage.roundId!)">提交答案</button></template></template><p v-else>{{ roundFor(activeDialogueMessage.roundId)!.responses.length ? '已作答，反馈见下方对话' : '已换题，未计作答' }}</p></section></article>
          <p v-if="viewPhase === 'explain'" class="stage-intro">用自己的话说说你是怎么判断的。卡住时，直接告诉教练你卡在哪一步。</p>
          <details v-if="historyMessages.length" class="conversation-history"><summary>查看本题已有对话（{{ historyMessages.length }} 条）</summary><div class="history-messages"><article v-for="(message, index) in historyMessages" :key="index" class="message" :class="message.role">
            <span v-if="message.role === 'assistant'" class="speaker">AI 学习教练</span>
            <div class="rich-copy" v-html="renderRichMarkdown(message.content)" />
            <WrongQuestionSourceImage v-if="message.imageId" :wrong-question-id="id" :coaching-image-id="message.imageId" />
            <section v-if="roundFor(message.roundId)" class="question-card" aria-label="练习题卡">
              <div class="rich-copy" v-html="renderRichMarkdown(roundFor(message.roundId)!.prompt)" />
              <CoachAnswerOptions v-if="roundFor(message.roundId)!.options.length" v-model="dialogueAnswers[message.roundId!]" :options="roundFor(message.roundId)!.options" :multiple="roundFor(message.roundId)!.multiple" :disabled="busy || roundFor(message.roundId)!.closed" />
              <template v-if="!roundFor(message.roundId)!.closed"><template v-if="roundFor(message.roundId)!.responseMode !== 'open' && !roundFor(message.roundId)!.options.length"><p>这道旧题缺少结构化选项，原文已保留。</p><button class="secondary" :disabled="busy" @click="adjustQuestion('换一道')">换一道完整题目</button></template><template v-else>
                <p v-if="!roundFor(message.roundId)!.options.length">在下方输入答案或解题过程，再提交。</p>
                <button class="primary" :disabled="busy || !dialogueAnswer(message.roundId)" @click="submitDialogueAnswer(message.roundId!)">提交答案</button>
              </template></template>
              <p v-else>{{ roundFor(message.roundId)!.responses.length ? '已作答，反馈见下方对话' : '已换题，未计作答' }}</p>
            </section>
          </article></div></details>
          <article v-if="streamedReply" class="message assistant"><span class="speaker">教练正在回复</span><div class="rich-copy" v-html="renderStreamingMarkdown(streamedReply)" /></article>
          <section v-if="viewPhase === 'practice' && !snapshot.dialoguePractice && !snapshot.training" class="message"><p>用一道题检验刚才的方法。你可以随时调难度或换题。</p><button class="primary" :disabled="busy" @click="dialogueControl('dialogue_start')">开始练习</button></section>
          <section v-if="viewPhase === 'practice' && currentPractice" class="question-card"><small>之前未完成的变式</small><div class="rich-copy" v-html="renderRichMarkdown(currentPractice.title)" /><WrongQuestionGeometryDiagram v-if="currentPractice.diagram" :diagram="currentPractice.diagram" /><CoachAnswerOptions v-if="currentPractice.options.length" v-model="answers[currentPractice.id]" :options="currentPractice.options" :multiple="currentPractice.type === 'multiple_choice'" :disabled="busy" /><p v-else>在下方输入答案，再点击提交。</p><button class="primary" :disabled="busy || !(answers[currentPractice.id] || input).trim()" @click="submitLegacyAnswer">提交这道题</button></section>
          <details v-if="practiceHistory.length" class="practice-record"><summary>之前的变式记录（{{ practiceHistory.length }} 次）</summary><article v-for="practice in practiceHistory" :key="practice.attempt"><div v-for="(result, index) in practice.results" :key="index"><div class="rich-copy" v-html="renderRichMarkdown((result.title || '') + '\n\n我的答案：' + result.answer + '\n\n' + result.analysis)" /></div></article></details>
          <p v-if="historyError" role="alert">历史练习读取失败。<button class="quiet" @click="loadPracticeHistory">重试</button></p>
          <section v-if="viewPhase === 'review'" class="reflection-panel"><h2>回顾这次学习</h2><p>{{ snapshot.dialoguePractice?.conclusion || '回顾不代表已经掌握，可以继续提问或返回练习。' }}</p><div v-if="snapshot.reflection" class="rich-copy" v-html="renderRichMarkdown(snapshot.reflection)" /><p>在下方写下你的收获、卡点或下次检查方法。</p><button class="secondary" :disabled="busy || !input.trim()" @click="saveInputReflection">保存为反思</button></section>
          <p v-if="busy" class="thinking" role="status">{{ busyLabel }} · {{ elapsedSeconds }} 秒</p>
        </div>
        <p v-if="error" class="error-bar" role="alert">{{ error }} <button v-if="conflict" @click="load">同步进度</button></p>
        <div v-if="snapshot.dialoguePending && !busy" class="error-bar">上次请求尚未完成。<button @click="retryDialogue">重试</button><button @click="dialogueControl('dialogue_pause')">先暂停</button></div>
        <form class="composer" @submit.prevent="send">
          <div class="quick-actions"><template v-if="snapshot.dialoguePractice?.status === 'active'"><button type="button" class="quiet" :disabled="busy" @click="quickMessage('给我一点提示')">给点提示</button><button v-for="label in ['简单一点', '难一点', '换一道']" :key="label" type="button" class="quiet" :disabled="busy" @click="adjustQuestion(label)">{{ label }}</button><button type="button" class="quiet" :disabled="busy" @click="dialogueControl('dialogue_pause')">暂停</button></template><button v-else-if="snapshot.dialoguePractice?.status === 'paused'" type="button" class="quiet" :disabled="busy" @click="dialogueControl('dialogue_resume')">继续练习</button><button v-else-if="viewPhase !== 'practice' || snapshot.dialoguePractice?.status === 'complete'" type="button" class="quiet" :disabled="busy" @click="dialogueControl('dialogue_start')">针对这里练一下</button><button v-if="snapshot.dialoguePractice?.canContinue" type="button" class="quiet" :disabled="busy" @click="continueDialogue">继续出题</button></div>
          <div v-if="imagePreview" class="image-draft"><img :src="imagePreview" alt="待发送解题图片" /><button type="button" class="quiet" :disabled="busy" @click="clearImage">移除图片</button></div><div class="input-row"><button type="button" class="quiet" aria-label="上传解题图片" :disabled="busy" @click="imageInput?.click()">＋</button><input ref="imageInput" type="file" accept="image/*" hidden @change="uploadImage" /><textarea ref="composerInput" v-model="input" aria-label="给教练的消息" rows="1" maxlength="4000" :disabled="busy" placeholder="说说你的想法，或上传解题过程…" @input="resizeComposer" @keydown="handleComposerKeydown" /><button class="primary" type="submit" :disabled="busy || (!input.trim() && !pendingImage)">发送</button></div>
        </form>
      </section>
      <aside class="next-panel" aria-label="本步学习操作"><p class="next-eyebrow">现在做什么</p><strong>{{ nextActionTitle }}</strong><p>{{ nextActionCopy }}</p><div class="next-actions"><button v-if="viewPhase === 'guide'" type="button" class="primary" :disabled="busy" @click="navigateStage('explain')">我想讲一讲</button><button v-if="viewPhase === 'guide'" type="button" class="secondary" :disabled="busy" @click="navigateStage('practice')">直接练习</button><button v-if="viewPhase === 'explain'" type="button" class="primary" :disabled="busy" @click="navigateStage('practice')">去做一题</button><button v-if="viewPhase === 'practice'" type="button" class="secondary" :disabled="busy" @click="quickMessage('给我一点提示')">先给提示</button><button v-if="viewPhase === 'review'" type="button" class="secondary" :disabled="busy" @click="navigateStage('practice')">再练一题</button></div><dl class="learning-status"><div><dt>已作答</dt><dd>{{ answeredCount }} 次</dd></div><div><dt>当前步骤</dt><dd>{{ phaseIndex + 1 }} / 4</dd></div></dl></aside>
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
import CoachAnswerOptions from '@/components/student/CoachAnswerOptions.vue'
import './wrong-question-coach-workspace.css'
type PracticeQuestion = { id: number; title: string; type: string; diagram?: GeometryDiagram; options: Array<{ label: string; content: string }> }
type DialogueRound = { responseMode?: 'choice' | 'judgment' | 'open'; id: string; prompt: string; options: Array<{label:string;content:string}>; multiple: boolean; closed: boolean; responses: Array<{answer:string}> }
type Snapshot = { viewPhase?: Phase; dialoguePractice?: { rounds: DialogueRound[]; status: 'active' | 'paused' | 'complete'; target: string; conclusion?: string; draftAnswer?: string; canContinue?: boolean; progress?: { correctStreak: number; assessed: number } }; dialoguePending?: { requestId: string; message: string; action: string; questionId?: string }; learningMap?: { content: string; recordedAt: string }; wrongQuestionId: number; version: number; manualAdvance?: boolean; phase: 'guide' | 'explain' | 'practice' | 'review'; messages: Array<{ role: 'assistant' | 'user'; content: string; imageId?: number; roundId?: string }>; question: { hasSourceImage?: boolean; diagram?: GeometryDiagram; title: string; type: string; subject: string; difficulty: number; options: PracticeQuestion['options']; knowledgePoints: string[]; userAnswer: string }; training: { attempt: number; questions: PracticeQuestion[] } | null; reflection?: string; results?: Array<{ questionId: number; title?: string; answer?: string; correct: boolean; correctAnswer: string; analysis: string }> }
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
type Phase = 'guide' | 'explain' | 'practice' | 'review'
const viewPhase = ref<Phase>('guide')
const steps: Array<{phase: Phase; label: string}> = [{ phase: 'guide', label: '学习地图' }, { phase: 'explain', label: '费曼（可选）' }, { phase: 'practice', label: '变式练习' }, { phase: 'review', label: '反思回顾' }]
const phaseIndex = computed(() => steps.findIndex(step => step.phase === viewPhase.value))
const currentPractice = computed(() => snapshot.value?.training?.questions[0])
const mapExpanded = ref(false)
const activeDialogueMessage = computed(() => {
  const messages = snapshot.value?.messages || []
  return [...messages].reverse().find(message => message.roundId && !roundFor(message.roundId)?.closed) || messages[messages.length - 1]
})
const historyMessages = computed(() => (snapshot.value?.messages || []).filter(message => message !== activeDialogueMessage.value))
const answeredCount = computed(() => (snapshot.value?.dialoguePractice?.rounds || []).reduce((total, round) => total + round.responses.length, 0) + (snapshot.value?.results?.length || 0))
const currentStageHint = computed(() => ({ guide: '先把关键关系看明白', explain: '轮到你说说理由', practice: '用一道题检验方法', review: '收好这次学会的内容' })[viewPhase.value])
const nextActionTitle = computed(() => ({ guide: '看懂后，再说一遍', explain: '把理由讲给教练听', practice: '只练当前关键方法', review: '把这次收获留下来' })[viewPhase.value])
const nextActionCopy = computed(() => ({ guide: '不必一次记住全部。先告诉教练，哪一步还不明白。', explain: '可以用自己的话讲，也可以直接问“这一步怎么来的？”。', practice: '题目会随你的回答调整；想换题或改难度，直接说就行。', review: '写下一句你下次会检查什么，之后也能随时回来继续。' })[viewPhase.value])
watch(viewPhase, () => { mapExpanded.value = false })

const viewportHeight = ref(window.visualViewport?.height || window.innerHeight)
function resizeViewport() { viewportHeight.value = window.visualViewport?.height || window.innerHeight }
const wideScreen = window.matchMedia('(min-width: 900px)').matches
const pendingImage = ref<File | null>(null), imagePreview = ref('')
const imageInput = ref<HTMLInputElement | null>(null)
const dialogueAnswers = ref<Record<string, string>>({})
const stageDrafts: Partial<Record<Phase, string>> = {}
function roundFor(roundId?: string) { return snapshot.value?.dialoguePractice?.rounds.find(round => round.id === roundId) }
function dialogueAnswer(roundId?: string) { const round = roundFor(roundId); return round?.options.length ? dialogueAnswers.value[round.id] : input.value.trim() }
async function navigateStage(phase: Phase) {
  if (!snapshot.value || busy.value || phase === viewPhase.value) return
  stageDrafts[viewPhase.value] = input.value
  if (await post('/action', { action: 'navigate', viewPhase: phase, message: '', version: snapshot.value.version, requestId: crypto.randomUUID() }, '正在恢复这一步…')) input.value = stageDrafts[phase] || ''
}
async function quickMessage(message: string) { input.value = message; await send() }
async function adjustQuestion(message: string) {
  if (!snapshot.value) return
  await post('/action', { action: 'dialogue_adjust', message, version: snapshot.value.version, requestId: crypto.randomUUID() }, '正在调整题目…')
}
async function submitDialogueAnswer(roundId: string) {
  if (!snapshot.value || !dialogueAnswer(roundId)) return
  if (await post('/action', { action: 'dialogue_answer', questionId: roundId, message: dialogueAnswer(roundId), version: snapshot.value.version, requestId: crypto.randomUUID() }, '正在核对答案…')) input.value = ''
}
async function submitLegacyAnswer() { if (currentPractice.value && !currentPractice.value.options.length) answers.value[currentPractice.value.id] = input.value; await submitPractice() }
async function saveInputReflection() { reflection.value = input.value; if (await post('/reflection', { reflection: reflection.value }, '正在保存反思…')) input.value = '' }
async function uploadImage(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file || !snapshot.value || busy.value) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { error.value = '请选择 JPEG、PNG 或 WebP 图片'; return }
  if (file.size > 2 * 1024 * 1024) { error.value = '请选取 2MB 以内的解题图片'; return }
  clearImage()
  pendingImage.value = file; imagePreview.value = URL.createObjectURL(file)
}
function clearImage() {
  if (imagePreview.value) URL.revokeObjectURL(imagePreview.value)
  imagePreview.value = ''; pendingImage.value = null
  if (imageInput.value) imageInput.value.value = ''
}
async function sendImage() {
  if (!pendingImage.value || !snapshot.value) return
  const body = new FormData(); body.append('file', pendingImage.value); body.append('version', String(snapshot.value.version)); body.append('requestId', crypto.randomUUID()); body.append('message', input.value.trim())
  if (await post('/image', body, '正在核对图片中的解题过程…')) { clearImage(); input.value = '' }

}

let loadInFlight = false
let disposed = false, requestId = '', requestText = '', answerRequestId = '', answerKey = ''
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
  for (const round of value.dialoguePractice?.rounds || []) {
    if (round.responses?.length) dialogueAnswers.value[round.id] = round.responses[0].answer
  }
  viewPhase.value = value.viewPhase || value.phase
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
  try { if (!Number.isSafeInteger(id) || id < 1) throw new Error('invalid_id'); const response = await request.get(base, { timeout: 30000 }); if (!disposed && isSessionEpochCurrent(epoch)) { apply(response); void loadPracticeHistory().then(() => scrollConversation(viewPhase.value !== 'guide')) } }
  catch (e) { if (!disposed) { loadFailure.value = wrongQuestionLoadFailure(e); error.value = loadFailure.value.message } }
  finally { loadInFlight = false; if (!disposed) loading.value = false }
  if (!disposed && snapshot.value && !snapshot.value.learningMap) await prepareMap()
}
async function post(path: string, body: any, label: string) {
  if (busy.value) return false
  busy.value = true; error.value = ''; conflict.value = false; busyLabel.value = label
  const epoch = captureSessionEpoch()
  try { const response = await request.post(base + path, body, { timeout: 100000, ...(body instanceof FormData ? { headers: { 'Content-Type': undefined } } : {}) }); if (disposed || !isSessionEpochCurrent(epoch)) return false; apply(response); if (path === '/single-practice/answer') await loadPracticeHistory(); await scrollConversation(path !== '/map'); return true }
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
  if (pendingImage.value) { await sendImage(); return }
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
      body: JSON.stringify({ action: snapshot.value.dialoguePractice?.status === 'active' ? 'dialogue_chat' : 'chat', message: requestText, requestId, version: snapshot.value.version }),
    })
    if (!response.ok) throw Object.assign(new Error(await learningMapError(response)), { status: response.status })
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
function handleComposerKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  event.preventDefault()
  void send()
}
async function prepareMap() {
  if (busy.value || !snapshot.value || snapshot.value.learningMap) return
  busy.value = true; error.value = ''; conflict.value = false; busyLabel.value = '正在整理完整学习地图…'; streamedMap.value = ''; answerPreview.value = ''
  const epoch = captureSessionEpoch()
  try {
    const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
    const token = localStorage.getItem('xy-token') || localStorage.getItem('token') || sessionStorage.getItem('xy-token') || ''
    const response = await fetch(`${baseUrl}${base}/map/stream`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!response.ok) throw Object.assign(new Error(await learningMapError(response)), { status: response.status })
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
async function submitPractice() {
  const q = currentPractice.value; if (!q || !snapshot.value?.training || !answers.value[q.id]?.trim()) return
  const body = { version: snapshot.value.version, attempt: snapshot.value.training.attempt, questionId: q.id, answer: answers.value[q.id].trim() }
  const key = JSON.stringify(body)
  if (key !== answerKey || !answerRequestId) { answerKey = key; answerRequestId = crypto.randomUUID() }
  if (await post('/single-practice/answer', { ...body, requestId: answerRequestId }, '正在核对这道题的答案…')) { answerRequestId = ''; answerKey = '' }
}
onMounted(() => { window.visualViewport?.addEventListener('resize', resizeViewport); window.addEventListener('resize', resizeViewport); void load() })
onUnmounted(() => { disposed = true; activeStream?.abort(); clearImage(); window.visualViewport?.removeEventListener('resize', resizeViewport); window.removeEventListener('resize', resizeViewport) })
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

<style scoped>
.coach-page{max-width:1500px;padding:12px 20px;height:100dvh}.coach-header{min-height:32px;margin-bottom:10px}.coach-header h1{font-size:16px}.phase-steps{gap:4px;padding:5px;margin-left:238px}.phase-steps>button{display:flex;align-items:center;justify-content:center;gap:8px;flex:1;border:0;background:transparent;border-radius:7px;padding:8px 4px;font-size:13px;color:#63715b}.phase-steps>button:first-child,.phase-steps>button:last-child{flex:0 0 28px}.phase-steps>button.active{background:#edf2e4;color:#476335}.coach-workspace{grid-template-columns:220px minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:18px}.source-panel{max-height:none;border:0;background:transparent;padding:10px;overflow:auto}.source-title{font-size:15px}.source-options{font-size:13px}.conversation{padding:22px clamp(14px,3vw,40px);display:flex;flex-direction:column;gap:18px}.message{flex-shrink:0;width:100%;box-sizing:border-box;margin:0}.message.user{width:auto}.question-card{margin:12px 0;padding:16px;border:1px solid #dce5d1;background:#f9fbf6;border-radius:10px}.question-card>.primary{margin-top:12px}.question-card p{font-size:12px;color:#63715b}.composer{padding:8px 12px}.composer>.quick-actions{justify-content:flex-start;flex-wrap:wrap;margin:0 0 5px;gap:4px}.quick-actions .quiet{font-size:12px;padding:5px 8px}.composer>.input-row{display:flex;gap:6px;margin:0;align-items:flex-end}.input-row textarea{border:0;flex:1;min-width:0}.input-row{border:1px solid #cbd7bf;border-radius:10px;padding:4px}.input-row .primary{padding:9px}.image-draft img{height:60px;max-width:100px;object-fit:contain}.message-image{max-width:260px;max-height:220px;object-fit:contain;cursor:zoom-in}.image-viewer[open]{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#000c;width:100vw;height:100dvh;box-sizing:border-box;border:0}.image-viewer img{max-width:95%;max-height:85%;object-fit:contain}.image-viewer button{padding:12px}.stage-intro{font-size:13px;color:#63715b}.reflection-panel{margin:0;padding:12px 0}.message .rich-copy :deep(p){margin:0 0 .7em}.message .rich-copy :deep(h2){font-size:1.1em;margin:1em 0}.upload-confirmed{margin:0 0 8px;padding:6px;font-size:12px}
@media(max-width:899px){.coach-page{padding:8px}.phase-steps{margin-left:0}.phase-steps b{display:none}.phase-steps>button{font-size:11px;gap:0;white-space:nowrap}.phase-steps>button:first-child,.phase-steps>button:last-child{flex-basis:18px}.coach-workspace{display:flex;flex-direction:column;gap:6px}.source-panel{flex-shrink:0;max-height:30dvh;padding:8px 12px;border:1px solid #dce5d1}.learning-panel{flex:1}.coach-header h1{font-size:13px}.coach-header>.quiet{font-size:12px;padding:5px}.conversation{padding:14px}.question-card{padding:12px}.composer{padding-bottom:max(8px,env(safe-area-inset-bottom))}.message{font-size:14px}}
</style>
