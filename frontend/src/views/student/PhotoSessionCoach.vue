<template>
  <component :is="embedded ? 'section' : 'main'" class="photo-session-coach question-learning-page" :class="{ 'is-embedded': embedded, 'mobile-followup': mobileFollowup }">
    <header v-if="mobileFollowup" class="followup-topbar">
      <button type="button" aria-label="返回本次上传" @click="back">‹</button>
    </header>
    <header v-else-if="!embedded || snapshot" class="coach-topbar"><button v-if="!embedded" class="coach-back" type="button" :aria-label="returnToUpload ? '返回本次上传' : '返回错题本'" @click="back">← {{ returnToUpload ? '本次上传' : '错题本' }}</button><nav class="phase-steps" v-if="snapshot" aria-label="错题学习目录"><button v-for="(step,index) in steps" :key="step.id" type="button" :aria-current="phase === step.id ? 'step' : undefined" :disabled="snapshot?.historicalVersion || busy || !!pending || !!snapshot.dialoguePending" @click="navigate(step.id)"><b aria-hidden="true">{{ index + 1 }}</b>{{ step.label }}</button></nav></header>
    <p v-if="!snapshot" role="status">{{ error || '正在恢复原拍题会话…' }} <button v-if="error" type="button" @click="load()">重试读取</button></p>
    <p v-if="snapshot?.historicalVersion" class="error" role="status">旧版本依据 · 仅供查看历史。请返回本次上传，核对并学习有效新版题目。</p>
    <div v-if="snapshot" class="workspace">
      <aside v-if="!embedded && !mobileFollowup" class="question-content">
        <details :open="wide">
          <summary>查看原题</summary>
          <PhotoQuestionStem v-if="!practiceSourcePreview" class="rich-copy" :text="snapshot.question.title" />
          <WrongQuestionSourceImage
            :photo-session-id="sessionId"
            :wrong-question-id="snapshot.wrongQuestionId || undefined"
            :has-source-image="snapshot.question.hasSourceImage"
            :photo-practice-preview="practiceSourcePreview"
          >
            <template #fallback><PhotoQuestionStem class="rich-copy" :text="snapshot.question.title" /></template>
          </WrongQuestionSourceImage>
        </details>
      </aside>
      <section class="learning-panel" aria-label="原拍题会话">
        <div ref="conversation" class="conversation" role="log" aria-label="学习对话">
          <article v-if="phase === 'guide'" class="message assistant learning-map"><span class="coach-avatar" aria-hidden="true">AI</span><span class="speaker">AI 学习教练</span>
            <h2 v-if="desktopOriginalReview" class="original-review-title">本次解题</h2>
            <div v-if="desktopOriginalReview && originalAnswerIndex < 0 && snapshot.question.userAnswer" class="original-source-answer">
              <strong>题图中的原作答</strong>
              <div class="rich-copy" v-html="renderRichMarkdown(snapshot.question.userAnswer)" />
            </div>
            <LearningMapSteps :entry-target="mapEntryTarget" v-if="snapshot.learningMap" :accordion="desktopUploadSession" :content="snapshot.learningMap.content" :storage-key="session.key + ':map-reading'" :steps="snapshot.learningMap.steps" :disabled="busy || !!pending || snapshot.historicalVersion" :load-steps="prepareMapSteps"><div class="rich-copy" v-read-aloud="readAloudBinding(mapReadAloud)" v-html="renderRichMarkdown(snapshot.learningMap.content)" /></LearningMapSteps>
            <template v-else-if="mapGenerating"><div v-if="streamed" class="rich-copy map-stream" aria-busy="true" v-html="renderStreamingMarkdown(streamed)" /><p v-else role="status">正在生成学习地图…</p></template><button v-else-if="canPrepareMap" type="button" @click="prepareMap">{{ mapAttempted ? '重试讲解' : '开始讲解' }}</button><WrongQuestionGeometryDiagram v-if="snapshot.learningMap?.diagram" :diagram="snapshot.learningMap.diagram" />
            <div v-if="mobileFollowup" ref="mapEntryTarget" class="map-body-actions" />
          </article>
          <article v-for="{message,index,html} in visibleMessages" :key="index" class="message" :class="message.role" :data-original-answer="desktopOriginalReview && index === originalAnswerIndex || undefined"><span v-if="desktopOriginalReview && index === originalAnswerIndex" class="original-answer-label">本次解题 · 原题作答</span><span v-if="message.role === 'assistant'" class="coach-avatar" aria-hidden="true">AI</span><span v-if="message.role === 'assistant'" class="speaker">AI 学习教练</span><div class="rich-copy" v-read-aloud="readAloudBinding(readAloudMessage(message,index))" v-html="html" /><WrongQuestionSourceImage v-if="message.imageId" :photo-session-id="sessionId" :wrong-question-id="snapshot.wrongQuestionId || undefined" :coaching-image-id="message.imageId" /></article>
          <CoachHistoryRows :rows="desktopOriginalReview ? [] : snapshot.dialoguePractice?.rounds || []" v-slot="{ row: round }">
          <section class="question-card question-content" aria-label="练习题卡" :data-practice-round="round.id" tabindex="-1">
            <PhotoQuestionStem v-if="!mobileAtEntry" class="rich-copy" :text="round.prompt" />
            <div v-else class="rich-copy" v-html="renderRichMarkdown(round.prompt)" />
            <WrongQuestionGeometryDiagram v-if="round.diagram" :diagram="round.diagram" />
            <CoachQuestionAnswer v-if="questionForRound(round)" :question="questionForRound(round)!" :model-value="answers[round.id]" @update:model-value="editAnswer(round, $event)" :disabled="busy || !!pending || !canAnswerRound(round)" @submit="answerRound(round)" />
            <CoachOpenAnswer v-else :model-value="answers[round.id]" @update:model-value="editAnswer(round, $event)" :maxlength="4000" :disabled="busy || !!pending || !canAnswerRound(round)" />
            <p v-if="round.closed && !round.responses.length">已换题，未计作答</p>
            <template v-if="canAnswerRound(round) || (snapshot.historicalVersion && !round.closed)"><button class="primary" type="button" :disabled="snapshot.historicalVersion || busy || !!pending || imageRestoreFailed || voiceInputState !== 'idle' || !roundAnswerComplete(round)" @click="answerRound(round)">{{busy && pending?.body?.questionId===round.id ? (desktopCardGrading ? '正在判分…' : '正在提交…') : '提交答案'}}</button>
              <p v-if="desktopCardGrading && pending?.body?.questionId===round.id" role="status">正在核对这道题，判分后会显示结果。</p>
            </template>
            <section v-for="({ response, reply, html }, index) in practiceFeedback.byRound.get(round.id)" :key="response.requestId || index"
              class="practice-feedback" aria-label="本题作答反馈">
              <p v-if="!round.closed || response !== round.responses.at(-1)" class="submitted-answer">本次提交：{{ practiceAnswerText(round, response.answer) }}</p>
              <strong v-if="response.verdict === 'unclear'">{{ response === round.responses.at(-1) ? '作答已保存，暂未判定' : '原回执 · 暂未判定' }}</strong>
              <strong v-else>{{ round.closed && response === round.responses.at(-1) ? '已作答 · ' : '' }}{{ response.verdict ? practiceVerdict[response.verdict] : '已收到作答' }}</strong>
              <div v-if="reply && response.verdict !== 'unclear'" class="rich-copy" v-read-aloud="readAloudBinding(readAloudMessage(reply.message, reply.index))"
                v-html="html" />
              <div v-else-if="response.feedback" class="rich-copy" v-html="html" />
            </section>
            <div v-if="phase === 'practice' && !snapshot.historicalVersion && round.responses.at(-1)?.verdict === 'unclear'" class="practice-actions">
              <button v-if="round.allowedActions?.includes('rejudge')" data-testid="rejudge-photo-answer" type="button" :disabled="busy || !!pending" @click="rejudgeRound(round)">
                {{ busy && pending?.body?.action === 'dialogue_rejudge' && pending.body.questionId === round.id ? '正在判定…' : '继续判定' }}
              </button>
              <button v-if="!snapshot.completion && snapshot.dialoguePractice?.status === 'active'" type="button" :disabled="busy || !!pending || !!snapshot.dialoguePending" @click="advancePastRound(round)">先做下一题</button>
              <button type="button" :disabled="busy || !!pending || !!snapshot.dialoguePending" @click="navigate('guide')">回去看讲解</button>
            </div>
          </section>
          </CoachHistoryRows>
          <article v-if="snapshot.reflection"><h2>我的反思</h2><div class="rich-copy" v-html="renderRichMarkdown(snapshot.reflection)" /></article>
          <article v-if="streamed && !mapGenerating" class="message assistant-stream"><div class="rich-copy" v-html="renderStreamingMarkdown(visibleAssistantContent(streamed))" /></article>
        </div>
        <p v-if="imageRestoreFailed" class="error" role="alert">待发送图片尚未恢复，未发送任何替代文字。请重新选择图片，或明确放弃后继续。<ElButton native-type="button" class="photo-added-control" data-testid="discard-unrestorable-image" :disabled="busy || snapshot?.historicalVersion" @click="discardUnrestorableImage">放弃待发送图片</ElButton></p>
        <p v-if="error" class="error" role="alert">{{ error }} <button v-if="pending" type="button" :disabled="snapshot?.historicalVersion || busy" @click="retry">重试原请求</button><button type="button" :disabled="snapshot?.historicalVersion || busy" @click="load()">同步进度</button></p>
        <p v-if="busy && generating && !snapshot.dialoguePending" role="status">正在出题，请稍候…</p>
        <p v-if="snapshot.dialoguePending" role="status">{{ generating ? '出题尚未完成，可以继续处理或暂停。' : snapshot.dialoguePending.action === 'dialogue_answer' ? '作答已保存，判定尚未完成。' : '上次练习尚未完成。' }}<button type="button" :disabled="snapshot?.historicalVersion || busy" @click="retryDialogue">继续处理</button><button type="button" :disabled="snapshot?.historicalVersion || busy" @click="pausePractice">暂停练习</button></p>
        <p v-if="snapshot.completion" class="coaching-completed" role="status">{{ desktopUploadSession ? '本题已完成' : '本次辅导已结束' }}</p>
        <form class="composer" :class="{'voice-recording': voiceInputState === 'recording'}" @submit.prevent="send" @paste="pasteImage" @dragover.prevent @drop.prevent="dropImage">
          <div v-if="!mobileFollowup || phase === 'practice' || phase === 'review'" class="learning-controls">
            <div v-if="phase === 'practice' && (mobileAtEntry || !snapshot.completion)" class="practice-actions"><button v-if="!snapshot.dialoguePractice" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending || !!snapshot.dialoguePending" @click="act('start', input || '请根据原题出一道变式题。')">开始练习</button><template v-else-if="snapshot.dialoguePractice.status === 'active'"><button v-if="snapshot.dialoguePractice.canContinue" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending || !!snapshot.dialoguePending" @click="act('chat','请继续练习。')">继续练习</button><button type="button" :disabled="snapshot?.historicalVersion || busy || !!pending || !!snapshot.dialoguePending" @click="act('hint','给我一点提示')">给点提示</button><button v-for="label in ['简单一点','难一点','换一道']" :key="label" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending || !!snapshot.dialoguePending" @click="act(label==='简单一点'?'easier':label==='难一点'?'harder':'next',label)">{{ label === '换一道' ? '再练一道' : label }}</button><button type="button" :disabled="snapshot?.historicalVersion || busy" @click="pausePractice">暂停</button></template><button v-else-if="snapshot.dialoguePractice.status === 'paused'" type="button" :disabled="snapshot?.historicalVersion || busy || !!pending || !!snapshot.dialoguePending" @click="act('resume','')">继续练习</button></div>
            <button v-if="!mobileFollowup && nextStep" class="stage-next" type="button" :disabled="snapshot.historicalVersion || busy || !!pending || !!snapshot.dialoguePending" @click="navigate(nextStep.id)">继续下一步 →</button>
            <template v-else-if="!mobileFollowup || phase === 'review' || snapshot.completion">
              <span v-if="!snapshot.completion && !snapshot.canComplete" role="status">先完成并答对一道变式题</span>
              <ElButton class="primary stage-next photo-added-control" native-type="button"
                :disabled="snapshot.historicalVersion || busy || !!pending || !!snapshot.dialoguePending || voiceInputState !== 'idle' || (!snapshot.completion && !snapshot.canComplete)"
                @click="completeQuestion">{{ snapshot.completion ? (mobileFollowup || desktopUploadSession ? '返回本次上传' : '返回错题本') : '完成本题' }}</ElButton>
            </template>
            <span v-else-if="!snapshot.canComplete" role="status">先完成并答对一道变式题</span>
          </div>
          <ReadAloudOptions v-if="hasReadAloudContent" :expanded="readAloudExpanded" :playback-rate="readAloudRate" @toggle="toggleReadAloudExtras" @toggle-slow="toggleReadAloudSlow" />
          <div v-if="image" class="coaching-image-draft"><p>已选解题图片：{{ image.name }} <button type="button" :disabled="snapshot?.historicalVersion || busy || !!pending || imagePreparing" @click="image=null;imageOptimizationFailed=false">移除</button><span v-if="imageOptimizing" role="status">正在优化图片…</span><ElButton v-if="imageOptimizationFailed" native-type="button" class="photo-added-control" @click="acceptImage(image || undefined)">重试优化</ElButton></p><img v-if="imagePreview && !imagePreparing && !imageOptimizationFailed" :src="imagePreview" alt="待发送解题图片" /></div>
          <div v-if="!mobileFollowup" ref="mapEntryTarget" class="map-composer-actions" />
          <nav v-if="mobileFollowup" class="followup-progress" aria-label="学习进度">
            <button v-for="step in mobileSteps" :key="step.id" type="button" :data-phase="step.id"
              :aria-current="phase === step.id ? 'step' : undefined" :data-next="recommendedMobileStep === step.id || undefined"
              :disabled="snapshot.historicalVersion || busy || !!pending || (step.id === 'review' && !snapshot.canComplete && !snapshot.completion && phase !== 'review')"
              @click="navigate(step.id)">
              <span>{{ step.label }}<small v-if="step.id === 'explain'">可选</small></span>
              <span v-if="recommendedMobileStep === step.id" aria-hidden="true">→</span>
            </button>
          </nav>
          <div class="input-row"><button class="desktop-upload" type="button" aria-label="上传解题图片" :disabled="snapshot?.historicalVersion || busy || !!pending || !!snapshot.dialoguePending || voiceInputState !== 'idle'" @click="imageInput?.click()">＋<span> 上传解题过程</span></button><input ref="imageInput" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="chooseImage" /><textarea ref="composerInput" v-model="composerDraft" aria-label="给教练的消息" rows="1" maxlength="4000" :aria-invalid="input.length > 4000" :aria-describedby="input.length > 4000 ? 'photo-coach-draft-limit' : undefined" :readonly="snapshot?.historicalVersion || busy || !!pending || !!snapshot.dialoguePending || voiceInputState !== 'idle'" :aria-busy="voiceInputState !== 'idle'" :placeholder="voiceInputState === 'preparing' ? '正在准备麦克风…' : voiceInputState === 'recording' ? (voiceKeyboardHeld ? '正在听，松开空格结束' : '正在听，请松开结束') : voiceInputState === 'transcribing' ? '正在识别语音…' : voiceInputAvailable && !input.trim() ? '输入想法，' + voiceInput.holdHint : '说说你的想法，或上传解题过程…'" @keydown="keydown" @pointerdown="beginVoiceInput" @pointerup="voiceInput.finish" @pointercancel="voiceInput.cancel" @keyup="voiceInput.keyup" @blur="voiceInputState !== 'transcribing' && voiceInput.cancel()" @compositionstart="voiceInput.cancelKeyboard" /><button v-if="busy" type="button" @click="stop">停止</button><button v-else class="primary" type="submit" :disabled="imagePreparing || imageOptimizationFailed || imageRestoreFailed || snapshot?.historicalVersion || !!pending || voiceInputState !== 'idle' || (!input.trim() && !image) || input.length > 4000">问教练</button></div>
          <p v-if="input.length > 4000" id="photo-coach-draft-limit" class="draft-limit-error" role="alert">文字超过 4000 字（当前 {{ input.length }} 字），已完整保留，请缩短后发送。</p>
          <p v-if="voiceInputState === 'preparing' || voiceInputState === 'transcribing'" class="voice-input-hint" role="status">{{ voiceInputState === 'preparing' ? '正在准备麦克风…' : '正在识别语音…' }}</p>
          <VoiceInputAvailability :status="voiceInput.availabilityStatus.value" message="语音暂时不可用，可以继续打字。" @retry="voiceInput.refreshAvailability" />
        </form>
      </section>
    </div>
    <VoiceRecordingFeedback v-if="voiceInputState === 'recording'" :keyboard-held="voiceKeyboardHeld" :anchor="composerInput" />
  </component>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElButton, ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import request, { postJsonWithHeaderTime } from '@/api/request'
