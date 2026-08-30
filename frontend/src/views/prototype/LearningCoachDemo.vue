<template>
  <main class="coach-demo">
    <header class="product-bar">
      <div class="product-brand">
        <img :src="logoMark" alt="向阳学力" />
        <strong>向阳学力</strong>
        <span>AI 学习助手</span>
      </div>
      <div class="student-profile"><span aria-hidden="true">☀️</span>小满同学</div>
    </header>

    <div class="coach-layout">
      <aside class="history-panel" aria-label="对话记录">
        <button class="new-chat" type="button" @click="startNewChat">＋ 新对话</button>
        <p class="history-label">对话记录</p>
        <div class="history-list">
          <button
            v-for="chat in chats"
            :key="chat.id"
            class="history-item"
            :class="{ active: activeChatId === chat.id }"
            :aria-current="activeChatId === chat.id ? 'page' : undefined"
            type="button"
            @click="selectChat(chat.id)"
          >
            <span class="history-icon" aria-hidden="true">{{ chat.icon }}</span>
            <span>
              <b>{{ chat.title }}</b>
              <small>{{ chat.meta }}</small>
            </span>
          </button>
        </div>
        <p class="privacy-note">🔒 对话内容只对学生可见。家长和教师只会看到授权后的学习结果摘要。</p>
      </aside>

      <section class="conversation-panel" aria-label="学习对话">
        <header class="conversation-header">
          <button class="back-button" type="button" @click="notice = '学习中心会在接入真实路由后打开。'">← 学习中心</button>
          <div>
            <h1>{{ activeChat.title }}</h1>
            <p>{{ activeChatId === 'today' ? '数学 · 分数除法的意义' : activeChat.meta }}</p>
          </div>
          <span class="private-badge">🔒 仅学生可见</span>
        </header>

        <div class="conversation-scroll" ref="scrollArea">
          <div class="conversation-thread">
            <template v-if="activeChatId === 'today'">
              <p v-if="coachError" class="coach-error" role="alert">{{ coachError }}</p>
              <article class="message assistant-message">
                <span class="assistant-avatar" aria-hidden="true">🤖</span>
                <div class="bubble">
                  <small>Seven 老师 · 数学</small>
                  <p>先别急着记公式。你试着说说看：为什么 <b>÷ 1/2</b> 会让结果变大？</p>
                </div>
              </article>

              <section v-if="!hasReply" class="learning-prompt" aria-label="当前学习目标">
                <div>
                  <b>用一句话说出你的理解</b>
                  <span>约 2 分钟，不需要写公式</span>
                </div>
                <div class="prompt-actions">
                  <button type="button" @click="fillDraft('我还不太会，请先给我一个简单提示。')">给我一个提示</button>
                  <button type="button" @click="fillDraft('我认为，')">我认为…</button>
                  <button type="button" @click="fillDraft('我想用一道题来说明：')">用题目说明</button>
                </div>
              </section>

              <article v-if="hasReply" class="message learner-message">
                <div class="bubble"><small>小满同学</small><p>{{ reply }}</p></div>
              </article>

              <article v-if="hasReply" class="message assistant-message">
                <span class="assistant-avatar" aria-hidden="true">🤖</span>
                <div class="bubble">
                  <small>Seven 老师</small>
                  <p>{{ assistantReply }}</p>
                </div>
              </article>

              <section v-if="hasReply && !quizSubmitted" class="micro-quiz" aria-label="3 题微测">
                <header><span>3 题微测</span><b>独立完成后再提交</b></header>
                <article v-for="(question, index) in questions" :key="question.title">
                  <p>{{ index + 1 }}. {{ question.title }}</p>
                  <div class="choice-list">
                    <button
                      v-for="choice in question.choices"
                      :key="choice"
                      type="button"
                      :class="{ selected: answers[index] === choice }"
                      :aria-pressed="answers[index] === choice"
                      @click="answers[index] = choice"
                    >{{ choice }}</button>
                  </div>
                </article>
                <button class="submit-quiz" type="button" :disabled="answeredCount !== questions.length || coachPending" @click="submitQuiz">提交答案</button>
              </section>

              <section v-if="quizSubmitted" class="result-card" aria-live="polite">
                <span>✓ 学习记录已生成</span>
                <b>本次答对 {{ correctCount }} / 3 题</b>
                <p>错因、你的解释与 3 天后的复测已写入学习记录。家长和教师只会看到授权后的结果摘要。</p>
                <button type="button" @click="notice = '学习记录将在真实后端接入后跳转查看。'">查看学习记录</button>
              </section>
            </template>

            <template v-else>
              <article class="message assistant-message">
                <span class="assistant-avatar" aria-hidden="true">🤖</span>
                <div class="bubble"><small>Seven 老师 · 数学</small><p>{{ activeChat.preview }}</p></div>
              </article>
              <section class="learning-prompt history-tip">
                <div><b>{{ activeChat.description }}</b><span>这是本地体验中的历史会话</span></div>
                <button type="button" @click="resumeToday">继续今天的任务</button>
              </section>
            </template>
          </div>
        </div>

        <form class="composer" @submit.prevent="sendReply">
          <button class="attach-button" type="button" aria-label="上传题目" @click="notice = '已模拟上传题目，Seven 会继续围绕本课讲解。'">＋</button>
          <label class="sr-only" for="coach-input">你的回答</label>
          <textarea
            id="coach-input"
            ref="inputRef"
            v-model="draft"
            rows="1"
            :disabled="activeChatId !== 'today'"
            :placeholder="activeChatId === 'today' ? '输入你的想法，Shift+Enter 换行' : '请先回到今天的学习任务'"
            @keydown.enter.exact.prevent="sendReply"
          ></textarea>
          <button class="send-button" type="submit" :disabled="!draft.trim() || activeChatId !== 'today' || coachPending">{{ coachPending ? '发送中' : '发送 ↑' }}</button>
        </form>
      </section>
    </div>

    <p v-if="notice" class="toast" role="status">{{ notice }}<button type="button" aria-label="关闭提示" @click="notice = ''">×</button></p>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import logoMark from '@/assets/brand/logo-mark.png'
