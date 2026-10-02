<template>
  <section class="course-coach" :class="{ 'has-animation': animation.lesson.value }">
    <header class="coach-header"><button class="mobile-back-icon"  :aria-label="route.query.from === 'today' ? '返回今日学习' : '返回课程'" @click="back">‹ {{ route.query.from === 'today' ? '返回今日学习' : '返回课程' }}</button><strong>{{ lesson?.title || '课程学习' }}</strong><router-link :to="{ query: { ...route.query, view: 'content' } }">课文与练习</router-link></header>
    <LessonAnimationPlayer ref="animationPlayer" v-if="animation.lesson.value" :key="animation.lesson.value.lessonRef + animation.lesson.value.catalogVersion"
      :lesson="animation.lesson.value" :coach-available="!!session" :saving="animation.saving.value" :feedback="animation.feedback.value" :save-error="animation.error.value"
      @position="animation.savePosition" @checkpoint="animation.confirmOption" @retry-save="animation.retrySave"
      @source="openSource" @ask-coach="askCoach" />
    <p v-if="animation.error.value && !animation.lesson.value" class="animation-unavailable" role="status">{{ animation.error.value }} <button @click="animation.load">重试动画</button></p>
    <p v-if="sourceError" class="animation-unavailable" role="alert">{{ sourceError }}</p>
    <details class="coach-pane" :open="!animation.lesson.value || coachExpanded" @toggle="onCoachToggle">
    <summary v-show="animation.lesson.value">问问教练 <span>提问、练习或回顾</span></summary>
    <nav v-if="session" class="coach-modes" aria-label="教学模式">
      <button v-for="(label, i) in courseCoachModes" :key="label" :class="{ active: mode === i }" :aria-current="mode === i ? 'step' : undefined" :disabled="busy || openingFailed" @click="switchMode(i)"><span>{{ i + 1 }}</span>{{ label }}</button>
    </nav>
    <div ref="conversation" class="coach-conversation" role="log" aria-label="课程对话" aria-live="polite">
      <p v-if="loading" class="muted">正在准备本课学习地图与对话…</p>
      <p v-else-if="session && !messages.length" class="empty">可以直接提问，或者告诉教练你想从哪里开始。</p>
      <article v-for="message in visibleMessages" :key="message.id" :class="['message', message.role]">
        <small v-if="message.role === 'assistant'">向阳学习教练</small>
        <div v-if="message.role === 'assistant'" v-html="renderRichMarkdown(message.content)"></div>
        <p v-else>{{ message.content }}</p>
      </article>
    </div>
    <footer>
      <p v-if="error" role="alert" class="error">{{ animation.lesson.value && error === '本课教材暂不可用，请联系老师检查教材绑定或访问权限。' ? '教练暂时无法读取本课资料，可以继续看动画。' : error }} <button v-if="!session && !loading" @click="load">重试</button><button v-else-if="openingFailed && !busy" @click="retryOpening">重试学习地图</button></p>
      <form v-if="session" @submit.prevent="send">
        <div class="composer-label">当前：{{ courseCoachModes[mode] }}<span>{{ busy ? '正在处理…' : '对话自动保存' }}</span></div>
        <div class="composer"><textarea v-model="draft" aria-label="给学习教练的消息" placeholder="说说你的想法，或者直接提问……" rows="2" :readonly="busy" @keydown="onKeydown"></textarea><button type="submit" :disabled="busy || openingFailed || !draft.trim()">{{ busy ? '请稍候' : '发送 ↑' }}</button></div>
        <small class="muted">Enter 发送 · Shift + Enter 换行</small>
      </form>
    </footer>
    </details>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import LessonAnimationPlayer from './components/LessonAnimationPlayer.vue'