import { createQuestionLearningSession, isSamePhotoPracticeRequest, questionLearningSteps, questionLearningCompletionMessage, type LearningAction, type LearningIntent } from '@/modules/wrong-question-learning-session'
import { showCoachingCompletionFireworks } from './components/coaching-completion-fireworks'
import { beginPracticeTiming } from '@/modules/product-analytics'
import { createWrongQuestionStream, WrongQuestionStreamError } from '@/modules/wrong-question-stream'
import { photoCoachDrafts } from '@/modules/photo-coach-drafts'
import { subscribeSessionEpoch } from '@/modules/auth-session'
import { renderRichMarkdown, renderStreamingMarkdown } from '@/utils/richMarkdown'
import { revealPracticeCard } from '@/utils/wrongCoachPresentation'
import PhotoQuestionStem from '@/components/photo-study/PhotoQuestionStem.vue'
import CoachHistoryRows from './components/CoachHistoryRows.vue'
import 'katex/dist/katex.min.css'
import CoachQuestionAnswer from '@/components/student/CoachQuestionAnswer.vue'
import CoachOpenAnswer from '@/components/student/CoachOpenAnswer.vue'
import { readAiCoachQuestion, isAiCoachAnswerComplete, aiCoachAnswerParts, splitAiCoachMessage, displayAiCoachAnswer, type AiCoachQuestion, type AiCoachBlank } from '@/utils/aiCoachQuestion'
import WrongQuestionSourceImage from './components/WrongQuestionSourceImage.vue'
import WrongQuestionGeometryDiagram from './components/WrongQuestionGeometryDiagram.vue'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
import { preparePhotoUpload } from '@/modules/photo-upload-image'
import { useVoiceInput } from '@/composables/useVoiceInput'
import VoiceRecordingFeedback from '@/components/VoiceRecordingFeedback.vue'
import VoiceInputAvailability from '@/components/VoiceInputAvailability.vue'
import ReadAloudOptions from '@/components/ReadAloudOptions.vue'
import LearningMapSteps from '@/components/student/LearningMapSteps.vue'
import { useEnglishReadAloud } from '@/composables/useEnglishReadAloud'
type Phase = 'guide' | 'explain' | 'practice' | 'review'
type PracticeResponse = { rejudges?: string; answer: string; requestId?: string; verdict?: 'correct' | 'incorrect' | 'unclear'; feedback?: string }
type Round = { id:string; allowedActions?: string[]; rejudgeAttemptId?: string; prompt:string; options:Array<{label:string;content:string}>; multiple:boolean; closed:boolean; responses:PracticeResponse[]; diagram?:GeometryDiagram; questionType?:AiCoachQuestion['type']; responseMode?:'open'|'choice'|'judgment'; blanks?:AiCoachBlank[]; requireReason?:boolean }
type Snapshot = { desktopPhotoSolve?:boolean; historicalVersion?: boolean; canComplete?:boolean; completion?:{completedAt:string}; sessionId:string; wrongQuestionId:number|null; version:number; phase:Phase; viewPhase?:Phase; question:{title:string;hasSourceImage:boolean;userAnswer?:string}; messages:Array<{role:string;content:string;imageId?:number;requestId?:string;roundId?:string}>; learningMap?:{content:string;diagram?:GeometryDiagram;steps?:Array<{title:string;content:string}>}; reflection?:string; dialoguePending?:{action:string;message:string;requestId:string;questionId?:string}; dialoguePractice?:{status:string;rounds:Round[];draftAnswer?:string;canContinue?:boolean} }
const mapEntryTarget = ref<HTMLElement | null>(null)
const props = withDefaults(defineProps<{ wrongQuestionId?:number|null; sessionId:string; embedded?:boolean }>(), { embedded: false })
const route = useRoute(), router = useRouter(), wide = window.matchMedia('(min-width:900px)').matches
const wrongBookReturn = /^\/student\/wrong-book(?:\?[^#]*)?$/
const returnToUpload = computed(() => {
  const target = route.query.returnTo
  if (typeof target !== 'string') return false
  const upload = /^\/student\/photo-study\?batch=[a-zA-Z0-9-]+(?:&candidate=[a-zA-Z0-9-]+)?(?:&returnTo=([^&#]+))?$/.exec(target)
  if (!upload) return false
  if (!upload[1]) return true
  try { return wrongBookReturn.test(decodeURIComponent(upload[1])) }
  catch { return false }
})
const mobileAtEntry = window.matchMedia('(max-width:768px)').matches
const mobileFollowup = computed(() => !props.embedded && mobileAtEntry && returnToUpload.value && route.query.mobileFollowup === '1')
const desktopUploadSession = computed(() => !props.embedded && !mobileAtEntry && returnToUpload.value)
const base = `/student/photo-study/sessions/${props.sessionId}/coaching`
const api = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/,'')
function reportLatency(kind: 'map' | 'action') {
  return (metric: import('@/modules/wrong-question-stream').StreamLatency & { streaming?: boolean }) => {
    const token=localStorage.getItem('xy-token')||localStorage.getItem('token')||sessionStorage.getItem('xy-token')||''
    try { void fetch(`${api}${base}/${kind}/latency`,{method:'POST',keepalive:true,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(metric)}).catch(()=>{}) } catch { /* Metrics must not change the learning result. */ }
  }
}
const chatStream = createWrongQuestionStream(api + base + '/action/stream',globalThis.fetch,reportLatency('action')), mapStream = createWrongQuestionStream(api + base + '/map/stream',globalThis.fetch,reportLatency('map'))
const steps=questionLearningSteps.map(step=>({id:step.phase,label:step.label}))
const mobileSteps = [
  { id: 'guide', label: '看讲解' },
  { id: 'explain', label: '试着讲' },
  { id: 'practice', label: '练一题' },
  { id: 'review', label: '回顾' },
] as const
const session=createQuestionLearningSession({kind:'photo-session',id:props.sessionId,wrongQuestionId:props.wrongQuestionId})
const snapshot = ref<Snapshot|null>(null), input = ref(''), error = ref(''), busy = ref(false), streamed = ref(''), conflicted = ref(false)
const mapGenerating = ref(false), mapAttempted = ref(false)
const desktopCardGrading = computed(() => snapshot.value?.desktopPhotoSolve && !props.embedded &&
  !window.matchMedia('(max-width: 768px)').matches && busy.value && pending.value?.body?.action === 'dialogue_answer')
const phase = computed(() => { const saved=snapshot.value?.viewPhase || snapshot.value?.phase || 'guide';return saved==='review' && !mobileFollowup.value ? 'practice' : saved })
const practiceSourcePreview = computed(() => wide && desktopUploadSession.value && phase.value === 'practice')
const historyMessages = computed(() => (snapshot.value?.messages || []).map((message,index) => ({message,index})).filter(({message,index}) => !(index === 0 && message.role === 'assistant' && !message.imageId && !message.requestId && !message.roundId && message.content === '这道题的讲解与对话会保存在这里。哪里不懂可以随时问，也可以直接进入变式练习。')))
const practiceVerdict = { correct: '回答正确', incorrect: '回答有误', unclear: '暂未判定' }
const practiceFeedback = computed(() => {
  const messages = snapshot.value?.messages || []
  const answerPositions = new Map<string, number>()
  const inlineIndexes = new Set<number>()
  messages.forEach((message, index) => {
    if (message.role === 'user' && message.roundId && message.requestId) answerPositions.set(message.requestId, index)
  })
  const byRound = new Map((snapshot.value?.dialoguePractice?.rounds || []).map(round => {
    const resolved = new Set(round.responses.filter(response => response.rejudges && response.verdict !== 'unclear').map(response => response.rejudges))
    const feedback = round.responses.map(response => {
      const index = answerPositions.get(response.requestId || '')
      if (index === undefined || messages[index].roundId !== round.id || messages[index].content !== response.answer || messages[index].imageId) return { response }
      inlineIndexes.add(index)
      const reply = messages[index + 1]
      // Use the original feedback message when it matches this receipt, including any saved conclusion or recovery advice.
      if (reply?.role !== 'assistant' || reply.imageId || !response.feedback
        || (reply.content !== response.feedback && !reply.content.startsWith(response.feedback + '\n\n'))) return { response }
      inlineIndexes.add(index + 1)
      return { response, reply: { message: reply, index: index + 1 } }
    }).filter(({ response }) => !response.requestId || !resolved.has(response.requestId))
    return [round.id, feedback.map(item => ({
      ...item,
      html: item.reply && item.response.verdict !== 'unclear'
        ? renderRichMarkdown(visibleAssistantContent(item.reply.message.content))
        : renderRichMarkdown(item.response.feedback || ''),
    }))] as const
  }))
  return { byRound, inlineIndexes }
})
// Keep saved Markdown separate from the live composer and streamed text.
const visibleMessages = computed(() => historyMessages.value
  .filter(({ index }) => !practiceFeedback.value.inlineIndexes.has(index))
  .map(({ message, index }) => ({
    message, index,
    html: renderRichMarkdown(message.role === 'assistant' ? visibleAssistantContent(message.content) : visibleUserAnswer(message)),
  })))
function visibleAssistantContent(content:string) {
  const { markdown, question } = splitAiCoachMessage(content)
  if(!question)return markdown
  // Chat cards are read-only here; only saved practice rounds create submit targets.
  const options = 'options' in question ? question.options.map(option => `${option.label}. ${option.text}`).join('\n\n') : ''
  return [markdown, question.stem, options].filter(Boolean).join('\n\n')
}
const desktopOriginalReview = computed(() => desktopUploadSession.value && !!snapshot.value?.completion && phase.value === 'guide')
const originalAnswerIndex = computed(() => {
  if (!desktopOriginalReview.value || !snapshot.value) return -1
  const { messages, dialoguePractice } = snapshot.value
  const firstRoundId = dialoguePractice?.rounds[0]?.id
  if (!firstRoundId) return -1
  const practiceStart = messages.findIndex(message => message.requestId === firstRoundId || message.roundId === firstRoundId)
  for (let index = practiceStart - 1; index >= 0; index--) {
    const message = messages[index]
    if (message.role === 'user' && (message.content.trim() || message.imageId)) return index
  }
  return -1
})
const nextStep = computed(() => phase.value === 'review' || desktopOriginalReview.value ? undefined : steps[steps.findIndex(step => step.id === phase.value) + 1])
const recommendedMobileStep = computed(() => {
  if (phase.value === 'guide' || phase.value === 'explain') return 'practice'
  if (phase.value === 'practice' && snapshot.value?.canComplete && !snapshot.value.completion) return 'review'
})
const answers = ref<Record<string,string>>({}), image = ref<File|null>(null), imageInput = ref<HTMLInputElement|null>(null), conversation = ref<HTMLElement|null>(null)
watch(desktopOriginalReview, reviewing => {
  const log = conversation.value
  if (!reviewing || !log) return
  const answer = log.querySelector('[data-original-answer]')
  log.scrollTop = answer ? log.scrollTop + answer.getBoundingClientRect().top - log.getBoundingClientRect().top - 12 : 0
}, { flush: 'post' })
const imagePreparing=ref(false), imageOptimizing=ref(false), imageOptimizationFailed=ref(false), imageRestoreFailed=ref(false)
const imagePreview=ref('')
watch(image,file=>{if(imagePreview.value)URL.revokeObjectURL(imagePreview.value);imagePreview.value=file?URL.createObjectURL(file):''},{flush:'sync'})
answers.value = session.readCards()
const sharedDrafts = mobileAtEntry ? undefined : photoCoachDrafts(props.sessionId)
const composerDraft = computed({
  get: () => input.value,
  set(text: string) {
    input.value = text
    sharedDrafts?.edit('chat:' + phase.value, text)
  },
})
function editAnswer(round: Round, text: string) {
  answers.value[round.id] = text
  sharedDrafts?.edit('answer:' + round.id, text)
}
function restoreTextDrafts(state: Snapshot) {
  if (!sharedDrafts || state.historicalVersion || pending.value) return
  for (const { id } of steps) {
    const text = sharedDrafts.read('chat:' + id, requestId =>
      state.messages.some(message => message.role === 'user' && message.requestId === requestId))
    if (text !== undefined) session.remember(id, text)
  }
  const round = state.dialoguePractice?.rounds.at(-1)
  if (!round || round.closed || state.completion) return
  const text = sharedDrafts.read('answer:' + round.id, requestId =>
    round.responses.some(response => response.requestId === requestId))
  if (text !== undefined) answers.value[round.id] = text
}
const desktopQuestions = computed(() => new Map(snapshot.value?.dialoguePractice?.rounds.map(round =>
  [round, parseRound(round)] as const)))
function questionForRound(round: Round) {
  return mobileAtEntry ? parseRound(round) : desktopQuestions.value.get(round)
}
function parseRound(round:Round):AiCoachQuestion|undefined {
  // Old open rounds remain conversations; do not infer blanks from visual underscores.
  const type=round.questionType || (round.responseMode === 'judgment' ? 'true_false' : round.options.length ? round.multiple ? 'multiple_choice' : 'single_choice' : undefined)
  return readAiCoachQuestion({id:round.id,type,stem:round.prompt,options:round.options.map(option=>({label:option.label,text:option.content})),blanks:round.blanks,requireReason:round.requireReason})
}
function visibleUserAnswer(message:Snapshot['messages'][number]) {
  if(message.role !== 'user' || !message.roundId)return message.content
  const round=snapshot.value?.dialoguePractice?.rounds.find(round=>round.id===message.roundId)
  if(!round)return message.content
  return practiceAnswerText(round, message.content)
}
function practiceAnswerText(round: Round, answer: string) {
  const question = questionForRound(round)
  return question ? displayAiCoachAnswer(question, answer) : answer
}
function roundAnswer(round:Round) {
  return {answer:answers.value[round.id]||'',fromCard:true}
}
function canAnswerRound(round: Round) {
  return phase.value === 'practice' && !snapshot.value?.historicalVersion && (mobileAtEntry || !snapshot.value?.completion)
    && (round.allowedActions?.includes('answer') ?? (!round.closed && snapshot.value?.dialoguePractice?.status !== 'paused'))
}
function rejudgeRound(round: Round) {
  if (!round.rejudgeAttemptId || !round.allowedActions?.includes('rejudge')) return
  void act('rejudge', round.rejudgeAttemptId, { questionId: round.id })
}
function advancePastRound(round: Round) {
  const rounds = snapshot.value?.dialoguePractice?.rounds || []
  const index = rounds.findIndex(item => item.id === round.id)
  if (index < 0) return
  const next = conversation.value?.querySelectorAll<HTMLElement>('[data-practice-round]')[index + 1]
  if (next) {
    next.focus({ preventScroll: true })
    next.scrollIntoView({ block: 'nearest' })
  } else void act('next', '换一道')
}
function roundAnswerComplete(round:Round) { const question=questionForRound(round),answer=roundAnswer(round).answer;return question ? isAiCoachAnswerComplete(question,answer) : !!answer.trim() && answer.length <= 4000 }
type Intent = LearningIntent
const pending = ref<Intent|null>(null)
function requestsExercise(body?: { action?: string; viewPhase?: string; message?: string }) {
  return body?.action === 'dialogue_start' || body?.action === 'dialogue_adjust'
    || (body?.action === 'navigate' && body.viewPhase === 'practice')
    || (body?.action === 'dialogue_chat' && /^(?:请)?(?:继续练习|换一道|难一点|简单一点)[。！!\s]*$/.test(body.message?.trim() || ''))
}
// Only initial practice navigation creates a server-side dialoguePending.
// Its public projection deliberately omits viewPhase.
const pendingCommand = computed(() => {
  if (pending.value) return pending.value.body
  const remote = snapshot.value?.dialoguePending
  return remote?.action === 'navigate' ? { ...remote, viewPhase: 'practice' } : remote
})
const generating = computed(() => requestsExercise(pendingCommand.value)
  && (pendingCommand.value.action !== 'navigate' || !snapshot.value?.dialoguePractice))
const canPrepareMap = computed(() => !!snapshot.value && !snapshot.value.historicalVersion && phase.value === 'guide' && !snapshot.value.learningMap && !pending.value && !snapshot.value.dialoguePending && !busy.value)
const composerInput = ref<HTMLTextAreaElement|null>(null), voiceDraftRevision = ref(0)
function resizeComposer() {
  const field = composerInput.value
  if (!field) return
  field.style.height = 'auto'
  if (!field.value) return
  field.style.height = Math.min(field.scrollHeight, 140) + 'px'
}
watch([input, composerInput], resizeComposer, { flush: 'post' })
const voiceInput = useVoiceInput({
  surface: 'photo_session',
  contextId: () => snapshot.value && !snapshot.value.historicalVersion ? props.sessionId : null,
  targetKey: contextId => `${contextId}:${props.sessionId}:${phase.value}`,
  draft: () => input.value,
  draftRevision: () => voiceDraftRevision.value,
  onTranscript: (text, caret) => {
    composerDraft.value = text
    void nextTick(() => { composerInput.value?.focus(); composerInput.value?.setSelectionRange(caret, caret) })
  },
  onError: message => { error.value = message },
})
const voiceInputState = voiceInput.state, voiceKeyboardHeld = voiceInput.keyboardHeld
const voiceInputAvailable = computed(() => !snapshot.value?.historicalVersion
  && (voiceInput.available.value || voiceInput.availabilityStatus.value === 'unchecked'))
const mapReadAloud = computed(() => ({ id: 'learning-map', content: snapshot.value?.learningMap?.content || '', role: 'assistant', streaming: false }))
async function prepareMapSteps() {
  if (snapshot.value?.historicalVersion || busy.value || pending.value) return
  await session.perform(signal => request.post(base + '/map', {}, { signal, timeout: 100000 }), { complete: value => { apply(value) } })
}
function readAloudMessage(message:Snapshot['messages'][number],index:number) { return { ...message, content: visibleUserAnswer(message), id: 'message:' + index, streaming: false } }
const { vReadAloud, readAloudBlocksFor, readAloudBlocksFailedFor, readAloudExpanded, hasReadAloudContent, toggleReadAloudExtras, readAloudRate, toggleReadAloudSlow } = useEnglishReadAloud({
  scope: () => snapshot.value?.wrongQuestionId ? `/student/wrong-questions/${snapshot.value.wrongQuestionId}` : null,
  stableDesktop: () => !mobileAtEntry,
  sourceType: 'wrong_question', sourceRef: ref => `photo:${props.sessionId}:${ref}`, blockPath: () => '/read-aloud-blocks',
  messages: () => snapshot.value ? [...(phase.value === 'guide' && snapshot.value.learningMap ? [mapReadAloud.value] : []), ...historyMessages.value.map(({message,index}) => readAloudMessage(message,index))] : [],
  reload: () => load(), context: () => phase.value,
})
function readAloudBinding(message:Record<string,unknown>) {
  return { message, blocks: readAloudBlocksFor(message), failed: readAloudBlocksFailedFor(message), enabled: message.role === 'assistant' && !message.streaming }
}
function beginVoiceInput(event:PointerEvent) {
  if(input.value.trim() || busy.value || pending.value || !snapshot.value || snapshot.value.historicalVersion)return
  voiceInput.begin(event)
}
let disposed = false, authorized = true, autoMapChecked = false, controller:AbortController|undefined
const current = session.current
function remember() { if(authorized && !disposed)session.remember(phase.value,input.value) }
function canSwitch() {
  if(voiceInputState.value !== 'idle') { error.value='请先结束语音输入。';return false }
  if(busy.value || pending.value || snapshot.value?.dialoguePending) { error.value='请先完成或暂停当前请求。';return false }
  if(image.value) { error.value='请先发送或移除解题图片。';return false }
  if(snapshot.value?.dialoguePractice?.rounds.some(round => {const question=questionForRound(round);if(round.closed)return false;const answer=answers.value[round.id]||'';if(!question)return !!answer.trim();const draft=aiCoachAnswerParts(question,answer);return draft.values.some(value=>!!value.trim())||!!draft.reason.trim()})) { error.value='请先提交当前答案。';return false }
  remember()
  return true
}
defineExpose({ canSwitch })
function clearPending(){cancelCheck();pending.value=null;conflicted.value=false;try{session.clearIntent()}catch{}}
function discardUnrestorableImage(){if(disposed||!authorized||busy.value||snapshot.value?.historicalVersion)return;clearPending();image.value=null;imageRestoreFailed.value=false;imageOptimizationFailed.value=false;error.value=''}
const persistIntent=session.persistIntent
async function restoreIntent(){const value=await session.restoreIntent();pending.value=value;if(value?.body instanceof FormData)image.value=value.body.get('file') as File}
watch(input,()=>{voiceDraftRevision.value++;remember()},{flush:'sync'})
watch(answers,()=>{if(authorized&&!disposed)session.saveCards(answers.value)},{deep:true,flush:'sync'})
let lastNextClick = -Infinity
function apply(raw:any) {
  const value = raw.data || raw
  const accepted=session.accept(value as Snapshot);if(!accepted)return
  // A slow POST or a later GET can unlock the button during the same tap burst.
  const change = pendingCommand.value
  if (change?.action === 'dialogue_adjust' && change.message === '换一道'
    && accepted.dialoguePractice?.rounds.some(round => round.id === change.requestId)) {
    lastNextClick = performance.now()
  }
  if (!snapshot.value) restoreTextDrafts(accepted)
  snapshot.value = accepted
  let answerConfirmed = false
  const directAnswer=pending.value?.body?.action==='dialogue_answer'
  const submitted=directAnswer?pending.value!.body:pending.value?.submittedAnswer
  const fromComposer=directAnswer?pending.value!.preserveComposer===false:submitted?.fromComposer===true
  for(const round of accepted.dialoguePractice?.rounds || []) {
    if(fromComposer && submitted?.questionId===round.id && !round.closed && !Object.prototype.hasOwnProperty.call(answers.value,round.id))answers.value[round.id]=''
    const field = 'answer:' + round.id
    if (round.closed || accepted.completion) sharedDrafts?.retire(field)
    else if (sharedDrafts?.confirmed(field, id => round.responses.some(response => response.requestId === id))) answers.value[round.id] = ''
    if(round.closed && round.responses.length) answers.value[round.id] = round.responses.at(-1)!.answer
    if(typeof submitted?.requestId==='string' && round.id===submitted.questionId && round.responses.some(response=>response.requestId===submitted.requestId)){
      sharedDrafts?.retire('answer:' + round.id, submitted.requestId)
      answerConfirmed = directAnswer
      if (!round.closed && !pending.value?.preserveAnswer) answers.value[round.id] = ''
      if(fromComposer){input.value='';session.remember(phase.value,'')}
    }
  }
  const draftRound=accepted.dialoguePractice?.rounds.at(-1)
  if(accepted.dialoguePractice?.draftAnswer && draftRound && !draftRound.closed && !Object.prototype.hasOwnProperty.call(answers.value,draftRound.id) && !(fromComposer && submitted?.questionId===draftRound.id))answers.value[draftRound.id]=accepted.dialoguePractice.draftAnswer
  return { answerConfirmed }
}
let awaitingConnection = false
let submissionFailure = ''
let stopped = false
let reading: ReturnType<typeof session.capture> | undefined
let pendingTimer: ReturnType<typeof setTimeout> | undefined
const gradingDelays = [250, 500, 1000, 2000]
// Cover the 90-second desktop generation budget without repeating the command.
const exerciseDelays = [...gradingDelays, 4000, 8000, 12000, 16000, 20000, 30000]
let pendingCheck = 0
function cancelCheck() {
  clearTimeout(pendingTimer)
  awaitingConnection = false
  submissionFailure = ''
  reading = undefined
  pendingCheck = 0
}
function recoverable(body: Intent['body']) {
  return requestsExercise(body) || ['dialogue_answer', 'complete', 'dialogue_chat', 'chat'].includes(body?.action)
}
function temporaryFailure(status?: number) {
  return !status || [408, 502, 503, 504].includes(status)
}
function followPending() {
  const local = pending.value
  const remote = snapshot.value?.dialoguePending
  const body = pendingCommand.value
  // A lookup can race the server accepting the POST. Keep the original intent
  // until a matching receipt arrives, even if the first GET returned the old card.
  if (stopped || (snapshot.value && !recoverable(body))) return
  if (remote && local && (!isSamePhotoPracticeRequest(local, remote)
    || (remote.action === 'dialogue_answer' && local.body.questionId !== remote.questionId))) return
  const delays = requestsExercise(body) || body?.action === 'dialogue_chat' || body?.action === 'chat'
    ? exerciseDelays : gradingDelays
  if (pendingCheck >= delays.length) return
  const ticket = session.capture()
  clearTimeout(pendingTimer)
  pendingTimer = setTimeout(() => {
    if (!current(ticket) || pendingCommand.value?.requestId !== body?.requestId) return
    awaitingConnection = true
    void checkPendingResult()
  }, delays[pendingCheck++])
}
function wake() {
  if (stopped || document.hidden || reading || (!awaitingConnection && !recoverable(pendingCommand.value))) return
  awaitingConnection = true
  void checkPendingResult()
}
async function checkPendingResult() {
  if (!awaitingConnection || stopped || disposed || !authorized || reading || !navigator.onLine) return
  if (snapshot.value && !recoverable(pendingCommand.value)) return
  clearTimeout(pendingTimer)
  awaitingConnection = false
  await load(true)
}
// Keep the same reading position reference across a slow POST and its recovery GETs.
let practiceStartTop = 0
function readingHistory() {
  const log = conversation.value
  return log && log.scrollTop < Math.min(practiceStartTop, log.scrollHeight - log.clientHeight) - 2
}
async function revealPractice(state: Snapshot) {
  if (mobileAtEntry || phase.value !== 'practice' || !state.dialoguePractice?.rounds.length) return
  const ticket = session.capture()
  await nextTick()
  const log = conversation.value
  const card = log?.querySelectorAll<HTMLElement>('[data-practice-round]').item(state.dialoguePractice.rounds.length - 1)
  if (!log || !card || !current(ticket) || snapshot.value !== state) return
  const round = state.dialoguePractice.rounds.at(-1)!
  if (card.dataset.practiceRound === round.id) revealPracticeCard(log, card, !!round.closed || !!state.completion)
}
async function load(reconnecting = false) {
  if (!reconnecting) stopped = false
  const ticket = reading = session.capture()
  const observed = pendingCommand.value?.requestId
  const loaded = await session.perform(signal => request.get(base,{signal, timeout: 10000}), {
    async complete(value) {
      if (reading !== ticket || observed !== pendingCommand.value?.requestId) return
      const initial = !snapshot.value
      const previous = phase.value
      const previousRound = snapshot.value?.dialoguePractice?.rounds.at(-1)?.id
      const pendingBody = pendingCommand.value
      const saved: Snapshot = value.data || value
      // The server can retain a submitted draft after grading fails. Only the
      // same request bound to the same open card unlocks editing, never completion.
      const latestRound = saved.dialoguePractice?.rounds.at(-1)
      // Unassessed answers outside structured fill-in cards lack a roundId. Only trust the immediate
      // successor of this submission while the original card is still active.
      const unboundDraft = pendingBody?.action === 'dialogue_answer' && !saved.completion && !saved.dialoguePending
        && saved.version === pendingBody.version + 1
        && saved.dialoguePractice?.status === 'active' && latestRound && !latestRound.closed
        && latestRound.id === pendingBody.questionId
        && !(latestRound.questionType === 'fill_blank' && latestRound.blanks?.length)
        && !saved.dialoguePractice.rounds.some(r => r.responses.some(a => a.requestId === observed))
      const savedDraft = pendingBody?.action === 'dialogue_answer' && !!observed
        && saved.version > pendingBody.version && saved.dialoguePending?.requestId !== observed
        && typeof pendingBody.message === 'string' && saved.dialoguePractice?.draftAnswer === pendingBody.message.trim()
        && saved.dialoguePractice?.rounds.some(r => r.id === pendingBody.questionId && !r.closed)
        && saved.messages.some(m => m.role === 'user' && m.requestId === observed
          && m.imageId === undefined && m.content === saved.dialoguePractice?.draftAnswer
          && (m.roundId === pendingBody.questionId || (m.roundId === undefined && unboundDraft)))
      if (reconnecting && busy.value) {
        // A suspended tab can leave a POST waiting long after the server committed.
        // Never interrupt a live reply just because the browser became visible.
        const confirmed = pendingBody?.action === 'complete' ? saved.completion
          : pendingBody?.action === 'dialogue_answer'
            ? savedDraft || saved.dialoguePractice?.rounds.some(r => r.id === pendingBody.questionId && r.responses.some(a => a.requestId === observed))
            : saved.dialoguePractice?.rounds.some(r => r.id === observed)
              || saved.messages.some(m => m.role === 'user' && m.requestId === observed)
        if (!observed || !confirmed || saved.dialoguePending?.requestId === observed) {
          followPending()
          return
        }
      }
      const accepted = apply(value)
      if (!accepted) return
      if (reconnecting && busy.value) {
        session.stop()
        busy.value = false
        streamed.value = ''
      }
      const state = snapshot.value!
      const exercise = requestsExercise(pendingBody)
      const requestId = pendingBody?.requestId
      const generated = exercise && state.dialoguePractice?.rounds.find(round => round.id === requestId)
      const enteredPractice = pendingBody?.action === 'navigate' && state.viewPhase === 'practice' && state.version > pendingBody.version
      const recoveredCard = requestId && state.dialoguePending?.requestId !== requestId && latestRound
        && ((generated && !generated.closed && generated.id === latestRound.id)
          || (enteredPractice && latestRound.id === previousRound))
      // A different tab replaced the card. Drop only the obsolete retry, keeping both local drafts.
      const replacedAnswer = pendingBody?.action === 'dialogue_answer' && state.version > pendingBody.version
        && state.dialoguePending?.requestId !== requestId
        && state.dialoguePractice?.rounds.at(-1)?.id !== pendingBody.questionId
        && state.dialoguePractice?.rounds.some(round => round.id === pendingBody.questionId && round.closed)
      // A plain pause/resume changes the practice status without adding a chat message.
      // Refresh can beat its POST response. Never use that status to confirm an answer.
      const restoredControl = !mobileAtEntry && pending.value && !pending.value.submittedAnswer
        && !state.historicalVersion && !state.completion && !state.dialoguePending
        && pendingBody?.message === '' && state.version === pendingBody.version + 1
        && ((pendingBody.action === 'dialogue_resume' && state.dialoguePractice?.status === 'active')
          || (pendingBody.action === 'dialogue_pause' && pendingBody.expectedPendingRequestId === null
            && state.dialoguePractice?.status === 'paused'))
      // A failed generation can end with a discussion message and no card. Neither
      // that message nor an unrelated older card is evidence of a graded answer.
      if ((exercise || pendingBody?.action === 'dialogue_chat' || pendingBody?.action === 'chat')
          && requestId && state.dialoguePending?.requestId !== requestId &&
          (generated || state.messages.some(message => message.role === 'user' && message.requestId === requestId)
            || enteredPractice)) {
        // A typed request was sent. A shortcut only sent its own label.
        const submittedPhase = initial ? phase.value : previous
        if (pending.value && !pending.value.preserveComposer && ['chat', 'dialogue_chat', 'dialogue_start'].includes(pendingBody.action)
          && (input.value || session.draft(submittedPhase)).trim() === pendingBody.message) {
          sharedDrafts?.retire('chat:' + submittedPhase, requestId)
          input.value = ''
          session.remember(submittedPhase, '')
        }
        clearPending()
        if (previous !== phase.value) input.value = session.draft(phase.value)
        if (mobileAtEntry && generated && !generated.closed) {
          const ticket = session.capture()
          await nextTick()
          if (!current(ticket)) return
          const cards = conversation.value?.querySelectorAll<HTMLElement>('[data-practice-round]')
          const card = Array.from(cards || []).find(node => node.dataset.practiceRound === requestId)
          card?.scrollIntoView({ block: 'nearest' })
        }
      } else if (restoredControl || accepted.answerConfirmed || savedDraft || replacedAnswer || pending.value?.body?.action === 'dialogue_rejudge') {
        clearPending()
      } else if (pending.value?.body?.action === 'complete' && snapshot.value?.completion) {
        clearPending()
        session.clearCompletion()
        if (reconnecting) {
          error.value = ''
          await showCompletion()
          return
        }
      } else if(pending.value && conflicted.value){
        const body=pending.value.body, requestId=body instanceof FormData?body.get('requestId'):body.requestId
        if(snapshot.value?.dialoguePending?.requestId!==requestId){
          if(body.action!=='dialogue_answer'&&!pending.value.submittedAnswer&&snapshot.value?.messages.some(message=>message.role==='user'&&message.requestId===requestId)){if(!pending.value.preserveComposer){input.value='';session.remember(phase.value,'');image.value=null}}
          clearPending()
        }
      }
      if (!reconnecting) pendingCheck = 0
      followPending()
      if(!input.value)input.value=session.draft(phase.value,'')
      error.value = !pending.value ? '' : exercise
        ? state.dialoguePending?.requestId === requestId ? '' : '暂时没有查到这次出题结果，请重试原请求。'
        : submissionFailure || '上次请求尚未确认，可重试原请求。已保存内容不会重复写入。'
      if (initial) {
        await revealPractice(state)
        practiceStartTop = conversation.value?.scrollTop || 0
      } else if (!mobileAtEntry && recoveredCard && !readingHistory()) {
        await revealPractice(state)
      }
    },
    failed(e) {
      if (reading !== ticket || observed !== pendingCommand.value?.requestId) return
      if (e?.isAxiosError && temporaryFailure(e?.response?.status) && (pendingCommand.value || !snapshot.value)) followPending()
      if (reconnecting && busy.value) return
      if ([403, 404].includes(e?.response?.status)) snapshot.value = null
      error.value = (temporaryFailure(e?.response?.status) && submissionFailure) || e?.response?.data?.message || '原拍题记录暂时无法读取，请重试。'
    },
  })
  if (reading === ticket) reading = undefined
  if (loaded && snapshot.value && !autoMapChecked) {
    autoMapChecked = true
    if (canPrepareMap.value && !desktopOriginalReview.value) void prepareMap()
  }
  return loaded
}
async function execute(path:string,body:any,stream=false,preserveComposer?:boolean) {
  if (snapshot.value?.historicalVersion) return
  if(imageRestoreFailed.value){error.value='请先重新选择图片，或明确放弃待发送图片。';return}
  if(busy.value || pending.value)return
  if (!mobileAtEntry) practiceStartTop = conversation.value?.scrollTop || 0
  voiceInput.cancel()
  const fresh = body instanceof FormData || body.requestId !== snapshot.value?.dialoguePending?.requestId
  const intent: Intent = { path, body, stream, preserveComposer }
  // A different tab can retype the same answer while the original request is pending.
  if (!fresh && body.action === 'dialogue_answer' && sharedDrafts?.preserveAnswer(body.questionId, body.requestId)) {
    intent.preserveAnswer = true
  }
  pending.value = intent
  const timing = path === '/action' && fresh ? beginPracticeTiming('photo_coach') : undefined
  try {
    if (!await persistIntent(intent)) return
    // Retrying a server request must never claim a newer edit from this tab.
    if (fresh && sharedDrafts) {
      if (body.action === 'dialogue_answer') sharedDrafts.sending('answer:' + body.questionId, body.message, body.requestId)
      else if (!preserveComposer && (path === '/image' || ['chat', 'dialogue_chat', 'dialogue_start'].includes(body.action))) {
        const message = body instanceof FormData ? body.get('message') : body.message
        const requestId = body instanceof FormData ? body.get('requestId') : body.requestId
        if (typeof message === 'string' && typeof requestId === 'string') sharedDrafts.sending('chat:' + phase.value, message, requestId)
      }
    }
    await run(intent, timing)
  } catch {if(body instanceof FormData){pending.value=null;conflicted.value=false;imageRestoreFailed.value=true;error.value='本浏览器暂时无法保存重试记录，图片和文字仍保留，请释放存储空间后重新选择图片，或明确放弃后继续。'}else{clearPending();error.value='本浏览器暂时无法保存重试记录，图片和文字仍保留，请释放存储空间后重试。'}}
}
async function showCompletion() {
  if (mobileFollowup.value) { await back(); return }
  if (!desktopUploadSession.value && (await router.push(bookReturnPath()) || router.currentRoute.value.path !== '/student/wrong-book')) return
  ElMessage({message:questionLearningCompletionMessage,type:'success',duration:7000,showClose:true,customClass:'coaching-completion-feedback',appendTo:document.querySelector<HTMLElement>('[data-student-garden]')||document.body})
  showCoachingCompletionFireworks()
}
async function run(intent:Intent, timing?: ReturnType<typeof beginPracticeTiming>) {
  if(busy.value)return
  cancelCheck()
  stopped = false
  busy.value=true; error.value=''; streamed.value=''; remember()
  const previousPhase=phase.value
  const requestId = intent.body?.requestId
  const practiceAction = !mobileAtEntry && (requestsExercise(intent.body)
    || intent.body?.action === 'dialogue_pause' || intent.body?.action === 'dialogue_resume')
  let exercise: Snapshot | undefined
  const observed = timing && snapshot.value?.dialoguePractice?.rounds.some(round => round.id === requestId
    || round.responses.some(response => response.requestId === requestId))
  await session.perform((signal,publish) => intent.stream
    ? (async()=>{const cancel=()=>chatStream.cancel();signal.addEventListener('abort',cancel,{once:true});try{return await chatStream.run(async()=>({...intent.body,stage:phase.value}),publish)}finally{signal.removeEventListener('abort',cancel)}})()
    : intent.body?.action==='dialogue_chat' ? practiceChat(intent.body,signal)
    : request.post(base+intent.path,intent.body,{signal,timeout:100000,...(intent.body instanceof FormData?{headers:{'Content-Type':'multipart/form-data'}}:{})}), {
    replace:true,
    progress:(event:any)=>{if(event.event==='delta')streamed.value+=event.value.content},
    async complete(value) {
      // Removing a long map can clamp scrollTop even without a wheel event.
      const keepPosition = practiceAction && readingHistory()
      const accepted = apply(value)
      if (!accepted) throw new Error('结果尚未确认，请同步进度。')
      if (intent.body?.action === 'complete' && !snapshot.value?.completion) {
        if (mobileAtEntry) throw new Error('结果尚未确认，请同步进度。')
        // A valid snapshot without a completion receipt is not a transport failure.
        // Keep the saved completion command so the button retries the same request.
        clearPending()
        error.value = '完成状态尚未确认，请重试完成本题。'
        return
      }
      const chatRequestId = intent.body instanceof FormData ? intent.body.get('requestId') : requestId
      if (!intent.preserveComposer && typeof chatRequestId === 'string') sharedDrafts?.retire('chat:' + previousPhase, chatRequestId)
      clearPending()
      if(intent.body?.action==='complete') {
        session.clearCompletion()
        await showCompletion()
        return
      }
      if(intent.body?.action==='dialogue_answer'&&snapshot.value?.dialoguePractice?.draftAnswer&&!snapshot.value.dialoguePractice.rounds.some(round=>round.id===intent.body.questionId&&round.responses.some(response=>response.requestId===intent.body.requestId))){
        const round=snapshot.value.dialoguePractice.rounds.find(round=>round.id===intent.body.questionId)
        if(intent.preserveComposer!==false&&round){if(!Object.prototype.hasOwnProperty.call(answers.value,round.id))answers.value[round.id]=snapshot.value.dialoguePractice.draftAnswer}
        else if(!input.value){const question=round&&questionForRound(round);input.value=question?aiCoachAnswerParts(question,snapshot.value.dialoguePractice.draftAnswer).values[0]||'':snapshot.value.dialoguePractice.draftAnswer}
      }
      else if(phase.value!==previousPhase) input.value=session.draft(phase.value)
      else if (intent.path === '/image' || intent.path === '/reflection'
        || !['navigate', 'dialogue_pause', 'dialogue_resume', 'dialogue_answer', 'dialogue_rejudge'].includes(intent.body.action)) {
        if (!intent.preserveComposer) input.value = ''
        if (intent.path === '/image') image.value = null
      }
      remember()
      await nextTick()
      if (practiceAction && phase.value === 'practice' && snapshot.value?.dialoguePractice?.rounds.length) {
        if (!keepPosition) exercise = snapshot.value
      } else if (conversation.value && !(desktopOriginalReview.value && previousPhase !== 'guide')) {
        conversation.value.scrollTop = conversation.value.scrollHeight
      }
      if (timing && !disposed && !observed && typeof requestId === 'string') {
        const rounds = snapshot.value?.dialoguePractice?.rounds || []
        if (intent.body.action === 'dialogue_answer') {
          if (rounds.some(round => round.id === intent.body.questionId && round.responses.some(response => response.requestId === requestId && response.verdict))) {
            timing('practice_feedback_ready')
          }
        } else if (rounds.some(round => round.id === requestId && !round.closed && round.prompt.trim())) {
          timing('practice_question_ready')
        }
      }
    },
    async failed(e) {
      const status = e?.response?.status || e?.status
      if (!mobileAtEntry && snapshot.value?.desktopPhotoSolve && intent.stream && intent.body?.action === 'chat'
        && requestId && pending.value && isSamePhotoPracticeRequest(pending.value, intent.body)
        && e instanceof WrongQuestionStreamError && e.status === 503 && e.code === 'photo_reply_rejected') {
        // Only this stream confirms rejection before saving. A refresh skipped shared drafts while the retry was pending.
        clearPending()
        if (!intent.preserveComposer && phase.value === previousPhase && input.value.trim() === intent.body.message) {
          const draft = sharedDrafts?.read('chat:' + previousPhase, id =>
            snapshot.value!.messages.some(message => message.role === 'user' && message.requestId === id))
          if (draft !== undefined) input.value = draft
        }
        error.value = e.message
        return
      }
      if (status === 409 && intent.body?.action === 'dialogue_pause' && !intent.submittedAnswer) {
        // Another tab has moved on. Discard only this stale pause, never replay it against the new request.
        clearPending()
        await load()
        return
      }
      if (pending.value && recoverable(intent.body) && temporaryFailure(status)) {
        // Keep an explicit submission error visible while checking for a late
        // receipt. A failed check must not be mistaken for a rejected answer.
        const detail = e?.response?.data?.message
        if (['dialogue_answer', 'complete'].includes(intent.body.action) && typeof detail === 'string' && detail.trim()) {
          error.value = submissionFailure = detail
          followPending()
          return
        }
        awaitingConnection = true
        error.value = requestsExercise(intent.body) ? '出题结果尚未确认，联网后会自动核对。' : '结果尚未确认。联网后会自动核对，输入已保留。'
        return
      }
      if (intent.body?.action === 'complete' && [400,409].includes(status)) {
        clearPending()
        session.clearCompletion()
      } else if (status === 400 || (status === 503 && intent.body?.action === 'dialogue_rejudge')) clearPending()
      else conflicted.value = status === 409
      error.value = e?.response?.data?.message || e?.message || '请求尚未确认，输入已保留，请重试原请求。'
    },
    async settled() {
      busy.value=false
      streamed.value=''
      if (exercise) await revealPractice(exercise)
      void checkPendingResult()
    },
  })
}
async function practiceChat(body:any,signal:AbortSignal) {
  const started=performance.now(),elapsed=()=>Math.max(0,Math.round(performance.now()-started))
  const message=String(body.message||''),metric:import('@/modules/wrong-question-stream').StreamLatency & {streaming:boolean}={traceId:crypto.randomUUID(),stage:phase.value,messageKind:/^(明白了|懂了|知道了|好的|好|我学会了|理解了)[。！!\s]*$/.test(message.trim())?'acknowledgement':/^我的选择[:：]/.test(message)?'card_answer':message.trim().length<=20?'short_message':'long_message',outcome:'failed',prepareMs:0,headersMs:null,acceptedMs:null,firstContentMs:null,elapsedMs:0,streaming:false}
  try {
    const result=await postJsonWithHeaderTime(base+'/action',{...body,traceId:metric.traceId},signal,()=>{metric.headersMs=elapsed()})
    metric.outcome='success';metric.firstContentMs=elapsed()
    return result
  }catch(error){if(signal.aborted)metric.outcome='cancelled';throw error}
  finally{metric.elapsedMs=elapsed();reportLatency('action')(metric)}
}
async function retry(){
  if(!pending.value || busy.value)return
  if (!mobileAtEntry) practiceStartTop = conversation.value?.scrollTop || 0
  await run(pending.value)
}
async function pausePractice(){
  if (busy.value || imageRestoreFailed.value || !snapshot.value) return
  if (!mobileAtEntry) practiceStartTop = conversation.value?.scrollTop || 0
  const observed = snapshot.value
  const original = pending.value?.body
  voiceInput.cancel()
  cancelCheck()
  busy.value=true;const ticket=session.begin()
  controller=new AbortController()
  try{
    const value=await request.get(base,{signal:controller.signal})
    if(!current(ticket))return
    const latest: Snapshot = value.data || value
    const waiting = latest.dialoguePending
    const observedId = observed.dialoguePending?.requestId ?? original?.requestId
    // A lost reply may have just graded this answer. Never borrow another tab's newer card/version.
    const lastRound = latest.dialoguePractice?.rounds.at(-1)
    const justGraded = original?.action === 'dialogue_answer' && latest.version === observed.version + 1
      && lastRound && lastRound.id === original.questionId
      && lastRound.responses.some(response => response.requestId === original.requestId)
    if ((waiting && waiting.requestId !== observedId)
      || (!waiting && (observed.dialoguePending || requestsExercise(original)) && original?.action !== 'dialogue_answer')
      || (latest.version !== observed.version && !justGraded)) {
      await load()
      return
    }
    if (!apply(value)) return
    // Only the owner's pause command may consume a saved, unassessed answer.
    // Keep the original request locally until the replacement receipt is durable.
    const submittedAnswer=original?.action==='dialogue_answer'?{questionId:original.questionId,requestId:original.requestId,...(pending.value?.preserveComposer===false?{fromComposer:true as const}:{})}:pending.value?.submittedAnswer
    const intent: Intent = {
      path: '/action', stream: false,
      body: { ...session.command('pause', ''), expectedPendingRequestId: waiting?.requestId ?? null },
      ...(submittedAnswer ? { submittedAnswer } : {}),
      ...(pending.value?.preserveAnswer ? { preserveAnswer: true } : {}),
    }
    if(!await persistIntent(intent) || !current(ticket))return
    pending.value=intent;busy.value=false;await run(intent)
  }catch(e:any){if(current(ticket))error.value=e?.response?.data?.message || '暂停尚未保存，原请求与输入保留，请重试。'}
  finally{if(current(ticket)){busy.value=false;controller=undefined}}
}
function act(action:LearningAction,message:string,extra:{targetStage?:Phase;questionId?:string}={}) {
  if(!snapshot.value||busy.value||pending.value||snapshot.value.dialoguePending)return
  if (action === 'next') {
    const now = performance.now()
    const repeated = now - lastNextClick < 450
    lastNextClick = now
    if (repeated) return
  }
  const shortcut = ['next', 'easier', 'harder', 'chat', 'hint'].includes(action)
  return execute('/action',session.command(action,message,extra),action==='send'&&snapshot.value.dialoguePractice?.status!=='active', shortcut || undefined)
}
function navigate(viewPhase:Phase){if(viewPhase!==phase.value)void act('enter','',{targetStage:viewPhase})}
function bookReturnPath(){const value=route.query.returnTo;return typeof value==='string'&&/^\/student\/wrong-book(?:\?[^#]*)?$/.test(value)?value:'/student/wrong-book'}
async function completeQuestion(){
 if(!snapshot.value||snapshot.value.historicalVersion||busy.value||pending.value||imageRestoreFailed.value||voiceInputState.value!=='idle')return
 if(snapshot.value.completion){if(mobileFollowup.value || desktopUploadSession.value)await back();else await router.push(bookReturnPath());return}
 if(!snapshot.value.canComplete){error.value='先完成并答对一道变式题';return}
 try{await execute('/action',session.completionCommand(desktopUploadSession.value ? 'guide' : undefined))}catch{error.value='本浏览器暂时无法保存完成请求，请释放存储空间后重试。'}
}
function retryDialogue() {
  const practice = snapshot.value
  const intent = practice?.dialoguePending
  if (!practice || !intent) return
  if (pending.value) {
    if (isSamePhotoPracticeRequest(pending.value, intent)) {
      void retry()
    } else {
      error.value = '还有一条请求未确认，请先重试原请求或同步进度。'
    }
    return
  }
  // A request recovered from the server did not send this tab's draft.
  const body = { ...intent, version: practice.version, ...(intent.action === 'navigate' ? { viewPhase: 'practice' } : {}) }
  void execute('/action', body, false, requestsExercise(body) || (!mobileAtEntry && ['chat', 'dialogue_chat', 'dialogue_start'].includes(body.action)) || undefined)
}
function answerRound(round:Round){if(!snapshot.value||snapshot.value.historicalVersion||busy.value||pending.value||imageRestoreFailed.value||voiceInputState.value!=='idle'||!canAnswerRound(round)||!roundAnswerComplete(round))return;const question=questionForRound(round),source=roundAnswer(round),answer=source.answer;if(!source.fromCard&&(image.value||imagePreparing.value||imageOptimizationFailed.value))return;if(question&&answer.length>2000){error.value='题卡答案过长，请缩短答案，详细过程可以在对话框补充。';return}if(question&&!source.fromCard)answers.value[round.id]='';void execute('/action',session.command('answer',answer,{questionId:round.id}),false,source.fromCard)}
async function acceptImage(file?:File) {
  if(!file || snapshot.value?.historicalVersion || busy.value || pending.value || imagePreparing.value || voiceInputState.value !== 'idle')return
  image.value=file;imageOptimizationFailed.value=false;imageRestoreFailed.value=false;imagePreparing.value=true;imageOptimizing.value=false;error.value=''
  try{const prepared=await preparePhotoUpload(file,()=>{imageOptimizing.value=true});if(!disposed&&image.value===file)image.value=prepared}
  catch(cause){if(!disposed){imageOptimizationFailed.value=true;error.value=cause instanceof Error?cause.message:'图片未准备好，请裁剪、重拍或分图上传。'}}
  finally{imagePreparing.value=false;imageOptimizing.value=false}
}
function chooseImage(event:Event){const field=event.target as HTMLInputElement;acceptImage(field.files?.[0]);field.value=''}
function pasteImage(event:ClipboardEvent){const file=Array.from(event.clipboardData?.files||[]).find(file=>file.type.startsWith('image/'));if(file){event.preventDefault();acceptImage(file)}}
function dropImage(event:DragEvent){acceptImage(event.dataTransfer?.files?.[0])}

async function send(){
  if(!snapshot.value||snapshot.value.historicalVersion||busy.value||pending.value||imagePreparing.value||imageOptimizationFailed.value||imageRestoreFailed.value||voiceInputState.value!=='idle'||input.value.length>4000)return
  if(image.value){const form=new FormData();form.set('file',image.value);form.set('message',input.value);form.set('version',String(snapshot.value.version));form.set('requestId',crypto.randomUUID());await execute('/image',form);return}
  if(input.value.trim())await act('send',input.value.trim())
}
function keydown(event:KeyboardEvent){if(voiceInput.keydown(event,!!snapshot.value&&!snapshot.value.historicalVersion&&!busy.value&&!pending.value))return;if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();void send()}}
async function prepareMap(){
  if(disposed||!authorized||!canPrepareMap.value)return
  voiceInput.cancel();busy.value=true;mapGenerating.value=true;mapAttempted.value=true;error.value='';streamed.value=''
  const ticket=session.begin()
  try{
    const value=await mapStream.run(async()=>({stage:'guide'}),event=>{if(current(ticket)&&event.event==='delta')streamed.value+=event.value.content})
    if(current(ticket))apply(value)
  }catch(e:any){if(current(ticket))error.value=e?.message||'讲解未完成，可以重试'}
  finally{if(current(ticket)){busy.value=false;mapGenerating.value=false;streamed.value=''}}
}
function stop(){stopped=true;cancelCheck();const wasMapGenerating=mapGenerating.value;voiceInput.cancel();remember();session.stop();controller?.abort();chatStream.cancel();mapStream.cancel();busy.value=false;mapGenerating.value=false;streamed.value='';error.value=wasMapGenerating?'讲解已停止，可重试讲解。':'已停止等待。未确认的请求与输入已保留，可同步进度或重试原请求。'}
async function back(){stop();const target=route.query.returnTo;await router.push(typeof target==='string'&&(wrongBookReturn.test(target) || returnToUpload.value)?target:'/student/wrong-book')}
const unsubscribe=subscribeSessionEpoch(()=>{authorized=false;stop();snapshot.value=null;clearPending();input.value='';image.value=null;session.clear()})
onMounted(() => {
  window.addEventListener('online', wake)
  window.addEventListener('pageshow', wake)
  document.addEventListener('visibilitychange', wake)
})
onUnmounted(() => {
  cancelCheck()
  window.removeEventListener('online', wake)
  window.removeEventListener('pageshow', wake)
  document.removeEventListener('visibilitychange', wake)
})
onMounted(async()=>{window.addEventListener('resize',resizeComposer);let restoreError='';try{await restoreIntent()}catch(cause){restoreError=cause instanceof Error?cause.message:'待发送图片暂时无法恢复，已停止重试。'}if(disposed||!authorized)return;imageRestoreFailed.value=!!restoreError;await load();if(restoreError&&!disposed&&authorized)error.value=restoreError})
onUnmounted(()=>{window.removeEventListener('resize',resizeComposer);remember();disposed=true;session.dispose();controller?.abort();chatStream.dispose();mapStream.dispose();unsubscribe();if(imagePreview.value)URL.revokeObjectURL(imagePreview.value)})
</script>
<style scoped>
.map-composer-actions { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:8px; }
.map-composer-actions:empty { display:none; }
.original-review-title { margin:8px 0; font-size:1.1rem; }
.original-source-answer { margin:8px 0 12px; }
.original-answer-label { display:block; margin-bottom:4px; font-size:.82rem; font-weight:600; }
.composer:has(> .map-composer-actions:not(:empty)) { display:grid; grid-template-columns:auto minmax(0,1fr); column-gap:8px; }
.composer:has(> .map-composer-actions:not(:empty)) > * { grid-column:1 / -1; }
.composer:has(> .map-composer-actions:not(:empty)) > .learning-controls { grid-column:2; grid-row:1; }
.composer:has(> .map-composer-actions:not(:empty)) > .map-composer-actions { grid-column:1; grid-row:1; align-self:center; }
.map-composer-actions :deep(.step-entry) { margin-top:0; }
.photo-session-coach { height:100dvh; box-sizing:border-box; display:flex; flex-direction:column; gap:12px; padding:12px 20px; color:var(--color-text-primary); }
button,textarea { font:inherit; color:inherit; }
button { min-height:44px; padding:8px 14px; border:1px solid var(--color-border); border-radius:8px; background:var(--color-bg-card); cursor:pointer; }
button:disabled { cursor:default; }
.workspace { display:grid; grid-template-columns:220px minmax(0,1fr); gap:18px; min-height:0; flex:1; }
aside { overflow:auto; font-size:16px; line-height:1.8; }
aside summary { cursor:pointer; padding:12px 0; font-weight:600; }
.learning-panel { display:flex; flex-direction:column; min-height:0; min-width:0; border:1px solid var(--color-border); border-radius:12px; overflow:hidden; }
.conversation { overflow:auto; flex:1; min-height:0; padding:28px; display:flex; flex-direction:column; gap:28px; }
.conversation > * { flex-shrink:0; }
.rich-copy { overflow-wrap:anywhere; min-width:0; }
.rich-copy :deep(.katex-display) {
  max-width:100%;
  /* Fraction text can extend above and below the KaTeX line box. */
  padding-block:.4em;
  overflow-x:auto;
  overflow-y:hidden;
}
.question-card { padding:20px; border:1px solid var(--color-border); border-radius:12px; }
.question-card > .primary { margin-top:12px; }
.practice-feedback { margin-top:12px; padding-top:12px; border-top:1px solid var(--color-border); }
.practice-feedback .submitted-answer { margin:0 0 6px; white-space:pre-line; overflow-wrap:anywhere; }
:deep(.coach-card-answer .el-input__inner),:deep(.coach-card-answer .el-textarea__inner) { border-color:color-mix(in srgb,var(--color-control-border) 80%,var(--color-text-primary)); }
.composer { padding:12px 20px; }
.coaching-image-draft img { display:block; max-width:min(220px,100%); max-height:96px; object-fit:contain; margin-bottom:8px; border:1px solid var(--color-border); border-radius:8px; }
.learning-controls { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; }
.practice-actions { display:flex; flex-wrap:wrap; gap:6px; }
.stage-next { margin-left:auto; flex-shrink:0; }
.photo-added-control.el-button { --el-button-outline-color:var(--color-focus-ring); display:inline-flex; align-items:center; justify-content:center; min-width:44px; min-height:44px; height:auto; max-width:100%; margin-left:0; padding:8px 14px; border:1px solid var(--color-control-border); border-radius:var(--radius-button); color:var(--color-text-primary); background:var(--color-bg-card); font:inherit; white-space:normal; }
.photo-added-control.el-button.stage-next { margin-left:auto; }
.photo-added-control.el-button :deep(> span) { min-width:0; white-space:normal; overflow-wrap:anywhere; }
.photo-added-control.el-button.primary { color:var(--color-text-on-bright); background:var(--color-primary); border-color:var(--color-primary); }
.photo-added-control.el-button:not(:disabled):hover { background:var(--color-secondary-bg); }
.photo-added-control.el-button.primary:not(:disabled):hover { background:var(--color-primary-dark); }
.photo-added-control.el-button:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:2px; }
.photo-added-control.el-button:disabled { cursor:not-allowed; opacity:.5; }
.error { display:flex; align-items:center; flex-wrap:wrap; gap:8px; color:var(--color-danger); padding:12px 20px; margin:0; background:color-mix(in srgb,var(--color-danger) 5%,var(--color-bg-card)); }
.photo-session-coach.question-learning-page .composer .input-row { display:grid; grid-template-columns:auto minmax(0,1fr) auto; grid-template-areas:"upload message send"; padding:8px; }
.photo-session-coach.question-learning-page .input-row > textarea { grid-area:message; }
.photo-session-coach.question-learning-page .input-row > .desktop-upload { grid-area:upload; min-width:44px; }
.photo-session-coach.question-learning-page .input-row > button:last-child { grid-area:send; }
.photo-session-coach .input-row textarea:placeholder-shown { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.reflection-save { margin-left:auto; }
.photo-session-coach.is-embedded { height:auto; min-width:0; padding:0; }
.photo-session-coach.is-embedded .coach-topbar { display:block; }
.photo-session-coach.is-embedded .workspace { display:block; flex:none; }
.photo-session-coach.is-embedded .learning-panel { overflow:visible; }
.photo-session-coach.is-embedded .conversation { overflow:visible; flex:none; min-height:160px; padding:20px; gap:20px; }
.photo-session-coach.is-embedded .coach-topbar .phase-steps > button { flex-direction:column; gap:4px; padding:8px 2px; font-size:15px; }
.photo-session-coach.is-embedded .input-row > .desktop-upload span { display:none; }
@media(min-width:900px) {
 .photo-session-coach.question-learning-page .composer { box-sizing:border-box; width:100%; max-width:1120px; margin-inline:auto; }
 .photo-session-coach.question-learning-page:not(.is-embedded) .conversation { padding-inline:max(28px,calc((100% - 1120px) / 2 + 20px)); }
}
@media(max-width:899px) {
 .photo-session-coach { padding:8px; }
 .workspace { display:flex; flex-direction:column; gap:8px; }
 aside { max-height:25dvh; flex-shrink:0; }
 .learning-panel { flex:1; }
 .conversation { padding:16px; gap:20px; }
 .composer { padding:8px 12px max(8px,env(safe-area-inset-bottom)); }
 .learning-controls { flex-wrap:wrap; }
 .stage-next { white-space:normal; }
 .question-card { padding:14px; }
 .photo-session-coach.question-learning-page .coach-topbar .phase-steps > button { flex-direction:column; gap:2px; padding:6px 2px; font-size:15px; min-height:58px; }
 .photo-session-coach.question-learning-page .coach-topbar .phase-steps b { width:20px; height:20px; font-size:13px; }
}
@media(max-width:899px) and (max-height:500px) and (orientation:landscape) {
 .photo-session-coach { gap:8px; }
 .photo-session-coach.question-learning-page:not(.is-embedded) .coach-topbar { display:grid; grid-template-columns:136px minmax(0,1fr); gap:8px; }
 .photo-session-coach.question-learning-page:not(.is-embedded) .coach-topbar .phase-steps { width:auto; min-width:0; }
 .photo-session-coach.question-learning-page:not(.is-embedded) .coach-topbar .phase-steps > button { flex-direction:row; min-height:44px; gap:4px; }
 .photo-session-coach:not(.is-embedded) .workspace { display:grid; grid-template-columns:136px minmax(0,1fr); }
 .photo-session-coach aside { min-width:0; max-height:none; }
 .photo-session-coach .conversation { padding:12px; }
}
.photo-session-coach.mobile-followup { padding:0; gap:0; }
.mobile-followup .workspace { display:flex; flex-direction:column; gap:0; }
.mobile-followup .learning-panel { border:0; border-radius:0; }
.mobile-followup .conversation { padding:14px 16px; }
.followup-topbar { padding:2px 12px; background:var(--color-bg-card); flex-shrink:0; }
.followup-topbar > button { width:44px; border:0; padding:0; background:transparent; font-size:25px; line-height:1; }
.photo-session-coach.mobile-followup .composer { border-top:1px solid var(--color-border); background:var(--color-bg-card); }
.followup-progress { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1.27fr) minmax(0,.84fr); gap:5px; margin-bottom:8px; }
.followup-progress > button { display:flex; justify-content:center; align-items:center; gap:4px; min-width:0; min-height:46px; padding:4px 2px; border:1px solid var(--color-border); border-radius:8px; background:var(--color-bg-card); color:var(--color-text-primary); font-size:13px; font-weight:600; line-height:1.2; white-space:nowrap; }
.followup-progress small { display:block; margin-top:2px; color:var(--color-text-secondary); font-size:10px; font-weight:400; }
.mobile-followup .followup-progress > button[aria-current=step] { border-color:var(--color-secondary); color:var(--color-secondary-dark); background:var(--color-secondary-bg); font-weight:700; }
.followup-progress > button[data-next]:not(:disabled) { border-color:var(--color-secondary-dark); color:var(--color-bg-card); background:var(--color-secondary-dark); font-size:14px; font-weight:700; }
</style>
<style scoped src="./QuestionLearningTheme.css" />
<style scoped src="./wrongQuestionContent.css" />