import { createPrototypeLearningCoachGateway, useLearningCoach } from '@/composables/useLearningCoach'

type ChatId = 'today' | 'practice' | 'example'
type ChatRecord = { id: ChatId; sessionId: number; icon: string; title: string; meta: string; description: string; preview: string }

const chats: ChatRecord[] = [
  { id: 'today', sessionId: 1, icon: '🤖', title: '分数除法的意义', meta: '刚刚 · 今日学习', description: '用自己的话解释，再通过微测验证。', preview: '' },
  { id: 'practice', sessionId: 2, icon: '💬', title: '分数除法练习', meta: '昨天 · 3 条消息', description: '回到上一次的练习，继续完成没有做完的题。', preview: '还记得上一题吗？4 ÷ 1/2 等于多少。先不用公式，试着画一画或说说你的想法。' },
  { id: 'example', sessionId: 3, icon: '💬', title: '看一道例题', meta: '8 月 26 日', description: '通过一道生活题理解“里面有几个”的含义。', preview: '一根绳子长 2 米，每段剪成 1/2 米。你觉得能剪成几段？' },
]
const questions = [
  { id: 1, title: '计算：3 ÷ 1/2 = ?', choices: ['1.5', '3', '6'] },
  { id: 2, title: '“除以 1/4”可以改写为？', choices: ['乘 1/4', '乘 4', '减 1/4'] },
  { id: 3, title: '一根绳子长 2 米，每段 1/2 米，可以剪成几段？', choices: ['1 段', '2 段', '4 段'] },
]
const coach = useLearningCoach(createPrototypeLearningCoachGateway())
const coachPending = coach.pending
const coachError = coach.error
const activeChatId = ref<ChatId>('today')
const draft = ref('')
const reply = ref('')
const assistantReply = ref('')
const answers = ref<string[]>([])
const quizSubmitted = ref(false)
const correctCount = ref(0)
const notice = ref('')
const inputRef = ref<HTMLTextAreaElement | null>(null)
const activeChat = computed(() => chats.find(chat => chat.id === activeChatId.value) ?? chats[0])
const hasReply = computed(() => reply.value.length > 0)
const answeredCount = computed(() => answers.value.filter(Boolean).length)

function selectChat(id: ChatId) { activeChatId.value = id; draft.value = '' }
function focusInput() { nextTick(() => inputRef.value?.focus()) }
function startNewChat() {
  activeChatId.value = 'today'
  draft.value = ''
  reply.value = ''
  assistantReply.value = ''
  answers.value = []
  quizSubmitted.value = false
  correctCount.value = 0
  notice.value = '已开始新的学习对话。'
  focusInput()
}
function resumeToday() { activeChatId.value = 'today'; focusInput() }
function fillDraft(text: string) { draft.value = text; focusInput() }
async function sendReply() {
  const text = draft.value.trim()
  if (!text || activeChatId.value !== 'today') return
  try {
    const outcome = await coach.sendMessage({ sessionId: activeChat.value.sessionId, content: text })
    reply.value = outcome.userMessage.content
    assistantReply.value = outcome.assistantMessage.content
    draft.value = ''
  } catch {}
}
async function submitQuiz() {
  try {
    const outcome = await coach.submitMicroAssessment({
      lessonId: 0,
      answers: questions.map((question, index) => ({ questionId: question.id, answer: answers.value[index] })),
    })
    correctCount.value = outcome.correct
    quizSubmitted.value = true
    notice.value = '学习记录已生成，家长与教师端会收到授权后的结果摘要。'
  } catch {}
}
</script>

