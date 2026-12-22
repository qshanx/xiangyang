<template>
  <PhotoSessionCoach v-if="photoSessionId" :key="photoSessionId" :session-id="photoSessionId" :wrong-question-id="id" />
  <main v-else class="coach-page wrong-coach question-learning-page" :style="{ height: viewportHeight + 'px' }" @keydown.esc="closeMobilePanels">
    <div class="coach-topbar" :inert="mobileSourceOpen">
      <header class="coach-header">
        <button class="secondary coach-back" :class="{ 'mobile-back-icon': !returnToToday }" type="button" :aria-label="returnToToday ? '返回今日安排' : '返回错题本'" @click="back">
          ← {{ returnToToday ? '今日安排' : '错题本' }}
        </button>
      </header>
      <button v-if="snapshot" ref="mobileStepButton" class="mobile-step-button quiet" type="button" :aria-expanded="mobileStepsOpen" aria-controls="wrong-coach-steps" @click="mobileStepsOpen=!mobileStepsOpen">{{currentStep.label}} · {{stepIndex+1}}/{{steps.length}}⌄</button>
      <button v-if="snapshot" ref="mobileSourceButton" class="mobile-source-button quiet" type="button" @click="openMobileSource">原题</button>
      <nav v-if="snapshot" id="wrong-coach-steps" class="phase-steps" :class="{'mobile-open':mobileStepsOpen}" aria-label="错题学习目录"><button v-for="(step,index) in steps" :key="step.phase" :class="{active:displayStage===step.phase}" :aria-current="displayStage===step.phase?'step':undefined" :disabled="controlling" @click="chooseMobileStage(step.phase)"><b>{{ index+1 }}</b>{{ step.label }}</button></nav>
    </div>
    <p v-if="loading" class="page-status" role="status">正在恢复学习记录…</p>
    <div v-else-if="!snapshot" class="page-status" role="alert">{{ error }} <button v-if="recoveryBatchId" class="primary" @click="router.push({path:'/student/photo-study',query:{batch:recoveryBatchId}})">返回本次上传，核对新版题目</button><button v-else class="primary" @click="load()">重新加载</button></div>
    <div v-else class="coach-workspace">
      <aside ref="sourceElement" class="source-panel question-content" :class="{'mobile-open':mobileSourceOpen}" :role="mobileSourceOpen?'dialog':undefined" :aria-modal="mobileSourceOpen||undefined" aria-label="原题" tabindex="-1" @keydown="sourceKeydown"><button type="button" class="mobile-source-close quiet" @click="closeMobilePanels">关闭原题</button><details :open="wideScreen||mobileSourceOpen"><summary>查看原题</summary><div class="source-content">
        <small>{{ snapshot.question.subject }}</small>
        <PhotoQuestionStem v-if="!isMobile" class="rich-copy source-title" :text="snapshot.question.title" />
        <div v-else class="rich-copy source-title" v-html="renderRichMarkdown(snapshot.question.title, false, { preserveQuestionNumbers: true })" />
        <div class="source-options"><div v-for="option in sourceHtml.options" :key="option.label"><strong>{{ option.label }}</strong><div class="rich-copy" v-html="option.html" /></div></div>
        <WrongQuestionSourceImage :key="id" :wrong-question-id="id" :has-source-image="snapshot.question.hasSourceImage" :diagram="snapshot.question.diagram" :optimize-upload="optimizeOriginalUpload" zoomable @viewer-closed="closeMobileSourceViewer" />
        <div class="old-answer">我当时的答案<div class="rich-copy" v-html="sourceHtml.answer" /></div>
      </div></details></aside>
      <section class="learning-panel" aria-label="同一教练对话" :inert="mobileSourceOpen">
        <div id="practice-history" v-coach-answers="!isMobile" ref="conversationElement" class="conversation" :class="{ 'coach-reading': !isMobile }" role="log" aria-label="学习对话" @scroll="trackScroll">
          <button v-if="mobilePractice && practiceStartIndex > 0" class="practice-history-toggle quiet" type="button" :aria-expanded="mobileHistoryOpen" aria-controls="practice-history" @click="togglePracticeHistory">{{mobileHistoryOpen?'收起讲解':'查看讲解'}}</button>
          <details v-if="mobilePractice && mapContent" class="practice-map-history"><summary>学习地图</summary><div class="rich-copy coach-prose" v-html="renderWrongReply(mapContent)" /></details>
          <article v-if="chat.stage==='guide'" class="message assistant learning-map" :data-status="mapReply?.status"><span class="coach-avatar" aria-hidden="true">AI</span><span class="speaker">AI 学习教练</span>
            <LearningMapSteps :entry-target="mapEntryTarget" v-if="mapContent" :content="mapContent" :storage-key="session.key + ':map-reading'" :steps="snapshot.learningMap?.steps" :disabled="busy || waitingForSavedReply || mapReply?.status==='streaming'" :load-steps="prepareMapSteps">
              <CoachAgentContent v-if="decodeCoachAgentUi(mapReply?.agentUi)?.presentations.length" :content="mapReply?.content || mapContent" :agent-ui="mapReply?.agentUi" :conversation="`wrong:${id}:${chat.sessionId}`" :disabled="agentUiDisabled" :submit="submitAgentAnswer"><template #text="{ text }"><div v-read-aloud="readAloudBinding(mapReadAloud)" class="rich-copy coach-prose" v-html="renderAgentText(text, mapReply?.status === 'streaming')" /></template></CoachAgentContent>
              <div v-else v-read-aloud="readAloudBinding(mapReadAloud)" class="rich-copy coach-prose" v-html="renderWrongReply(flowingCoachText(splitAiCoachMessage(mapContent).markdown), mapReply?.status === 'streaming')" />
            </LearningMapSteps>
            <CoachAgentContent v-else-if="decodeCoachAgentUi(mapReply?.agentUi)?.presentations.length" :content="mapReply?.content || mapContent" :agent-ui="mapReply?.agentUi" :conversation="`wrong:${id}:${chat.sessionId}`" :disabled="agentUiDisabled" :submit="submitAgentAnswer"><template #text="{ text }"><div v-read-aloud="readAloudBinding(mapReadAloud)" class="rich-copy coach-prose" v-html="renderAgentText(text, mapReply?.status === 'streaming')" /></template></CoachAgentContent>
            <WrongQuestionGeometryDiagram v-if="snapshot.learningMap?.diagram" :diagram="snapshot.learningMap.diagram" /><button v-if="canPrepareMapDiagram" class="secondary" :disabled="busy||drawingMapDiagram" @click="prepareMapDiagram">{{drawingMapDiagram?'正在补绘…':'补绘示意图'}}</button><button v-if="!mapContent&&!busy" class="secondary" @click="prepareMap">查看讲解</button><button v-if="mapReply?.status==='failed'||mapReply?.status==='stopped'" class="quiet" :disabled="busy" @click="prepareMap">继续生成学习地图</button></article>
          <div class="messages">
            <CoachHistoryRows :rows="visibleMessages" v-slot="{ row: message }">
              <article class="message" :class="[message.role, { 'question-content': message.role === 'assistant' && message.content.includes('[AI_COACH_QUESTION]') }]" :data-status="message.status" :data-message-id="message.id"><span v-if="message.role==='assistant'" class="coach-avatar" aria-hidden="true">AI</span><span v-if="message.role==='assistant'" class="speaker">AI 学习教练</span><CoachAgentContent v-if="message.role === 'assistant' && decodeCoachAgentUi(message.agentUi)?.presentations.length" :content="message.content" :agent-ui="message.agentUi" :conversation="`wrong:${id}:${chat.sessionId}`" :disabled="agentUiDisabled || message.stage !== chat.stage" :submit="submitAgentAnswer"><template #text="{ text }"><div class="rich-copy coach-prose" v-read-aloud="readAloudBinding(readAloudMessage(message))" v-html="renderAgentText(text, message.status === 'streaming', message)" /></template></CoachAgentContent><div v-else class="rich-copy" :class="{ 'coach-prose': message.role === 'assistant' }" v-read-aloud="readAloudBinding(readAloudMessage(message))" v-html="messageHtml(message)" /><section v-if="message.role==='assistant'&&message.status==='complete'&&questionFor(message)" class="question-card" aria-label="练习题卡">
 <PhotoQuestionStem v-if="!isMobile" class="rich-copy" :text="questionFor(message)!.stem" />
 <div v-else class="rich-copy" v-html="renderRichMarkdown(questionFor(message)!.stem)" />
 <CoachQuestionAnswer :question="questionFor(message)!" :model-value="cardAnswer(message)" @update:model-value="cardAnswers[message.id]=$event" :disabled="cardDisabled(message)" @submit="submitCard(message)" />
 <button class="primary" :disabled="cardDisabled(message)||cardAnswerUnchanged(message)||!isAiCoachAnswerComplete(questionFor(message)!,cardAnswer(message))" @click="submitCard(message)">{{busy ? '正在提交…' : '提交答案'}}</button>
 <p v-if="cardReceipt(message)" role="status">{{cardStatus(message)}}</p><p v-else-if="message.stage!==chat.stage">返回{{steps.find(s=>s.phase===message.stage)?.label}}后可继续作答。</p>
