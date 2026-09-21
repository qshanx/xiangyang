<template>
  <div class="home-coach">
    <aside class="navigation">
      <router-link class="brand" to="/"><img :src="logo" alt="" />向阳学力</router-link>
      <button :class="{ active: page === 'chat' }" @click="page = 'chat'">◌　AI 教练</button>
      <button :class="{ active: page === 'wrong' }" @click="openWrongBook">▤　错题本</button>
      <button :aria-expanded="more" @click="more = !more">···　更多</button>
      <div v-if="more" class="more-menu">
        <button @click="enterWorkspace">进入学习工作台 →</button>
        <router-link to="/register">注册账号</router-link>
      </div>
    </aside>
    <header>
      <span>{{ page === 'chat' ? 'AI 学习教练' : '示例错题本' }}</span>
      <div><select v-model="role" aria-label="体验身份" :disabled="busy"><option value="student">学生体验</option><option value="teacher">教师体验</option></select><button @click="page = 'chat'">对话</button><button @click="auth.isLoggedIn ? enterWorkspace() : login()">{{ auth.isLoggedIn ? '我的工作台' : '登录' }}</button></div>
    </header>
    <main v-if="page === 'chat'" class="chat" :class="{ chatting: messages.length }">
      <section v-if="!messages.length" class="welcome">
        <div class="sun">☀</div>
        <h1>{{ role === 'student' ? '哪里没学懂？一起弄明白。' : '今天要备哪一课？' }}</h1>
        <p>{{ role === 'student' ? '问知识、学课程，或者把一道错题重新学会。' : '梳理讲解思路、设计练习，看看学生哪里还没懂。' }}</p>
      </section>
      <section class="messages" aria-live="polite">
        <article v-for="(message, i) in messages" :key="i" :class="message.role"><small v-if="message.role === 'assistant'">☀ 向阳学习教练</small><p>{{ message.content }}</p></article>
        <p v-if="busy" role="status" class="status">正在思考，请稍候…</p>
      </section>
      <div class="dock">
        <p v-if="error" role="alert" class="error">{{ error }}</p>
        <div v-if="remaining === 0 && !auth.isLoggedIn" class="login-prompt"><strong>已经体验了 3 次回复，登录继续聊。</strong><p>当前对话和输入的问题会保留。</p><button class="primary" @click="login()">登录继续学习 →</button></div>
        <form class="composer" @submit.prevent="submit">
          <textarea v-model="question" aria-label="学习问题" :placeholder="role === 'student' ? '输入你不懂的知识点，或一道不会的题…' : '输入课题，或想给学生讲清楚的一道题…'" maxlength="1200" :disabled="busy || initializing" @keydown.enter.exact="onEnter" />
          <div class="tools"><select v-model="grade" aria-label="年级"><option v-for="g in grades" :key="g">{{ g }}</option></select><select v-model="subject" aria-label="学科"><option v-for="s in subjects" :key="s">{{ s }}</option></select><button class="send" :disabled="busy || initializing || !question.trim()" aria-label="发送">↑</button></div>
        </form>
        <p class="note">{{ auth.isLoggedIn ? 'AI 回答请结合实际教材核对' : `免费体验 · 剩余 ${remaining} 次真实 AI 回复，登录继续学习` }}</p>
      </div>
      <template v-if="!messages.length">
        <div class="examples"><button @click="askExample(role === 'student' ? '分数怎么理解？' : '帮我梳理分数的讲解思路')">{{ role === 'student' ? '讲懂一个知识点' : '梳理讲解思路' }}</button><button @click="askExample(role === 'student' ? '带我了解二十四节气' : '设计一道理解分数的练习')">{{ role === 'student' ? '带我学一课' : '设计巩固练习' }}</button></div>
        <button class="book-entry" @click="openWrongBook"><span class="book-icon">▤</span><span><strong>{{ role === 'student' ? '我的错题本' : '学生错题' }}</strong><small>{{ auth.isLoggedIn ? '查看错题，针对薄弱点继续学习' : '看看错题怎样整理、讲解和重练' }}</small></span><span class="arrow">{{ auth.isLoggedIn ? '查看错题' : '查看示例错题' }} →</span></button>
      </template>
    </main>
    <main v-else class="wrong-book">
      <h1>{{ role === 'student' ? '把没弄懂的，再学会。' : '看看学生卡在了哪里。' }}</h1>
      <p class="note">以下为功能示例，不是个人或班级的真实记录。</p>
      <article v-for="w in wrongExamples" :key="w.question" class="wrong-row"><small>{{ w.subject }} · 示例错题</small><h2>{{ w.question }}</h2><p>上次回答：{{ w.answer }}</p><button class="primary" @click="askExample(`帮我讲讲这道题：${w.question}，为什么回答 ${w.answer} 不对？`)">让 AI 讲解 →</button></article>
      <button class="text-button" @click="login(true)">登录查看我的真实错题 →</button>
    </main>
  </div>