<style scoped lang="scss">
.coach-demo { --ink:#294326; --green:#649f18; --green-deep:#193b12; --orange:#f78d00; --line:#dcebc9; --wash:#f4fbed; --muted:#7d9674; min-height:100dvh; background:var(--wash); color:var(--ink); font-family:"PingFang SC","Microsoft YaHei",Arial,sans-serif; }
* { box-sizing:border-box; }
button, textarea { font:inherit; }
button { cursor:pointer; }
.product-bar { display:flex; align-items:center; justify-content:space-between; min-height:62px; padding:0 28px; background:var(--green-deep); color:#d7edc1; }
.product-brand { display:flex; align-items:center; gap:10px; }.product-brand img { width:35px; height:35px; object-fit:contain; }.product-brand strong { color:#fff; font-size:18px; }.product-brand span { color:#a8c592; font-size:14px; font-weight:700; }.student-profile { display:flex; align-items:center; gap:8px; font-weight:800; }.student-profile span { display:grid; place-items:center; width:34px; height:34px; border-radius:50%; background:var(--orange); color:#fff; }
.coach-layout { display:grid; grid-template-columns:250px minmax(0,1fr); min-height:calc(100dvh - 62px); }.history-panel { display:flex; min-height:0; flex-direction:column; background:#fff; border-right:1px solid var(--line); }.new-chat { margin:18px 12px 10px; border:1px solid #d7e9bc; border-radius:11px; padding:11px 10px; background:#f4faeb; color:#53851d; font-weight:900; }.history-label { margin:15px 20px 8px; color:#9bb492; font-size:12px; font-weight:800; }.history-list { display:flex; flex:1; flex-direction:column; gap:5px; padding:0 8px; overflow:auto; }.history-item { display:flex; align-items:flex-start; gap:9px; width:100%; border:1px solid transparent; border-radius:10px; padding:11px 10px; background:transparent; color:#66845f; text-align:left; }.history-item:hover { background:#f8fcf3; }.history-item.active { border-color:#dbecc4; background:#f3fae9; color:#599415; }.history-icon { line-height:1.25; }.history-item b,.history-item small { display:block; }.history-item b { font-size:13px; line-height:1.4; }.history-item small { margin-top:3px; color:#9ab294; font-size:11px; font-weight:700; }.history-item.active small { color:#75a052; }.privacy-note { margin:auto 14px 18px; border-radius:10px; padding:11px; background:#f6fbef; color:#829c77; font-size:11px; font-weight:700; line-height:1.6; }
.conversation-panel { display:grid; min-width:0; min-height:0; grid-template-rows:auto minmax(0,1fr) auto; background:#fff; }.conversation-header { display:flex; align-items:center; gap:17px; min-height:104px; padding:20px clamp(30px,6vw,88px); border-bottom:1px solid var(--line); }.back-button { flex:none; border:1px solid #d6e8bc; border-radius:10px; padding:10px 13px; background:#fff; color:#4f782d; font-weight:900; }.conversation-header h1,.conversation-header p { margin:0; }.conversation-header h1 { font-size:22px; }.conversation-header p { margin-top:5px; color:#5b901d; font-size:14px; font-weight:800; }.private-badge { margin-left:auto; border-radius:999px; padding:6px 10px; background:#edf8df; color:#609b21; font-size:12px; font-weight:800; white-space:nowrap; }
.conversation-scroll { min-height:0; overflow:auto; padding:34px clamp(30px,7vw,112px) 46px; }.conversation-thread { display:flex; flex-direction:column; gap:20px; width:min(880px,100%); }.message { display:flex; gap:12px; max-width:760px; }.assistant-avatar { font-size:31px; line-height:1; }.bubble { border:1px solid #dcebc9; border-radius:13px; padding:15px 18px; background:#fbfdf8; line-height:1.7; }.bubble small { color:#8ca480; font-weight:800; }.bubble p { margin:4px 0 0; }.learner-message { align-self:flex-end; }.learner-message .bubble { border-color:#ffd6a1; background:#fff8ed; }
.coach-error { max-width:760px; margin:0; border:1px solid #ffd4b0; border-radius:10px; padding:10px 12px; background:#fff8ed; color:#ae5a00; font-size:13px; font-weight:800; }
.learning-prompt { display:flex; align-items:center; gap:20px; max-width:760px; margin-left:43px; border-left:3px solid var(--orange); padding:5px 0 5px 15px; }.learning-prompt b,.learning-prompt span { display:block; }.learning-prompt b { color:#486e25; font-size:16px; }.learning-prompt span { margin-top:3px; color:#879b78; font-size:13px; }.prompt-actions { display:flex; flex-wrap:wrap; gap:7px; margin-left:auto; justify-content:flex-end; }.prompt-actions button,.history-tip button { border:0; border-radius:999px; padding:8px 11px; background:#f3f9ea; color:#5f862e; font-size:12px; font-weight:800; }.history-tip { align-items:flex-start; margin-top:4px; }.history-tip button { margin-left:auto; background:#fff8e8; color:#bd710a; }
.micro-quiz,.result-card { max-width:760px; margin-left:43px; border:1px solid #dcebc9; border-radius:14px; padding:20px; background:#fbfdf8; }.micro-quiz header { display:flex; align-items:baseline; gap:10px; margin-bottom:15px; }.micro-quiz header span { color:#e67d00; font-size:12px; font-weight:900; }.micro-quiz header b { font-size:15px; }.micro-quiz article { padding:12px 0; border-top:1px solid var(--line); }.micro-quiz article p { margin:0 0 10px; font-weight:800; }.choice-list { display:flex; flex-wrap:wrap; gap:8px; }.choice-list button { min-width:72px; border:1px solid #d9e9c1; border-radius:9px; padding:7px 10px; background:#fff; color:#63855a; font-weight:800; }.choice-list button.selected { border-color:#ffad38; background:#fff7e8; color:#dc7b00; }.submit-quiz,.result-card button { margin-top:16px; border:0; border-radius:10px; padding:10px 14px; background:var(--orange); color:#fff; font-weight:900; }.submit-quiz:disabled { cursor:not-allowed; opacity:.45; }.result-card { border-color:#cfe8a8; background:#f6fced; }.result-card span,.result-card b,.result-card p { display:block; }.result-card span { color:#659e22; font-size:12px; font-weight:900; }.result-card b { margin:6px 0; color:#47721f; font-size:18px; }.result-card p { margin:0; color:#718b67; line-height:1.65; }
.composer { display:flex; align-items:end; gap:10px; border-top:1px solid var(--line); padding:16px clamp(30px,7vw,112px) 18px; background:#fff; }.attach-button { flex:none; width:44px; height:44px; border:1px solid var(--line); border-radius:11px; background:#f5faee; color:#6e9960; font-size:24px; }.composer textarea { flex:1; min-height:44px; max-height:112px; resize:vertical; border:1px solid #d5e8ba; border-radius:11px; padding:11px 14px; background:#fff; color:var(--ink); line-height:1.45; outline-color:var(--orange); }.composer textarea:disabled { background:#f7faf4; color:#a0b396; }.send-button { flex:none; height:44px; border:0; border-radius:11px; padding:0 17px; background:var(--orange); color:#fff; font-weight:900; }.send-button:disabled { cursor:not-allowed; opacity:.45; }
.toast { position:fixed; right:28px; bottom:26px; z-index:2; max-width:390px; margin:0; border:1px solid #d8eac4; border-radius:14px; padding:13px 16px; background:#fff; color:#527942; box-shadow:0 15px 35px rgba(68,100,31,.17); font-size:13px; }.toast button { float:right; margin-left:14px; border:0; background:transparent; color:#6f9262; font-size:18px; }
.sr-only { position:absolute; width:1px; height:1px; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
@media (max-width:800px) { .product-bar { min-height:54px; padding:0 14px; }.product-brand span,.student-profile { display:none; }.coach-layout { grid-template-columns:1fr; grid-template-rows:auto minmax(0,1fr); min-height:calc(100dvh - 54px); }.history-panel { align-self:start; min-height:auto; border-right:0; border-bottom:1px solid var(--line); }.new-chat,.history-label,.privacy-note { display:none; }.history-list { flex:none; flex-direction:row; gap:8px; padding:8px 12px; overflow-x:auto; }.history-item { flex:none; width:auto; align-items:center; padding:8px 10px; }.history-item small { display:none; }.history-item b { font-size:12px; }.conversation-header { align-items:flex-start; min-height:auto; gap:11px; padding:16px; flex-wrap:wrap; }.back-button { padding:8px 10px; }.conversation-header h1 { font-size:18px; }.conversation-header p { line-height:1.5; }.private-badge { margin-left:0; }.conversation-scroll { padding:24px 16px; }.conversation-thread { gap:18px; width:100%; }.message { max-width:100%; }.bubble { padding:14px; }.learning-prompt,.micro-quiz,.result-card { margin-left:0; }.learning-prompt { align-items:flex-start; flex-direction:column; gap:10px; }.prompt-actions,.history-tip button { margin-left:0; justify-content:flex-start; }.composer { gap:8px; padding:12px 16px; }.attach-button { width:42px; height:42px; }.composer textarea { min-height:42px; }.send-button { height:42px; padding:0 13px; }.micro-quiz,.result-card { padding:16px; }.micro-quiz header { display:block; }.micro-quiz header b { display:block; margin-top:4px; }.toast { right:16px; bottom:16px; left:16px; max-width:none; } }
</style>
