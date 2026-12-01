<template>
  <main class="vocabulary-coach" :class="{ 'map-mode': view === 'prepare', 'is-studying': view === 'study' }">
    <header class="vocabulary-header">
      <div><router-link class="back mobile-back-icon" :to="mobileReturnPath" aria-label="返回上一级">← 返回 AI 教练</router-link><h1>背单词</h1></div>
      <span v-if="view === 'study' && card?.progress" class="mobile-study-progress"><strong>{{ card.lesson.title }} · 第 {{ card.unitPosition || card.progress.currentTaskNumber }} 词</strong><small>{{ card.learningMode === 'ordered' ? `已引导 ${card.progress.orderedCompletedWordCount || 0}/${card.progress.orderedTotalWordCount || card.unitTotal || 0} 词` : `${directionLabel(card.direction)} · 已完成 ${card.progress.completedTaskCount} 题` }}</small></span>
      <button v-if="view === 'study' && scope" class="pause" type="button" @click="togglePause">{{ paused ? '继续学习' : '暂停学习' }}</button>
    </header>
    <section v-if="loading" class="vocabulary-card state">正在准备你的词汇学习…</section>
    <section v-else-if="error" class="vocabulary-card state"><p>{{ error }}</p><button type="button" @click="load">重新加载</button></section>
    <section v-else-if="scopes.length === 0" class="vocabulary-card state">管理员还没有发布可学习的英音词库。</section>

    <section v-else-if="view === 'prepare'" class="map-entry">
      <label class="scope-label">教材范围<select v-model="scopeKey" :disabled="submitting" @change="selectScope"><option v-for="item in scopes" :key="scopeId(item)" :value="scopeId(item)">{{ item.grade }} · {{ item.edition }} · {{ item.volume }}</option></select></label>
      <div v-if="plan?.status === 'existing_round' || (plan?.status === 'ready' && plan.activeRound)" class="existing-round" role="status"><p>{{ plan.message || '已有未完成的学习轮次，可以查看原轮次进度。' }}</p><p v-if="plan.activeRound?.paused">原轮次已暂停，先查看当前进度，再点“继续学习”恢复。</p><el-button type="primary" :disabled="submitting" @click="continueExistingRound">继续原轮次</el-button></div>
      <section v-if="scope?.sourceOrder" class="learning-mode-entry" aria-label="选择词汇学习方式">
        <button type="button" :aria-pressed="learningMode === 'ordered'" :disabled="submitting" @click="selectMode('ordered')"><strong>按教材顺序学新词</strong><small>从原书下一词继续，逐词学习</small></button>
        <button type="button" :aria-pressed="learningMode === 'review'" :disabled="submitting" @click="selectMode('review')"><strong>复习到期单词</strong><small>单独巩固已学词，不插入新词</small></button>
        <p>新词按原书词表顺序推进；学习进度与熟练程度分别记录。</p>
      </section>
      <el-button v-if="canStartDueReview" type="primary" class="start-due-review" :disabled="submitting" @click="startDueReview">开始整册复习</el-button>
      <p v-if="notice && plan?.status !== 'existing_round' && plan?.status !== 'content_pending'" class="inline-notice" role="alert">{{ notice }}</p>
      <div v-if="plan?.status === 'content_pending'" class="content-pending" role="status"><strong>本单元教材词条待复核发布</strong><p>{{ plan.message }}</p><el-button v-if="plan.recoverRoundId" class="recover-round" type="primary" :disabled="submitting" @click="recoverRound">按已复核内容恢复学习</el-button></div>
      <VocabularyProgressMap v-if="scope" :scope="scope" :active-unit-code="plan?.activeRound?.unitCode" :selected-unit-code="scope.sourceOrder || route.query.unitCode ? lessonCode : undefined" :study-label="studyLabel" :learnable-unit-codes="learnableUnitCodes" @select="selectUnit" @study="startUnit" />
    </section>

    <section v-else-if="view === 'study' && card?.status === 'ready'" class="vocabulary-card study-card" :class="{ 'choice-card': isStagedChoice }" @touchstart.passive="onTouchStart" @touchend="onTouchEnd">
      <template v-if="paused"><div class="paused-state"><h2>休息一下，进度留在这里</h2><p>回来后会从当前题继续。</p><p v-if="notice" class="inline-notice" role="alert">{{ notice }}</p><button class="primary" type="button" :disabled="submitting" @click="togglePause">继续学习</button></div></template>
      <template v-else>
        <div class="card-meta"><span>{{ directionLabel(card.direction) }} · {{ card.learningMode === 'ordered' ? '原书顺序新词' : card.mode === 'review' ? '复习' : '新词' }}</span><span class="desktop-study-progress">{{ card.lesson.title }} · 第 {{ card.unitPosition || card.progress.currentTaskNumber }} 词<span v-if="card.learningMode === 'ordered'"> · 已引导 {{ card.progress.orderedCompletedWordCount || 0 }}/{{ card.progress.orderedTotalWordCount || card.unitTotal || 0 }} 词</span></span></div>
        <p v-if="card.progress.stoppedTaskCount" class="content-error" role="status">有 {{ card.progress.stoppedTaskCount }} 道题因内容问题停止，不计入你的成绩；修正后会在后续轮次再练。</p>
        <div class="study-workspace" :class="{ 'has-choices': isStagedChoice && !result }">
        <div class="word-area"><template v-if="card.direction === 'context'"><p class="context-prompt">{{ card.sentence }}</p><h2>{{ card.prompt }}</h2><button v-if="card.hasContextHint && !contextHintVisible && !result" class="context-hint" type="button" :disabled="submitting" @click="showContextHint">需要一点提示</button><p v-if="contextHintVisible" class="context-hint-text">{{ card.contextHintZh }}</p></template><template v-else-if="card.direction === 'chinese_to_english' && card.contextPrompt"><p class="context-label">根据语境，写出英文单词</p><strong class="context-prompt">{{ card.contextPrompt }}</strong><button v-if="card.hasContextHint && !contextHintVisible" class="context-hint" type="button" @click="showContextHint">需要一点中文提示</button><p v-if="contextHintVisible" class="context-hint-text">中文提示：{{ card.contextHintZh }}</p></template><template v-else><strong>{{ card.prompt }}<button v-if="card.direction === 'english_to_chinese' && canPlayAudio && (!isStagedChoice || result)" class="speaker" :class="audioStatus" type="button" :aria-label="audioStatus === 'playing' ? '正在播放英音' : '播放英音'" :title="audioStatus === 'failed' ? '播放失败，点击重试' : '播放英音'" @click="playAudio"><span v-if="audioStatus === 'loading'">◌</span><span v-else-if="audioStatus === 'playing'">◖</span><span v-else>🔊</span></button></strong><span v-if="card.direction === 'english_to_chinese' && canPlayAudio" class="ipa">{{ card.ipa }}</span></template><div v-if="result && card.direction === 'chinese_to_english'" class="revealed-word"><strong>{{ result.correctAnswer }}<button class="speaker" :class="audioStatus" type="button" aria-label="播放英音" title="播放英音" @click="playAudio">🔊</button></strong><span class="ipa">{{ card.ipa }}</span></div><button v-if="canPlayAudio && !result && !isStagedChoice" class="audio-problem" type="button" @click="feedbackOpen = true">读音有问题</button><audio ref="audio" :src="card.audioRef" preload="none" @playing="audioStatus = 'playing'" @ended="audioStatus = 'idle'" @error="audioStatus = 'failed'" /></div>
        <section v-if="card.maxHintLevel && !result" class="study-hints" aria-live="polite"><p v-for="(hint, index) in card.hints" :key="index">{{ hint }}</p><span v-if="!card.hints?.length" class="hint-placeholder">想不起词义？点下方提示</span></section>
        <p v-if="result && notice" class="inline-notice" role="alert">{{ notice }}</p>
        <section v-if="result?.diagnostic" class="answer-form"><h2>再辨认一下词义</h2><p>{{ result.diagnostic.question }}</p><button v-for="(option, index) in result.diagnostic.options" :key="index" :disabled="submitting" @click="diagnose(String(index))">{{ option }}</button><button :disabled="submitting" @click="diagnose('unknown')">不确定，看看解释</button></section>
        <form v-else-if="!result" class="answer-form" :class="{ 'choice-form': isStagedChoice }" @submit.prevent="submit" @keydown.enter="preventComposing"><div v-if="card.options" class="context-options" role="group" :aria-label="card.direction === 'context' ? '选择语境答案' : '选择中文释义'"><button v-for="(option, index) in card.options" :key="index" type="button" :class="{ selected: answer === String(index) }" :aria-pressed="answer === String(index)" :disabled="submitting" @click="answer = String(index); saveDraft()">{{ option }}</button></div><label v-else>{{ card.direction === 'english_to_chinese' ? '写出中文释义' : card.contextPrompt ? '填入英文单词' : '根据中文写出英文单词' }}</label><input v-if="!card.options" v-model="answer" :disabled="submitting" @input="saveDraft" :placeholder="card.direction === 'english_to_chinese' ? '输入中文释义' : '输入英文单词'" autocomplete="off" autofocus /><small role="status">{{ saving ? (card.options ? '选择保存中…' : '输入保存中…') : draftFailed ? (card.options ? '选择保存失败，请重试' : '输入保存失败，请重试') : answer && !retrying ? (card.options ? '选择已保存' : '输入已保存') : '' }}</small><button v-if="draftFailed" type="button" @click="saveDraft">重试保存</button><p v-if="notice" class="inline-notice">{{ notice }}</p><button class="primary" type="submit" :disabled="!answer.trim() || submitting">{{ submitting ? '判定中…' : '提交答案' }}</button><button v-if="!isStagedChoice" class="reveal" type="button" @click="reveal">{{ retrying ? '暂不订正，继续' : '不会，查看答案' }}</button></form>
        <section v-else class="result" :class="result.verdict">
          <strong>{{ verdictLabel(result.verdict) }}</strong>
          <span>正确答案：{{ result.correctAnswer }}</span>
          <div class="result-actions" :class="{ 'has-retry': result.verdict !== 'correct' && !result.retry }"><button v-if="result.verdict !== 'correct' && !result.retry" class="retry-action" type="button" :disabled="submitting" @click="retry">再试一次</button><button class="primary" type="button" :disabled="submitting" @click="advance">下一词 →</button></div>
          <details class="result-details"><summary>学习详情</summary>
            <p v-if="result.word">{{ result.word }} · {{ result.ipa }} · {{ result.meaning }}</p>
            <p v-if="result.explanation">{{ result.explanation }}</p>
            <p v-if="result.diagnosis">{{ result.diagnosis }}</p>
            <p v-if="result.nextDueAt" class="review-date">{{ directionLabel(card.direction) }}：{{ dueLabel(result.nextDueAt) }}再练</p>
            <p v-if="result.outcome === 'assisted'">本次借助提示或已见过答案，下次需独立确认。</p>
            <p v-if="result.retry">订正：{{ verdictLabel(result.retry.verdict) }}；首次结果和复习日期不变。</p>
            <p v-if="result.verdict !== 'correct'">已记为待复习；本轮不会自动重新插回。</p>
            <p v-else>本次答对不代表已经长期掌握。</p>
            <button v-if="canPlayAudio" type="button" @click="feedbackOpen = true">读音有问题</button>
          </details>
        </section>
        <div v-if="isStagedChoice && !result" class="study-controls" role="group" aria-label="背单词操作"><button v-if="card.learningMode === 'ordered'" class="study-reveal" type="button" :disabled="submitting || saving || draftFailed" @click="reveal"><strong>看答案</strong><small>先记住，再继续</small></button><button v-else class="study-skip" type="button" :disabled="submitting || saving || draftFailed" @click="skipWord"><strong>斩</strong><small>跳过此词</small></button><button class="study-hint-control" type="button" :disabled="submitting || card.hintLevel >= card.maxHintLevel" @click="showStudyHint"><strong>提示</strong><small>{{ card.hintLevel }}/{{ card.maxHintLevel }}</small></button><button class="study-audio-control" type="button" :disabled="!canPlayAudio" :aria-label="audioStatus === 'playing' ? '正在播放英音' : '播放英音'" @click="playAudio"><strong aria-hidden="true">🔊</strong><small>读音</small></button></div>
        <button v-if="isStagedChoice && !result && canPlayAudio" class="audio-problem choice-audio-problem" type="button" @click="feedbackOpen = true">读音有问题</button>
        </div>
      </template>
    </section>
    <section v-else-if="view === 'complete'" class="vocabulary-card completion"><span class="completion-mark">✓</span><h2>{{ learningMode === 'review' ? '本次到期复习已完成' : firstStudyComplete ? '本单元新词已学完' : '这一段学完了' }}</h2><p>需要巩固的词会按复习安排再次出现。</p><div v-if="completedRound?.round" class="plan-counts"><div><strong>{{ completedRound.round.completedWordCount || 0 }}</strong><span>完成词数</span></div><div><strong>{{ completedRound.round.needsReviewWordCount || 0 }}</strong><span>需再复习</span></div></div><ul v-if="completedRound?.reviewPlan?.length" class="review-plan"><li v-for="(item, index) in completedRound.reviewPlan" :key="index">{{ item.word }} · {{ directionLabel(item.direction) }} · {{ dueLabel(item.nextDueAt) }}复习</li></ul><button v-if="completedRound?.status !== 'unit_complete' || (learningMode === 'ordered' && completedRound?.nextUnitCode)" class="primary wide" type="button" @click="continueLearning">{{ learningMode === 'ordered' && firstStudyComplete ? '继续下一单元' : '继续学习' }}</button><button class="wide" type="button" @click="returnToMap">返回学习地图</button></section>
    <dialog ref="feedbackDialog" class="feedback-dialog" @close="feedbackOpen = false"><h2>读音有问题</h2><p>提交后不离开当前题，也不会改变学习进度。</p><label>问题类型<select v-model="feedbackReason"><option value="audio_unclear">没有声音／听不清</option><option value="pronunciation_incorrect">发音不对</option><option value="other">其他</option></select></label><label>补充说明（可不填）<textarea v-model="feedbackDetail" rows="3" maxlength="500" /></label><p v-if="feedbackMessage" class="feedback-message">{{ feedbackMessage }}</p><div><button type="button" @click="feedbackOpen = false">取消</button><button class="primary" type="button" @click="submitFeedback">提交反馈</button></div></dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import VocabularyProgressMap from '@/components/VocabularyProgressMap.vue'