</template>
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import request from '@/api/request'
import logo from '@/assets/brand/logo-mark.png'
const router = useRouter(), auth = useAuthStore()
const role = ref<'student' | 'teacher'>('student'), page = ref('chat'), more = ref(false)
const question = ref(sessionStorage.getItem('home-coach-draft') || ''), grade = ref('小学四年级'), subject = ref('不限学科')
const grades = ['小学一年级','小学二年级','小学三年级','小学四年级','小学五年级','小学六年级','初一','初二','初三','高一','高二','高三']
const subjects = ['不限学科', '数学', '语文', '英语', '科学', '物理', '化学']
type Message = { role: 'user' | 'assistant'; content: string }
const messages = ref<Message[]>([]), remaining = ref(3), busy = ref(false), initializing = ref(true), error = ref('')
const wrongExamples = [{subject:'数学',question:'一块饼平均分成 4 份，拿走 3 份，用分数怎么表示？',answer:'4/3'}, {subject:'科学',question:'“立春”中的“立”是什么意思？',answer:'站立'}]
let requestId = '', requestQuestion = ''
watch(question, value => sessionStorage.setItem('home-coach-draft', value))
function login(wrong = false) {
  sessionStorage.setItem('home-coach-draft', question.value)
  router.push({ path:'/login', query:{ homeCoach: wrong ? 'wrong' : 'continue', role:role.value } })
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
  if (busy.value || initializing.value || !question.value.trim()) return
  if (!auth.isLoggedIn && remaining.value === 0) { login(); return }
  busy.value = true; error.value = ''
  const text = question.value.trim()
  if (requestQuestion !== text) { requestQuestion = text; requestId = crypto.randomUUID() }
  try {
    const result = await request.post(`/home-coach/${auth.isLoggedIn ? 'continue' : 'trial'}`, { question:text, requestId, role:role.value, grade:grade.value, subject:subject.value }) as any
    messages.value = result.data.messages; remaining.value = result.data.remaining
    question.value = ''; requestQuestion = ''; requestId = ''
  } catch (e: any) {
    if (e.response?.status === 403) remaining.value = 0
    error.value = typeof e.response?.data?.message === 'string' ? e.response.data.message : '暂时无法完成回答，请稍后重试。你的问题已保留。'
  } finally { busy.value = false }
}
onMounted(async () => {
  try {
    if (auth.isLoggedIn) await auth.restoreSession()
    if (auth.activeRole === 'teacher') role.value = 'teacher'
    const result = await request.get(`/home-coach/${auth.isLoggedIn ? 'continue' : 'trial'}`) as any
    messages.value = result.data.messages; remaining.value = result.data.remaining
  } catch { error.value = '暂时无法连接学习教练，请刷新重试。' }
  finally { initializing.value = false }
})
</script>
<style scoped>
.home-coach{min-height:100vh;background:#fafbf8;color:#29402f;padding-left:200px;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif}.home-coach button,.home-coach select,.home-coach textarea{font:inherit}.home-coach button{cursor:pointer}.navigation{position:fixed;left:0;top:0;bottom:0;width:200px;background:#f0f3eb;border-right:1px solid #e0e6d9;padding:27px 18px;z-index:10}.brand{display:flex;align-items:center;gap:9px;font-size:21px;font-weight:650;color:#36522e;text-decoration:none;margin-bottom:40px}.brand img{width:34px;height:34px;object-fit:contain}.navigation button{width:100%;text-align:left;border:0;background:transparent;color:#687b61;padding:12px 15px;border-radius:10px;margin:4px 0}.navigation button.active{background:#e0e9d7;color:#34542f;font-weight:600}.more-menu{border-top:1px solid #dce4d5;padding-top:8px}.more-menu a{display:block;padding:12px 15px;color:#647a5a;font-size:13px}.more-menu button{font-size:13px}header{height:78px;padding:0 5%;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e8ece4;background:#fff;color:#6d7e64;font-size:14px}header>div{display:flex;gap:12px;align-items:center}header button,.text-button{border:0;background:transparent;color:#657b68;padding:8px}.chat,.wrong-book{max-width:840px;margin:0 auto;padding:0 26px 50px}.welcome{text-align:center;padding-top:clamp(25px,6vh,65px);margin-bottom:28px}.sun{display:grid;place-items:center;width:52px;height:52px;border-radius:18px;background:#edf2e5;color:#789258;font-size:29px;margin:0 auto 18px}h1{font-size:34px;line-height:1.4;letter-spacing:-1px;font-weight:600;margin:0 0 14px}.welcome p{color:#83907e;font-size:15px}.composer{border:1px solid #cbd9c3;border-radius:20px;background:#fff;padding:20px;box-shadow:0 10px 40px #344a3010}.composer:focus-within{border-color:#789a69}textarea{display:block;width:100%;resize:vertical;border:0;outline:none;min-height:85px;color:#263e33;font-size:16px!important;background:transparent}textarea::placeholder{color:#97a18f}.tools{display:flex;gap:10px;align-items:center}select{max-width:145px;border:1px solid #dce4d4;border-radius:22px;background:#f8faf5;color:#61755a;padding:6px 11px;font-size:13px!important}.send{margin-left:auto;border:0;border-radius:50%;width:42px;height:42px;background:#54764b;color:#fff;font-size:24px!important}.send:disabled{background:#dce4d6;cursor:default}.examples{display:flex;justify-content:center;gap:12px;margin:18px 0}.examples button{border:1px solid #e0e6da;background:#fff;border-radius:25px;padding:8px 16px;color:#64765c;font-size:13px}.note{text-align:center;color:#839078;font-size:12px;margin:14px 0}.book-entry{display:flex;align-items:center;gap:18px;width:100%;margin-top:28px;padding:22px 25px;border:1px solid #dce5d4;border-radius:16px;background:#f0f4e9;text-align:left;color:#36532e}.book-icon{display:grid;place-items:center;width:43px;height:43px;border-radius:12px;background:#e2ebd6;font-size:24px}.book-entry strong{display:block;font-size:17px}.book-entry small{display:block;color:#839277;font-size:13px;margin-top:4px}.arrow{margin-left:auto;font-size:13px}.messages article{margin:25px 0}.messages p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.9}.messages small{color:#86947c}.messages .user{background:#edf2e7;border-radius:16px;padding:12px 18px;margin-left:auto;width:fit-content;max-width:85%}.messages .assistant{padding:10px 0}.chatting{padding-top:20px}.dock{position:sticky;bottom:0;background:#fafbf8;padding-top:12px}.status{color:#829375}.error{color:#a6503e;margin:12px 0}.login-prompt{padding:16px;background:#eef3e6;border-radius:14px;margin-bottom:15px}.login-prompt p{font-size:13px;margin:7px 0 12px}.primary{background:#54764b;color:#fff;border:0;padding:9px 18px;border-radius:9px}.wrong-book{padding-top:35px}.wrong-row{background:#fff;border:1px solid #e0e6da;border-radius:15px;padding:22px;margin:18px 0}.wrong-row h2{font-size:18px;margin:12px 0}.wrong-row p{color:#839078;margin-bottom:18px}.wrong-row small{color:#8d9a82}@media(max-width:700px){.home-coach{padding-left:0;padding-bottom:70px}.navigation{top:auto;right:0;width:100%;height:66px;padding:6px 12px;display:flex;gap:8px;align-items:center;border-top:1px solid #dce4d4}.brand{display:none}.navigation button{text-align:center;margin:0;padding:10px 6px}.more-menu{position:absolute;bottom:65px;right:10px;background:#f0f3eb;border:1px solid #dce4d4;border-radius:12px;padding:8px;width:180px}header{padding:0 12px;height:68px}header>div{gap:2px}header>span{font-size:12px}.chat,.wrong-book{padding-left:18px;padding-right:18px}h1{font-size:27px}.welcome{padding-top:35px}.welcome p{font-size:13px}.book-entry{padding:16px;gap:10px}.book-entry small{font-size:11px}.arrow{font-size:11px}.book-icon{width:32px;flex-shrink:0}.dock{bottom:66px}.tools{gap:6px}select{padding:5px 7px}.composer{padding:16px}}
</style>