import { useLessonAnimation } from '@/composables/useLessonAnimation'
import { lessonAnimationApi } from '@/api/lesson-animation'
import request from '@/api/request'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { courseCoachOpeningFor, courseCoachOpening, courseCoachKbIds, courseCoachInstruction, courseCoachModes, createCourseCoachSession, readCourseCoachMode, type CoachMessage, type CoachSession, type CoachTransport } from '@/utils/courseCoach'
const route = useRoute(), router = useRouter()
const animation = useLessonAnimation(computed(() => `lesson:${route.params.id}`))
const animationPlayer = ref<{pauseAndSave():void}|null>(null)
const coachExpanded = ref(false), sourceError = ref('')
function onCoachToggle(event: Event) {
  if (!animation.lesson.value) return
  const open = (event.target as HTMLDetailsElement).open
  if (open && !coachExpanded.value) animationPlayer.value?.pauseAndSave()
  coachExpanded.value = open
}
function askCoach() { animationPlayer.value?.pauseAndSave(); coachExpanded.value = true }
async function openSource(page: number) {
  if (!animation.lesson.value) return
  sourceError.value = ''
  const epoch = captureSessionEpoch(), ref = animation.lesson.value.lessonRef
  const preview = window.open('', '_blank')
  if (preview) preview.opener = null
  try {
    const url = await lessonAnimationApi.source(animation.lesson.value, page)
    if (!isSessionEpochCurrent(epoch) || animation.lesson.value?.lessonRef !== ref) { preview?.close(); return }
    if (preview) preview.location.href = url
    else sourceError.value = '浏览器阻止了教材预览，请允许打开窗口后重试。'
  } catch { preview?.close(); sourceError.value = '教材暂时打不开，请再次点击来源。' }
}
const lesson = ref<{title: string; courseRef: string; courseName: string} | null>(null)
const session = ref<CoachSession | null>(null), messages = ref<CoachMessage[]>([])
const draft = ref(''), mode = ref(0), busy = ref(false), loading = ref(false), error = ref(''), openingFailed = ref(false)
const openingContent = ref('')
const visibleMessages = computed(() => messages.value.filter((m, i) => !(i === 0 && m.role === 'user' && [courseCoachOpening, openingContent.value].includes(m.content))))
const conversation = ref<HTMLElement | null>(null)
let generation = 0, coach: ReturnType<typeof createCourseCoachSession> | null = null
const api: CoachTransport = async <T,>(path: string, method = 'GET', body?: unknown, key?: string): Promise<T> => {
  const response: any = await request({ url: path, method, data: body, ...(method !== 'GET' ? {headers: {'Idempotency-Key': key || crypto.randomUUID()}} : {}) })
  return response?.data ?? response
}
async function scroll() { await nextTick(); if (conversation.value) conversation.value.scrollTop = conversation.value.scrollHeight }
function message(error: any) { return error?.response?.data?.message || error?.message || '服务暂不可用，请重试' }
async function load() {
  const run = ++generation, epoch = captureSessionEpoch()
  const current = () => run === generation && isSessionEpochCurrent(epoch)
  coachExpanded.value = false; sourceError.value = ''; openingFailed.value = false; loading.value = true; busy.value = true; error.value = ''; session.value = null; coach = null; messages.value = []; draft.value = ''; lesson.value = null
  try {
    const lessonRef = `lesson:${route.params.id}`
    if (!/^lesson:[1-9]\d*$/.test(lessonRef)) throw new Error('课时不存在')
    const [detail, materials] = await Promise.all([
      api<{lesson: {title: string; courseRef: string; courseName: string}}>(`/student/learning-lessons/${encodeURIComponent(lessonRef)}`),
      api<{materials: Array<{contentRef: string; subject: string; grade: string}>}>(`/student/learning-lessons/${encodeURIComponent(lessonRef)}/coach-context`),
    ])
    if (!current()) return
    lesson.value = detail.lesson
    if (!materials.materials.length) throw new Error('本课教材暂不可用，请联系老师检查教材绑定或访问权限。')
    const kbIds = materials.materials.map(m => Number(m.contentRef.split(':')[1])).sort((a,b) => a-b)
    const scope = {lessonRef, courseTitle: detail.lesson.courseName, lessonTitle: detail.lesson.title, points: [] as string[]}
    openingContent.value = courseCoachOpeningFor(scope)
    const sessions = await api<CoachSession[]>('/student/chat-sessions')
    if (!current()) return
    let found = sessions.find(s => readCourseCoachMode(s.learningRequirements, lessonRef) !== null && courseCoachKbIds(s.selectedKbIds).join(',') === kbIds.join(','))
    if (!found) found = await api<CoachSession>('/student/chat-sessions', 'POST', {title: scope.lessonTitle.slice(0,200), subject: materials.materials[0].subject || '', grade: materials.materials[0].grade || '', kbIds, learningRequirements: courseCoachInstruction(scope,0)})
    if (!current()) return
    const history = await api<CoachMessage[]>(`/student/chat-sessions/${found.id}/messages`)
    if (!current()) return
    mode.value = readCourseCoachMode(found.learningRequirements, lessonRef) ?? 0
    coach = createCourseCoachSession(api, scope, found, mode.value)
    session.value = found; messages.value = history.filter(m => ['user','assistant'].includes(m.role))
    const opening = await coach.resume(history)
    if (!current()) return
    if (opening) history.push(opening.userMessage, opening.assistantMessage)
    session.value = found; messages.value = history.filter(m => ['user','assistant'].includes(m.role)); await scroll()
  } catch (e) { if (current()) { error.value = message(e); openingFailed.value = !!session.value && !messages.value.length } }
  finally { if (current()) {loading.value = false; busy.value = false} }
}
async function retryOpening() {
  if (!coach || busy.value) return
  const run = generation, epoch = captureSessionEpoch(); busy.value = true; error.value = ''
  try {
    const result = await coach.resume(messages.value)
    if (run !== generation || !isSessionEpochCurrent(epoch)) return
    if (result) messages.value.push(result.userMessage, result.assistantMessage)
    openingFailed.value = false; await scroll()
  } catch (e) { if (run === generation && isSessionEpochCurrent(epoch)) error.value = message(e) }
  finally { if (run === generation && isSessionEpochCurrent(epoch)) busy.value = false }
}
async function switchMode(next: number) {
  if (!coach || busy.value) return
  coachExpanded.value = true
  const run = generation, epoch = captureSessionEpoch(); busy.value = true; error.value = ''
  try { const value = await coach.switchMode(next); if (run === generation && isSessionEpochCurrent(epoch)) mode.value = value }
  catch (e) { if (run === generation && isSessionEpochCurrent(epoch)) error.value = message(e) }
  finally { if (run === generation && isSessionEpochCurrent(epoch)) busy.value = false }
}
async function send() {
  if (!coach || busy.value || openingFailed.value || !draft.value.trim()) return
  const run = generation, epoch = captureSessionEpoch(); busy.value = true; error.value = ''
  try { const result = await coach.send(draft.value.trim()); if (run !== generation || !isSessionEpochCurrent(epoch)) return; messages.value.push(result.userMessage,result.assistantMessage); draft.value = ''; await scroll() }
  catch (e) { if (run === generation && isSessionEpochCurrent(epoch)) error.value = message(e) }
  finally { if (run === generation && isSessionEpochCurrent(epoch)) busy.value = false }
}
function onKeydown(e: KeyboardEvent) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void send() } }
async function back() {
  animationPlayer.value?.pauseAndSave()
  await animation.flush()
  if (route.query.from === 'today') { void router.push('/student/dashboard#today-learning'); return }
  const source = route.query.returnTo
  if (typeof source === 'string' && /^\/student\/learning-courses\/[^/?#]+(?:[?#].*)?$/.test(source)) {
    void router.push(source)
    return
  }
  void router.push(lesson.value ? `/student/courses/${lesson.value.courseRef.split(':')[1]}` : '/student/courses')
}
watch(() => route.params.id, load, {immediate: true})
const unsubscribe = subscribeSessionEpoch(() => { generation++; coach = null; session.value = null; messages.value = []; draft.value = ''; lesson.value = null })
onBeforeRouteLeave(async () => { animationPlayer.value?.pauseAndSave(); await animation.flush() })
onBeforeUnmount(() => { generation++; unsubscribe() })
</script>
<style scoped>
.coach-pane{display:contents}.has-animation{height:auto!important;min-height:0!important;overflow:visible}.has-animation .animation-class{margin:18px}.has-animation .coach-pane{display:block;border-top:1px solid #e3e8dd}.coach-pane summary{padding:18px 24px;cursor:pointer;font-size:16px;font-weight:600;min-height:44px}.coach-pane summary span{font-weight:400;color:#87917f;font-size:12px;margin-left:12px}.has-animation .coach-conversation{max-height:420px;min-height:160px}.animation-unavailable{padding:10px 20px;font-size:14px;color:#88714e}.animation-unavailable button{border:0;background:none;text-decoration:underline;color:#41694b;min-height:44px}@media(max-width:640px){.has-animation .animation-class{margin:10px 6px}.coach-pane summary{padding:16px}.has-animation .coach-header{flex-wrap:wrap}.has-animation .coach-header strong{order:3;flex-basis:100%}.has-animation .coach-conversation{max-height:55dvh}}

.course-coach{height:calc(100dvh - 110px);min-height:460px;display:flex;flex-direction:column;background:white;border:1px solid #e2e8df;border-radius:12px;overflow:hidden;color:#2b4235}.coach-header{display:flex;align-items:center;gap:22px;padding:16px 24px;border-bottom:1px solid #e6ebe3}.coach-header strong{font-size:17px;flex:1}.coach-header a{font-size:12px;color:#627665;white-space:nowrap}.course-coach button{font:inherit;cursor:pointer}.coach-header button{border:0;background:none;color:#627665;white-space:nowrap}.coach-modes{display:flex;border-bottom:1px solid #e6ebe3;padding:0 20px}.coach-modes button{flex:1;padding:16px 6px;background:none;border:0;border-bottom:2px solid transparent;color:#8a978a;font-size:14px}.coach-modes button.active{color:#3b6c48;border-bottom-color:#3b6c48}.coach-modes span{margin-right:8px}.coach-conversation{flex:1;min-height:0;overflow-y:auto;padding:24px max(24px,calc((100% - 880px)/2))}.message{margin-bottom:24px;line-height:1.8;overflow-wrap:anywhere}.message small{color:#7f8e7f}.message.user{margin-left:auto;max-width:80%;width:fit-content;background:#edf4e8;padding:10px 16px;border-radius:10px}.message p{white-space:pre-wrap;margin:0}.message :deep(pre){overflow-x:auto}.empty,.muted{color:#82917f;font-size:13px}.empty{text-align:center;margin-top:35px}footer{border-top:1px solid #e6ebe3;padding:14px max(24px,calc((100% - 880px)/2)) 18px}.composer-label{display:flex;justify-content:space-between;font-size:12px;color:#71806b;margin-bottom:8px}.composer{border:1px solid #cddcc5;border-radius:8px;display:flex;align-items:flex-end;padding:10px;gap:12px}.composer textarea{flex:1;min-width:0;border:0;outline:none;resize:vertical;background:transparent;font:inherit;line-height:1.7;max-height:180px}.composer button{background:#3b6c48;color:white;border:0;border-radius:6px;padding:9px 18px;white-space:nowrap}.course-coach button:disabled{opacity:.5;cursor:wait}.error{color:#a53939;font-size:13px}.coach-modes button:focus-visible,.course-coach button:focus-visible{outline:2px solid #3b6c48;outline-offset:-3px}@media(max-width:640px){.course-coach{height:calc(100dvh - 100px);min-height:400px}.coach-header{padding:12px;gap:12px}.coach-header strong{font-size:14px}.coach-modes{padding:0 8px}.coach-modes button{font-size:12px}.coach-modes span{display:none}.coach-conversation{padding:18px 14px}footer{padding:12px 14px}.composer-label span{font-size:11px}}
</style>