import { vocabularyApi, type VocabularyScope, type VocabularyLearningMode } from '@/api/student'
const route = useRoute()
const router = useRouter()
const mobileViewport = ref(window.innerWidth <= 768)
function updateViewport() { mobileViewport.value = window.innerWidth <= 768 }
const mobileReturnPath = computed(() => mobileViewport.value ? '/student/mobile-tools' : '/student/ai-teacher')
const saving = ref(false), draftFailed = ref(false), retryOriginal = ref<any>()
let draftQueue: Promise<unknown> = Promise.resolve(), draftCount = 0
function saveDraft() {
  if (retrying.value || submitting.value || !card.value) return
  const request = captureCardRequest(), draft = answer.value
  if (!request) return
  saving.value = true; draftCount++
  draftQueue = draftQueue.catch(() => undefined).then(async () => {
    if (!isCurrentCard(request)) return
    await vocabularyApi.taskInput(request.taskId, { draft })
    if (isCurrentCard(request)) draftFailed.value = false
  }).catch(async (cause: any) => {
    if (!isCurrentCard(request)) return
    const message = cause?.response?.data?.message
    if (String(message).includes('内容有误')) await reloadAfterContentError(message, request)
    else draftFailed.value = true
  }).finally(() => { if (isCurrentCard(request)) { draftCount--; saving.value = draftCount > 0 } })
}
function directionLabel(direction: string) { return ({ english_to_chinese: '第 1 层 · 英译中', chinese_to_english: '第 2 层 · 中译英', context: '第 3 层 · 语境辨义' } as Record<string, string>)[direction] || direction }
function dueLabel(date: string) { return new Date(date).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' }) }
function preventComposing(event: KeyboardEvent) { if (event.isComposing || event.keyCode === 229) event.preventDefault() }
async function diagnose(diagnostic: string) {
  const request = captureCardRequest()
  if (submitting.value || !request) return
  submitting.value = true; notice.value = ''
  try {
    const response: any = unwrap(await vocabularyApi.taskInput(request.taskId, { diagnostic }))
    if (!isCurrentCard(request)) return
    result.value = response.result; card.value.audioRef = result.value.audioRef; card.value.ipa = result.value.ipa
  } catch (cause: any) {
    if (!isCurrentCard(request)) return
    const message = cause?.response?.data?.message || '辨义未保存，请重试'
    if (String(message).includes('内容有误')) await reloadAfterContentError(message, request)
    else notice.value = message
  } finally { if (isCurrentCard(request)) submitting.value = false }
}
function hasUnsaved() { return saving.value || draftFailed.value || (retrying.value && Boolean(answer.value) && !result.value) }
function beforeUnload(event: BeforeUnloadEvent) { if (hasUnsaved() || submitting.value) { event.preventDefault(); event.returnValue = '' } }
onBeforeRouteLeave(() => !submitting.value && (!hasUnsaved() || window.confirm('输入尚未保存，确定放弃并离开？取消可继续编辑。')))
onMounted(() => { window.addEventListener('beforeunload', beforeUnload); window.addEventListener('resize', updateViewport) })
onUnmounted(() => { disposed = true; resetCardRequests(); window.removeEventListener('beforeunload', beforeUnload); window.removeEventListener('resize', updateViewport) })
const scopes = ref<VocabularyScope[]>([]); const scopeKey = ref(''); const lessonCode = ref(''); const newWordQuota = ref(5); const plan = ref<any>(); const card = ref<any>(); const completedRound = ref<any>(); const result = ref<any>(); const answer = ref(''); const loading = ref(true); const error = ref(''); const notice = ref(''); const submitting = ref(false); const retrying = ref(false); const paused = ref(false); const view = ref<'prepare' | 'study' | 'complete'>('prepare'); const audio = ref<HTMLAudioElement>(); const audioStatus = ref<'idle' | 'loading' | 'playing' | 'failed'>('idle'); const feedbackOpen = ref(false); const feedbackReason = ref('audio_unclear'); const feedbackDetail = ref(''); const feedbackMessage = ref(''); const feedbackDialog = ref<HTMLDialogElement>(); const touchStartX = ref<number>(); const answerRequestId = ref(''); const contextHintVisible = ref(false); const hintUsed = ref(false)
const learningMode = ref<VocabularyLearningMode>('mixed'), activeRoundId = ref('')
const todayBookReview = ref(false)
const canStartDueReview = computed(() => todayBookReview.value && plan.value?.status === 'ready' && !plan.value.activeRound)
const scope = computed(() => scopes.value.find(item => scopeId(item) === scopeKey.value)); const scopeId = (item: VocabularyScope) => `${item.grade}|${item.edition}|${item.volume}`; const selectedScope = () => scope.value && ({ grade: scope.value.grade, edition: scope.value.edition, volume: scope.value.volume, ...(lessonCode.value ? { unitCode: lessonCode.value } : {}), ...(learningMode.value !== 'mixed' ? { learningMode: learningMode.value } : {}), continuous: true }); const canPlayAudio = computed(() => Boolean(card.value?.audioRef && (card.value?.direction === 'english_to_chinese' || result.value)));
const isStagedChoice = computed(() => card.value?.direction === 'english_to_chinese' && card.value?.maxHintLevel === 3 && Array.isArray(card.value?.options))
const firstStudyComplete = computed(() => Boolean(completedRound.value?.firstStudyComplete || completedRound.value?.lessonFirstStudyComplete || completedRound.value?.status === 'unit_complete'))
const studyLabel = computed(() => scope.value?.sourceOrder ? (learningMode.value === 'review' ? '复习本单元到期单词' : '按教材顺序学习本单元') : undefined)
const learnableUnitCodes = computed(() => !plan.value || plan.value?.status === 'existing_round' ? [] : plan.value?.activeRound ? [plan.value.activeRound.unitCode] : scope.value?.lessons.filter(lesson => learningMode.value === 'review' || (!lesson.locked && !lesson.contentPending && !(plan.value?.status === 'content_pending' && lesson.code === lessonCode.value))).map(lesson => lesson.code) || [])
function currentLessonCode() { return scope.value?.lessons.find(lesson => !lesson.completed && !lesson.locked)?.code || (learningMode.value === 'ordered' ? '' : scope.value?.lessons.find(lesson => !lesson.locked)?.code) || '' } function unwrap(response: any) { return response?.data ?? response }
let cardEpoch = 0, cardRead = 0, disposed = false
function isCurrentRead(read: number) { return !disposed && read === cardRead }
function isCurrentPlan(seq: number | undefined, read: number) { return seq !== undefined && seq === planRequest && isCurrentRead(read) }
type CardRequest = { epoch: number; card: any; query: NonNullable<ReturnType<typeof selectedScope>>; roundId: string; taskId: string }
function captureCardRequest(): CardRequest | undefined {
  const query = selectedScope()
  if (!query || loading.value || error.value || view.value !== 'study' || card.value?.status !== 'ready') return
  return { epoch: cardEpoch, card: card.value, query: { ...query }, roundId: card.value.roundId, taskId: card.value.taskId }
}
function isCurrentCard(request: CardRequest) { return !disposed && request.epoch === cardEpoch && request.card === card.value && request.roundId === activeRoundId.value && view.value === 'study' && !loading.value && !error.value }
function resetCardRequests() {
  cardEpoch++; cardRead++; draftQueue = Promise.resolve(); draftCount = 0
  saving.value = false; draftFailed.value = false; submitting.value = false
}
let targetedQueryHandled = false
let planRequest = 0, loadRequest = 0
async function syncRoute(read = cardRead) {
  if (!scope.value || !isCurrentRead(read)) return
  await router.replace({ query: { ...route.query, grade: scope.value.grade, edition: scope.value.edition, volume: scope.value.volume, unitCode: lessonCode.value || undefined, learningMode: !todayBookReview.value && learningMode.value !== 'mixed' ? learningMode.value : undefined, roundId: activeRoundId.value || undefined, reviewDue: todayBookReview.value ? '1' : undefined } })
}
async function load() {
  if (disposed) return
  const seq = ++loadRequest, read = ++cardRead
  loading.value = true; error.value = ''
  try {
    const available = unwrap(await vocabularyApi.scopes())
    if (!isCurrentRead(read)) return
    scopes.value = available
    if (!scopeKey.value) {
      const hasTarget = route.query.from === 'today' || route.query.from === 'coach' || ['grade', 'edition', 'volume', 'unitCode'].some(key => route.query[key] !== undefined)
      const requested = scopes.value.find(item => item.grade === route.query.grade && item.edition === route.query.edition && item.volume === route.query.volume)
      if (hasTarget && !requested) throw new Error('指定教材当前不可学习，请返回 AI 教练重新选择教材。')
      const preferred = requested || scopes.value.find(item => item.recommended) || scopes.value[0]
      if (!preferred) return
      const requestedMode = route.query.learningMode
      if (requestedMode !== undefined && (typeof requestedMode !== 'string' || !['mixed', 'ordered', 'review'].includes(requestedMode))) throw new Error('学习方式无效，请重新选择。')
      if ((requestedMode === 'ordered' || requestedMode === 'review') && !preferred.sourceOrder) throw new Error('指定教材尚未提供原书顺序学习，请重新选择教材。')
      const targetedReview = preferred.sourceOrder && route.query.targeted === '1'
      todayBookReview.value = Boolean(preferred.sourceOrder && route.query.from === 'today' && route.query.reviewDue === '1'
        && requestedMode === undefined && route.query.unitCode === undefined && route.query.roundId === undefined && !targetedReview)
      learningMode.value = targetedReview || todayBookReview.value ? 'review' : requestedMode as VocabularyLearningMode || (preferred.sourceOrder ? 'ordered' : 'mixed')
      if (route.query.unitCode !== undefined) {
        if (typeof route.query.unitCode !== 'string' || !preferred.lessons.some(lesson => lesson.code === route.query.unitCode)) throw new Error('指定单元当前不可学习，请重新选择单元。')
        lessonCode.value = route.query.unitCode
      }
      scopeKey.value = scopeId(preferred)
      if (route.query.roundId !== undefined && (typeof route.query.roundId !== 'string' || !route.query.roundId)) throw new Error('学习轮次无效，请重新选择。')
      if (typeof route.query.roundId === 'string') activeRoundId.value = route.query.roundId
    }
    if (!scope.value) throw new Error('指定教材当前不可学习，请重新选择教材。')
    if (!lessonCode.value && !todayBookReview.value) lessonCode.value = currentLessonCode()
    if (lessonCode.value && !scope.value.lessons.some(lesson => lesson.code === lessonCode.value)) throw new Error('指定单元当前不可学习，请重新选择单元。')
    const planSeq = await loadPlan()
    if (!isCurrentPlan(planSeq, read)) return
    if (activeRoundId.value && plan.value?.status !== 'existing_round') applyCard(await vocabularyApi.next({ ...selectedScope()!, roundId: activeRoundId.value }), read)
    else if (route.query.targeted === '1' && !targetedQueryHandled && plan.value?.status !== 'existing_round') { targetedQueryHandled = true; await startTargeted({ unitCode: typeof route.query.unitCode === 'string' ? lessonCode.value : undefined }) }
  } catch (cause: any) { if (isCurrentRead(read)) error.value = cause?.response?.data?.message || cause?.message || '词汇学习暂时不可用' }
  finally { if (!disposed && seq === loadRequest) loading.value = false }
}
async function loadPlan() {
  if (!scope.value || disposed) return
  const seq = ++planRequest, read = cardRead
  plan.value = undefined
  const value = unwrap(await vocabularyApi.plan(selectedScope()!))
  if (!isCurrentPlan(seq, read)) return
  plan.value = value
  if (plan.value?.status !== 'ready') notice.value = plan.value?.message || ''
  return seq
}
async function selectScope() {
  if (disposed) return
  const read = ++cardRead
  todayBookReview.value = false
  learningMode.value = scope.value?.sourceOrder ? 'ordered' : 'mixed'; lessonCode.value = currentLessonCode(); activeRoundId.value = ''; card.value = undefined; notice.value = ''
  try { const seq = await loadPlan(); if (isCurrentPlan(seq, read)) await syncRoute(read) }
  catch (cause: any) { if (isCurrentRead(read)) notice.value = cause?.response?.data?.message || '暂时无法读取教材学习安排，请重试' }
}
async function selectMode(mode: VocabularyLearningMode) {
  if (disposed || submitting.value) return
  const read = ++cardRead
  learningMode.value = mode; activeRoundId.value = ''; notice.value = ''; submitting.value = true
  if (todayBookReview.value) { todayBookReview.value = false; lessonCode.value = currentLessonCode() }
  try { const seq = await loadPlan(); if (isCurrentPlan(seq, read)) await syncRoute(read) }
  catch (cause: any) { if (isCurrentRead(read)) notice.value = cause?.response?.data?.message || '暂时无法切换学习方式，请重试' }
  finally { if (isCurrentRead(read)) submitting.value = false }
}
async function selectUnit(code: string) {
  if (disposed || submitting.value) return
  const read = ++cardRead
  todayBookReview.value = false
  lessonCode.value = code; activeRoundId.value = ''; notice.value = ''
  try { const seq = await loadPlan(); if (isCurrentPlan(seq, read)) await syncRoute(read) }
  catch (cause: any) { if (isCurrentRead(read)) notice.value = cause?.response?.data?.message || '暂时无法读取本单元学习安排，请重试' }
}
async function continueExistingRound() {
  const round = plan.value?.activeRound
  if (!round || submitting.value) return
  todayBookReview.value = false
  lessonCode.value = round.unitCode; learningMode.value = round.learningMode || 'mixed'; activeRoundId.value = round.id; notice.value = ''; submitting.value = true
  const read = ++cardRead
  try { applyCard(await vocabularyApi.next({ ...selectedScope()!, roundId: round.id }), read) }
  catch (cause: any) { if (read === cardRead) notice.value = cause?.response?.data?.message || '暂时无法继续原轮次，请重试' }
  finally { if (read === cardRead) submitting.value = false }
}
async function recoverRound() {
  const roundId = plan.value?.recoverRoundId
  if (!roundId || !scope.value || submitting.value) return
  submitting.value = true
  const read = ++cardRead
  try { applyCard(await vocabularyApi.startRound({ ...selectedScope()!, recoverRoundId: roundId }), read) }
  catch (cause: any) { if (read === cardRead) { notice.value = cause?.response?.data?.message || '暂时无法恢复学习，请重试'; if (plan.value) plan.value.message = notice.value } }
  finally { if (read === cardRead) submitting.value = false }
}
async function startUnit(unitCode: string) {
  if (disposed || !scope.value || submitting.value || !learnableUnitCodes.value.includes(unitCode)) return
  const read = ++cardRead
  todayBookReview.value = false
  lessonCode.value = unitCode
  notice.value = ''
  submitting.value = true
  try { const seq = await loadPlan(); if (isCurrentPlan(seq, read) && plan.value?.status === 'ready') await startRound(read) }
  catch (cause: any) { if (isCurrentRead(read)) notice.value = cause?.response?.data?.message || '暂时无法开始本单元，请重试' }
  finally { if (isCurrentRead(read)) submitting.value = false }
}
function newRequestId() { return globalThis.crypto?.randomUUID?.() || `vocabulary-${Date.now()}-${Math.random().toString(16).slice(2)}` }
function applyCard(response: any, read?: number) {
  if (disposed || (read !== undefined && !isCurrentRead(read))) return
  const data = unwrap(response)
  resetCardRequests(); error.value = ''
  if (data.learningMode && data.status !== 'existing_round') learningMode.value = data.learningMode
  if (['round_complete', 'daily_complete', 'complete', 'unit_complete'].includes(data.status)) {
    todayBookReview.value = false
    completedRound.value = data.status === 'complete' ? { ...data, status: 'unit_complete' } : data
    activeRoundId.value = ''; paused.value = false; view.value = 'complete'; void syncRoute(); return
  }
  if (data.status === 'ready') {
    todayBookReview.value = false
    card.value = data; activeRoundId.value = data.roundId; lessonCode.value = data.roundUnitCode || data.lesson.code; paused.value = Boolean(data.paused)
    newWordQuota.value = data.progress?.newWordQuota || newWordQuota.value; result.value = data.result; answer.value = data.draft || ''; draftFailed.value = false; notice.value = data.choiceUpgradeNotice || ''; answerRequestId.value = ''; retrying.value = false; audioStatus.value = 'idle'; contextHintVisible.value = Boolean(data.hintUsed); hintUsed.value = Boolean(data.hintUsed); view.value = 'study'; void syncRoute()
  } else if (['existing_round', 'content_pending', 'locked'].includes(data.status)) {
    plan.value = data; notice.value = data.message || ''; activeRoundId.value = ''; view.value = 'prepare'; void syncRoute()
  } else error.value = data.message || '暂时无法继续学习'
}
async function startTargeted(target: { unitCode?: string; direction?: string } = {}) {
  if (disposed || !scope.value || submitting.value) return
  const read = ++cardRead
  submitting.value = true
  try { applyCard(await vocabularyApi.targeted({ grade: scope.value.grade, edition: scope.value.edition, volume: scope.value.volume, ...(scope.value.sourceOrder ? { learningMode: 'review' as const } : {}), ...target }), read) }
  catch (cause: any) { if (isCurrentRead(read)) error.value = cause?.response?.data?.message || '暂时无法开始针对性学习' }
  finally { if (isCurrentRead(read)) submitting.value = false }
}
async function showStudyHint() {
  const request = captureCardRequest()
  if (submitting.value || !request) return
  submitting.value = true
  try {
    const data: any = unwrap(await vocabularyApi.taskInput(request.taskId, { hint: true }))
    if (!isCurrentCard(request)) return
    card.value.hints = data.hints; card.value.hintLevel = data.hintLevel; hintUsed.value = true
  } catch (cause: any) {
    if (!isCurrentCard(request)) return
    const message = cause?.response?.data?.message
    if (String(message).includes('内容有误')) await reloadAfterContentError(message, request)
    else notice.value = '提示未加载，请重试'
  } finally { if (isCurrentCard(request)) submitting.value = false }
}
async function skipWord() { if (!card.value || card.value.learningMode === 'ordered' || submitting.value || saving.value || draftFailed.value) return; submitting.value = true; notice.value = ''; audio.value?.pause(); try { applyCard(await vocabularyApi.skip(card.value.taskId)) } catch (cause: any) { notice.value = cause?.response?.data?.message || '暂时无法跳过，请重试' } finally { submitting.value = false } }
async function returnToMap() {
  if (disposed) return
  if (learningMode.value === 'ordered' && firstStudyComplete.value) lessonCode.value = completedRound.value?.nextUnitCode || ''
  activeRoundId.value = ''; card.value = undefined; view.value = 'prepare'
  const pending = load(), read = cardRead
  await pending
  if (!isCurrentRead(read)) return
  await syncRoute(read)
  return isCurrentRead(read) ? read : undefined
}
async function continueLearning() { const read = await returnToMap(); if (read !== undefined && isCurrentRead(read) && !error.value && plan.value?.status === 'ready' && lessonCode.value) await startRound(read) }
async function startDueReview() {
  if (!canStartDueReview.value || submitting.value) return
  const read = ++cardRead
  submitting.value = true
  try { await startRound(read) }
  finally { if (isCurrentRead(read)) submitting.value = false }
}
async function startRound(read = ++cardRead) {
  if (!scope.value || !isCurrentRead(read)) return
  try { applyCard(await vocabularyApi.startRound(selectedScope()!), read) }
  catch (cause: any) { if (isCurrentRead(read)) error.value = cause?.response?.data?.message || '无法开始本轮学习' }
}
async function adjustNewWordQuota() {
  if (disposed) return
  const read = ++cardRead
  try { applyCard(await vocabularyApi.startRound(selectedScope()!), read) }
  catch (cause: any) { if (isCurrentRead(read)) { notice.value = cause?.response?.data?.message || '无法调整今日新词数量'; newWordQuota.value = card.value?.progress?.newWordQuota || 5 } }
}
async function showContextHint() {
  const request = captureCardRequest()
  if (submitting.value || !request) return
  submitting.value = true
  try {
    const response: any = unwrap(await vocabularyApi.taskInput(request.taskId, { hint: true }))
    if (!isCurrentCard(request)) return
    card.value.contextHintZh = response.hint; contextHintVisible.value = true; hintUsed.value = true
  } catch (cause: any) {
    if (!isCurrentCard(request)) return
    const message = cause?.response?.data?.message
    if (String(message).includes('内容有误')) await reloadAfterContentError(message, request)
    else notice.value = '提示暂不可用，请重试'
  } finally { if (isCurrentCard(request)) submitting.value = false }
}
async function reloadAfterContentError(message: string, request: CardRequest) {
  if (!isCurrentCard(request)) return
  audio.value?.pause(); resetCardRequests()
  const read = cardRead
  notice.value = message; error.value = message; activeRoundId.value = request.roundId
  view.value = 'prepare'; card.value = undefined; result.value = undefined; paused.value = false
  answer.value = ''; retrying.value = false; answerRequestId.value = ''; retryOriginal.value = undefined
  try { applyCard(await vocabularyApi.next({ ...request.query, roundId: request.roundId }), read) }
  catch { if (read === cardRead) error.value = message }
}
async function submit() {
  const request = captureCardRequest(), queued = draftQueue
  if (!request || submitting.value || !answer.value.trim()) return
  submitting.value = true; notice.value = ''
  if (!answerRequestId.value) answerRequestId.value = newRequestId()
  const payload = { taskId: request.taskId, direction: request.card.direction, answer: answer.value, isRetry: retrying.value, requestId: answerRequestId.value, hintUsed: hintUsed.value }
  try {
    await queued
    if (!isCurrentCard(request)) return
    const response = unwrap(await vocabularyApi.answer(payload))
    if (!isCurrentCard(request)) return
    result.value = response
    if (!result.value.diagnostic) { card.value.audioRef = result.value.audioRef; card.value.ipa = result.value.ipa }
  } catch (cause: any) {
    if (!isCurrentCard(request)) return
    const message = cause?.response?.data?.message || '暂时无法判定；答案已保留，请重试'
    if (String(message).includes('内容有误')) await reloadAfterContentError(message, request)
    else notice.value = message
  } finally { if (isCurrentCard(request)) submitting.value = false }
}
async function reveal() {
  const request = captureCardRequest(), queued = draftQueue
  if (!request || submitting.value) return
  if (retrying.value) { result.value = retryOriginal.value; retrying.value = false; return }
  submitting.value = true
  const usedHint = hintUsed.value
  try {
    await queued
    if (!isCurrentCard(request)) return
    const response = unwrap(await vocabularyApi.reveal(request.taskId, usedHint))
    if (!isCurrentCard(request)) return
    result.value = response; card.value.audioRef = result.value.audioRef; card.value.ipa = result.value.ipa
  } catch (cause: any) {
    if (!isCurrentCard(request)) return
    const message = cause?.response?.data?.message || '暂时无法显示答案，请重试'
    if (String(message).includes('内容有误')) await reloadAfterContentError(message, request)
    else notice.value = message
  } finally { if (isCurrentCard(request)) submitting.value = false }
}
function retry() { retryOriginal.value = result.value; result.value = undefined; answer.value = ''; notice.value = ''; answerRequestId.value = ''; retrying.value = true } async function advance() { if (submitting.value || result.value?.diagnostic) return; submitting.value = true; audio.value?.pause(); try { applyCard(await vocabularyApi.advance(card.value.taskId)) } catch (cause: any) { notice.value = cause?.response?.data?.message || '无法切换下一词，请重试' } finally { submitting.value = false } }
async function togglePause() {
  const request = captureCardRequest()
  if (submitting.value || !request) return
  submitting.value = true
  try {
    const query = { ...request.query, roundId: request.roundId }
    const data = unwrap(await (paused.value ? vocabularyApi.resume(query) : vocabularyApi.pause(query)))
    if (!isCurrentCard(request)) return
    if (data.status === 'existing_round') { applyCard(data); return }
    paused.value = !paused.value; if (paused.value) audio.value?.pause()
  } catch (cause: any) {
    if (!isCurrentCard(request)) return
    const message = cause?.response?.data?.message || '暂时无法保存暂停状态，请重试'
    if (String(message).includes('内容有误')) await reloadAfterContentError(message, request)
    else notice.value = message
  } finally { if (isCurrentCard(request)) submitting.value = false }
}
function playAudio() { if (!audio.value) return; audio.value.currentTime = 0; audioStatus.value = 'loading'; audio.value.play().catch(() => { audioStatus.value = 'failed' }) } async function submitFeedback() { try { await vocabularyApi.audioFeedback({ entryId: card.value.entryId, rating: 'unsatisfied', reason: feedbackReason.value, detail: feedbackDetail.value || undefined }); feedbackMessage.value = '已提交，继续当前题。'; setTimeout(() => { feedbackOpen.value = false; feedbackMessage.value = '' }, 700) } catch { feedbackMessage.value = '提交失败，请稍后重试。' } } function onTouchStart(event: TouchEvent) { touchStartX.value = event.changedTouches[0]?.clientX } function onTouchEnd(event: TouchEvent) { const start = touchStartX.value; const end = event.changedTouches[0]?.clientX; touchStartX.value = undefined; if (result.value && !result.value.diagnostic && start !== undefined && end !== undefined && start - end > 72) void advance() } function verdictLabel(verdict: string) { return ({ correct: '答对了', partial: '接近答案', incorrect: '先记一记', uncertain: '暂时无法判定', revealed: '先看答案，之后再复习' } as Record<string, string>)[verdict] || verdict } watch(feedbackOpen, open => { if (open) feedbackDialog.value?.showModal(); else if (feedbackDialog.value?.open) feedbackDialog.value.close() }); onMounted(load)
</script>

<style scoped>
.context-options{display:grid;gap:12px}.context-options button{min-height:44px;border:1px solid var(--vocab-border);background:var(--vocab-surface-muted);text-align:left}.context-options .selected{outline:2px solid var(--vocab-primary)}.word-card{margin-top:12px}.word-card summary{cursor:pointer;min-height:44px;display:flex;align-items:center}.review-date{font-weight:700}.review-plan{text-align:left;line-height:1.8;padding-left:20px}
.vocabulary-coach{max-width:760px;margin:0 auto;padding:32px 20px 60px;color:#1e293b}.vocabulary-header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.back{color:#64748b;text-decoration:none}.vocabulary-header h1{font-size:28px;margin:12px 0 4px}.vocabulary-header p,.hint,.plan-note,.completion p{margin:0;color:#64748b}.pause,.audio-problem,.feedback-dialog button{border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:10px;padding:9px 12px}.vocabulary-card{margin-top:24px;padding:28px;border:1px solid #dbe5f0;border-radius:20px;background:#fff;box-shadow:0 8px 32px #dbeafe55}.preparation h2,.completion h2{margin:0 0 8px}.scope-label,.lesson-label,.feedback-dialog label{display:grid;gap:8px;color:#475569;font-size:14px}.lesson-label{margin-top:16px}.scope-label select,.lesson-label select,.study-quota select,.feedback-dialog select,.feedback-dialog textarea{padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#fff}.plan-counts{display:flex;gap:34px;margin:24px 0}.plan-counts div{display:grid;gap:3px}.plan-counts strong{color:#0f766e;font-size:30px}.plan-counts span{color:#64748b;font-size:13px}.plan-note{padding:14px;background:#f0fdfa;border-radius:12px;font-size:14px;line-height:1.65}.primary{border:0!important;background:#0f766e!important;color:#fff!important;font-weight:700}.wide{width:100%;margin-top:20px}.state{text-align:center;color:#64748b;padding:30px}.compact{padding:12px}.card-meta{display:flex;justify-content:space-between;gap:10px;margin-bottom:10px;color:#64748b;font-size:14px}.card-meta span:first-child{color:#0f766e;font-weight:700}.study-quota{display:flex;align-items:center;gap:6px;margin-left:auto;color:#475569}.study-quota select{padding:5px 8px;font-size:14px}.word-area{text-align:center;padding:28px 18px 14px}.word-area strong{font-size:40px;letter-spacing:.02em}.speaker{display:inline-grid;place-items:center;vertical-align:middle;margin-left:12px;width:42px;height:42px;border:0;border-radius:50%;background:#ecfdf5;color:#0f766e;font-size:19px}.speaker.playing{animation:pulse 1s infinite}.speaker.failed{background:#fff7ed;color:#c2410c}.ipa{display:block;margin:8px;color:#64748b}.audio-problem{display:block;margin:8px auto 0;border:0;background:transparent;color:#64748b;font-size:12px}.answer-form{display:grid;gap:10px;margin-top:16px}.answer-form input{font-size:17px;padding:13px;border:1px solid #94a3b8;border-radius:10px}.answer-form button,.result button{border:0;border-radius:10px;padding:12px 18px;font-weight:700}.reveal{background:transparent;color:#64748b;font-size:13px}.result{margin-top:20px;padding:16px;border-radius:12px}.result span{display:block;margin-top:8px;font-weight:700}.result p{font-size:14px;margin:10px 0 0}.result.correct{background:#ecfdf5;color:#047857}.result.partial,.result.incorrect,.result.revealed{background:#fff7ed;color:#9a3412}.result.uncertain{background:#eff6ff;color:#1d4ed8}.result-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:14px}.result-actions button{background:#334155;color:#fff}.paused-state{text-align:center;padding:42px 0}.completion{text-align:center}.completion-mark{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:50%;background:#ecfdf5;color:#047857;font-size:25px}.completion .plan-counts{justify-content:center;text-align:left}.feedback-dialog{width:min(440px,calc(100vw - 32px));border:1px solid #dbe5f0;border-radius:18px;padding:24px}.feedback-dialog::backdrop{background:#0f172a55}.feedback-dialog h2{margin:0}.feedback-dialog p{color:#64748b;font-size:14px}.feedback-dialog label{margin-top:16px}.feedback-dialog textarea{resize:vertical}.feedback-dialog>div:last-child{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}.feedback-message{color:#047857!important}@keyframes pulse{50%{transform:scale(1.08)}}@media (prefers-reduced-motion:reduce){.speaker{animation:none;transition:none}}@media(max-width:600px){.vocabulary-header{display:block}.pause{margin-top:16px}.vocabulary-card{padding:20px}.word-area strong{font-size:34px}.card-meta{align-items:flex-start;flex-direction:column}.study-quota{margin-left:0}.plan-counts{gap:22px}.result-actions{justify-content:stretch}.result-actions button{flex:1}}
.inline-notice{margin:0;color:#b45309;font-size:14px}.content-error{margin:12px 0 0;padding:10px 12px;border-radius:10px;background:#fff7ed;color:#9a3412;font-size:14px}.revealed-word{margin-top:12px}.revealed-word strong{font-size:24px}.context-label{margin:0 0 12px;color:#64748b;font-weight:700}.word-area .context-prompt{display:block;font-size:29px;line-height:1.45;letter-spacing:0}.context-hint{margin-top:18px;border:0;border-radius:10px;padding:9px 13px;background:#eff6ff;color:#1d4e7a;font-weight:700}.context-hint-text{margin:14px auto 0;max-width:560px;padding:12px 14px;border-radius:10px;background:#f0fdfa;color:#115e59;text-align:left;line-height:1.6}@media(max-width:600px){.word-area .context-prompt{font-size:23px}}
</style>

<style scoped>
/* 词汇学习独立于学生主布局：在组件内复用学生端花园色系。 */
.vocabulary-coach {
  --vocab-ink: #23382a;
  --vocab-muted: #69786e;
  --vocab-primary: #376d3c;
  --vocab-primary-dark: #285b31;
  --vocab-surface: #edf4e9;
  --vocab-surface-muted: #f4f7f2;
  --vocab-border: #d7e2d5;
  --vocab-warning: #8e5c17;
  color: var(--vocab-ink);
}

.vocabulary-coach .back,
.vocabulary-coach :is(.vocabulary-header p, .hint, .plan-note, .completion p, .state, .card-meta, .ipa, .audio-problem, .reveal, .context-label, .feedback-dialog p) {
  color: var(--vocab-muted);
}

.vocabulary-coach :is(.pause, .audio-problem, .feedback-dialog button) {
  border-color: var(--vocab-border);
  color: var(--vocab-ink);
}

.vocabulary-coach .vocabulary-card,
.vocabulary-coach .feedback-dialog {
  border-color: var(--vocab-border);
  box-shadow: 0 8px 32px rgb(55 109 60 / 9%);
}

.vocabulary-coach :is(.scope-label, .lesson-label, .feedback-dialog label, .study-quota) {
  color: #4e6254;
}

.vocabulary-coach :is(.scope-label select, .lesson-label select, .study-quota select, .feedback-dialog select, .feedback-dialog textarea) {
  border-color: var(--vocab-border);
}

.vocabulary-coach .plan-counts strong,
.vocabulary-coach .card-meta span:first-child,
.vocabulary-coach .speaker {
  color: var(--vocab-primary);
}

.vocabulary-coach .plan-note,
.vocabulary-coach .speaker,
.vocabulary-coach .completion-mark,
.vocabulary-coach .result.correct {
  background: var(--vocab-surface);
}

.vocabulary-coach .primary {
  background: var(--vocab-primary) !important;
}

.vocabulary-coach .primary:hover {
  background: var(--vocab-primary-dark) !important;
}

.vocabulary-coach .speaker.failed,
.vocabulary-coach .result.partial,
.vocabulary-coach .result.incorrect,
.vocabulary-coach .result.revealed {
  background: #fff7e9;
  color: var(--vocab-warning);
}

.vocabulary-coach .answer-form input {
  border-color: #a9c1a8;
}

.vocabulary-coach .result.correct,
.vocabulary-coach .completion-mark,
.vocabulary-coach .feedback-message {
  color: var(--vocab-primary) !important;
}

.vocabulary-coach .result.uncertain {
  background: var(--vocab-surface-muted);
  color: #526357;
}

.vocabulary-coach .result-actions button {
  background: var(--vocab-primary-dark);
}

.vocabulary-coach .feedback-dialog::backdrop {
  background: rgb(35 56 42 / 38%);
}

.vocabulary-coach .inline-notice {
  color: var(--vocab-warning);
}

.vocabulary-coach .context-hint {
  background: var(--vocab-surface);
  color: var(--vocab-primary-dark);
}

.vocabulary-coach .context-hint-text {
  background: #eff5eb;
  color: #426147;
}
.mobile-study-progress,.study-settings summary { display:none; }
@media(max-width:768px) {
  .vocabulary-coach.is-studying { width:100%; padding:8px 12px 16px; }
  .is-studying .vocabulary-header { display:flex; align-items:center; gap:8px; margin-bottom:0; padding-bottom:0; }
  .is-studying .vocabulary-header h1 { display:none; }
  .is-studying .pause { margin:0; min-height:44px; padding:8px; white-space:nowrap; }
  .mobile-study-progress { display:block; flex:1; text-align:center; font-size:14px; }
  .is-studying .study-card { margin-top:4px; padding:12px; box-shadow:none; }
  .is-studying .card-meta { flex-direction:row; align-items:center; margin-bottom:6px; }
  .desktop-study-progress { display:none; }
  .study-settings { position:relative; margin-left:auto; }
  .study-settings summary { display:flex; align-items:center; min-height:44px; cursor:pointer; }
  .study-settings[open] .study-quota { position:absolute; right:0; top:44px; z-index:2; padding:12px; width:max-content; background:white; border:1px solid var(--vocab-border); border-radius:12px; box-shadow:0 4px 16px #23382a18; }
  .is-studying .word-area { padding:16px 4px 8px; overflow-wrap:anywhere; }
  .is-studying .audio-problem { min-height:44px; margin:0 auto; }
  .is-studying .result { margin-top:8px; padding:12px; }
  .is-studying .result p { margin-top:6px; }
  .is-studying .word-card { margin-top:4px; }
  .is-studying .result-actions { margin-top:12px; }
  .is-studying .result-actions button { min-height:44px; }
  .is-studying .answer-form { margin-top:8px; gap:8px; }
  .vocabulary-coach { box-sizing:border-box; padding:12px 16px 24px; }
  .vocabulary-coach .vocabulary-header { padding:0 0 12px; margin-bottom:12px; border:0; background:none; }
  .vocabulary-coach .vocabulary-header h1 { font-size:22px; margin:8px 0 0; }
  .vocabulary-coach .vocabulary-header p,.preparation>.hint { display:none; }
  .vocabulary-coach .back { display:inline-flex; align-items:center; min-height:44px; }
  .vocabulary-coach .vocabulary-card { padding:16px; }
  .preparation h2 { font-size:20px; margin:0 0 12px; }
  .preparation>h2,.preparation>.plan-counts,.preparation>.plan-note { display:none; }
  .preparation .plan-counts { gap:16px; margin:16px 0; }
  .preparation .plan-counts strong { font-size:26px; }
  .preparation .plan-note { font-size:13px; padding:10px; }
}
</style>

<style scoped>.vocabulary-coach:not(.is-studying){max-width:1120px}.study-hints{text-align:center;display:grid;gap:12px;margin:12px auto 20px;max-width:600px}.study-hints p{margin:0;line-height:1.7}.study-hints button{justify-self:center;min-height:44px;padding:9px 18px;border:1px solid var(--vocab-border);border-radius:10px;color:var(--vocab-primary);background:var(--vocab-surface)}@media(min-width:769px){.context-options{grid-template-columns:1fr 1fr}} </style>

<style scoped>
.vocabulary-coach.map-mode{max-width:1320px}
.map-entry{display:grid;gap:8px}
.map-entry .scope-label{display:grid;gap:8px;max-width:400px}
.map-entry .scope-label select{min-height:44px}
.learning-mode-entry{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0 4px;max-width:760px}
.learning-mode-entry button{display:grid;gap:6px;text-align:left;min-height:72px;padding:14px 16px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg-card);color:var(--color-text-primary);cursor:pointer}
.learning-mode-entry button[aria-pressed="true"]{border-color:var(--color-secondary);background:var(--color-secondary-bg)}
.learning-mode-entry button:focus-visible,.existing-round button:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}
.learning-mode-entry small,.learning-mode-entry p{color:var(--color-text-secondary);line-height:1.5}
.learning-mode-entry p{grid-column:1/-1;margin:0;font-size:13px}
.content-pending,.existing-round{padding:12px 16px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-bg-card);line-height:1.6}
.content-pending p,.existing-round p{margin:4px 0;font-size:14px}
.existing-round .el-button,.content-pending .recover-round,.start-due-review{min-height:44px;margin-top:8px}
@media(max-width:700px){.vocabulary-coach.map-mode{padding:12px 12px 24px}.map-entry .scope-label{max-width:none}.learning-mode-entry{grid-template-columns:minmax(0,1fr);gap:8px;margin:8px 0}.learning-mode-entry button{min-height:64px;padding:10px 12px}.learning-mode-entry p{font-size:12px}}
</style>

<style scoped>
.vocabulary-coach.is-studying { max-width:1120px; }
.choice-card .word-area { padding:32px 16px 8px; }
.choice-card .word-area strong { font-size:clamp(38px, 4vw, 56px); overflow-wrap:anywhere; }
.choice-card .study-hints { min-height:96px; margin:4px auto 12px; align-content:center; }
.choice-card .study-hints p { font-size:17px; color:var(--vocab-ink); }
.choice-card .hint-placeholder { color:var(--vocab-muted); font-size:14px; }
.choice-card .context-options { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.choice-card .context-options button { min-height:100px; padding:14px; border:1px solid var(--vocab-border); border-radius:16px; background:var(--vocab-surface-muted); color:var(--vocab-ink); text-align:center; font-size:17px; line-height:1.45; overflow-wrap:anywhere; }
.choice-card .context-options button.selected { border-color:var(--vocab-primary); background:#e5f0e2; outline:2px solid var(--vocab-primary); outline-offset:-2px; }
.choice-card .context-options button:focus-visible,.study-controls button:focus-visible { outline:3px solid var(--vocab-primary); outline-offset:2px; }
.result-actions .primary { width:100%; min-height:52px; }
.result-actions.has-retry { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
.result-actions .retry-action { min-height:52px; border:1px solid var(--vocab-primary); background:#fff; color:var(--vocab-primary-dark); }
.result-details { margin-top:8px; border-top:1px solid currentColor; }
.result-details summary { display:flex; align-items:center; min-height:44px; width:max-content; max-width:100%; cursor:pointer; font-size:14px; font-weight:600; }
.result-details button { margin-top:12px; background:#fff; color:inherit; }
.choice-form { margin-top:0; }
.choice-form .primary { min-height:50px; }
.choice-form small[role="status"]:empty { display:none; }
.study-controls { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin-top:10px; padding:12px 0 0; border-top:1px solid var(--vocab-border); }
.study-controls button { display:grid; place-content:center; justify-items:center; gap:2px; min-height:60px; border:0; border-radius:12px; background:transparent; color:var(--vocab-primary-dark); cursor:pointer; }
.study-controls button:disabled { opacity:.45; cursor:default; }
.study-controls strong { font-size:22px; line-height:1.2; }
.study-controls small { font-size:12px; line-height:1.3; }
.choice-audio-problem { justify-self:center; }
@media(min-width:769px) {
  .study-card .result { max-width:700px; margin-inline:auto; }
  .study-workspace.has-choices { display:grid; grid-template-columns:minmax(280px,.8fr) minmax(420px,1.2fr); grid-template-rows:minmax(160px,auto) minmax(100px,auto) auto auto; column-gap:32px; align-items:start; }
  .choice-card .study-workspace.has-choices .word-area { grid-column:1; grid-row:1; }
  .choice-card .study-workspace.has-choices .study-hints { grid-column:1; grid-row:2; }
  .choice-card .study-workspace.has-choices .answer-form { grid-column:2; grid-row:1 / span 4; }
  .choice-card .study-workspace.has-choices .study-controls { grid-column:1; grid-row:3; }
  .choice-card .study-workspace.has-choices .choice-audio-problem { grid-column:1; grid-row:4; }
}
@media(max-width:768px) {
  .vocabulary-coach.is-studying .vocabulary-header { position:sticky; top:0; z-index:6; padding:8px 12px; background:#f7faf8; border-bottom:1px solid var(--vocab-border); }
  .mobile-study-progress { display:grid; gap:2px; min-width:0; }
  .mobile-study-progress strong { font-size:14px; font-weight:700; }
  .mobile-study-progress small { font-size:11px; color:var(--vocab-muted); }
  .is-studying .study-card.choice-card { padding:14px 14px 112px; }
  .choice-card .word-area { padding:22px 4px 4px; }
  .choice-card .word-area strong { font-size:clamp(36px, 10vw, 48px); }
  .choice-card .study-hints { min-height:52px; margin:4px 0 12px; gap:6px; }
  .choice-card .study-hints p { font-size:14px; line-height:1.45; }
  .choice-card .context-options { gap:10px; }
  .choice-card .context-options button { min-height:88px; padding:10px; font-size:15px; }
  .choice-card .choice-form { gap:8px; }
  .study-controls { position:fixed; left:0; right:0; bottom:0; z-index:5; margin:0; padding:8px 12px max(8px,env(safe-area-inset-bottom)); border:1px solid var(--vocab-border); border-bottom:0; border-radius:18px 18px 0 0; background:#fff; box-shadow:0 -8px 24px rgb(35 56 42 / 10%); }
  .study-controls button { min-height:56px; }
}
@media(max-width:360px) {
  .is-studying .study-card.choice-card { padding-inline:10px; }
  .choice-card .word-area { padding:8px 4px 0; }
  .choice-card .study-hints { min-height:34px; margin:0 0 6px; }
  .choice-card .context-options { gap:8px; }
  .choice-card .context-options button { min-height:70px; font-size:14px; }
  .choice-card .choice-form .primary { min-height:44px; }
  .mobile-study-progress strong { font-size:13px; }
}
</style>
