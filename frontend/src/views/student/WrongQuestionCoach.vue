<template>
  <PhotoSessionCoach v-if="photoSessionId" :key="photoSessionId" :session-id="photoSessionId" :wrong-question-id="id" />
  <main v-else class="coach-page wrong-coach" :style="{ height: viewportHeight + 'px' }" @keydown.esc="closeMobilePanels">
    <div class="coach-topbar" :inert="mobileSourceOpen">
      <header class="coach-header"><button class="secondary coach-back mobile-back-icon" aria-label="返回错题本" @click="back">← 错题本</button></header>
      <button v-if="snapshot" ref="mobileStepButton" class="mobile-step-button quiet" type="button" :aria-expanded="mobileStepsOpen" aria-controls="wrong-coach-steps" @click="mobileStepsOpen=!mobileStepsOpen">{{currentStep.label}} · {{stepIndex+1}}/4⌄</button>
      <button v-if="snapshot" ref="mobileSourceButton" class="mobile-source-button quiet" type="button" @click="openMobileSource">原题</button>
      <nav v-if="snapshot" id="wrong-coach-steps" class="phase-steps" :class="{'mobile-open':mobileStepsOpen}" aria-label="四步学习目录"><button v-for="(step,index) in steps" :key="step.phase" :class="{active:chat.stage===step.phase}" :aria-current="chat.stage===step.phase?'step':undefined" :disabled="controlling" @click="chooseMobileStage(step.phase)"><b>{{ index+1 }}</b>{{ step.label }}</button></nav>
    </div>
    <p v-if="loading" class="page-status" role="status">正在恢复学习记录…</p>
    <div v-else-if="!snapshot" class="page-status" role="alert">{{ error }} <button class="primary" @click="load()">重新加载</button></div>
    <div v-else class="coach-workspace">
      <aside ref="sourceElement" class="source-panel" :class="{'mobile-open':mobileSourceOpen}" :role="mobileSourceOpen?'dialog':undefined" :aria-modal="mobileSourceOpen||undefined" aria-label="原题" tabindex="-1" @keydown="sourceKeydown"><button type="button" class="mobile-source-close quiet" @click="closeMobilePanels">关闭原题</button><details :open="wideScreen||mobileSourceOpen"><summary>查看原题</summary><div class="source-content">
        <small>{{ snapshot.question.subject }}</small><div class="rich-copy source-title" v-html="renderRichMarkdown(snapshot.question.title)" />
        <div class="source-options"><div v-for="option in snapshot.question.options" :key="option.label"><strong>{{ option.label }}</strong><div class="rich-copy" v-html="renderRichMarkdown(option.content)" /></div></div>
        <WrongQuestionSourceImage :key="id" :wrong-question-id="id" :has-source-image="snapshot.question.hasSourceImage" :diagram="snapshot.question.diagram" />
        <div class="old-answer">我当时的答案<div class="rich-copy" v-html="renderRichMarkdown(snapshot.question.userAnswer)" /></div>
      </div></details></aside>
      <section class="learning-panel" aria-label="同一教练对话" :inert="mobileSourceOpen">
        <div id="practice-history" ref="conversationElement" class="conversation" role="log" aria-label="学习对话" @scroll="trackScroll">
          <button v-if="mobilePractice && practiceStartIndex > 0" class="practice-history-toggle quiet" type="button" :aria-expanded="mobileHistoryOpen" aria-controls="practice-history" @click="togglePracticeHistory">{{mobileHistoryOpen?'收起讲解':'查看讲解'}}</button>
          <details v-if="mobilePractice && mapContent" class="practice-map-history"><summary>学习地图</summary><div class="rich-copy" v-html="renderRichMarkdown(mapContent)" /></details>
          <article v-if="chat.stage==='guide'" class="message assistant learning-map" :data-status="mapReply?.status"><span class="coach-avatar" aria-hidden="true">AI</span><span class="speaker">AI 学习教练</span><div v-if="mapContent" v-read-aloud="readAloudBinding(mapReadAloud)" class="rich-copy" v-html="mapReply?.status==='streaming'?renderStreamingMarkdown(flowingCoachText(splitAiCoachMessage(mapContent).markdown)):renderRichMarkdown(flowingCoachText(splitAiCoachMessage(mapContent).markdown))" /><WrongQuestionGeometryDiagram v-if="snapshot.learningMap?.diagram" :diagram="snapshot.learningMap.diagram" /><button v-if="canPrepareMapDiagram" class="secondary" :disabled="busy||drawingMapDiagram" @click="prepareMapDiagram">{{drawingMapDiagram?'正在补绘…':'补绘示意图'}}</button><button v-if="!mapContent&&!busy" class="secondary" @click="prepareMap">查看讲解</button><button v-if="mapReply?.status==='failed'||mapReply?.status==='stopped'" class="quiet" :disabled="busy" @click="prepareMap">继续生成学习地图</button></article>
          <div class="messages"><article v-for="message in visibleMessages" :key="message.id" class="message" :class="message.role" :data-status="message.status" :data-message-id="message.id"><span v-if="message.role==='assistant'" class="coach-avatar" aria-hidden="true">AI</span><span v-if="message.role==='assistant'" class="speaker">AI 学习教练</span><div class="rich-copy" v-read-aloud="readAloudBinding(readAloudMessage(message))" v-html="message.status==='streaming'?renderStreamingMarkdown((message.role==='assistant'?flowingCoachText(compactOptions(splitAiCoachMessage(message.content).markdown)):splitAiCoachMessage(message.content).markdown)):renderRichMarkdown((message.role==='assistant'?flowingCoachText(compactOptions(splitAiCoachMessage(message.content).markdown)):splitAiCoachMessage(message.content).markdown))" /><section v-if="message.role==='assistant'&&message.status==='complete'&&questionFor(message)" class="question-card" aria-label="练习题卡">
 <div class="rich-copy" v-html="renderRichMarkdown(questionFor(message)!.stem)" />
 <CoachAnswerOptions v-if="questionFor(message)!.type==='single_choice'" :model-value="cardAnswer(message)" @update:model-value="cardAnswers[message.id]=$event" :options="optionsFor(message)" :disabled="cardDisabled(message)" />
 <input v-else :value="cardAnswer(message)" @input="cardAnswers[message.id]=($event.target as HTMLInputElement).value" class="card-fill" aria-label="题卡答案" :placeholder="fillPlaceholder(message)" maxlength="500" :disabled="cardDisabled(message)" @keydown.enter.prevent="submitCard(message)" />
 <button class="primary" :disabled="cardDisabled(message)||!cardAnswers[message.id]?.trim()" @click="submitCard(message)">提交答案</button>
 <p v-if="cardAnswered(message)">已作答，批改见下方对话。</p><p v-else-if="message.stage!==chat.stage">返回{{steps.find(s=>s.phase===message.stage)?.label}}后可继续作答。</p>
