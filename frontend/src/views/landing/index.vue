<template>
  <div class="home-entry" :class="{ 'mobile-public-entry': mobile }">
    <HomeCoachLoginDialog v-model="loginOpen" :role="role" :entry-only="mobile && page !== 'chat'" @authenticated="resumeConversation" @closed="focusInput" />
    <header v-if="mobile && (page === 'home' || page === 'profile')" class="mobile-public-header"><h1>{{ page === 'home' ? '工具' : '我的' }}</h1><button type="button" @click="login()">登录</button></header>
    <div v-if="mobile && page === 'home'" class="mobile-home-content"><MobileTools :guest="!auth.isLoggedIn" /></div>
    <main v-else-if="mobile && page === 'profile'" class="mobile-guest-profile"><User aria-hidden="true" /><h2>登录，继续学习</h2><button type="button" @click="login()">登录 / 注册</button></main>
    <div v-else-if="nativeReady && page === 'chat'" class="native-coach"><AiTeacher :key="nativeKey">
      <template v-if="!mobile" #navigation><HomeNavigation :logged-in="true" @chat="page = 'chat'" @wrong="openWrongBook" @workspace="enterWorkspace" @history="router.push('/student/ai-teacher')" @new="nativeKey++" /></template>
    </AiTeacher></div>
    <div v-else class="ai-teacher-page">
      <div class="ai-teacher-layout">
        <HomeNavigation v-if="!mobile" :wrong="page === 'wrong'" :logged-in="auth.isLoggedIn" @chat="page = 'chat'" @wrong="openWrongBook" @workspace="enterWorkspace" @history="enterWorkspace" @new="startNew" />
        <div class="chat-main" :class="{ 'wrongbook-main': page === 'wrong' }">
          <header class="chat-header" :class="{ 'mobile-chat-heading': mobile && page === 'chat' }">
            <button v-if="mobile && page === 'chat'" class="mobile-new-chat" type="button" :aria-label="auth.isLoggedIn ? '查看最近对话' : '登录查看最近对话'" @click="auth.isLoggedIn ? enterWorkspace() : login()"><Expand aria-hidden="true" /></button>
            <div class="chat-header-left"><span class="chat-header-icon" v-if="!mobile">AI</span><strong>{{ page === 'wrong' ? '错题本' : mobile ? 'AI 教练' : '普通对话 · Seven老师' }}</strong></div>
            <select v-if="!mobile" v-model="role" aria-label="体验身份" :disabled="busy"><option value="student">学生体验</option><option value="teacher">教师体验</option></select>
            <button class="account-button" @click="auth.isLoggedIn ? enterWorkspace() : login()"><Sunny />{{ auth.isLoggedIn ? '个人中心' : '登录' }}</button>
          </header>
          <template v-if="page === 'chat'">
            <div class="messages-area" ref="messageArea" aria-live="polite">
              <div v-if="!displayedMessages.length" class="welcome-message">
                <div class="mobile-coach-greeting"><Sunny aria-hidden="true" /><span>我是 Seven 老师。<br />学习上的问题，尽管问我。</span></div>
                <h3>今天，我们一起弄懂什么？</h3>
                <p>写下题目、卡住的步骤，或上传题目图片，我会一步步陪你分析。</p>
                <div class="welcome-actions" aria-label="选择学习任务">
                  <button v-for="task in welcomeTasks" :key="task.title" :class="{ 'vocabulary-welcome-task': task.to === '/student/ai-teacher/vocabulary' }" type="button" :disabled="busy || initializing" @click="task.to ? openAccountTool(task.to) : fillPrompt(task.prompt)">
                    <span class="welcome-task-icon"><component :is="task.icon" /></span><span class="welcome-task-copy"><strong>{{ task.title }}</strong><small>{{ task.description }}</small></span><ArrowRight />
                  </button>
                </div>
              </div>
              <div v-for="(message, i) in displayedMessages" :key="i" class="message-row" :class="message.role">
                <div class="msg-bubble"><small v-if="message.role === 'assistant'">Seven老师</small><div class="msg-text" v-html="renderRichMarkdown(message.content)"></div></div>
              </div>
              <p v-if="busy" role="status">正在思考，请稍候…</p>
            </div>
            <div class="input-area">
              <p v-if="error" role="alert" class="entry-error">{{ error }} <button v-if="resumeFailed" type="button" @click="resumeConversation">重新连接对话</button></p>
              <p v-if="initializing && auth.isLoggedIn" class="trial-note" role="status">正在连接这段对话…</p>
              <form class="composer-shell" @submit.prevent="submit">
                <div class="input-row"><div class="chat-input-field"><textarea ref="inputField" v-model="question" class="chat-input" aria-label="输入问题" placeholder="输入问题，或说说你卡在哪里…" rows="2" maxlength="1200" :disabled="busy || initializing" @keydown.enter.exact="onEnter" /></div></div>
                <div class="composer-toolbar">
                  <button type="button" class="upload-btn" @click="openAccountTool()" aria-label="上传题目或图片" title="登录后上传题目"><Plus class="desktop-upload-icon" /><Camera class="mobile-camera-icon" /><span class="upload-label">上传题目</span></button>
                  <button v-if="!mobile" type="button" class="material-tool" @click="openAccountTool()" title="登录后选择教材"><Folder />教材</button>
                  <button v-if="!mobile" type="button" class="model-selector" @click="openAccountTool()" title="登录后选择模型">AI 教练<ArrowDown /></button>
                  <button v-if="!mobile" type="button" class="instruction-settings-button" @click="openAccountTool()" title="登录后设置指令"><EditPen />指令</button>
                  <details v-if="mobile" class="mobile-composer-more"><summary>更多</summary><div><button type="button" @click="openAccountTool()">教材</button><button type="button" @click="openAccountTool()">AI 教练</button><button type="button" @click="openAccountTool()">指令</button></div></details>
                  <button type="submit" class="send-btn" aria-label="发送" :disabled="busy || initializing || resumeFailed || !question.trim()"><Top />发送</button>
                </div>
              </form>
              <p class="trial-note">{{ auth.isLoggedIn ? 'AI 回答请结合实际教材核对' : mobile ? `免费体验 · 剩余 ${remaining} 次` : `免费体验 · 剩余 ${remaining} 次真实 AI 回复；上传题目、教材和词汇学习需登录` }}</p>
            </div>
          </template>
          <main v-else class="home-wrongbook">
            <div class="wrongbook-preview-note"><span>示例体验 · 登录后查看和管理自己的错题</span><button @click="login(true)">登录我的错题本 →</button></div>
            <WrongBook :preview-items="homeWrongbookExamples" @login-required="login(true)" />
          </main>
        </div>
      </div>
    </div>
    <MobileBottomNavigation v-if="mobile" :items="publicNavigation" :active-to="`/?tab=${page}`" />
  </div>