</section>
<section v-else-if="message.role==='assistant'&&message.status==='complete'&&openTaskFor(message)" class="question-card" aria-label="练习题卡">
  <CoachOpenAnswer :model-value="openCardAnswer(message)" :disabled="openCardDisabled(message)" @update:model-value="cardAnswers[message.id]=$event"><small v-if="pendingImage||hasPendingImage">下方已选解题图片会随本次作答提交，讨论草稿不会提交。</small></CoachOpenAnswer>
  <ElButton class="primary learning-action-button" native-type="button" :disabled="openCardDisabled(message)||(!openCardAnswer(message).trim()&&!pendingImage&&!hasPendingImage)" @click="submitOpenAnswer(message)">{{busy ? '正在提交…' : '提交答案'}}</ElButton>
  <p v-if="openCardReceipt(message)?.verdict==='correct'">已作答，批改见下方对话。</p>
</section>
<section v-else-if="message.role==='assistant'&&message.status==='complete'&&message.content.includes('[AI_COACH_QUESTION]')&&!cardContent(message).openQuestion" class="question-card" role="status">这道练习暂时没准备好，你可以继续和教练讨论。<ElButton class="quiet learning-action-button" native-type="button" :disabled="busy||waitingForSavedReply||controlling" @click="send('请围绕同一知识目标换一道练习。')">换一道练习</ElButton></section>
<WrongQuestionSourceImage v-if="message.imageId" :wrong-question-id="id" :coaching-image-id="message.imageId" /><div v-if="message.status==='failed'||message.status==='stopped'" class="incomplete">{{ message.status==='stopped'?'已暂停，内容已保留':'回复未完成，内容已保留' }}<button v-if="!hasCompletedReply(message)" class="quiet" :disabled="busy" @click="retry(message)">{{message.stage===chat.stage?'重新回复':'返回该步骤重试'}}</button></div></article>
            </CoachHistoryRows>
          </div>
          <details v-if="snapshot.messages.length>1"><summary>此前的学习记录</summary><WrongQuestionLearningHistory :wrong-question-id="id" legacy-only /></details>
          <p v-if="busy||waitingForSavedReply" class="thinking" role="status"><span class="reply-pulse" aria-hidden="true">●</span> {{ busy?(hasReply?'教练正在回复…':'教练正在看你的思路…'):'正在恢复回复…' }} {{ busy?elapsedSeconds+' 秒':'' }}</p>
          <p v-if="chat.completion" class="coaching-completed" role="status">本次辅导已结束</p>
          <p v-else-if="!nextStep" class="completion-hint" role="status">{{completionHint}}</p>
          <div class="mobile-stage-continue"><button v-if="nextStep" type="button" class="secondary" :disabled="controlling" @click="navigateStage(nextStep.phase)">继续下一步 →</button><ElButton v-else native-type="button" class="secondary learning-action-button" :disabled="busy||controlling||waitingForSavedReply||(!chat.completion&&!chat.canComplete)" @click="completeQuestion">{{ chat.completion ? '返回错题本' : '完成本题' }}</ElButton></div>
        </div>
        <p v-if="error" class="error-bar" role="alert">{{ error }} <button :disabled="busy" @click="load()">同步记录</button></p>
        <p v-if="imageRestoreFailed" class="error-bar" role="alert">待发送图片尚未恢复，未发送任何替代文字。请重新选择图片，或明确放弃后继续。<ElButton native-type="button" class="learning-action-button" data-testid="discard-unrestorable-image" :disabled="busy" @click="removeSelectedImage">放弃待发送图片</ElButton></p>
        <form class="composer" :class="{practice:chat.stage==='practice', 'voice-recording': voiceInputState === 'recording'}" @submit.prevent="send()" @paste="pasteImage" @dragover.prevent @drop.prevent="dropImage">
          <div class="stage-continue"><button v-if="nextStep" type="button" class="secondary" :disabled="controlling" @click="navigateStage(nextStep.phase)">继续下一步 →</button><ElButton v-else class="secondary learning-action-button" native-type="button" :disabled="busy||controlling||waitingForSavedReply||(!chat.completion&&!chat.canComplete)" @click="completeQuestion">{{ chat.completion ? '返回错题本' : '完成本题' }}</ElButton>
            <button v-if="!isMobile && visibleMessages.length" class="answer-jump" type="button"
              aria-label="回到最新消息" title="回到最新消息" @click="scroll(true)">↓</button>
          </div>
          <div v-if="isMobile||chat.stage==='practice'||hasReadAloudContent" id="wrong-coach-actions" class="quick-actions" :class="{'mobile-open':mobileMoreOpen,'mobile-read-aloud':chat.stage!=='practice'&&hasReadAloudContent}">
            <button class="mobile-upload quiet" type="button" :disabled="busy || voiceInputState !== 'idle'" @click="imageInput?.click()">上传解题过程</button>
            <span v-if="isMobile && mobileMoreOpen && voiceInputAvailable" class="voice-input-hint">按住输入框说话</span>
            <ReadAloudOptions v-if="hasReadAloudContent" :expanded="readAloudExpanded" :playback-rate="readAloudRate" @toggle="toggleReadAloudExtras" @toggle-slow="toggleReadAloudSlow" />
            <template v-if="chat.stage==='practice'"><button v-for="label in ['给点提示','简单一点','难一点','换一道']" :key="label" class="quiet" type="button" :disabled="busy||waitingForSavedReply||controlling" @click="send(label)">{{label==='换一道'?'再练一道':label}}</button><button class="quiet" type="button" @click="stop">暂停</button></template>
          </div>
          <div v-if="imagePreview" class="image-draft"><button class="preview-draft" type="button" aria-label="放大待发送图片" @click="draftViewer?.showModal()"><img :src="imagePreview" alt="待发送解题图片" /></button><button class="quiet" type="button" :disabled="busy || imagePreparing" @click="removeSelectedImage">移除图片</button><span v-if="imageOptimizing" role="status">正在优化图片…</span><ElButton v-if="imageOptimizationFailed" class="quiet learning-action-button" native-type="button" @click="acceptImage(pendingImage || undefined)">重试优化</ElButton></div>
          <div ref="mapEntryTarget" class="map-composer-actions" />
          <div class="input-row"><button class="mobile-more quiet" type="button" aria-label="更多学习操作" :aria-expanded="mobileMoreOpen" aria-controls="wrong-coach-actions" @click="mobileMoreOpen=!mobileMoreOpen">＋</button><button class="desktop-upload quiet" type="button" aria-label="上传解题过程" :disabled="busy || voiceInputState !== 'idle'" @click="imageInput?.click()">＋ 上传解题过程</button><input ref="imageInput" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="chooseImage" /><textarea ref="composerInput" v-model="input" @input="markDraftEdit" aria-label="给教练的消息" rows="1" :aria-invalid="draftTooLong" :aria-describedby="draftTooLong ? 'wrong-draft-limit' : undefined" :readonly="voiceInputState !== 'idle'" :aria-busy="voiceInputState !== 'idle'" :placeholder="voiceInputState === 'preparing' ? '正在准备麦克风…' : voiceInputState === 'recording' ? (voiceKeyboardHeld ? '正在听，松开空格结束' : '正在听，请松开结束') : voiceInputState === 'transcribing' ? '正在识别语音…' : voiceInputAvailable && !input.trim() ? '输入想法，' + voiceInput.holdHint : isMobile ? (chat.stage==='practice'?'有疑问？问问教练…':'输入你的想法…') : '说说你的想法，或上传解题过程…'" title="回车发送 · Shift+回车换行" @keydown="keydown" @pointerdown="beginVoiceInput" @pointerup="finishVoiceInput" @pointercancel="cancelVoiceInput" @keyup="voiceInput.keyup" @blur="voiceInput.cancelKeyboard" @compositionstart="voiceInput.cancelKeyboard" /><button v-if="busy||waitingForSavedReply" class="quiet" type="button" @click="stop">停止</button><button v-else class="primary" type="submit" :disabled="controlling || imagePreparing || imageOptimizationFailed || imageRestoreFailed || draftTooLong || voiceInputState !== 'idle' || (!input.trim()&&!pendingImage&&!hasPendingImage)">问教练</button></div>
          <p v-if="draftTooLong" id="wrong-draft-limit" class="draft-limit-error" role="alert">草稿超过 4000 字，请缩短后发送（当前 {{ input.length }} 字）。</p>
          <VoiceInputAvailability :status="voiceInput.availabilityStatus.value" @retry="voiceInput.refreshAvailability" />
          <p v-if="voiceInputAvailable && (voiceInputState === 'preparing' || voiceInputState === 'transcribing')" class="voice-input-hint" role="status">{{ voiceInputState === 'preparing' ? '正在准备麦克风…' : '正在识别语音…' }}</p>
        </form>
        <dialog ref="draftViewer" class="draft-viewer" @click="($event.target===draftViewer)&&draftViewer?.close()"><button type="button" @click="draftViewer?.close()">关闭预览</button><img v-if="imagePreview" :src="imagePreview" alt="待发送图片大图" /></dialog>
      </section>
    </div>
  </main>
  <VoiceRecordingFeedback v-if="voiceInputState === 'recording'" :keyboard-held="voiceKeyboardHeld" :anchor="composerInput" />
