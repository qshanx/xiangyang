<template>
  <div class="home-entry">
    <HomeCoachLoginDialog v-model="loginOpen" :role="role" @authenticated="resumeConversation" @closed="focusInput" />
    <div v-if="nativeReady && page === 'chat'" class="native-coach"><AiTeacher :key="nativeKey">
      <template #navigation><HomeNavigation :logged-in="true" @chat="page = 'chat'" @wrong="openWrongBook" @workspace="enterWorkspace" @history="router.push('/student/ai-teacher')" @new="nativeKey++" /></template>
    </AiTeacher></div>
    <div v-else class="ai-teacher-page">
      <div class="ai-teacher-layout">
        <HomeNavigation :wrong="page === 'wrong'" :logged-in="auth.isLoggedIn" @chat="page = 'chat'" @wrong="openWrongBook" @workspace="enterWorkspace" @history="enterWorkspace" @new="startNew" />
        <div class="chat-main">
          <header class="chat-header">
            <div class="chat-header-left"><span class="chat-header-icon">AI</span><strong>{{ page === 'wrong' ? '示例错题本' : '普通对话 · Seven老师' }}</strong></div>
            <select v-model="role" aria-label="体验身份" :disabled="busy"><option value="student">学生体验</option><option value="teacher">教师体验</option></select>
            <button class="account-button" @click="auth.isLoggedIn ? enterWorkspace() : login()"><Sunny />{{ auth.isLoggedIn ? '个人中心' : '登录' }}</button>
          </header>
          <template v-if="page === 'chat'">
            <div class="messages-area" ref="messageArea" aria-live="polite">
              <div v-if="!displayedMessages.length" class="welcome-message">
                <h3>今天，我们一起弄懂什么？</h3>
                <p>写下题目、卡住的步骤，或上传题目图片，我会一步步陪你分析。</p>
                <div class="welcome-actions" aria-label="选择学习任务">
                  <button v-for="task in welcomeTasks" :key="task.title" type="button" :disabled="busy || initializing" @click="task.to ? openAccountTool(task.to) : fillPrompt(task.prompt)">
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
                  <button type="button" class="upload-btn" @click="openAccountTool()" title="登录后上传题目"><Plus /><span>上传题目</span></button>
                  <button type="button" class="material-tool" @click="openAccountTool()" title="登录后选择教材"><Folder />教材</button>
                  <button type="button" class="model-selector" @click="openAccountTool()" title="登录后选择模型">AI 教练<ArrowDown /></button>
                  <button type="button" class="instruction-settings-button" @click="openAccountTool()" title="登录后设置指令"><EditPen />指令</button>
                  <button type="submit" class="send-btn" aria-label="发送" :disabled="busy || initializing || resumeFailed || !question.trim()"><Top />发送</button>
                </div>
              </form>
              <p class="trial-note">{{ auth.isLoggedIn ? 'AI 回答请结合实际教材核对' : `免费体验 · 剩余 ${remaining} 次真实 AI 回复；上传题目、教材和词汇学习需登录` }}</p>
            </div>
          </template>
          <main v-else class="wrong-book">
            <h1>把没弄懂的，再学会。</h1><p>以下为功能示例，不是个人或班级的真实记录。</p>
            <article v-for="w in wrongExamples" :key="w.question"><small>{{ w.subject }} · 示例错题</small><h2>{{ w.question }}</h2><p>上次回答：{{ w.answer }}</p><button @click="askExample(`帮我讲讲这道题：${w.question}，为什么回答 ${w.answer} 不对？`)">让 AI 讲解 →</button></article>
            <button @click="login(true)">登录查看我的真实错题 →</button>
          </main>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { onMounted, ref, watch, nextTick, defineAsyncComponent, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import request from '@/api/request'
import HomeNavigation from './HomeNavigation.vue'
import HomeCoachLoginDialog from './HomeCoachLoginDialog.vue'
import { welcomeTasks } from '../student/coachWelcomeTasks'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { Sunny, ArrowRight, ArrowDown, Plus, Folder, EditPen, Top } from '@element-plus/icons-vue'
import 'katex/dist/katex.min.css'
const AiTeacher = defineAsyncComponent(() => import('../student/AiTeacher.vue'))
const nativeReady = ref(false), nativeKey = ref(0)
const loginOpen = ref(false), resumeFailed = ref(false), pendingQuestion = ref('')
const messageArea = ref<HTMLElement>(), inputField = ref<HTMLTextAreaElement>()
function focusInput() { if (!initializing.value && !resumeFailed.value) void nextTick(() => inputField.value?.focus()) }
function fillPrompt(text: string) { question.value = text; void nextTick(() => inputField.value?.focus()) }
function openAccountTool(path = '/student/ai-teacher') { if (busy.value || initializing.value) return; sessionStorage.setItem('home-coach-draft', question.value); if (auth.isLoggedIn && auth.activeRole === 'student') router.push({path, query:{homeEntry:'1'}}); else if (auth.isLoggedIn) enterWorkspace(); else router.push({path:"/login",query:{redirect:`${path}?homeEntry=1`,role:role.value}}) }
function startNew() { if (busy.value || initializing.value) return; if (auth.isLoggedIn && auth.activeRole === 'student') { nativeReady.value = true; page.value = 'chat' } else if (!auth.isLoggedIn) login(); else enterWorkspace() }

const router = useRouter(), auth = useAuthStore()
const role = ref<'student' | 'teacher'>('student'), page = ref('chat')
const question = ref(sessionStorage.getItem('home-coach-draft') || ''), grade = ref('小学四年级'), subject = ref('不限学科')
type Message = { role: 'user' | 'assistant'; content: string }
const messages = ref<Message[]>([]), remaining = ref(3), busy = ref(false), initializing = ref(true), error = ref('')
const displayedMessages = computed<Message[]>(() => pendingQuestion.value ? [...messages.value, {role:'user',content:pendingQuestion.value}] : messages.value)
const wrongExamples = [{subject:'数学',question:'一块饼平均分成 4 份，拿走 3 份，用分数怎么表示？',answer:'4/3'}, {subject:'科学',question:'“立春”中的“立”是什么意思？',answer:'站立'}]
let requestId = '', requestQuestion = ''
watch(displayedMessages, () => nextTick(() => { if(messageArea.value) messageArea.value.scrollTop = messageArea.value.scrollHeight }))
watch(question, value => sessionStorage.setItem('home-coach-draft', value))
function login(wrong = false) {
  if (busy.value || initializing.value) return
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
function askExample(value: string) { if (busy.value) return; page.value = 'chat'; question.value = value; void submit() }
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