</template>
<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch, nextTick, defineAsyncComponent, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MobileTools from '../student/MobileTools.vue'
import MobileBottomNavigation from '@/components/MobileBottomNavigation.vue'
import { useAuthStore } from '@/stores/auth'
import request from '@/api/request'
import HomeNavigation from './HomeNavigation.vue'
import HomeCoachLoginDialog from './HomeCoachLoginDialog.vue'
import WrongBook from '../student/WrongBook.vue'
import { homeWrongbookExamples } from './homeWrongbookExamples'
import { welcomeTasks } from '../student/coachWelcomeTasks'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { Sunny, ArrowRight, ArrowDown, Plus, Camera, Expand, Folder, EditPen, Top, Grid, ChatDotRound, Reading, User } from '@element-plus/icons-vue'
import 'katex/dist/katex.min.css'
const AiTeacher = defineAsyncComponent(() => import('../student/AiTeacher.vue'))
const nativeReady = ref(false), nativeKey = ref(0)
const loginOpen = ref(false), resumeFailed = ref(false), pendingQuestion = ref('')
const messageArea = ref<HTMLElement>(), inputField = ref<HTMLTextAreaElement>()
function focusInput() { if (!initializing.value && !resumeFailed.value) void nextTick(() => inputField.value?.focus()) }
function fillPrompt(text: string) { question.value = text; void nextTick(() => inputField.value?.focus()) }
function openAccountTool(path = '/student/ai-teacher') { if (busy.value || initializing.value) return; sessionStorage.setItem('home-coach-draft', question.value); if (auth.isLoggedIn && auth.activeRole === 'student') router.push({path, query:{homeEntry:'1'}}); else if (auth.isLoggedIn) enterWorkspace(); else router.push({path:"/login",query:{redirect:`${path}?homeEntry=1`,role:role.value}}) }
function startNew() { if (busy.value || initializing.value) return; if (auth.isLoggedIn && auth.activeRole === 'student') { nativeReady.value = true; page.value = 'chat' } else if (!auth.isLoggedIn) login(); else enterWorkspace() }