</template>
<script setup lang="ts">
import { useEnglishReadAloud } from '@/composables/useEnglishReadAloud'
import { desktopMessageHtml, vCoachAnswers } from './coachAnswerLayout'
import { ElButton, ElMessage } from 'element-plus'
import ReadAloudOptions from '@/components/ReadAloudOptions.vue'
import LearningMapSteps from '@/components/student/LearningMapSteps.vue'
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import request from '@/api/request'
import { beginPracticeTiming, trackProductEvent } from '@/modules/product-analytics'
import { createQuestionLearningSession, questionLearningSteps, questionLearningCompletionMessage, type LearningAction } from '@/modules/wrong-question-learning-session'
import { createWrongQuestionStream } from '@/modules/wrong-question-stream'
import { flowingCoachText, revealPracticeCard } from '@/utils/wrongCoachPresentation'
import { subscribeSessionEpoch } from '@/modules/auth-session'
import { useRequestElapsed } from '@/composables/useRequestElapsed'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { renderCoachMarkdown } from '@/utils/coachComponents'
import { useCoachComponents } from '@/composables/useCoachComponents'
import CoachQuestionAnswer from '@/components/student/CoachQuestionAnswer.vue'
import PhotoQuestionStem from '@/components/photo-study/PhotoQuestionStem.vue'
import CoachHistoryRows from './components/CoachHistoryRows.vue'
import CoachAgentContent from '@/components/student/CoachAgentContent.vue'
import { decodeCoachAgentUi, hasCoachPractice, applyCoachAgentUpdates, coachUiAnswerText, type CoachAgentUi, type CoachUiSubmission } from '@/modules/coach-agent-ui'
import CoachOpenAnswer from '@/components/student/CoachOpenAnswer.vue'
import { useVoiceInput } from '@/composables/useVoiceInput'
import VoiceRecordingFeedback from '@/components/VoiceRecordingFeedback.vue'
import VoiceInputAvailability from '@/components/VoiceInputAvailability.vue'
import { splitAiCoachMessage, findAiCoachSubmission, buildAiCoachAnswerMessage, parseAiCoachAnswer, parseAiCoachOpenTask, isAiCoachAnswerComplete } from '@/utils/aiCoachQuestion'
import WrongQuestionSourceImage from './components/WrongQuestionSourceImage.vue'
import WrongQuestionLearningHistory from './components/WrongQuestionLearningHistory.vue'
import { showCoachingCompletionFireworks } from './components/coaching-completion-fireworks'
import WrongQuestionGeometryDiagram from './components/WrongQuestionGeometryDiagram.vue'
import type { GeometryDiagram } from '@/modules/wrong-question-geometry'
import { preparePhotoUpload } from '@/modules/photo-upload-image'
import 'katex/dist/katex.min.css'
const mapEntryTarget = ref<HTMLElement | null>(null)
const PhotoSessionCoach = defineAsyncComponent(() => import('./PhotoSessionCoach.vue'))
const photoSessionId = ref('')
const recoveryBatchId = ref('')
// Keep simple option labels with their formula without changing saved teaching text.
function compactOptions(content:string){
 return content.replace(/(^|\n)([A-H][.、．])\s*\n+\s*(\${1,2})\s*([^$\n]+?)\s*\3/g, (_match, start, label, _delimiter, formula)=>`${start}${label} $${formula.trim()}$`)
}
type Phase = 'guide' | 'explain' | 'practice' | 'review'
type Message = { id:string; role:'user'|'assistant'; content:string; stage:Phase; status:'complete'|'streaming'|'stopped'|'failed'; requestId?:string; replyTo?:string; imageId?:number; agentUi?:CoachAgentUi; agentSubmission?:CoachUiSubmission }
type Chat = { sessionId:string; revision:number; stage:Phase; canComplete?:boolean; completion?:{completedAt:string}; messages:Message[]; drafts:Partial<Record<Phase,string>>; practiceSubmissions?:Array<{requestId?:string;questionId:string;questionMessageId:string;questionType:import('@/utils/aiCoachQuestion').AiCoachQuestion['type']|'open';answer:string;verdict:'correct'|'incorrect'|'unclear'}>; collection:{status:string; through:number; summary?:string; items?:Array<{id:string; questionQuote:string; answerQuote:string; reason:string; answerMessageId:string}>} }
type Snapshot = {wrongQuestionId:number; conversation:Chat; messages:Array<{role:string;content:string}>; learningMap?:{content:string;diagram?:GeometryDiagram;steps?:Array<{title:string;content:string}>}; question:{subject?:string;type?:string;title:string;userAnswer:string;hasSourceImage?:boolean;diagram?:GeometryDiagram;options:Array<{label:string;content:string}>}}
let analyticsOpened = false
const steps = questionLearningSteps
const mapPrompt='请直接生成这道原题的完整学习地图：先准确读出题目条件，再给出最终答案、关键知识、完整解题步骤、易错点和自检方法。数学推导写清楚；看不清原图时明确指出缺少的条件，不得换成其他题目。'
const mapRequestId=`learning-map-${Number(useRoute().params.id)}`
const mapUser=computed(()=>snapshot.value?.conversation.messages.find(m=>m.requestId===mapRequestId))
const mapReply=computed(()=>mapUser.value?snapshot.value?.conversation.messages.filter(m=>m.replyTo===mapUser.value?.id).at(-1):undefined)
const allVisibleMessages=computed(()=>chat.value.messages.filter(m=>!mapUser.value||m.id!==mapUser.value.id&&m.replyTo!==mapUser.value.id))
const isMobile=ref(window.innerWidth<=768),mobileHistoryOpen=ref(false)
// A desktop side panel can be narrow without losing desktop image handling.
const desktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
const optimizeOriginalUpload = computed(() => !isMobile.value || desktopPointer)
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
async function prepareMapSteps(){
 if(busy.value||waitingForSavedReply.value)return
 await session.perform(signal=>request.post(base+'/map',{},{signal,timeout:100000}),{complete(value){apply(value)}})
}
const cardAnswers=ref<Record<string,string>>({})
const activePracticeQuestion=computed(()=>snapshot.value&&chat.value.stage==='practice'?chat.value.messages.filter(m=>m.role==='assistant'&&m.stage==='practice'&&m.status==='complete'&&m.content.includes('[AI_COACH_QUESTION]')).at(-1):undefined)
const sourceHtml = computed(() => {
  const question = snapshot.value!.question
  return {
    options: (question.options || []).map(option => ({ label: option.label, html: renderRichMarkdown(option.content) })),
    answer: renderRichMarkdown(question.userAnswer),
  }
})
// Index this conversation only. A streaming reply becomes a card when it settles,
// so its individual text chunks need not reparse all the saved questions.
const desktopCards = computed(() => {
  type Card = ReturnType<typeof splitAiCoachMessage> & {
    task?: ReturnType<typeof parseAiCoachOpenTask>
    receipt?: NonNullable<Chat['practiceSubmissions']>[number]
    draft?: string
  }
  const cards = new Map<string, Card>()
  const latest = new Map<string, Card>()
  for (const message of chat.value.messages) {
    if (message.role === 'assistant') {
      if (message.status === 'streaming' || !message.content.includes('[AI_COACH_QUESTION]')) continue
      const card: Card = splitAiCoachMessage(message.content)
      if (card.openQuestion) card.task = parseAiCoachOpenTask(message.content)
      if (card.question) latest.set(card.question.id, card)
      cards.set(message.id, card)
      continue
    }
    if (String(message.id).startsWith('local-')) continue
    const answer = parseAiCoachAnswer(message.content)
    if (!answer) continue
    // The last explicit attempt wins. An unbound legacy answer belongs only
    // to the preceding card with that ID, and only its first attempt counts.
    const card = answer.questionMessageId ? cards.get(answer.questionMessageId) : latest.get(answer.questionId)
    if (card?.question?.id !== answer.questionId || card.question.type !== answer.questionType) continue
    if (answer.questionMessageId || card.draft === undefined) card.draft = answer.answer
  }
  for (const receipt of chat.value.practiceSubmissions || []) {
    const card = cards.get(receipt.questionMessageId)
    if (!card) continue
    const matches = receipt.questionType === 'open' ? card.task?.id === receipt.questionId
      : card.question?.id === receipt.questionId && card.question.type === receipt.questionType
    if (matches) card.receipt = receipt
  }
  return cards
})
function cardContent(message: Message): Partial<ReturnType<typeof splitAiCoachMessage>> {
  return isMobile.value ? splitAiCoachMessage(message.content) : desktopCards.value.get(message.id) || {}
}
function openTaskFor(message: Message) {
  return isMobile.value ? parseAiCoachOpenTask(message.content) : desktopCards.value.get(message.id)?.task
}
const activeOpenTask = computed(() => {
  const message = activePracticeQuestion.value
  if (!message) return
  const task = openTaskFor(message)
  if (!task) return
  const passed = isMobile.value
    ? chat.value.practiceSubmissions?.some(r => r.questionMessageId === message.id && r.verdict === 'correct')
    : openCardReceipt(message)?.verdict === 'correct'
  if (!passed) return { ...task, messageId: message.id }
})
function openCardReceipt(message: Message) {
  if (!isMobile.value) return desktopCards.value.get(message.id)?.receipt
  const task = openTaskFor(message)
  return task && [...(chat.value.practiceSubmissions || [])].reverse().find(r =>
    r.questionMessageId === message.id && r.questionId === task.id && r.questionType === 'open')
}
function openAnswerText(answer: string) {
  return answer === '我的作答见图片' ? '' : answer
}
function openCardAnswer(message: Message) {
  const receipt = openCardReceipt(message)
  if (!isMobile.value && receipt?.verdict === 'correct') return openAnswerText(receipt.answer)
  return cardAnswers.value[message.id] ?? receipt?.answer ?? ''
}
function openCardDisabled(message:Message){return activeOpenTask.value?.messageId!==message.id||imageRestoreFailed.value||imagePreparing.value||imageOptimizationFailed.value||busy.value||controlling.value||waitingForSavedReply.value||voiceInputState.value!=='idle'}
async function submitOpenAnswer(message:Message){const task=activeOpenTask.value;if(!task||openCardDisabled(message))return;const answer=openCardAnswer(message).trim()||(pendingImage.value||hasPendingImage.value?'我的作答见图片':'');if(!answer)return;const content=`我的作答：${answer}\n\n[AI_COACH_ANSWER]${JSON.stringify({questionId:task.id,questionMessageId:task.messageId,questionType:'open',answer})}[/AI_COACH_ANSWER]`;if(answer.length>2000||content.length>4000){error.value='本次作答过长，请缩短后提交。';return}await send(content)}
function questionFor(message:Message){return cardContent(message).question}
function cardReceipt(message:Message){
 if (!isMobile.value) return desktopCards.value.get(message.id)?.receipt
 const question=questionFor(message);return question?[...(chat.value.practiceSubmissions||[])].reverse().find(r=>r.questionMessageId===message.id&&r.questionId===question.id&&r.questionType===question.type):undefined}