</section>
<section v-else-if="message.role==='assistant'&&message.status==='complete'&&message.content.includes('[AI_COACH_QUESTION]')&&!splitAiCoachMessage(message.content).openQuestion" class="question-card" role="status">题卡暂未生成完整，你可以继续对话或重试。<button class="quiet" :disabled="busy||waitingForSavedReply" @click="send('请重新生成上一道完整的可交互题卡，保留原题知识目标。')">重新生成题卡</button></section>
<WrongQuestionSourceImage v-if="message.imageId" :wrong-question-id="id" :coaching-image-id="message.imageId" /><div v-if="message.status==='failed'||message.status==='stopped'" class="incomplete">{{ message.status==='stopped'?'已暂停，内容已保留':'回复未完成，内容已保留' }}<button class="quiet" :disabled="busy" @click="retry(message)">{{message.stage===chat.stage?'重新回复':'返回该步骤重试'}}</button></div></article></div>
          <details v-if="snapshot.messages.length>1"><summary>此前的学习记录</summary><WrongQuestionLearningHistory :wrong-question-id="id" legacy-only /></details>
          <p v-if="busy||waitingForSavedReply" class="thinking" role="status"><span class="reply-pulse" aria-hidden="true">●</span> {{ busy?(hasReply?'教练正在回复…':'教练正在看你的思路…'):'正在恢复回复…' }} {{ busy?elapsedSeconds+' 秒':'' }}</p>
          <div class="mobile-stage-continue"><button v-if="chat.stage!=='review'" type="button" class="secondary" :disabled="controlling" @click="navigateStage(steps[stepIndex+1]!.phase)">继续下一步 →</button><button v-else type="button" class="secondary" :disabled="busy||controlling||waitingForSavedReply" @click="finish(true)">保存并退出</button></div>
        </div>
        <p v-if="error" class="error-bar" role="alert">{{ error }} <button :disabled="busy" @click="load()">同步记录</button></p>
        <form class="composer" :class="{practice:chat.stage==='practice', 'voice-recording': voiceInputState === 'recording'}" @submit.prevent="send()" @paste="pasteImage" @dragover.prevent @drop.prevent="dropImage">
          <div class="stage-continue"><button v-if="chat.stage!=='review'" type="button" class="secondary" @click="navigateStage(steps[stepIndex+1]!.phase)">{{chat.stage==='practice'?'我做对了，去反思回顾 →':'继续下一步 →'}}</button><button v-else class="secondary" type="button"  :disabled="busy||controlling||waitingForSavedReply" @click="finish(true)">保存并退出</button></div>
          <div v-if="isMobile||chat.stage==='practice'||hasReadAloudContent" id="wrong-coach-actions" class="quick-actions" :class="{'mobile-open':mobileMoreOpen,'mobile-read-aloud':chat.stage!=='practice'&&hasReadAloudContent}">
            <button class="mobile-upload quiet" type="button" :disabled="busy || voiceInputState !== 'idle'" @click="imageInput?.click()">上传解题过程</button>
            <span v-if="isMobile && mobileMoreOpen && voiceInputAvailable" class="voice-input-hint">按住输入框说话</span>
            <ReadAloudOptions v-if="hasReadAloudContent" :expanded="readAloudExpanded" @toggle="toggleReadAloudExtras" />
            <template v-if="chat.stage==='practice'"><button v-for="label in ['给点提示','简单一点','难一点','换一道']" :key="label" class="quiet" type="button" :disabled="busy" @click="send(label)">{{label==='换一道'?'再练一道':label}}</button><button class="quiet" type="button" @click="stop">暂停</button></template>
          </div>
          <div v-if="imagePreview" class="image-draft"><button class="preview-draft" type="button" aria-label="放大待发送图片" @click="draftViewer?.showModal()"><img :src="imagePreview" alt="待发送解题图片" /></button><button class="quiet" type="button" :disabled="busy" @click="removeSelectedImage">移除图片</button></div>
          <div class="input-row"><button class="mobile-more quiet" type="button" aria-label="更多学习操作" :aria-expanded="mobileMoreOpen" aria-controls="wrong-coach-actions" @click="mobileMoreOpen=!mobileMoreOpen">＋</button><button class="desktop-upload quiet" type="button" aria-label="上传解题过程" :disabled="busy || voiceInputState !== 'idle'" @click="imageInput?.click()">＋ 上传解题过程</button><input ref="imageInput" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="chooseImage" /><textarea ref="composerInput" v-model="input" aria-label="给教练的消息" rows="1" maxlength="4000" :aria-invalid="draftTooLong" :aria-describedby="draftTooLong ? 'wrong-draft-limit' : undefined" :readonly="voiceInputState !== 'idle'" :aria-busy="voiceInputState !== 'idle'" :placeholder="voiceInputState === 'preparing' ? '正在准备麦克风…' : voiceInputState === 'recording' ? (voiceKeyboardHeld ? '正在听，松开空格结束' : '正在听，请松开结束') : voiceInputState === 'transcribing' ? '正在识别语音…' : isMobile ? (chat.stage==='practice'?'输入你的答案…':'输入你的想法…') : '说说你的想法，或上传解题过程…'" title="回车发送 · Shift+回车换行" @keydown="keydown" @pointerdown="beginVoiceInput" @pointerup="finishVoiceInput" @pointercancel="cancelVoiceInput" @keyup="voiceInput.keyup" @blur="voiceInput.cancelKeyboard" @compositionstart="voiceInput.cancelKeyboard" /><button v-if="busy||waitingForSavedReply" class="quiet" type="button" @click="stop">停止</button><button v-else class="primary" type="submit" :disabled="draftTooLong || voiceInputState !== 'idle' || (!input.trim()&&!pendingImage&&!hasPendingImage)">发送</button></div>
          <p v-if="draftTooLong" id="wrong-draft-limit" class="draft-limit-error" role="alert">草稿超过 4000 字，请缩短后发送（当前 {{ input.length }} 字）。</p>
          <p v-if="voiceInputAvailable && voiceInputState !== 'recording' && (!isMobile || voiceInputState !== 'idle')" class="voice-input-hint" role="status">{{ voiceInputState === 'preparing' ? '正在准备麦克风…' : voiceInputState === 'transcribing' ? '正在识别语音…' : voiceInput.holdHint }}</p>
          <div class="composer-preferences"><span>回车发送 · Shift+回车换行</span></div>
        </form>
        <dialog ref="draftViewer" class="draft-viewer" @click="($event.target===draftViewer)&&draftViewer?.close()"><button type="button" @click="draftViewer?.close()">关闭预览</button><img v-if="imagePreview" :src="imagePreview" alt="待发送图片大图" /></dialog>
      </section>
    </div>
  </main>
  <VoiceRecordingFeedback v-if="voiceInputState === 'recording'" :keyboard-held="voiceKeyboardHeld" :anchor="composerInput" />