const router = useRouter(), route = useRoute(), auth = useAuthStore()
const mobileQuery = window.matchMedia('(max-width: 768px)')
const mobile = ref(mobileQuery.matches)
function entryPage() { return mobile.value && ['home', 'chat', 'wrong', 'profile'].includes(String(route.query.tab)) ? String(route.query.tab) : 'chat' }
const role = ref<'student' | 'teacher'>('student'), page = ref(entryPage())
const publicNavigation = computed(() => [
  { to:'/?tab=chat', label:'AI 教练', icon:ChatDotRound },
  { to: auth.isLoggedIn ? '/student/wrong-book' : '/?tab=wrong', label:'错题本', icon:Reading },
  { to: auth.isLoggedIn ? '/student/mobile-tools' : '/?tab=home', label:'工具', icon:Grid },
  { to: auth.isLoggedIn ? '/student/profile' : '/?tab=profile', label:'我的', icon:User },
])
watch(() => route.query.tab, () => { page.value = entryPage() })
function resizeEntry() { mobile.value = mobileQuery.matches; if (!mobile.value && ['home', 'profile'].includes(page.value)) page.value = 'chat' }
mobileQuery.addEventListener('change', resizeEntry)
onUnmounted(() => mobileQuery.removeEventListener('change', resizeEntry))
const question = ref(sessionStorage.getItem('home-coach-draft') || ''), grade = ref('小学四年级'), subject = ref('不限学科')
type Message = { role: 'user' | 'assistant'; content: string }
const messages = ref<Message[]>([]), remaining = ref(3), busy = ref(false), initializing = ref(true), error = ref('')
const displayedMessages = computed<Message[]>(() => pendingQuestion.value ? [...messages.value, {role:'user',content:pendingQuestion.value}] : messages.value)
let requestId = '', requestQuestion = ''
watch(displayedMessages, () => { if (messages.value.length) sessionStorage.setItem('home-coach-has-conversation', '1'); void nextTick(() => { if(messageArea.value) messageArea.value.scrollTop = messageArea.value.scrollHeight }) })
watch(question, value => sessionStorage.setItem('home-coach-draft', value))
function login(wrong = false) {
  if (busy.value || (initializing.value && page.value === 'chat')) return
  sessionStorage.setItem('home-coach-draft', question.value)
  if (wrong) { router.push({ path:'/login', query:{ homeCoach:'wrong', role:role.value } }); return }
  loginOpen.value = true
}
function enterWorkspace() {
  if (!auth.isLoggedIn) { login(); return }
  router.push(auth.activeRole === 'student' ? '/student/ai-teacher' : auth.activeRole === 'parent' ? '/parent/dashboard' : '/teacher/dashboard')
}
function openWrongBook() {
  if (!auth.isLoggedIn) { page.value = 'wrong'; return }
  router.push(auth.activeRole === 'student' ? '/student/wrong-book' : auth.activeRole === 'parent' ? '/parent/wrong-book' : '/teacher/students')
}
function onEnter(event: KeyboardEvent) { if (!event.isComposing) { event.preventDefault(); void submit() } }
async function submit() {
  if (busy.value || initializing.value || resumeFailed.value || !question.value.trim()) return
  if (!auth.isLoggedIn && remaining.value === 0) { login(); return }
  busy.value = true; error.value = ''
  const text = question.value.trim()
  pendingQuestion.value = text
  if (requestQuestion !== text) { requestQuestion = text; requestId = crypto.randomUUID() }
  try {
    const result = await request.post(`/home-coach/${auth.isLoggedIn ? 'continue' : 'trial'}`, { question:text, requestId, role:role.value, grade:grade.value, subject:subject.value }) as any
    messages.value = result.data.messages; remaining.value = result.data.remaining
    question.value = ''; requestQuestion = ''; requestId = ''
  } catch (e: any) {
    if (e.response?.status === 403 && !auth.isLoggedIn) { remaining.value = 0; loginOpen.value = true }
    error.value = typeof e.response?.data?.message === 'string' ? e.response.data.message : '暂时无法完成回答，请稍后重试。你的问题已保留。'
  } finally { pendingQuestion.value = ''; busy.value = false }
}
async function resumeConversation() {
  if (auth.activeRole === 'parent') { await router.push('/parent/dashboard'); return }
  if (mobile.value && auth.activeRole === 'teacher') { await router.push('/teacher/dashboard'); return }
  if (mobile.value && auth.activeRole === 'student' && page.value !== 'chat') { await router.push('/student/ai-teacher'); return }
  initializing.value = true; resumeFailed.value = false; error.value = ''
  nativeReady.value = false
  role.value = auth.activeRole === 'teacher' ? 'teacher' : 'student'
  try {
    const result = await request.get('/home-coach/continue') as any
    messages.value = result.data.messages; remaining.value = result.data.remaining
  } catch {
    resumeFailed.value = true
    error.value = '已经登录，但暂时无法连接原对话。记录和输入仍保留，请重新连接。'
  } finally { initializing.value = false; focusInput() }
}
onMounted(async () => {
  try {
    if (auth.isLoggedIn) await auth.restoreSession()
    if (mobile.value && auth.activeRole && auth.activeRole !== 'student') { enterWorkspace(); return }
    if (mobile.value && auth.activeRole === 'student' && page.value !== 'chat') { await router.replace('/student/mobile-tools'); return }
    if (auth.activeRole === 'teacher') role.value = 'teacher'
    const result = await request.get(`/home-coach/${auth.isLoggedIn ? 'continue' : 'trial'}`) as any
    messages.value = result.data.messages; remaining.value = result.data.remaining
    nativeReady.value = auth.isLoggedIn && auth.activeRole === 'student' && messages.value.length === 0 && !question.value
  } catch { error.value = '暂时无法连接学习教练，请刷新重试。' }
  finally { initializing.value = false }
})
</script>
<style scoped src="../student/aiTeacherWorkspace.css"></style>
<style scoped src="./homeCoachLayout.css"></style>
<style scoped src="../student/mobileCoach.css"></style>