function cardPassed(message:Message){return cardReceipt(message)?.verdict==='correct'}
function cardStatus(message:Message){
 const receipt=cardReceipt(message);if(!receipt)return '';if(receipt.verdict==='correct')return '本次作答已通过，批改见下方对话。'
 const result=receipt.verdict==='incorrect'?'本次作答未通过':'本次作答尚未确认通过'
 if(activePracticeQuestion.value?.id!==message.id)return result+'，批改见下方对话。'
 return result+(receipt.verdict==='incorrect'?'，请根据反馈修改答案或理由后再次提交。':'，请根据反馈补充后再次提交。')
}
function cardAnswer(message: Message) {
  const receipt = cardReceipt(message)
  const draft = cardAnswers.value[message.id]
  const answer = receipt?.verdict === 'correct' || activePracticeQuestion.value?.id !== message.id
    ? receipt?.answer ?? draft : draft ?? receipt?.answer
  if (answer !== undefined) return answer
  return (isMobile.value ? findAiCoachSubmission(chat.value.messages, message)?.answer
    : desktopCards.value.get(message.id)?.draft) ?? ''
}
function cardAnswerUnchanged(message:Message){const receipt=cardReceipt(message),retry=parseAiCoachAnswer(pendingRequest.value?.message||''),answer=cardAnswer(message).trim();return !!receipt&&!(pendingRequest.value?.stage===message.stage&&retry?.questionMessageId===message.id&&retry.questionId===questionFor(message)?.id&&retry.questionType===questionFor(message)?.type&&retry.answer.trim()===answer)&&answer===receipt.answer.trim()}
function cardDisabled(message:Message){return imageRestoreFailed.value||!!pendingRequest.value?.imagePending||busy.value||waitingForSavedReply.value||controlling.value||message.stage!==chat.value.stage||activePracticeQuestion.value?.id!==message.id||cardPassed(message)}
const completionHint=computed(()=>{
  const receipts=chat.value.practiceSubmissions||[]
  if(chat.value.canComplete)return '已有变式作答通过。你可以点「完成本题」结束本次辅导。'
  if(receipts.some(r=>r.verdict==='correct'))return '已保存通过的作答，完成状态尚未确认，请刷新记录后重试。'
  const current=activePracticeQuestion.value
  if(!current||(!questionFor(current)&&!openTaskFor(current))){
    return '先完成并答对一道变式题。请向教练请求一张变式题卡，聊天讨论不能替代正式作答。'
  }
  const receipt=cardReceipt(current)||openCardReceipt(current)
  if(!receipt)return receipts.length?'尚未取得整份作答通过的结果，请在当前题卡上作答并提交。':'先完成并答对一道变式题，请在当前题卡上作答并提交。'
  return receipt.verdict==='incorrect'
    ?'尚未取得整份作答通过的结果，请按反馈修改后重新提交。'
    :'尚未取得整份作答通过的结果，请补充作答后重新提交。'
})
async function submitCard(message:Message){const q=questionFor(message),answer=cardAnswer(message).trim();if(!q||!answer||!isAiCoachAnswerComplete(q,answer)||cardDisabled(message)||cardAnswerUnchanged(message))return;const content=buildAiCoachAnswerMessage(q,answer,message.id);if(answer.length>2000||content.length>4000){error.value='题卡答案过长，请缩短答案，详细过程可以在对话框补充。';return}await send(content,undefined,undefined,false)}
const agentUiDisabled=computed(()=>busy.value||waitingForSavedReply.value||controlling.value||imageRestoreFailed.value||!!pendingRequest.value?.imagePending||voiceInputState.value!=='idle')
function renderWrongReply(text: string, streaming = false, reply?: Message) {
  const autoLayout = !isMobile.value && (reply?.status === 'complete' || reply?.status === 'streaming') && reply.stage !== 'practice'
    && !reply.content.includes('[AI_COACH_QUESTION]')
  const input = reply?.replyTo && ((autoLayout && (!streaming || text.includes('<'))) || text.includes('[xy1-'))
    ? chat.value.messages.find(m => m.role === 'user' && m.id === reply.replyTo && m.stage === reply.stage)?.content : undefined
  return renderCoachMarkdown(text, {
    enabled: components.enabled.value && reply?.stage !== 'practice',
    allowData: reply?.stage === 'review' || reply?.stage === 'explain',
    streaming, input, autoLayout, agentUi: reply?.agentUi,
    fullReply: reply?.agentUi ? reply.content : undefined,
  })
}
function renderAgentText(text: string, streaming = false, reply?: Message) {
  return renderWrongReply(flowingCoachText(compactOptions(splitAiCoachMessage(text).markdown)), streaming, reply)
}
const messageHtml = desktopMessageHtml<Message>(() => !isMobile.value && !photoSessionId.value,
  message => message.role === 'assistant'
    ? renderAgentText(message.content, message.status === 'streaming', message)
    : renderRichMarkdown(splitAiCoachMessage(message.content).markdown))