</template>
<script setup lang="ts">
import { useEnglishReadAloud } from '@/composables/useEnglishReadAloud'
import ReadAloudOptions from '@/components/ReadAloudOptions.vue'
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { trackProductEvent } from '@/modules/product-analytics'
import { createWrongQuestionStream } from '@/modules/wrong-question-stream'
import { flowingCoachText } from '@/utils/wrongCoachPresentation'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { useRequestElapsed } from '@/composables/useRequestElapsed'
import { renderRichMarkdown, renderStreamingMarkdown } from '@/utils/richMarkdown'
import CoachAnswerOptions from '@/components/student/CoachAnswerOptions.vue'
import { useVoiceInput } from '@/composables/useVoiceInput'
import VoiceRecordingFeedback from '@/components/VoiceRecordingFeedback.vue'
import { splitAiCoachMessage, findAiCoachSubmission, buildAiCoachAnswerMessage, parseAiCoachAnswer } from '@/utils/aiCoachQuestion'
import WrongQuestionSourceImage from './components/WrongQuestionSourceImage.vue'
import WrongQuestionLearningHistory from './components/WrongQuestionLearningHistory.vue'
import WrongQuestionGeometryDiagram from './components/WrongQuestionGeometryDiagram.vue'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
import 'katex/dist/katex.min.css'
const PhotoSessionCoach = defineAsyncComponent(() => import('./PhotoSessionCoach.vue'))
const photoSessionId = ref('')
// Keep simple option labels with their formula without changing saved teaching text.
function compactOptions(content:string){
 return content.replace(/(^|\n)([A-H][.、．])\s*\n+\s*(\${1,2})\s*([^$\n]+?)\s*\3/g, (_match, start, label, _delimiter, formula)=>`${start}${label} $${formula.trim()}$`)
}
type Phase = 'guide' | 'explain' | 'practice' | 'review'
type Message = { id:string; role:'user'|'assistant'; content:string; stage:Phase; status:'complete'|'streaming'|'stopped'|'failed'; requestId?:string; replyTo?:string; imageId?:number }
type Chat = { sessionId:string; revision:number; stage:Phase; messages:Message[]; drafts:Partial<Record<Phase,string>>; collection:{status:string; through:number; summary?:string; items?:Array<{id:string; questionQuote:string; answerQuote:string; reason:string; answerMessageId:string}>} }
type Snapshot = {wrongQuestionId:number; conversation:Chat; messages:Array<{role:string;content:string}>; learningMap?:{content:string;diagram?:GeometryDiagram}; question:{subject?:string;type?:string;title:string;userAnswer:string;hasSourceImage?:boolean;diagram?:GeometryDiagram;options:Array<{label:string;content:string}>}}
let analyticsOpened = false
const steps:Array<{phase:Phase;label:string;description:string;prompt:string;start:string}> = [
 {phase:'guide',label:'学习地图',description:'看懂题目和思路',prompt:'这道题，哪里让你卡住了？',start:'请看原题，先帮我梳理解题思路和关键知识。'},
 {phase:'explain',label:'费曼（可选）',description:'用自己的话讲一讲',prompt:'试着把思路讲给教练听',start:'我想用自己的话讲解这道题，请听我说。'},
 {phase:'practice',label:'变式练习',description:'换一道题试一试',prompt:'换个角度，看看是否理解了',start:'请根据原题和前面的对话，出一道条件完整的变式题。'},
 {phase:'review',label:'反思回顾',description:'留下自己的收获',prompt:'这次，你发现了什么？',start:'请结合我刚才的真实作答，陪我回顾哪里错了、下次怎样检查。'},
]
const mapPrompt='请直接生成这道原题的完整学习地图：先准确读出题目条件，再给出最终答案、关键知识、完整解题步骤、易错点和自检方法。数学推导写清楚；看不清原图时明确指出缺少的条件，不得换成其他题目。'
const mapRequestId=`learning-map-${Number(useRoute().params.id)}`
const mapUser=computed(()=>snapshot.value?.conversation.messages.find(m=>m.requestId===mapRequestId))
const mapReply=computed(()=>mapUser.value?snapshot.value?.conversation.messages.filter(m=>m.replyTo===mapUser.value?.id).at(-1):undefined)
const allVisibleMessages=computed(()=>chat.value.messages.filter(m=>!mapUser.value||m.id!==mapUser.value.id&&m.replyTo!==mapUser.value.id))
const isMobile=ref(window.innerWidth<=768),mobileHistoryOpen=ref(false)
const mobilePractice=computed(()=>isMobile.value&&snapshot.value?.conversation.stage==='practice')
const practiceStartIndex=computed(()=>{
 const messages=allVisibleMessages.value
 let questionIndex=-1
 for(let index=messages.length-1;index>=0;index--){const m=messages[index]!;if(m.stage==='practice'&&m.role==='assistant'&&(questionFor(m)||/^(?:#{1,6}\s+|\*\*)(?:变式题|变式练习|练习题)/m.test(m.content))){questionIndex=index;break}}
 return questionIndex>=0?questionIndex:messages.findIndex(m=>m.stage==='practice'&&m.role==='assistant')
})
const visibleMessages=computed(()=>mobilePractice.value&&!mobileHistoryOpen.value?allVisibleMessages.value.slice(Math.max(0,practiceStartIndex.value)):allVisibleMessages.value)
async function togglePracticeHistory(){mobileHistoryOpen.value=!mobileHistoryOpen.value;await nextTick();if(conversationElement.value)conversationElement.value.scrollTop=0}
const mapContent=computed(()=>snapshot.value?.learningMap?.content||mapReply.value?.content||'')
const canPrepareMapDiagram=computed(()=>!!snapshot.value?.learningMap?.content.trim()&&!!snapshot.value.question.diagram&&!snapshot.value.learningMap.diagram&&mapReply.value?.status!=='streaming')
async function prepareMap(){await send(mapPrompt)}
const cardAnswers=ref<Record<string,string>>({})
function questionFor(message:Message){return splitAiCoachMessage(message.content).question}
function optionsFor(message:Message){const q=questionFor(message);return q?.type==='single_choice'?q.options.map(o=>({label:o.label,content:o.text})):[]}
function fillPlaceholder(message:Message){const q=questionFor(message);return q?.type==='fill_blank'?q.placeholder||'请输入答案':'请输入答案'}
function cardSubmission(message:Message){return findAiCoachSubmission(chat.value.messages,message)}
function cardAnswered(message:Message){return !!cardSubmission(message)}
function cardAnswer(message:Message){return cardSubmission(message)?.answer??cardAnswers.value[message.id]??''}
function cardDisabled(message:Message){return busy.value||waitingForSavedReply.value||controlling.value||message.stage!==chat.value.stage||cardAnswered(message)}
async function submitCard(message:Message){const q=questionFor(message),answer=cardAnswers.value[message.id]?.trim();if(!q||!answer||cardDisabled(message))return;const content=buildAiCoachAnswerMessage(q,answer,message.id);if(content.length>4000){error.value='题卡答案过长，请缩短答案，详细过程可以在对话框补充。';return}await send(content,undefined,'card-'+message.id)}
const wideScreen=window.matchMedia('(min-width:900px)').matches
const viewportHeight=ref(window.visualViewport?.height||window.innerHeight)
const mobileStepsOpen=ref(false),mobileSourceOpen=ref(false),mobileMoreOpen=ref(false)
const mobileStepButton=ref<HTMLButtonElement|null>(null),mobileSourceButton=ref<HTMLButtonElement|null>(null)
async function openMobileSource(){mobileStepsOpen.value=false;mobileSourceOpen.value=true;await nextTick();sourceElement.value?.focus()}
function closeMobilePanels(){const source=mobileSourceOpen.value,steps=mobileStepsOpen.value;mobileStepsOpen.value=false;mobileSourceOpen.value=false;mobileMoreOpen.value=false;if(source)mobileSourceButton.value?.focus();else if(steps)mobileStepButton.value?.focus()}
function chooseMobileStage(stage:Phase){mobileStepsOpen.value=false;void navigateStage(stage)}
function sourceKeydown(event:KeyboardEvent){if(!mobileSourceOpen.value||event.key!=='Tab')return;const items=Array.from(sourceElement.value?.querySelectorAll<HTMLElement>('button:not(:disabled),summary,[tabindex="0"]')||[]).filter(el=>el.getClientRects().length);const first=items[0],last=items.at(-1);if(event.shiftKey&&(document.activeElement===first||document.activeElement===sourceElement.value)){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}}
function resizeViewport(){viewportHeight.value=window.visualViewport?.height||window.innerHeight;isMobile.value=window.innerWidth<=768;if(window.innerWidth>768)closeMobilePanels()}
const route=useRoute(),router=useRouter(),id=Number(route.params.id),base=`/student/wrong-questions/${id}/coaching`
const controlling=ref(false)
const draftViewer=ref<HTMLDialogElement|null>(null)
const snapshot=ref<Snapshot|null>(null),loading=ref(true),busy=ref(false),error=ref(''),input=ref(''),hasReply=ref(false),voiceDraftRevision=ref(0)
const draftTooLong=computed(()=>input.value.length>4000)
const voiceInput = useVoiceInput({
  surface: 'wrong_question',
  contextId: () => id,
  targetKey: contextId => `${contextId}:${snapshot.value?.conversation.stage || ''}`,
  draft: () => input.value,
  draftRevision: () => voiceDraftRevision.value,
  onTranscript: (text, caret) => {
    input.value = text
    void nextTick(() => { composerInput.value?.focus(); composerInput.value?.setSelectionRange(caret, caret) })
  },
  onError: message => { error.value = message },
})
const voiceInputState = voiceInput.state
const voiceKeyboardHeld = voiceInput.keyboardHeld
const voiceInputAvailable = voiceInput.available
function beginVoiceInput(event: PointerEvent) {
  if (input.value.trim() || busy.value || waitingForSavedReply.value) return
  voiceInput.begin(event)
}
function finishVoiceInput(event: PointerEvent) { voiceInput.finish(event) }
function cancelVoiceInput(event: PointerEvent) { voiceInput.cancel(event) }
const drawingMapDiagram=ref(false)
const chat=computed(()=>snapshot.value!.conversation),stepIndex=computed(()=>steps.findIndex(s=>s.phase===chat.value.stage)),currentStep=computed(()=>steps[stepIndex.value]!)
const mapReadAloud = computed(() => ({
  id: snapshot.value?.learningMap?.content ? 'learning-map' : 'message:' + (mapReply.value?.id || ''),
  content: mapContent.value, role: 'assistant' as const,
  streaming: !snapshot.value?.learningMap?.content && mapReply.value?.status !== 'complete',
}))
const { vReadAloud, readAloudBlocksFor, readAloudBlocksFailedFor, readAloudExpanded, hasReadAloudContent, toggleReadAloudExtras } = useEnglishReadAloud({
  scope: () => `/student/wrong-questions/${id}`,
  sourceType: 'wrong_question', sourceRef: id => id, blockPath: () => '/read-aloud-blocks',
  messages: () => snapshot.value ? [
    ...(chat.value.stage === 'guide' && mapContent.value ? [mapReadAloud.value] : []),
    ...visibleMessages.value.map(readAloudMessage),
  ] : [],
  reload: () => load(), context: () => snapshot.value?.conversation.stage,
})
function readAloudMessage(message: Message) {
  return { id: 'message:' + message.id, content: message.content, role: message.role, streaming: message.status !== 'complete' }
}
function readAloudBinding(message: ReturnType<typeof readAloudMessage>) {
  return { message, blocks: readAloudBlocksFor(message), failed: readAloudBlocksFailedFor(message), enabled: message.role === 'assistant' && !message.streaming }
}
const {elapsedSeconds}=useRequestElapsed(busy)
const sourceElement=ref<HTMLElement|null>(null),conversationElement=ref<HTMLElement|null>(null),composerInput=ref<HTMLTextAreaElement|null>(null),imageInput=ref<HTMLInputElement|null>(null),imagePreview=ref(''),pendingImage=ref<File|null>(null)
const replyStream=createWrongQuestionStream(`${(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/$/,'')}${base}/action/stream`,globalThis.fetch,metric=>{
 const token=localStorage.getItem('xy-token')||localStorage.getItem('token')||sessionStorage.getItem('xy-token')||''
 void fetch(`${(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/$/,'')}${base}/latency`,{method:'POST',keepalive:true,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(metric)}).catch(()=>{})
})
let disposed=false,generation=0,followBottom=true,uploadRequestId='',savedImageId:number|undefined,poll:ReturnType<typeof setInterval>|undefined
let draftSession=sessionStorage.getItem('wrong-question-draft-session')
if(!draftSession){draftSession=crypto.randomUUID();sessionStorage.setItem('wrong-question-draft-session',draftSession)}
const draftKey=`wrong-question-draft:${draftSession}:${id}`
try{cardAnswers.value=JSON.parse(sessionStorage.getItem(draftKey+':cards')||'{}')}catch{}
watch(cardAnswers,value=>{try{sessionStorage.setItem(draftKey+':cards',JSON.stringify(value))}catch{}},{deep:true,flush:'sync'})
type PendingSend={requestId:string;message:string;stage:Phase;imageId?:number}
const pendingRevision=ref(0)
let pendingSend:PendingSend|null=null
try{pendingSend=JSON.parse(sessionStorage.getItem(draftKey+':pending')||'null')}catch{}
function keepPending(value:PendingSend|null){pendingSend=value;pendingRevision.value++;try{if(value)sessionStorage.setItem(draftKey+':pending',JSON.stringify(value));else sessionStorage.removeItem(draftKey+':pending')}catch{}}
const hasPendingImage=computed(()=>pendingRevision.value>=0&&!!pendingSend?.imageId)
const waitingForSavedReply=computed(()=>snapshot.value?.conversation.messages.some(m=>m.status==='streaming'))
const localDrafts:Partial<Record<Phase,string>>={}
function composerDraft(value:string){
 const answer=parseAiCoachAnswer(value);if(!answer)return value
 const visible=splitAiCoachMessage(value).markdown
 return visible.trim()===`${answer.questionType==='single_choice'?'我的选择':'我的答案'}：${answer.answer}`?'':visible
}
function apply(value:any){value=value.data||value;if(value.wrongQuestionId!==id||!value.conversation||!steps.some(s=>s.phase===value.conversation.stage))throw new Error('学习记录不完整');if(!snapshot.value||value.conversation.revision>=chat.value.revision)snapshot.value=value}
async function prepareMapDiagram(){
 if(!canPrepareMapDiagram.value||drawingMapDiagram.value||busy.value)return
 drawingMapDiagram.value=true;error.value=''
 try{apply(await request.post(base+'/map/diagram'));await scroll(true)}
 catch(e:any){error.value=e?.response?.data?.message||'示意图暂时无法补绘，请稍后重试。'}
 finally{drawingMapDiagram.value=false}
}
function trackScroll(){const el=conversationElement.value;if(el)followBottom=el.scrollHeight-el.scrollTop-el.clientHeight<100}
async function scroll(force=false){await nextTick();if((force||followBottom)&&conversationElement.value)conversationElement.value.scrollTop=mobilePractice.value&&!mobileHistoryOpen.value&&(force||visibleMessages.value.length===1)?0:conversationElement.value.scrollHeight}
function remember(){if(!snapshot.value)return;localDrafts[chat.value.stage]=input.value;try{sessionStorage.setItem(draftKey,JSON.stringify(localDrafts))}catch{}}
watch(input,()=>{voiceDraftRevision.value++;remember();const el=composerInput.value;if(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,140)+'px'}},{flush:'sync'})
async function load(silent=false,allowBusy=false){const epoch=captureSessionEpoch(),sequence=generation;if(!silent)loading.value=!snapshot.value;try{const value=await request.get(base);if(disposed||sequence!==generation||!isSessionEpochCurrent(epoch)||silent&&!allowBusy&&(busy.value||controlling.value))return;const resolved:any=(value as any).data||value;if(resolved.wrongQuestionId===id&&typeof resolved.sessionId==='string'&&/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(resolved.sessionId)){photoSessionId.value=resolved.sessionId;return}const previousStage=snapshot.value?.conversation.stage;if(previousStage)remember();apply(value);if(!analyticsOpened){analyticsOpened=true;trackProductEvent('wrong_book','coaching_opened',id)}if(!silent||previousStage!==chat.value.stage){input.value=composerDraft(localDrafts[chat.value.stage]??chat.value.drafts[chat.value.stage]??'');if(!input.value&&pendingSend?.stage===chat.value.stage&&!chat.value.messages.some(m=>m.requestId===pendingSend?.requestId))input.value=composerDraft(pendingSend.message);error.value='';followBottom=true}await scroll(!silent)}catch(e:any){if(!silent&&!disposed&&sequence===generation&&isSessionEpochCurrent(epoch))error.value=e?.response?.data?.message||'学习记录暂时无法读取，请重试。'}finally{if(!disposed)loading.value=false}}
async function control(action:string,targetStage?:Phase){if(!snapshot.value||controlling.value)return false;controlling.value=true;const epoch=captureSessionEpoch();try{const response=await request.post(base+'/action',{action,stage:chat.value.stage,targetStage,message:input.value,requestId:crypto.randomUUID()});if(disposed||!isSessionEpochCurrent(epoch))return false;apply(response);return true}catch(e:any){if(!disposed)error.value=e?.response?.data?.message||'操作未保存，请重试。';return false}finally{controlling.value=false}}
function abort(){generation++;replyStream.cancel();busy.value=false;for(const message of snapshot.value?.conversation.messages||[])if(message.status==='streaming')message.status='stopped'}
async function navigateStage(stage:Phase){
 if(!snapshot.value||controlling.value||stage===chat.value.stage)return
 voiceInput.cancel();remember();abort()
 if(await control('conversation_stage',stage)){
  input.value=composerDraft(localDrafts[stage]??chat.value.drafts[stage]??'');error.value=''
  if(stage==='explain')await send(steps.find(step=>step.phase==='explain')!.start)
  if(stage==='practice'&&!chat.value.messages.some(message=>{
   if(message.stage!=='practice'||message.role!=='assistant'||message.status!=='complete')return false
   const parsed=splitAiCoachMessage(message.content)
   return !!parsed.question||!!parsed.openQuestion
  }))await send('请根据原题和刚才的讲解，出一道条件完整的变式题。')
 }
}
async function stop(){remember();abort();await control('conversation_stop')}
function bookReturnPath(){const value=route.query.returnTo;return typeof value==='string'&&/^\/student\/wrong-book(?:\?[^#]*)?$/.test(value)?value:'/student/wrong-book'}
async function finish(saveReflection=false){if(saveReflection&&(busy.value||controlling.value||waitingForSavedReply.value))return;if(saveReflection&&(input.value.trim()||pendingImage.value||hasPendingImage.value)){await send();if(error.value||busy.value)return}remember();abort();if(await control('conversation_end'))await router.push(bookReturnPath())}
async function back(){if(snapshot.value)await finish();else await router.push(bookReturnPath())}
function acceptImage(file?:File){if(!file||busy.value||waitingForSavedReply.value)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){error.value='请选择 10MB 以内的 JPEG、PNG 或 WebP 图片';return}clearImage();keepPending(null);pendingImage.value=file;imagePreview.value=URL.createObjectURL(file);uploadRequestId=crypto.randomUUID()}
function chooseImage(event:Event){acceptImage((event.target as HTMLInputElement).files?.[0])}
function pasteImage(event:ClipboardEvent){const file=Array.from(event.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'));if(file){event.preventDefault();acceptImage(file)}}
function dropImage(event:DragEvent){acceptImage(event.dataTransfer?.files?.[0])}
async function resizeComposer(){await nextTick();const el=composerInput.value;if(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,160)+'px'}}
watch(input,resizeComposer,{flush:'post'})
function removeSelectedImage(){clearImage();keepPending(null)}
function clearImage(){draftViewer.value?.close();if(imagePreview.value)URL.revokeObjectURL(imagePreview.value);imagePreview.value='';pendingImage.value=null;savedImageId=undefined;uploadRequestId='';if(imageInput.value)imageInput.value.value=''}
function keydown(event:KeyboardEvent){if(voiceInput.keydown(event,!busy.value&&!waitingForSavedReply.value&&!controlling.value))return;if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();void send()}}
async function retry(message:Message){const user=chat.value.messages.find(m=>m.id===message.replyTo);if(user){if(user.stage!==chat.value.stage){await navigateStage(user.stage);if(chat.value.stage!==user.stage)return}await send(user.content,user)}}
async function send(quick?:string,replay?:Message,stableRequestId?:string){
 if(!snapshot.value||busy.value||waitingForSavedReply.value||voiceInputState.value!=='idle')return
 const text=quick??input.value.trim();if(!text&&!pendingImage.value&&!replay?.imageId&&!(pendingSend?.stage===chat.value.stage&&pendingSend.imageId))return
 if((quick===undefined&&draftTooLong.value)||text.length>4000)return
 const epoch=captureSessionEpoch(),sequence=++generation,stage=chat.value.stage,requestId=stableRequestId||replay?.requestId||(quick===mapPrompt?mapRequestId:undefined)||(pendingSend?.message===text&&pendingSend.stage===stage?pendingSend.requestId:crypto.randomUUID())
 const valid=()=>!disposed&&sequence===generation&&isSessionEpochCurrent(epoch)
 busy.value=true;hasReply.value=false;error.value='';followBottom=true
 let accepted=false,userId=replay?.id||'local-'+requestId,assistantId='reply-'+requestId
 const retainedDraft=input.value,retainedImageId=replay?.imageId??(pendingSend?.requestId===requestId?pendingSend.imageId:undefined)
 keepPending({requestId,message:text,stage,...(retainedImageId?{imageId:retainedImageId}:{})})
 if(!replay){chat.value.messages.push({id:userId,role:'user',content:text,stage,status:'complete',requestId});if(quick===undefined){input.value='';localDrafts[stage]=''}}
 chat.value.messages.push({id:assistantId,role:'assistant',content:'',stage,status:'streaming',replyTo:userId})
 await scroll()
 try{
  if(!valid())return
  const completed=await replyStream.run(async signal=>{
   let imageId=replay?.imageId??(pendingSend?.requestId===requestId?pendingSend.imageId:undefined)??savedImageId
   if(pendingImage.value&&!imageId){const form=new FormData();form.append('file',pendingImage.value);form.append('mode','conversation');form.append('requestId',uploadRequestId);const response:any=await request.post(base+'/image',form,{headers:{'Content-Type':'multipart/form-data'},signal});signal.throwIfAborted();imageId=(response.data||response).imageId;savedImageId=imageId}
   signal.throwIfAborted()
   keepPending({requestId,message:text,stage,...(imageId?{imageId}:{})})
   return {action:'conversation_send',stage,message:text,requestId,...(imageId?{imageId}:{})}
  },({event,value})=>{
   if(!valid())return
   if(event==='accepted'){accepted=true;snapshot.value!.conversation=value.conversation;const message=chat.value.messages.filter(m=>m.role==='user'&&m.requestId===requestId).at(-1);userId=message?.id||userId;assistantId=chat.value.messages.filter(m=>m.replyTo===userId).at(-1)?.id||assistantId;clearImage()}
   if(event==='delta'){const message=chat.value.messages.find(m=>m.id===assistantId);if(message){message.content+=value.content;hasReply.value=true}}
   void scroll()
  })
  if(valid()){apply(completed);keepPending(null)}
 }catch(e:any){if(valid()){const message=chat.value.messages.find(m=>m.id===assistantId);if(message)message.status='failed';error.value=/NetworkError|Failed to fetch|Load failed|fetch resource/i.test(e.message||'')?'网络连接中断，当前作答已保留，请同步记录后重试。':e.message||'回复未完成，请重试';if(!accepted&&!replay){input.value=composerDraft(retainedDraft||text)}await load(true,true)}}
 finally{if(valid()){busy.value=false;await scroll()}}
}
onMounted(()=>{window.visualViewport?.addEventListener('resize',resizeViewport);window.addEventListener('resize',resizeViewport);try{Object.assign(localDrafts,JSON.parse(sessionStorage.getItem(draftKey)||'{}'))}catch{}void load().then(()=>{if(!disposed&&snapshot.value&&chat.value.stage==='guide'&&!mapReply.value&&!mapContent.value)void prepareMap()});poll=setInterval(()=>{if(!busy.value&&snapshot.value)void load(true)},5000)})
const unsubscribe=subscribeSessionEpoch(()=>{abort();snapshot.value=null;input.value='';clearImage();try{sessionStorage.removeItem(draftKey);sessionStorage.removeItem(draftKey+':pending');cardAnswers.value={};sessionStorage.removeItem(draftKey+':cards');sessionStorage.removeItem('wrong-question-draft-session')}catch{}})
onUnmounted(()=>{window.visualViewport?.removeEventListener('resize',resizeViewport);window.removeEventListener('resize',resizeViewport);remember();disposed=true;abort();replyStream.dispose();unsubscribe();clearInterval(poll);clearImage()})
</script>
<style scoped>
.stage-continue { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:8px; color:#526740; font-size:13px; }
.stage-continue button { min-height:40px; }
.error-bar { display:flex; flex-wrap:wrap; align-items:center; gap:12px; }
.error-bar button { min-height:44px; padding:8px 14px; border:1px solid #cbd7bf; border-radius:8px; background:#fff; color:#34432e; cursor:pointer; white-space:nowrap; }
.error-bar button:hover { background:#f1f5e8; }
.error-bar button:focus-visible { outline:2px solid #526740; outline-offset:2px; }
.coach-page { max-height:100%; box-sizing:border-box; display:flex; flex-direction:column; width:100%; height:100dvh; max-width:1040px; margin:auto; padding:16px 24px; color:#34432e; }button,input,textarea { font:inherit; }button { cursor:pointer; }button:disabled { opacity:.55; cursor:default; }button:focus-visible,textarea:focus-visible,input:focus-visible,summary:focus-visible { outline:3px solid #548334; outline-offset:3px; }.primary,.secondary,.quiet { border:1px solid transparent; border-radius:9px; padding:10px 15px; font-size:14px; font-weight:600; }.primary { background:#bf6000; color:white; }.primary:hover:not(:disabled) { background:#a64f00; }.secondary { background:white; border-color:#d4dfc8; color:#526740; }.quiet { background:transparent; color:#63715b; }
.coach-header { display:flex; align-items:center; gap:18px; margin-bottom:12px; }.coach-header h1 { margin:0; font-size:22px; color:#36581f; }.coach-header p { margin:5px 0 0; font-size:12px; color:#63715b; }.saved-note { margin-left:auto; color:#6c7863; font-size:12px; }.phase-steps { display:flex; align-items:center; gap:24px; margin-bottom:10px; padding:8px 12px; border:1px solid #dfe7d5; border-radius:10px; background:#fff; }.phase-steps > span { display:flex; align-items:center; gap:8px; color:#738069; font-size:13px; }.phase-steps b { display:grid; place-items:center; width:24px; height:24px; border-radius:50%; background:#f0f4e9; font-size:12px; }.phase-steps .active { color:#965000; font-weight:600; }.phase-steps .active b { background:#fff0d9; }.phase-steps .done { color:#56763d; }
.coach-workspace { display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr); gap:10px; flex:1; min-height:0; }.source-panel { margin-bottom:22px; padding:16px; background:#f7faf2; border:1px solid #d7e1ca; border-radius:10px; line-height:1.85; }.learning-map summary { cursor:pointer; font-weight:600; }.learning-map .rich-copy { margin-top:14px; }.learning-panel { border:1px solid #dfe5d8; border-radius:12px; background:#fff; min-width:0; }.source-panel { overflow:auto; max-height:30dvh; margin:0; padding:10px 16px; scrollbar-width:thin; }.source-panel summary { cursor:pointer; font-weight:600; font-size:15px; }.source-panel summary > span { display:inline; color:#738069; font-size:12px; font-weight:400; margin:0 0 0 10px; }.source-content { margin-top:18px; }.tags { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }.tags > span { padding:4px 8px; border-radius:5px; background:#f0f5e9; color:#52683f; font-size:12px; }.source-title { font-size:17px; line-height:1.8; }.source-options { display:grid; gap:14px; margin-top:18px; }.source-options > div { display:flex; align-items:baseline; gap:12px; font-size:14px; }.old-answer { margin-top:24px; padding:12px; background:#faf7f0; border-radius:8px; font-size:14px; }.old-answer > span { display:block; font-size:12px; color:#7e715d; margin-bottom:6px; }.source-note { display:none; margin:22px 0 0; color:#6c7863; font-size:12px; line-height:1.8; }
.learning-panel { display:flex; flex-direction:column; min-height:0; overflow:hidden; }.conversation { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding:24px; scrollbar-width:thin; }.messages { display:flex; flex-direction:column; gap:24px; }.message { max-width:100%; font-size:15px; line-height:1.85; }.speaker { display:block; margin-bottom:8px; color:#637f4e; font-size:12px; font-weight:600; }.message.user { align-self:flex-end; max-width:88%; padding:12px 16px; border-radius:12px 12px 2px 12px; background:#f1f5e8; }.message.user .speaker { color:#68775c; }.thinking { color:#63715b; padding:12px 0; font-size:13px; }.composer { padding:12px 18px; border-top:1px solid #e6eadf; background:#fcfdf9; }.composer > label { display:block; margin-bottom:10px; font-size:13px; font-weight:600; }.composer textarea,.field textarea { display:block; box-sizing:border-box; width:100%; resize:vertical; padding:12px; border:1px solid #cbd7bf; border-radius:9px; color:#34432e; background:#fff; font-size:15px; line-height:1.6; }.composer > div { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:12px; }.composer > div > span { font-size:11px; color:#75826a; }.error-bar { padding:12px 24px; font-size:13px; color:#b13c2a; background:#fff8f4; }

.practice-panel,.reflection-panel { margin-top:24px; border-top:1px solid #e6eadf; padding-top:22px; }.practice-panel h2,.reflection-panel h2 { margin:0 0 10px; font-size:18px; }.practice-panel p,.reflection-panel p { color:#63715b; font-size:13px; line-height:1.8; }.practice-heading { display:flex; justify-content:space-between; gap:12px; align-items:center; }.practice-heading span { color:#6c7863; font-size:12px; }.practice-progress { display:flex; gap:8px; margin:10px 0 20px; }.practice-progress > span { display:grid; place-items:center; width:28px; height:28px; border-radius:7px; border:1px solid #dce5d1; font-size:12px; }.practice-progress .answered { background:#edf4e2; }.practice-progress .active { border-color:#bf6000; color:#9a5100; }.practice-question { font-size:16px; line-height:1.8; }fieldset { min-width:0; border:0; margin:20px 0 0; padding:0; }.answer-options { display:grid; gap:10px; }.answer-options label { display:flex; align-items:baseline; gap:10px; padding:12px; border:1px solid #dce5d1; border-radius:9px; cursor:pointer; font-size:14px; }.answer-options label.chosen { background:#fff7e8; border-color:#bf6000; }.answer-options input { accent-color:#bf6000; }.practice-actions { display:flex; justify-content:space-between; gap:12px; margin-top:20px; }.return-guide { margin-top:16px; padding-left:0; }.field { display:grid; gap:8px; margin-top:20px; font-size:13px; }.reflection-panel details { margin:18px 0; font-size:13px; }.reflection-panel summary { cursor:pointer; padding:8px 0; }.reflection-panel details article { margin-top:14px; line-height:1.8; }.reflection-panel h3 { font-size:14px; }.saved-reflection { color:#527d32; }.page-status { padding:50px 20px; text-align:center; }
.rich-copy { min-width:0; overflow-wrap:anywhere; }.rich-copy :deep(p) { margin:0 0 .65em; }.rich-copy :deep(p:last-child) { margin:0; }.rich-copy :deep(img) { max-width:100%; }.rich-copy :deep(.katex-display),.rich-copy :deep(pre) { max-width:100%; overflow-x:auto; }.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
 .learning-map { margin:0; padding:0; background:transparent; border:0; }
.learning-map .rich-copy { margin-top:0; }.conversation { padding:24px 32px; }.message { max-width:760px; }.practice-record { margin:28px 0; padding:18px; background:#f8faf5; border:1px solid #e3e9dc; border-radius:12px; }.practice-record summary { cursor:pointer; font-size:13px; }.practice-record details .rich-copy { margin-top:12px; }.submitted-answer { color:#63715b; }.original-image { margin-top:12px; }.source-content { margin-top:12px; }.original-image :deep(img) { max-height:180px; object-fit:contain; }.source-options { margin-top:12px; }.old-answer { margin-top:12px; }
.composer { padding:10px 16px; }.composer textarea { min-height:46px; max-height:120px; resize:none; padding:10px 12px; overflow-y:auto; }.composer > .composer-actions { justify-content:flex-start; gap:8px; margin-top:6px; }.composer-actions .quiet { font-size:12px; padding:8px 10px; }.composer-actions .send-button { margin-left:auto; padding:8px 16px; }.history-error { color:#a54b2d; font-size:13px; }
/* Present a solution as a proof a student can read from top to bottom. */
.composer .input-row textarea, .composer .input-row textarea:focus, .composer .input-row textarea:focus-visible { border:0; outline:none; box-shadow:none; border-radius:0; background:transparent; }
.composer > .input-row:focus-within { border-color:#8db488; box-shadow:0 0 0 2px rgb(68 127 79 / 10%); }
.message .rich-copy { line-height:1.65; }
.learning-map .rich-copy { max-width:720px; font-size:16px; }
.message .rich-copy :deep(h2) { margin:1em 0 .4em; padding-bottom:.3em; border-bottom:1px solid #dce5d2; font-size:1.45em; line-height:1.4; color:#36581f; letter-spacing:.01em; }
.message .rich-copy :deep(h3) { margin:.9em 0 .4em; padding:0 0 .25em 10px; border-bottom:1px solid #e5ebde; border-left:3px solid #8aa96e; font-size:1.18em; line-height:1.5; color:#344b2c; }
.message .rich-copy :deep(h4) { margin:.8em 0 .35em; font-size:1em; line-height:1.6; color:#4d6840; }
.message .rich-copy :deep(> :first-child) { margin-top:0; }
.message .rich-copy :deep(p) { margin:0 0 .4em; }
.message .rich-copy :deep(ol),.message .rich-copy :deep(ul) { margin:.4em 0 .65em; padding-left:1.75em; }
.message .rich-copy :deep(li) { margin:.3em 0; padding-left:.3em; }
.message .rich-copy :deep(li::marker) { color:#607d50; font-weight:600; }
.message .rich-copy :deep(.katex-display) { width:fit-content; max-width:100%; margin:.45em 0; padding:.2em .6em; overflow-x:auto; overflow-y:hidden; border-radius:8px; background:#f8faf4; }
.message .rich-copy :deep(hr) { border:0; border-top:1px solid #dce5d2; margin:.8em 0; }
@media (max-width:640px) { .coach-page { padding:10px; }.coach-header { gap:8px; }.coach-header h1 { font-size:18px; }.coach-header > .quiet { padding:8px 0; font-size:12px; }.saved-note { display:none; }.phase-steps { justify-content:space-between; gap:4px; padding:8px; }.phase-steps > span { gap:4px; font-size:11px; }.phase-steps b { width:20px; height:20px; }.source-panel { padding:8px 12px; }.source-panel summary { font-size:13px; }.source-panel summary > span { font-size:11px; }.conversation { padding:18px 14px; }.composer { padding:8px 10px; }.composer-actions .quiet { padding:8px 6px; }.message { font-size:14px; }.practice-actions button { padding:10px 12px; } }
.upload-confirmed { padding:12px 16px; border:1px solid #cadab8; border-radius:8px; background:#eef5e5; color:#34432e; font-size:14px; line-height:1.6; }
/* The directory shares one compact row with the back action. */
.coach-topbar { display:grid; grid-template-columns:220px minmax(0,1fr); gap:18px; flex-shrink:0; align-items:center; margin-bottom:4px; }
.coach-topbar .coach-header { margin:0; min-height:44px; }
.coach-topbar .phase-steps { margin:0; padding:0; gap:0; background:transparent; border:0; border-bottom:1px solid #dfe5d8; border-radius:0; box-shadow:none; }
.coach-topbar .phase-steps > button { flex:1; min-width:0; min-height:40px; padding:6px 4px; border-radius:0; border-bottom:2px solid transparent; font-size:13px; }
.coach-topbar .phase-steps > button:first-child, .coach-topbar .phase-steps > button:last-child { flex:1; }
.coach-topbar .phase-steps > button.active { background:transparent; border-bottom-color:#476335; color:#36581f; }
.coach-topbar .phase-steps b { width:auto; height:auto; background:transparent; color:inherit; }
.coach-topbar .phase-steps > button:focus-visible { outline:2px solid #476335; outline-offset:-2px; }
@media(max-width:899px) {
  .coach-topbar { grid-template-columns:1fr; gap:0; margin-bottom:6px; }
  .coach-topbar .coach-header { min-height:36px; }
  .coach-topbar .phase-steps > button { flex:1; font-size:12px; }
}

.composer > .composer-preferences { justify-content:flex-end; color:#70818b; font-size:12px; }
.preview-draft { border:0; background:transparent; padding:0; cursor:zoom-in; }
.draft-viewer { max-width:90vw; max-height:90dvh; border:0; border-radius:12px; padding:16px; }
.draft-viewer::backdrop { background:#0009; }
.draft-viewer img { display:block; max-width:85vw; max-height:75dvh; object-fit:contain; }
.draft-viewer button { display:block; margin-left:auto; padding:8px 12px; }
.reply-pulse { display:inline-block; animation:reply-pulse 1s ease-in-out infinite alternate; }
@keyframes reply-pulse { to { opacity:.3; } }
@media(prefers-reduced-motion:reduce) { .reply-pulse { animation:none; } }
.question-card { display:grid; gap:12px; margin-top:14px; border:1px solid #cfe3b3; border-radius:12px; padding:14px; background:#f8fcf3; }
.question-card > .primary { width:fit-content; margin-top:0; border:1px solid #649f18; background:#649f18; padding:10px 16px; min-height:44px; }
@media(max-width:640px) { .composer-preferences > span { display:none; } .input-row > .quiet { padding:8px 4px; font-size:12px; } }
</style>

<style scoped>
.coach-page{max-width:none;padding:12px 16px;height:100dvh}.coach-header{min-height:32px;margin-bottom:10px}.coach-header h1{font-size:16px}.phase-steps{gap:4px;padding:5px;margin-left:238px}.phase-steps>button{display:flex;align-items:center;justify-content:center;gap:8px;flex:1;border:0;background:transparent;border-radius:7px;padding:8px 4px;font-size:13px;color:#63715b}.phase-steps>button:first-child,.phase-steps>button:last-child{flex:0 0 28px}.phase-steps>button.active{background:#edf2e4;color:#476335}.coach-workspace{grid-template-columns:220px minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:18px}.source-panel{max-height:none;border:0;background:transparent;padding:10px;overflow:auto}.source-title{font-size:15px}.source-options{font-size:13px}.conversation{padding:22px clamp(14px,3vw,40px);display:flex;flex-direction:column;gap:18px}.message{flex-shrink:0;width:100%;box-sizing:border-box;margin:0}.message.user{width:auto}.question-card{margin:12px 0;padding:16px;border:1px solid #dce5d1;background:#f9fbf6;border-radius:10px}.question-card>.primary{margin-top:12px}.question-card p{font-size:12px;color:#63715b}.composer{padding:8px 12px}.composer>.quick-actions{justify-content:flex-start;flex-wrap:wrap;margin:0 0 5px;gap:4px}.quick-actions .quiet{font-size:12px;padding:5px 8px}.composer>.input-row{display:flex;gap:6px;margin:0;align-items:flex-end}.input-row textarea{border:0;flex:1;min-width:0}.input-row{border:1px solid #cbd7bf;border-radius:10px;padding:4px}.input-row .primary{padding:9px}.image-draft img{height:60px;max-width:100px;object-fit:contain}.message-image{max-width:260px;max-height:220px;object-fit:contain;cursor:zoom-in}.image-viewer[open]{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#000c;width:100vw;height:100dvh;box-sizing:border-box;border:0}.image-viewer img{max-width:95%;max-height:85%;object-fit:contain}.image-viewer button{padding:12px}.stage-intro{font-size:13px;color:#63715b}.reflection-panel{margin:0;padding:12px 0}.message .rich-copy :deep(p){margin:0 0 .4em}.message .rich-copy :deep(h2){font-size:1.1em;margin:1em 0 .4em}.upload-confirmed{margin:0 0 8px;padding:6px;font-size:12px}
@media(max-width:899px){.coach-page{padding:8px}.phase-steps{margin-left:0}.phase-steps b{display:none}.phase-steps>button{font-size:11px;gap:0;white-space:nowrap}.phase-steps>button:first-child,.phase-steps>button:last-child{flex-basis:18px}.coach-workspace{display:flex;flex-direction:column;gap:6px}.source-panel{flex-shrink:0;max-height:30dvh;padding:8px 12px;border:1px solid #dce5d1}.learning-panel{flex:1}.coach-header h1{font-size:13px}.coach-header>.quiet{font-size:12px;padding:5px}.conversation{padding:14px}.question-card{padding:12px}.composer{padding-bottom:max(8px,env(safe-area-inset-bottom))}.message{font-size:14px}}

.composer > .composer-preferences { justify-content:flex-end; color:#70818b; font-size:12px; }
.preview-draft { border:0; background:transparent; padding:0; cursor:zoom-in; }
.draft-viewer { max-width:90vw; max-height:90dvh; border:0; border-radius:12px; padding:16px; }
.draft-viewer::backdrop { background:#0009; }
.draft-viewer img { display:block; max-width:85vw; max-height:75dvh; object-fit:contain; }
.draft-viewer button { display:block; margin-left:auto; padding:8px 12px; }
.reply-pulse { display:inline-block; animation:reply-pulse 1s ease-in-out infinite alternate; }
@keyframes reply-pulse { to { opacity:.3; } }
@media(prefers-reduced-motion:reduce) { .reply-pulse { animation:none; } }
.question-card { display:grid; gap:12px; margin-top:14px; border:1px solid #cfe3b3; border-radius:12px; padding:14px; background:#f8fcf3; }
.question-card > .primary { width:fit-content; margin-top:0; border:1px solid #649f18; background:#649f18; padding:10px 16px; min-height:44px; }
@media(max-width:640px) { .composer-preferences > span { display:none; } .input-row > .quiet { padding:8px 4px; font-size:12px; } }
</style>

<style scoped>
/* Let the learning column use the available desktop width. */
.learning-panel { background:#f7f9fa; }
.conversation { padding:16px 20px 12px; gap:20px; scrollbar-gutter:stable both-edges; }
.conversation > .learning-map,
.conversation > .thinking,
.conversation > details,
.conversation > .messages { width:100%; max-width:none; margin-inline:auto; box-sizing:border-box; }
.message { max-width:100%; }
.learning-map .rich-copy { max-width:none; font-size:17px; }
.message .rich-copy { max-width:1000px; color:#29363c; font-size:17px; line-height:1.9; overflow-wrap:anywhere; }
.message .rich-copy :deep(h2),
.message .rich-copy :deep(h3),
.message .rich-copy :deep(h4) { border:0; padding:0; color:#29363c; }
.message .rich-copy :deep(h2) { font-size:1.2em; margin:1.1em 0 .5em; }
.message .rich-copy :deep(h3) { font-size:1.1em; margin:1em 0 .45em; }
.message .rich-copy :deep(p) { margin:0 0 .85em; }
.message .rich-copy :deep(.katex-display) { width:auto; margin:1em 0; padding:.25em 0; background:transparent; border-radius:0; }
.message .rich-copy :deep(strong) { font-weight:750; }
.message .rich-copy :deep(blockquote) { margin:1em 0; padding:.8em 1em; border:1px solid #dfe6ea; border-radius:8px; background:#fff; }
.message .rich-copy :deep(hr) { margin:1.1em 0; border-color:#e0e6e9; }
.message.user { width:fit-content; max-width:min(77%,640px); padding:14px 20px; border:1px solid #dfe6ea; border-radius:16px 16px 4px 16px; background:#edf1f4; }
.speaker { color:#70818b; }
.composer { background:transparent; border-top:0; flex-shrink:0; padding:8px 0 max(8px,env(safe-area-inset-bottom)); }
.composer > div { width:100%; max-width:none; margin-inline:auto; box-sizing:border-box; }
.composer > .input-row { margin-inline:auto; background:#fff; border-radius:16px; }
@media(max-width:899px) {
 .conversation { padding:18px 14px; }
 .composer { padding:6px 0 max(8px,env(safe-area-inset-bottom)); }
 .learning-map .rich-copy { font-size:15px; }
}

.messages { flex-shrink:0; }
.message.assistant { position:relative; padding:18px 0 0 40px; min-width:0; }
.coach-avatar { position:absolute; left:0; top:18px; display:grid; place-items:center; width:28px; height:28px; border-radius:9px; background:#eaf3f8; color:#246383; font-size:12px; font-weight:600; }
.speaker { margin-bottom:12px; font-size:13px; font-weight:600; }
.message.user .rich-copy { font-size:16px; line-height:1.85; }
.conversation > .thinking { padding:0 0 0 40px; margin-block:0; }
@media(min-width:769px) {
 .composer { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:4px 12px; padding:4px 0 max(6px,env(safe-area-inset-bottom)); }
 .composer > * { grid-column:1 / -1; }
 .composer > .stage-continue { grid-column:2; grid-row:1; justify-content:flex-end; width:auto; margin:0; }
 .composer > .quick-actions { grid-column:1; grid-row:1; margin:0; align-self:center; }
}
.composer > .stage-continue,.composer > .quick-actions { margin-block:0; }
.composer > .input-row { margin:0 auto; border-color:var(--color-control-border); padding:8px 12px; gap:8px; border-radius:12px; box-shadow:none; }
.voice-input-hint { margin:5px 4px 0; color:#70818b; font-size:12px; }
.draft-limit-error { margin:6px 4px 0; color:var(--color-danger); font-size:var(--font-size-sm); }
.input-row textarea { min-height:46px; max-height:160px; resize:none; padding:4px 2px; font-size:16px; line-height:1.55; }
.question-card { box-sizing:border-box; min-width:0; max-width:100%; }
@media(max-width:899px) {
 .message.assistant { padding-left:36px; }
 .message.user { max-width:95%; padding:12px 14px; }
 .message .rich-copy { font-size:15px; line-height:1.8; }
 .conversation > .thinking { padding-left:36px; }
 .composer > .input-row { padding:7px 10px; }
 .input-row textarea { min-height:44px; }
}

.composer > .composer-preferences { justify-content:flex-end; min-height:16px; margin-top:0; padding:0 2px; color:#70818b; font-size:12px; }
.preview-draft { border:0; background:transparent; padding:0; cursor:zoom-in; }
.draft-viewer { max-width:90vw; max-height:90dvh; border:0; border-radius:12px; padding:16px; }
.draft-viewer::backdrop { background:#0009; }
.draft-viewer img { display:block; max-width:85vw; max-height:75dvh; object-fit:contain; }
.draft-viewer button { display:block; margin-left:auto; padding:8px 12px; }
.reply-pulse { display:inline-block; animation:reply-pulse 1s ease-in-out infinite alternate; }
@keyframes reply-pulse { to { opacity:.3; } }
@media(prefers-reduced-motion:reduce) { .reply-pulse { animation:none; } }
.question-card { display:grid; gap:12px; margin-top:14px; border:1px solid #cfe3b3; border-radius:12px; padding:14px; background:#f8fcf3; }
.question-card > .primary { width:fit-content; margin-top:0; border:1px solid #649f18; background:#649f18; padding:10px 16px; min-height:44px; }
@media(max-width:640px) { .composer-preferences > span { display:none; } .input-row > .quiet { padding:8px 4px; font-size:12px; } }
</style>

<style scoped>
.card-fill { display:block; box-sizing:border-box; width:100%; margin:12px 0; padding:12px; border:1px solid #cbd7bf; border-radius:8px; font:inherit; }
.mobile-step-button,.mobile-source-button,.mobile-source-close,.mobile-stage-continue,.mobile-more,.mobile-upload { display:none; }
@media (max-width:768px) {
  .coach-page { position:fixed; inset:0; z-index:100; width:100%; max-width:none; padding:0; box-sizing:border-box; display:flex; flex-direction:column; background:#f7f7f8; }
  .coach-topbar { position:relative; display:flex; align-items:center; flex:none; gap:4px; min-height:56px; padding:max(4px,env(safe-area-inset-top)) 8px 4px; margin:0; border-bottom:1px solid #e8edef; }
  .coach-header { margin:0; min-height:44px; }
  .coach-header>.quiet { min-height:44px; padding:8px; font-size:14px; white-space:nowrap; }
  .mobile-step-button,.mobile-source-button { display:block; min-height:44px; padding:8px; font-size:14px; white-space:nowrap; }
  .mobile-step-button { margin-left:auto; }
  .phase-steps { display:none; }
  .phase-steps.mobile-open { position:absolute; z-index:4; top:100%; right:8px; display:grid; width:210px; margin:0; padding:8px; background:#fff; border:1px solid #dde5eb; border-radius:14px; box-shadow:0 12px 32px #193d5426; }
  .phase-steps>button { justify-content:flex-start; min-height:48px; font-size:16px; padding:10px 12px; }
  .phase-steps b { display:inline-grid; }
  .coach-workspace { flex:1; min-height:0; display:flex; gap:0; overflow:hidden; }
  .source-panel { display:none; }
  .source-panel.mobile-open { position:fixed; z-index:10; inset:0; display:block; max-height:none; padding:16px; margin:0; background:#fff; border:0; border-radius:0; overflow:auto; }
  .mobile-source-close { display:block; margin-left:auto; min-height:44px; }
  .learning-panel { flex:1; width:100%; min-height:0; border:0; border-radius:0; background:#f7f7f8; }
  .conversation { padding:16px; scrollbar-gutter:auto; }
  .message.assistant { padding:0; }
  .message.assistant .coach-avatar,.message.assistant .speaker { display:none; }
  .message .rich-copy,.learning-map .rich-copy { font-size:16px; line-height:1.8; }
  .message.user { max-width:90%; }
  .conversation>.thinking { padding-left:0; }
  .mobile-stage-continue { display:flex; justify-content:flex-end; flex-shrink:0; padding-top:12px; }
  .mobile-stage-continue button { min-height:44px; }
  .composer { position:relative; flex:none; padding:8px 12px max(8px,env(safe-area-inset-bottom)); background:#f7f7f8; }
  .composer>.stage-continue,.composer>.composer-preferences { display:none; }
  .composer>.quick-actions { display:none; }
  .composer>.quick-actions.mobile-read-aloud { display:flex; }
  .composer>.quick-actions.mobile-open { display:flex; position:absolute; bottom:100%; left:12px; right:12px; width:auto; flex-wrap:wrap; padding:10px; border:1px solid #dde5eb; border-radius:14px; background:#fff; box-shadow:0 -8px 24px #193d541a; }
  .quick-actions .quiet { min-height:44px; padding:8px 12px; font-size:14px; }
  .mobile-more { display:block; min-width:44px; min-height:44px; padding:8px; }
  .quick-actions.mobile-open .mobile-upload { display:block; }
  .input-row>.desktop-upload { display:none; }
  .practice-history-toggle { align-self:flex-start; flex-shrink:0; min-height:44px; padding:6px 0; }
  .composer>.input-row { padding:4px 8px; border-radius:20px; }
  .input-row>.quiet { min-height:44px; font-size:12px; padding:6px; }
  .input-row>.primary,.input-row>.primary:hover:not(:disabled) { min-height:44px; padding:8px 12px; background:var(--color-mobile-notebook-action); color:var(--color-bg-card); }
  .input-row textarea { font-size:16px; min-height:44px; max-height:100px; }
  .error-bar { padding:8px 12px; margin:0; }
}
</style>

<style scoped>
/* Reuse the student site theme; keep the four-step layout and behavior. */
.coach-topbar .coach-header > .coach-back { display:inline-flex; align-items:center; justify-content:center; min-height:44px; padding:0 14px; border:1px solid var(--color-secondary); border-radius:8px; background:var(--color-bg-card); color:var(--color-secondary); white-space:nowrap; }
.coach-topbar .coach-header > .coach-back:hover { background:var(--color-secondary-bg); }
.coach-page.wrong-coach .coach-topbar .phase-steps > button { color:var(--color-text-secondary); }
.coach-page.wrong-coach .coach-topbar .phase-steps > button.active { background:var(--color-secondary-bg); color:var(--color-secondary-dark); border-bottom-color:var(--color-secondary); }
.coach-page.wrong-coach .coach-topbar .phase-steps > button.active b { background:transparent !important; color:inherit !important; }
.coach-page.wrong-coach .coach-topbar .phase-steps > button:focus-visible { outline-color:var(--color-secondary); }
.coach-page.wrong-coach .learning-panel { background:var(--color-bg); }
.coach-page.wrong-coach .coach-workspace .learning-panel .coach-avatar { background:var(--color-secondary-bg); color:var(--color-secondary-dark); }
.coach-page.wrong-coach .coach-workspace .message.user { background:var(--color-secondary-bg); border-color:var(--color-border); }
.coach-page.wrong-coach .question-card { background:var(--color-bg-card); border-color:var(--color-border); }
.coach-page.wrong-coach .answer-options label { border-color:var(--color-border); }
.coach-page.wrong-coach .answer-options label.chosen { background:var(--color-secondary-bg); border-color:var(--color-secondary); }
.coach-page.wrong-coach .answer-options input { accent-color:var(--color-secondary); }
.coach-page.wrong-coach .card-fill { border-color:var(--color-border); color:var(--color-text-primary); }
.coach-page.wrong-coach .old-answer { background:var(--color-secondary-bg); color:var(--color-text-regular); }
.coach-page.wrong-coach .message .rich-copy,
.coach-page.wrong-coach .message .rich-copy :deep(:is(h2,h3,h4)) { color:var(--color-text-primary); }
.coach-page.wrong-coach :is(.speaker,.voice-input-hint,.composer-preferences,.question-card p) { color:var(--color-text-secondary); }
.coach-page.wrong-coach :is(.coach-workspace .learning-panel,.page-status[role="alert"]) .primary { background:var(--color-secondary) !important; border-color:var(--color-secondary); color:var(--color-bg-card) !important; }
.coach-page.wrong-coach :is(.secondary,.quiet,.stage-continue) { color:var(--color-secondary-dark); }
.coach-page.wrong-coach :is(.coach-workspace .learning-panel,.page-status[role="alert"]) .primary:hover:not(:disabled) { filter:brightness(.92); }
.coach-page.wrong-coach :is(.coach-workspace .learning-panel,.page-status[role="alert"]) .primary:disabled { background:var(--color-border-light) !important; border-color:var(--color-border-light); color:var(--color-text-secondary) !important; opacity:1; }
.coach-page.wrong-coach :is(button,input,textarea,summary):focus-visible { outline-color:var(--color-secondary); }
.coach-page.wrong-coach .input-row:focus-within { border-color:var(--color-secondary); }
.coach-page.wrong-coach textarea::placeholder { color:var(--color-text-secondary); }
/* Opacity preserves pointer release and keyboard focus on the existing textarea. */
.composer > .input-row { padding-block: 4px; }
.composer.voice-recording { opacity: 0; }
</style>