async function submitAgentAnswer(submission:CoachUiSubmission){
 const presentation=chat.value.messages.flatMap(message=>decodeCoachAgentUi(message.agentUi)?.presentations||[]).find(item=>item.id===submission.presentationId)
 if(!presentation||agentUiDisabled.value)return
 const timing = beginPracticeTiming('wrong_coach')
 const ticket=session.capture()
 if(!await load(true,true))throw new Error('暂时无法同步回答记录，请重试。')
 if(!session.current(ticket)||agentUiDisabled.value) return
 const current=chat.value.messages.flatMap(message=>decodeCoachAgentUi(message.agentUi)?.presentations||[]).find(item=>item.id===submission.presentationId&&item.version===submission.version)
 if(!current)return
 if(current.submissions.some(receipt=>receipt.requestId===submission.requestId)){
  const user=chat.value.messages.find(message=>message.agentSubmission?.requestId===submission.requestId)
  const reply=user&&chat.value.messages.find(message=>message.replyTo===user.id&&message.status!=='complete')
  if(reply)await retry(reply)
  return
 }
 await send(coachUiAnswerText(current,submission),undefined,submission.requestId,false,submission,timing)
}
const wideScreen=window.matchMedia('(min-width:900px)').matches
const viewportHeight=ref(window.visualViewport?.height||window.innerHeight)
const mobileStepsOpen=ref(false),mobileSourceOpen=ref(false),mobileMoreOpen=ref(false)
const mobileStepButton=ref<HTMLButtonElement|null>(null),mobileSourceButton=ref<HTMLButtonElement|null>(null)
async function openMobileSource(){mobileStepsOpen.value=false;mobileSourceOpen.value=true;await nextTick();sourceElement.value?.focus()}
async function closeMobilePanels(){
 const trigger=mobileSourceOpen.value?mobileSourceButton.value:mobileStepsOpen.value?mobileStepButton.value:null
 mobileStepsOpen.value=false;mobileSourceOpen.value=false;mobileMoreOpen.value=false
 if(trigger){await nextTick();trigger.focus()}
}
function closeMobileSourceViewer(){if(!optimizeOriginalUpload.value&&mobileSourceOpen.value)void closeMobilePanels()}
function chooseMobileStage(stage:Phase){mobileStepsOpen.value=false;void navigateStage(stage)}
function sourceKeydown(event:KeyboardEvent){if(!mobileSourceOpen.value||event.key!=='Tab')return;const items=Array.from(sourceElement.value?.querySelectorAll<HTMLElement>('button:not(:disabled),summary,[tabindex="0"]')||[]).filter(el=>el.getClientRects().length);const first=items[0],last=items.at(-1);if(event.shiftKey&&(document.activeElement===first||document.activeElement===sourceElement.value)){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}}
function resizeViewport(){viewportHeight.value=window.visualViewport?.height||window.innerHeight;isMobile.value=window.innerWidth<=768;if(window.innerWidth>768)closeMobilePanels()}
const route=useRoute(),router=useRouter(),id=Number(route.params.id),base=`/student/wrong-questions/${id}/coaching`
const returnToToday = computed(() => isMobile.value && route.query.from === 'today')
const session = createQuestionLearningSession({kind:'wrong-question',id})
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
    markDraftEdit()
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
const components = useCoachComponents('wrong', () => !!snapshot.value && !photoSessionId.value)
const chat=computed(()=>snapshot.value!.conversation),displayStage=computed(()=>chat.value.stage==='review'?'practice':chat.value.stage),stepIndex=computed(()=>steps.findIndex(s=>s.phase===displayStage.value)),currentStep=computed(()=>steps[stepIndex.value]!),nextStep=computed(()=>steps[stepIndex.value+1])
const mapReadAloud = computed(() => ({
  id: snapshot.value?.learningMap?.content ? 'learning-map' : 'message:' + (mapReply.value?.id || ''),
  content: mapContent.value, role: 'assistant' as const,
  streaming: !snapshot.value?.learningMap?.content && mapReply.value?.status !== 'complete',
}))
const { vReadAloud, readAloudBlocksFor, readAloudBlocksFailedFor, readAloudExpanded, hasReadAloudContent, toggleReadAloudExtras, readAloudRate, toggleReadAloudSlow } = useEnglishReadAloud({
  scope: () => `/student/wrong-questions/${id}`,
  sourceType: 'wrong_question', sourceRef: id => id, blockPath: () => '/read-aloud-blocks',
  stableDesktop: () => !isMobile.value && !photoSessionId.value,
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
const imagePreparing=ref(false), imageOptimizing=ref(false), imageOptimizationFailed=ref(false), imageRestoreFailed=ref(false)
const replyStream=createWrongQuestionStream(`${(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/$/,'')}${base}/action/stream`,
  async (url, init) => globalThis.fetch(url, { ...init, headers: { ...init?.headers, ...await components.headers(!isMobile.value) } }), metric=>{
 const token=localStorage.getItem('xy-token')||localStorage.getItem('token')||sessionStorage.getItem('xy-token')||''
 void fetch(`${(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/$/,'')}${base}/latency`,{method:'POST',keepalive:true,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(metric)}).catch(()=>{})
})
let disposed=false,followBottom=true,uploadRequestId='',savedImageId:number|undefined,poll:ReturnType<typeof setInterval>|undefined
cardAnswers.value=session.readCards()
watch(cardAnswers,value=>session.saveCards(value),{deep:true,flush:'sync'})
type PendingSend={requestId:string;message:string;stage:Phase;imageId?:number;imagePending?:boolean;restoredDraft?:boolean}
const pendingRequest = shallowRef<PendingSend | null>(session.pending())
function keepPending(value:PendingSend|null){
 // Rehydrating an image or retrying the same request must preserve draft ownership.
 if(value && value.restoredDraft===undefined && pendingRequest.value?.requestId===value.requestId
    && pendingRequest.value.stage===value.stage && pendingRequest.value.message===value.message)value.restoredDraft=pendingRequest.value.restoredDraft
 pendingRequest.value = value
 session.keepPending(value)
}
const hasPendingImage = computed(() => !!pendingRequest.value?.imageId)
const waitingForSavedReply=computed(()=>snapshot.value?.conversation.messages.some(m=>m.status==='streaming'))
function composerDraft(value:string){
 // Structured card answers belong to cardAnswers/PendingSend, not the chat
 // draft. Their visible display can differ from compound wire encoding.
 return parseAiCoachAnswer(value)?'':value
}
function apply(value:any){
 const unsavedUser=pendingRequest.value&&snapshot.value?chat.value.messages.find(m=>m.role==='user'&&m.id==='local-'+pendingRequest.value!.requestId):undefined
 const unsavedReply=unsavedUser?chat.value.messages.find(m=>m.role==='assistant'&&m.replyTo===unsavedUser.id&&(m.status==='failed'||m.status==='stopped')):undefined
 const accepted=session.accept((value.data||value) as Snapshot)
 if(!accepted)return
 snapshot.value=accepted
 // Readback may precede server acceptance. Retain this pending local retry
 // across both manual refresh and polling until a durable request replaces it.
 if(unsavedUser&&unsavedReply&&!chat.value.messages.some(m=>m.role==='user'&&m.requestId===unsavedUser.requestId))chat.value.messages.push(unsavedUser,unsavedReply)
 restoreOpenAnswers()
 return true
}
function restoreOpenAnswers() {
  // Pending first, then newest saved answers. Never replace a local edit.
  const answers = [pendingRequest.value?.message || '', ...chat.value.messages
    .filter(m => m.role === 'user').reverse().map(m => m.content)]
  let drafts = cardAnswers.value
  for (const content of answers) {
    const previous = parseAiCoachAnswer(content)
    if (previous?.questionType !== 'open' || !previous.questionMessageId) continue
    const id = previous.questionMessageId
    if (Object.prototype.hasOwnProperty.call(drafts, id)) continue
    const task = isMobile.value
      ? chat.value.messages.find(m => m.id === id && m.role === 'assistant')
      : undefined
    const targetId = isMobile.value ? task && parseAiCoachOpenTask(task.content)?.id : desktopCards.value.get(id)?.task?.id
    if (targetId !== previous.questionId) continue
    // Commit the desktop batch once. The synchronous draft watcher persists each edit.
    if (!isMobile.value && drafts === cardAnswers.value) drafts = { ...drafts }
    drafts[id] = openAnswerText(previous.answer)
  }
  if (drafts !== cardAnswers.value) cardAnswers.value = drafts
}
async function prepareMapDiagram(){
 if(!canPrepareMapDiagram.value||drawingMapDiagram.value||busy.value)return
 drawingMapDiagram.value=true;error.value=''
 try{apply(await request.post(base+'/map/diagram'));await scroll(true)}
 catch(e:any){error.value=e?.response?.data?.message||'示意图暂时无法补绘，请稍后重试。'}
 finally{drawingMapDiagram.value=false}
}
function trackScroll(){const el=conversationElement.value;if(el)followBottom=el.scrollHeight-el.scrollTop-el.clientHeight<100}
function revealGuideReply(log: HTMLElement, reply: Message) {
  const row = log.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(reply.id)}"]`)
  if (!row) return
  const align = () => {
    log.scrollTop += row.getBoundingClientRect().top - log.getBoundingClientRect().top - 12
  }
  align()
  // Formula fonts can rewrap the reply after its first layout. Respect a reader who has scrolled away.
  if (document.fonts.status !== 'loading') return
  const top = log.scrollTop
  void document.fonts.ready.then(() => {
    if (!row.isConnected || isMobile.value || log !== conversationElement.value || Math.abs(log.scrollTop - top) > 1) return
    if (chat.value.stage === 'guide' && visibleMessages.value.at(-1)?.id === reply.id) align()
  })
}
function practiceCard(log: HTMLElement, exercise: Message) {
  return log.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(exercise.id)}"] .question-card`)
}

// A delayed grant may expand earlier answers. Preserve the visible exercise's
// position without pulling a student reading history back to the bottom.
watch(components.enabled, async () => {
  const log = conversationElement.value, exercise = activePracticeQuestion.value
  if (!log || isMobile.value || !exercise || chat.value.completion || cardReceipt(exercise) || openCardReceipt(exercise)) return
  const card = practiceCard(log, exercise)
  if (!card) return
  const before = card.getBoundingClientRect(), clip = log.getBoundingClientRect()
  if (before.top >= clip.bottom || before.bottom <= clip.top) return
  await nextTick()
  if (card.isConnected && exercise.id === activePracticeQuestion.value?.id) {
    log.scrollTop += card.getBoundingClientRect().top - before.top
  }
})
async function scroll(force=false, exercise?:Message){
 await nextTick()
 const log=conversationElement.value
 if(!log||(!force&&!followBottom))return
 if(!isMobile.value&&exercise&&exercise.id===activePracticeQuestion.value?.id&&!chat.value.completion
    &&!cardReceipt(exercise)&&!openCardReceipt(exercise)){
  const card=practiceCard(log,exercise)
  if(card){
   revealPracticeCard(log,card)
   return
  }
 }
 log.scrollTop=mobilePractice.value&&!mobileHistoryOpen.value&&(force||visibleMessages.value.length===1)?0:log.scrollHeight
}
function remember(){if(snapshot.value)session.remember(chat.value.stage,input.value)}
watch(input,()=>{
 voiceDraftRevision.value++
 remember()
 // Desktop already measures once after Vue has written the new draft.
 if(!isMobile.value)return
 const el=composerInput.value
 if(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,140)+'px'}
},{flush:'sync'})
let wakeReading=false, authorized=true
let activeRequest='', failedSendError='', nextChangeAt=0
let wakeChecks:{requestId:string;remaining:number}|undefined
function markDraftEdit(){
 if(pendingRequest.value && pendingRequest.value.stage===snapshot.value?.conversation.stage && pendingRequest.value.restoredDraft!==false)
  keepPending({...pendingRequest.value,restoredDraft:false})
}
let firstReadRetry:ReturnType<typeof setTimeout>|undefined, firstReadFailures=0
const changeInterval=450
const changesExercise=(message:string)=>message==='换一道'||message==='请围绕同一知识目标换一道练习。'
function confirmedReply(record:Chat, pending:PendingSend) {
 if (pending.imagePending) return false
 const student=record.messages.find(m=>m.role==='user' && m.status==='complete' && m.stage===pending.stage
   && m.requestId===pending.requestId && m.id!=='local-'+pending.requestId
   && m.content===pending.message.trim() && m.imageId===pending.imageId)
 if (!student) return false
 // Some saved evaluations have no replyTo. A matching receipt also settles a
 // rejected or unclear answer, without making it eligible for completion.
 const answer=pending.stage==='practice' ? parseAiCoachAnswer(pending.message) : undefined
 if(answer?.questionMessageId && record.practiceSubmissions?.some(receipt=>
   receipt.requestId===pending.requestId && receipt.questionMessageId===answer.questionMessageId
   && receipt.questionId===answer.questionId && receipt.questionType===answer.questionType
   && receipt.answer===answer.answer && ['correct','incorrect','unclear'].includes(receipt.verdict)))return true
 const last=record.messages.filter(m=>m.role==='assistant' && m.replyTo===student.id).at(-1)
 return last?.status==='complete' && last.stage===pending.stage
}
function finishSend(pending:PendingSend) {
 // Only remove our own optimistic rollback. A student can retype the identical question.
 if(pending.restoredDraft && session.draft(pending.stage).trim()===pending.message){
  session.remember(pending.stage,'')
  if(chat.value.stage===pending.stage && input.value.trim()===pending.message)input.value=''
 }
 if (changesExercise(pending.message)) nextChangeAt=performance.now()+changeInterval
 if (pending.imageId) {
  void session.clearIntent()
  if (savedImageId===pending.imageId) clearImage()
 }
 keepPending(null)
 if (error.value===failedSendError) error.value=''
}
async function load(silent=false,allowBusy=false){
 let synchronized=false
 if(!silent)loading.value=!snapshot.value
 clearTimeout(firstReadRetry)
 await session.perform(signal=>request.get(base,{signal,params:{agentUiVersion:2},timeout:silent?6000:12000}),{
  async complete(value){
   if(silent&&!allowBusy&&controlling.value)return
   const resolved:any=(value as any).data||value
   if(resolved.wrongQuestionId===id&&typeof resolved.sessionId==='string'&&/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(resolved.sessionId)){photoSessionId.value=resolved.sessionId;return}
   if(snapshot.value&&resolved.conversation?.sessionId!==chat.value.sessionId)return
   const completed=pendingRequest.value && confirmedReply(resolved.conversation,pendingRequest.value) ? pendingRequest.value : null
   // A wake-up read may overtake a stalled stream. Never replace live deltas with partial history.
   const stalled=busy.value&&!allowBusy
   if(stalled&&(!completed||completed.requestId!==activeRequest))return
   const previousStage=snapshot.value?.conversation.stage
   const previousRevision=snapshot.value?.conversation.revision
   const previousQuestion=activePracticeQuestion.value?.id
   if(previousStage)remember()
   if(!apply(value))return
   if(completed)finishSend(completed)
   if(stalled){session.stop();replyStream.cancel();busy.value=false}
   synchronized=true
   if(!analyticsOpened){analyticsOpened=true;trackProductEvent('wrong_book','coaching_opened',id)}
   if(!silent||previousStage!==chat.value.stage){
    input.value=composerDraft(session.draft(chat.value.stage,chat.value.drafts[chat.value.stage]??''))
    if(!input.value&&pendingRequest.value?.stage===chat.value.stage&&pendingRequest.value.restoredDraft!==false
       &&!changesExercise(pendingRequest.value.message)&&!chat.value.messages.some(m=>m.requestId===pendingRequest.value?.requestId)){
     input.value=composerDraft(pendingRequest.value.message)
     if(input.value)keepPending({...pendingRequest.value,restoredDraft:true})
    }
    error.value='';followBottom=true
   }
   if(!isMobile.value&&chat.value.stage==='guide'){
    if(silent&&previousRevision===chat.value.revision&&!completed)return
    const reply=visibleMessages.value.at(-1)
    if(!previousStage&&reply?.stage==='guide'&&reply.role==='assistant'&&reply.status==='complete'&&reply.replyTo){
     // Mount the log before measuring. Show the start of a long reply, not just its last line.
     loading.value=false
     await nextTick()
     if(conversationElement.value)revealGuideReply(conversationElement.value,reply)
     return
    }
   }
   if(!isMobile.value&&chat.value.stage==='practice'&&!chat.value.completion){
    // The initial placeholder must give way to the log before measuring the card.
    if(!previousStage)loading.value=false
    if(silent&&previousRevision===chat.value.revision&&!completed)return
   }
   const current=activePracticeQuestion.value
   await scroll(!silent, !silent || previousQuestion!==current?.id ? current : undefined)
  },
  failed(e){
   if(!silent)error.value=e?.response?.data?.message||'学习记录暂时无法读取，请重试。'
   const status=e?.response?.status
   if(!snapshot.value&&e?.isAxiosError&&(!status||status===408||status>=500)&&firstReadFailures<3){
    firstReadRetry=setTimeout(refreshProgress,500*2**firstReadFailures++)
   }
  },
  settled(){if(!disposed)loading.value=false},
 })
 return synchronized
}
async function refreshProgress(){
 if(disposed||!authorized||photoSessionId.value||loading.value||controlling.value||wakeReading||document.hidden||!navigator.onLine)return
 if(busy.value){
  if(!wakeChecks||pendingRequest.value?.requestId!==activeRequest||wakeChecks.requestId!==activeRequest||!wakeChecks.remaining)return
  wakeChecks.remaining--
 }
 wakeReading=true
 try{await load(!!snapshot.value)}finally{wakeReading=false}
}
function onWake(){
 if(document.hidden||!navigator.onLine)return
 // Follow only the stream that was active on return, within its 105 s timeout.
 if(busy.value&&pendingRequest.value?.requestId===activeRequest)wakeChecks={requestId:activeRequest,remaining:21}
 void refreshProgress()
}
function onPageShow(event:PageTransitionEvent){if(event.persisted)onWake()}
async function control(action:LearningAction,targetStage?:Phase){if(!snapshot.value||controlling.value)return false;controlling.value=true;const ticket=session.capture();try{const response=await request.post(base+'/action',{...session.command(action,input.value,{targetStage}),agentUiVersion:2});if(!session.current(ticket))return false;apply(response);return true}catch(e:any){if(!disposed)error.value=e?.response?.data?.message||'操作未保存，请重试。';return false}finally{controlling.value=false}}
function abort(){session.stop();replyStream.cancel();busy.value=false;for(const message of snapshot.value?.conversation.messages||[])if(message.status==='streaming')message.status='stopped'}
async function navigateStage(stage:Phase){
 if(!snapshot.value||controlling.value||stage===chat.value.stage)return
 const timing = stage === 'practice' ? beginPracticeTiming('wrong_coach') : undefined
 voiceInput.cancel();remember();abort()
 if(await control('enter',stage)){
  input.value=composerDraft(session.draft(stage,chat.value.drafts[stage]??''));error.value=''
  const opening=session.entryMessage(stage);if(opening)await send(opening, undefined, undefined, true, undefined, timing)
  else if(!isMobile.value&&stage==='practice'&&activePracticeQuestion.value)await scroll(true,activePracticeQuestion.value)
 }
}
async function stop(){remember();abort();await control('stop')}
function bookReturnPath(){const value=route.query.returnTo;return typeof value==='string'&&/^\/student\/wrong-book(?:\?[^#]*)?$/.test(value)?value:'/student/wrong-book'}
async function completeQuestion(){
 if(!snapshot.value||busy.value||controlling.value||waitingForSavedReply.value||voiceInputState.value!=='idle')return
 if(chat.value.completion){await router.push(bookReturnPath());return}
 if(!chat.value.canComplete){error.value='先完成并答对一道变式题';return}
 remember();controlling.value=true;error.value=''
 await session.perform(signal=>request.post(base+'/action',{...session.completionCommand(),agentUiVersion:2},{signal}),{async complete(value){apply(value);if(!chat.value.completion)throw new Error('完成状态尚未确认，请同步记录后重试。');session.clearCompletion();if(await router.push(bookReturnPath())||router.currentRoute.value.path!=='/student/wrong-book')return;ElMessage({message:questionLearningCompletionMessage,type:'success',duration:7000,showClose:true,customClass:'coaching-completion-feedback',appendTo:document.querySelector<HTMLElement>('[data-student-garden]')||document.body});showCoachingCompletionFireworks()},failed(e){if([400,409].includes(e?.response?.status))session.clearCompletion();error.value=e?.response?.data?.message||e?.message||'完成状态未保存，请重试。'},settled(){controlling.value=false}})
}
async function back() {
  const target = returnToToday.value ? '/student/dashboard#today-learning' : bookReturnPath()
  if (snapshot.value) {
    remember()
    abort()
    if (!await control('end')) return
  }
  await router.push(target)
}
async function acceptImage(file?:File){
 if(!file||busy.value||waitingForSavedReply.value||imagePreparing.value)return
 const ticket=session.capture();imagePreparing.value=true
 try{await session.clearIntent();if(!session.current(ticket))return;clearImage();keepPending(null);imageRestoreFailed.value=false;pendingImage.value=file;imagePreview.value=URL.createObjectURL(file);imageOptimizing.value=false;error.value='';const prepared=await preparePhotoUpload(file,()=>{imageOptimizing.value=true});if(!session.current(ticket)||pendingImage.value!==file)return;URL.revokeObjectURL(imagePreview.value);pendingImage.value=prepared;imagePreview.value=URL.createObjectURL(prepared);uploadRequestId=crypto.randomUUID()}
 catch(cause){if(!disposed){imageOptimizationFailed.value=true;error.value=cause instanceof Error?cause.message:'图片未准备好，请裁剪、重拍或分图上传。'}}
 finally{imagePreparing.value=false;imageOptimizing.value=false}
}
function chooseImage(event:Event){acceptImage((event.target as HTMLInputElement).files?.[0])}
function pasteImage(event:ClipboardEvent){const file=Array.from(event.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'));if(file){event.preventDefault();acceptImage(file)}}
function dropImage(event:DragEvent){acceptImage(event.dataTransfer?.files?.[0])}
async function resizeComposer(){await nextTick();const el=composerInput.value;if(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,160)+'px'}}
watch(input,resizeComposer,{flush:'post'})
function removeSelectedImage(){try{void session.clearIntent();clearImage();keepPending(null);imageRestoreFailed.value=false;error.value=''}catch{error.value='图片重试记录尚未清除，请恢复浏览器本地存储后重试。'}}
function clearImage(){draftViewer.value?.close();if(imagePreview.value)URL.revokeObjectURL(imagePreview.value);imagePreview.value='';pendingImage.value=null;imageOptimizationFailed.value=false;savedImageId=undefined;uploadRequestId='';if(imageInput.value)imageInput.value.value=''}
function keydown(event:KeyboardEvent){if(voiceInput.keydown(event,!busy.value&&!waitingForSavedReply.value&&!controlling.value))return;if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();void send()}}
const completedReplyTargets=computed(()=>{
 const targets=new Set<string>()
 for(const m of chat.value.messages)if(m.role==='assistant'&&m.status==='complete'&&m.replyTo)targets.add(m.replyTo)
 return targets
})
function hasCompletedReply(message:Message){
 return !isMobile.value&&!!message.replyTo&&completedReplyTargets.value.has(message.replyTo)
}
async function retry(message:Message){
 const user=chat.value.messages.find(m=>m.id===message.replyTo)
 if(!user||hasCompletedReply(message))return
 if(user.stage!==chat.value.stage){await navigateStage(user.stage);if(!snapshot.value||chat.value.stage!==user.stage||hasCompletedReply(message))return}
 // A disconnect before "accepted" leaves only the optimistic user message, without imageId.
 const pendingImageRetry=pendingRequest.value&&pendingRequest.value.requestId===user.requestId&&(pendingRequest.value.imagePending||pendingRequest.value.imageId)
 await send(user.content,user,undefined,user.imageId!==undefined||!!pendingImageRetry,user.agentSubmission)
}
async function uploadAttachment(signal:AbortSignal,requestId:string,message:string,stage:Phase){
 const file=pendingImage.value;if(!file)return undefined
 const form=new FormData();form.append('file',file);form.append('mode','conversation');form.append('requestId',uploadRequestId);form.append('sendRequestId',requestId);form.append('stage',stage);form.append('message',message)
 try{if(!await session.persistIntent({path:'/image',body:form,stream:true}))throw new Error('图片尚未保存')}
 catch{throw new Error('本浏览器暂时无法保存图片重试记录，图片与说明仍保留。请保留当前页面，释放存储空间后重试。')}
 signal.throwIfAborted()
 const upload=new FormData();upload.append('file',file);upload.append('mode','conversation');upload.append('requestId',uploadRequestId)
 const response:any=await request.post(base+'/image',upload,{headers:{'Content-Type':'multipart/form-data'},signal});signal.throwIfAborted()
 const imageId=(response.data||response).imageId
 if(!Number.isSafeInteger(imageId)||imageId<=0)throw new Error('图片上传尚未确认，请重试。')
 return imageId as number
}
async function send(quick?:string,replay?:Message,stableRequestId?:string,includeImage=true,agentSubmission?:CoachUiSubmission,entryTiming?:ReturnType<typeof beginPracticeTiming>){
 if(!snapshot.value||busy.value||controlling.value||waitingForSavedReply.value||imagePreparing.value||imageOptimizationFailed.value||imageRestoreFailed.value||voiceInputState.value!=='idle')return
 if(pendingRequest.value?.imagePending&&pendingRequest.value.stage!==chat.value.stage){error.value='请回到原阶段重试待发送图片，或明确移除后继续。';return}
 const text=quick??input.value.trim();if(!text&&includeImage&&!pendingImage.value&&!replay?.imageId&&!(pendingRequest.value?.stage===chat.value.stage&&pendingRequest.value.imageId))return
 if((quick===undefined&&draftTooLong.value)||(!agentSubmission&&text.length>4000))return
 if(!replay&&quick&&changesExercise(quick)){
  if(pendingRequest.value?.imagePending||pendingRequest.value?.imageId){
   failedSendError=error.value='上次带图提问尚未确认，请先同步记录或重试原提问。'
   return
  }
  includeImage=false
  const now=performance.now()
  const repeated=now<nextChangeAt
  nextChangeAt=now+changeInterval
  if(repeated)return
 }
 const stage=chat.value.stage,requestId=stableRequestId||replay?.requestId||(quick===mapPrompt?mapRequestId:undefined)||(pendingRequest.value?.message===text&&pendingRequest.value.stage===stage?pendingRequest.value.requestId:crypto.randomUUID())
 activeRequest=requestId
 const previousQuestion=activePracticeQuestion.value?.id
 wakeChecks=undefined
 busy.value=true;hasReply.value=false;error.value='';followBottom=true
 let accepted=false,userId=replay?.id||'local-'+requestId,assistantId='reply-'+requestId
 const retainedDraft=input.value,retainedImageId=includeImage?(replay?.imageId??(pendingRequest.value?.requestId===requestId?pendingRequest.value.imageId:undefined)):undefined
 if(!agentSubmission)keepPending({requestId,message:text,stage,...(retainedImageId?{imageId:retainedImageId}:includeImage&&pendingImage.value?{imagePending:true}:{})})
 const retainedUser=chat.value.messages.find(m=>m.role==='user'&&m.requestId===requestId)
 const timing = replay || retainedUser ? undefined : entryTiming ?? beginPracticeTiming('wrong_coach')
 if(retainedUser)userId=retainedUser.id
 if(!replay){if(!retainedUser)chat.value.messages.push({id:userId,role:'user',content:text,stage,status:'complete',requestId,...(agentSubmission?{agentSubmission}:{})});if(quick===undefined){input.value='';session.remember(stage,'')}}
 const retainedReply=chat.value.messages.find(m=>m.id===assistantId)
 if(retainedReply){retainedReply.content='';retainedReply.status='streaming'}
 else chat.value.messages.push({id:assistantId,role:'assistant',content:'',stage,status:'streaming',replyTo:userId})
 const sentDraftRevision=voiceDraftRevision.value
 await session.perform(async (signal,publish)=>{
  const cancel=()=>replyStream.cancel();signal.addEventListener('abort',cancel,{once:true})
  try{await scroll();signal.throwIfAborted();return await replyStream.run(async signal=>{
   let imageId=includeImage?(replay?.imageId??(pendingRequest.value?.requestId===requestId?pendingRequest.value.imageId:undefined)??savedImageId):undefined
   if(includeImage&&pendingImage.value&&!imageId)imageId=await uploadAttachment(signal,requestId,text,stage)
   signal.throwIfAborted()
   const body={...session.command('send',agentSubmission?'我的回答已通过卡片提交。':text,{stage,requestId,...(imageId?{imageId}:{})}),agentUiVersion:2,...(agentSubmission?{agentSubmission}:{})}
   if(imageId){
    // Replace multipart only after action metadata commits, also when an
    // explicit caption edit reuses an already confirmed imageId.
    try{if(!await session.persistIntent({path:'/action',body,stream:true}))throw new Error('发送记录尚未保存')}
    catch{throw new Error('图片发送记录尚未保存，原图与说明仍保留，请重试。')}
    signal.throwIfAborted();savedImageId=imageId
   }
   if(!agentSubmission)keepPending({requestId,message:text,stage,...(imageId?{imageId}:{})})
   return body
  },publish)}finally{signal.removeEventListener('abort',cancel)}
 },{replace:true,progress:({event,value}:any)=>{
   if(event==='accepted'){accepted=true;snapshot.value!.conversation=value.conversation;const message=chat.value.messages.filter(m=>m.role==='user'&&m.requestId===requestId).at(-1);userId=message?.id||userId;assistantId=chat.value.messages.filter(m=>m.replyTo===userId).at(-1)?.id||assistantId;if(includeImage)clearImage()}
   if(event==='delta'){const message=chat.value.messages.find(m=>m.id===assistantId);if(message){message.content+=value.content;hasReply.value=true}}
   if(event==='agent_ui'){applyCoachAgentUpdates(chat.value.messages,value.agentUiUpdates);const message=chat.value.messages.find(m=>m.id===assistantId);if(message){message.agentUi=value.agentUi;hasReply.value=true}}
   void scroll()
  },async complete(completed){
   apply(completed)
   if (timing) {
    const reply = chat.value.messages.find(message => message.id === assistantId && message.status === 'complete')
    const graded = chat.value.practiceSubmissions?.some(receipt => receipt.requestId === requestId)
    const generated = reply && ((stage === 'practice' && (questionFor(reply) || parseAiCoachOpenTask(reply.content))) || hasCoachPractice(reply.agentUi))
    if (graded || generated) {
     void nextTick(() => { if (!disposed) timing(graded ? 'practice_feedback_ready' : 'practice_question_ready') })
    }
   }
   if(!agentSubmission&&pendingRequest.value&&pendingRequest.value.requestId===requestId&&confirmedReply(chat.value,pendingRequest.value))finishSend(pendingRequest.value)
  },async failed(e){
   const message=chat.value.messages.find(m=>m.id===assistantId)
   if(message)message.status='failed'
   failedSendError=error.value=/NetworkError|Failed to fetch|Load failed|fetch resource/i.test(e.message||'')?'网络连接中断，当前作答已保留，请同步记录后重试。':e.message||'回复未完成，请重试'
   if(!accepted&&!replay&&!agentSubmission&&voiceDraftRevision.value===sentDraftRevision){
    input.value=composerDraft(retainedDraft||(changesExercise(text)?'':text))
    if(quick===undefined&&input.value&&pendingRequest.value?.requestId===requestId)keepPending({...pendingRequest.value,restoredDraft:true})
   }
   await load(true,true)
  },async settled(){
   busy.value=false
   const current=activePracticeQuestion.value
   await scroll(false, previousQuestion!==current?.id ? current : undefined)
  }})
}
async function restoreAttachment(){
 try{const intent=await session.restoreIntent();if(disposed)return;if(intent?.body instanceof FormData){const form=intent.body,file=form.get('file');if(!(file instanceof File))throw new Error('待发送图片记录不完整，请重新选择图片。');pendingImage.value=file;imagePreview.value=URL.createObjectURL(file);uploadRequestId=String(form.get('requestId')||'');keepPending({requestId:String(form.get('sendRequestId')||''),stage:String(form.get('stage')) as Phase,message:String(form.get('message')||''),imagePending:true});if(!uploadRequestId||!pendingRequest.value?.requestId)throw new Error('待发送图片记录不完整，请重新选择图片。')}
 else if(intent?.path==='/action'&&intent.body?.imageId){keepPending({requestId:intent.body.requestId,stage:intent.body.stage,message:intent.body.message,imageId:intent.body.imageId});savedImageId=intent.body.imageId}
 else if(pendingRequest.value?.imagePending)throw new Error('待发送图片尚未保存，已停止重试。请重新选择图片，或明确放弃后继续。')
 }catch(cause){if(!disposed){imageRestoreFailed.value=true;error.value=cause instanceof Error?cause.message:'待发送图片暂时无法恢复，请重新选择图片。'}}
}
onMounted(async()=>{window.visualViewport?.addEventListener('resize',resizeViewport);window.addEventListener('resize',resizeViewport);await restoreAttachment();if(disposed)return;await load();if(disposed)return
 if(snapshot.value&&!pendingRequest.value&&!imageRestoreFailed.value&&chat.value.stage==='guide'&&!mapReply.value&&!mapContent.value)void prepareMap()
 window.addEventListener('online',onWake)
 window.addEventListener('pageshow',onPageShow)
 document.addEventListener('visibilitychange',onWake)
 poll=setInterval(()=>{if(snapshot.value)void refreshProgress()},5000)
})
function stopRefreshing(){clearTimeout(firstReadRetry);clearInterval(poll)}
const unsubscribe=subscribeSessionEpoch(()=>{authorized=false;stopRefreshing();abort();session.clear();snapshot.value=null;input.value='';clearImage();cardAnswers.value={}})
onUnmounted(()=>{
 stopRefreshing()
 window.removeEventListener('online',onWake)
 window.removeEventListener('pageshow',onPageShow)
 document.removeEventListener('visibilitychange',onWake)
 window.visualViewport?.removeEventListener('resize',resizeViewport);window.removeEventListener('resize',resizeViewport);remember();disposed=true;session.dispose();abort();replyStream.dispose();unsubscribe();clearImage()
})
</script>
<style scoped src="./WrongQuestionCoach.css" />
<style scoped>
.map-composer-actions { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:8px; }
.map-composer-actions:empty { display:none; }
.map-composer-actions :deep(.step-entry) { margin-top:0; }
@media(min-width:900px) {
 .composer:has(> .map-composer-actions:not(:empty)) { grid-template-columns:auto minmax(0,1fr) auto; }
 .composer:has(> .map-composer-actions:not(:empty)) > .map-composer-actions { grid-column:1; grid-row:1; margin:0; align-self:center; }
 .composer:has(> .map-composer-actions:not(:empty)) > .quick-actions { grid-column:2; }
 .composer:has(> .map-composer-actions:not(:empty)) > .stage-continue { grid-column:3; }
}
@media (min-width: 769px) {
  .source-panel .source-options, .source-panel :deep(.file-label) { grid-template-columns: minmax(0, 1fr); }
}
</style>
<style scoped src="./QuestionLearningTheme.css" />
<style scoped src="./wrongQuestionContent.css" />
<style scoped src="./coachProse.css" />
<style scoped src="./coachAnswerLayout.css" />
