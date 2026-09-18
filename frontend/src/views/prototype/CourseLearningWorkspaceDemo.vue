<template>
  <main class="course-demo">
    <aside class="sidebar" aria-label="学生端导航">
      <div class="brand">
        <img class="brand-mark" :src="logoMark" alt="" />
        <div><strong>向阳学力</strong><span>学生端</span></div>
      </div>

      <nav class="nav-group" aria-label="学习导航">
        <p>学习</p>
        <button type="button"><House /><span>今日学习</span></button>
        <button type="button" class="active"><Reading /><span>我的课程</span></button>
        <button type="button"><ChatDotRound /><span>AI 学习教练</span></button>
        <button type="button"><Notebook /><span>错题本</span></button>
      </nav>

      <nav class="nav-group secondary" aria-label="成长导航">
        <p>成长</p>
        <button type="button"><DataAnalysis /><span>成长档案</span></button>
        <button type="button"><User /><span>个人中心</span></button>
      </nav>

      <div class="sidebar-footer"><span class="avatar">满</span><div><b>小满同学</b><small>五年级</small></div><MoreFilled /></div>
    </aside>

    <section class="workspace">
      <header class="topbar">
        <div class="page-location"><button type="button" class="menu-button" aria-label="收起导航"><Fold /></button><p>我的课程</p></div>
        <div class="top-actions"><button type="button" class="notification" aria-label="通知"><Bell /></button><span class="top-avatar">满</span><button type="button" class="profile-name">小满同学<ArrowDown /></button></div>
      </header>

      <section class="page-content">
        <header class="course-header">
          <div class="course-hero">
            <div class="hero-sun"></div><div class="hero-field"></div>
            <div class="lesson-heading"><div><span class="subject-label">数学 · 五年级上册 · 第 4 单元</span><h1>分数除法的意义</h1><p>第 2 课时</p></div><div class="lesson-meta"><span>预计 18 分钟</span><span>已学 6 分钟</span></div></div>
          </div>
        </header>

        <ol class="learning-steps" aria-label="本课学习进度">
          <li v-for="step in steps" :key="step.id" :class="{ done: step.done, current: step.id === currentStep }">
            <button type="button" @click="selectStep(step.id)"><span class="step-index"><CircleCheckFilled v-if="step.done" /><template v-else>{{ step.id }}</template></span><span class="step-copy"><b>{{ step.title }}</b></span></button>
          </li>
        </ol>

        <div class="learning-layout">
          <section class="study-panel" :class="{ 'chat-panel': currentStep === 2 }">
            <header class="panel-header"><h2>{{ activeStep.title }}</h2><span>第 {{ currentStep }} 步，共 5 步</span></header>

            <template v-if="currentStep === 2">
              <div ref="messageList" class="conversation" role="log" aria-label="学习对话">
                <div class="messages">
                  <article class="message assistant"><span class="speaker">AI 学习教练</span><p>3 米彩带，每段剪成 1/2 米，能剪成几段？这是在问：3 里面有几个 1/2。</p></article>
                  <article class="message assistant"><span class="speaker">AI 学习教练</span><p>为什么 3 ÷ 1/2 的结果会比 3 大？</p></article>
                  <article v-for="(message, index) in sentAnswers" :key="index" class="message user"><span class="speaker">我的回答</span><p>{{ message }}</p></article>
                </div>
              </div>

              <form class="composer" @submit.prevent="sendAnswer"><div class="quick-actions"><button type="button" class="text-button" @click="answer = '我还不明白。'">我还不明白</button></div><div class="input-row"><textarea id="answer" v-model="answer" rows="1" aria-label="发送消息" placeholder="说说你的想法，也可以直接提问"></textarea><button type="submit" class="primary-button" :disabled="!answer.trim()">发送 <Position /></button></div></form>
            </template>

            <template v-else>
              <div class="step-placeholder"><div class="placeholder-icon"><component :is="activeStep.icon" /></div><span class="eyebrow">学习步骤 {{ currentStep }}</span><h3>{{ activeStep.title }}</h3><p>{{ activeStep.detail }}</p><button type="button" class="primary-button" @click="advanceStep">{{ activeStep.action }} <ArrowRight /></button></div>
            </template>
          </section>

        </div>
      </section>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowDown, ArrowRight, Bell, ChatDotRound, CircleCheckFilled, DataAnalysis, Fold, House, MoreFilled, Notebook, Opportunity, Position, Reading, User } from '@element-plus/icons-vue'
import logoMark from '@/assets/brand/logo-mark.png'

type Step = { id: number; title: string; done?: boolean; detail: string; action: string; icon: object }

const currentStep = ref(2)
const answer = ref('')
const sentAnswers = ref<string[]>([])
const messageList = ref<HTMLElement | null>(null)
const steps: Step[] = [
  { id: 1, title: '回顾', done: true, detail: '回顾上一节的关键概念，为这节课做好准备。', action: '查看回顾', icon: CircleCheckFilled },
  { id: 2, title: '引导', detail: '先理解关键关系，再解决一个核心问题。', action: '继续学习', icon: Reading },
  { id: 3, title: '归纳', detail: '把本课常见题型和解题线索整理清楚。', action: '开始归纳', icon: Notebook },
  { id: 4, title: '小测', detail: '用 3 道题检查这节课是否真正掌握。', action: '开始小测', icon: Opportunity },
  { id: 5, title: '复盘', detail: '记录卡点和下一次可以做得更好的地方。', action: '开始复盘', icon: DataAnalysis },
]
const activeStep = computed(() => steps.find(step => step.id === currentStep.value) ?? steps[1])

function selectStep(step: number) { currentStep.value = step }
async function sendAnswer() {
  if (!answer.value.trim()) return
  sentAnswers.value.push(answer.value.trim())
  answer.value = ''
  await nextTick()
  messageList.value?.scrollTo({ top: messageList.value.scrollHeight })
}
function advanceStep() { currentStep.value = currentStep.value === steps.length ? 1 : currentStep.value + 1 }
</script>

<style scoped>
:global(html), :global(body) { background: #F3FAE9; }
.course-demo { --green-950: #3F6212; --green-800: #5E9A0E; --green-700: #7CB518; --green-100: #F0F7E4; --green-50: #F7FBEE; --blue: #1E9BE0; --blue-dark: #1778C7; --blue-bg: #E8F5FD; --sun: #FF9500; --sun-dark: #FF7A00; --sun-bg: #FFF6E0; --ink: #2C4420; --muted: #55694F; --line: #DFEECB; --surface: #FFFFFF; min-height: 100dvh; display: grid; grid-template-columns: 248px minmax(0, 1fr); color: var(--ink); background: #F3FAE9; font-family: "PingFang SC", "Microsoft YaHei", sans-serif; }
button, textarea { font: inherit; }
button { cursor: pointer; }
.sidebar { display: flex; min-height: 100dvh; flex-direction: column; background: #FFFFFF; border-right: 1px solid var(--line); }
.brand { display: flex; align-items: center; gap: 11px; min-height: 88px; padding: 0 22px; border-bottom: 1px solid #EAF4DA; }.brand-mark { width: 44px; height: 44px; object-fit: contain; }.brand strong, .brand span { display: block; }.brand strong { color: var(--green-950); font-size: 18px; letter-spacing: -.03em; }.brand span { margin-top: 2px; color: #65775F; font-size: 12px; }
.nav-group { padding: 24px 12px 0; }.nav-group.secondary { margin-top: 24px; padding-top: 20px; border-top: 1px solid #EAF4DA; }.nav-group p { margin: 0 10px 9px; color: #819472; font-size: 11px; font-weight: 700; letter-spacing: .12em; }.nav-group button { display: flex; width: 100%; align-items: center; gap: 12px; min-height: 45px; padding: 0 11px; color: var(--muted); border: 1px solid transparent; border-radius: 11px; background: transparent; text-align: left; transition: background-color .18s ease, color .18s ease, transform .18s ease; }.nav-group button:hover { color: var(--green-800); background: var(--green-50); }.nav-group button:active { transform: translateY(1px); }.nav-group button.active { color: var(--green-950); border-color: #D8EBC6; background: var(--green-100); font-weight: 700; }.nav-group svg { width: 19px; height: 19px; }.sidebar-footer { display: flex; align-items: center; gap: 9px; margin: auto 13px 14px; padding: 12px 9px; border-radius: 12px; background: var(--green-50); }.avatar, .top-avatar, .student-avatar { display: grid; flex: 0 0 auto; place-items: center; border-radius: 50%; color: #fff; background: linear-gradient(135deg, #FFB400, var(--sun-dark)); font-weight: 700; }.avatar { width: 31px; height: 31px; font-size: 12px; }.sidebar-footer b, .sidebar-footer small { display: block; }.sidebar-footer b { font-size: 13px; }.sidebar-footer small { margin-top: 2px; color: var(--muted); font-size: 11px; }.sidebar-footer > svg { width: 17px; margin-left: auto; color: #819472; }
.workspace { min-width: 0; }.topbar { display: flex; min-height: 58px; align-items: center; justify-content: space-between; padding: 0 clamp(20px, 2.4vw, 40px); border-bottom: 1px solid var(--line); background: #FFFFFF; }.page-location, .top-actions { display: flex; align-items: center; }.page-location { gap: 11px; }.menu-button { display: grid; width: 32px; height: 32px; place-items: center; color: var(--green-800); border: 1px solid #CFE4B8; border-radius: 9px; background: var(--green-50); }.menu-button svg { width: 17px; }.page-location p { margin: 0; color: var(--green-950); font-size: 15px; font-weight: 700; }.top-actions { gap: 10px; }.notification { display: grid; width: 32px; height: 32px; place-items: center; color: #65775F; border: 0; border-radius: 9px; background: transparent; }.notification:hover { background: var(--green-50); }.notification svg { width: 18px; }.top-avatar { width: 29px; height: 29px; font-size: 11px; }.profile-name { display: inline-flex; align-items: center; gap: 4px; padding: 6px 0; color: var(--muted); border: 0; background: transparent; font-size: 13px; }.profile-name svg { width: 13px; }
.page-content { width: min(880px, calc(100% - 40px)); margin: 0 auto; padding: 18px 0 48px; }.course-header { margin-bottom: 12px; }.course-hero { position: relative; min-height: 112px; overflow: hidden; padding: 18px 22px; border: 1px solid var(--line); border-radius: 18px; background: linear-gradient(160deg, #FFF6E0 0%, #F0F9DF 48%, #DDF0C2 100%); }.hero-sun { position: absolute; top: -72px; right: 98px; width: 164px; height: 164px; border-radius: 50%; background: radial-gradient(circle at 40% 35%, #FFD76E, #FFB400 55%, #FF8A00); opacity: .28; pointer-events: none; }.hero-field { position: absolute; right: 0; bottom: 0; left: 0; height: 42px; background: radial-gradient(55% 150% at 25% 140%, rgba(124,181,24,.26), transparent 72%), radial-gradient(55% 120% at 80% 150%, rgba(140,198,63,.32), transparent 70%); pointer-events: none; }.lesson-heading { position: relative; z-index: 1; display: flex; min-height: 76px; align-items: center; justify-content: space-between; gap: 24px; }.subject-label { color: var(--green-800); font-size: 12px; font-weight: 700; }.lesson-heading h1 { margin: 3px 0 2px; color: var(--green-950); font-size: 27px; letter-spacing: -.04em; line-height: 1.18; }.lesson-heading p { margin: 0; color: var(--muted); font-size: 13px; }.lesson-meta { display: flex; gap: 7px; }.lesson-meta span { padding: 6px 9px; color: var(--muted); border: 1px solid rgba(223,238,203,.95); border-radius: 8px; background: rgba(255,255,255,.78); font-size: 12px; }
.learning-steps { display: flex; gap: 0; margin: 0 0 14px; padding: 6px 10px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); list-style: none; }.learning-steps li { position: relative; min-width: 0; flex: 1; }.learning-steps li + li::before { position: absolute; top: 50%; left: -7px; width: 14px; height: 1px; background: #DDE9D2; content: ''; }.learning-steps button { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; padding: 9px 4px; color: #879681; border: 0; background: var(--surface); text-align: left; }.step-index { display: grid; width: 20px; height: 20px; flex: 0 0 auto; place-items: center; color: #93A18D; border: 1px solid #D8E7CD; border-radius: 50%; background: #fff; font-size: 10px; font-weight: 700; }.step-index svg { width: 14px; color: var(--green-700); }.step-copy b { display: block; font-size: 12px; font-weight: 700; white-space: nowrap; }.learning-steps .done .step-copy b { color: var(--green-800); }.learning-steps .current .step-index { color: #fff; border-color: var(--sun); background: var(--sun); }.learning-steps .current .step-copy b { color: var(--green-950); }
.learning-layout { display: block; }.study-panel { padding: 22px; border: 1px solid var(--green-700); border-radius: 16px; background: var(--surface); box-shadow: 0 10px 26px rgba(124,181,24,.12); }.panel-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 14px; border-bottom: 1px solid #EAF2E1; }.panel-header h2 { margin: 0; color: var(--green-950); font-size: 19px; letter-spacing: -.03em; }.panel-header span { color: #788A73; font-size: 12px; }
.coach-message { display: flex; align-items: flex-start; gap: 10px; margin-top: 18px; }.coach-avatar, .placeholder-icon { display: grid; flex: 0 0 auto; place-items: center; }.coach-avatar { width: 32px; height: 32px; border-radius: 9px; color: var(--blue-dark); background: var(--blue-bg); font-size: 11px; font-weight: 800; }.message-body { max-width: 620px; padding: 13px 15px; border: 1px solid #DDECD1; border-radius: 4px 12px 12px; background: #fff; }.message-body p { margin: 0; color: var(--ink); font-size: 15px; line-height: 1.7; }.message-name { margin-bottom: 5px !important; color: var(--blue-dark) !important; font-size: 12px !important; font-weight: 700; }
.question-card { margin: 16px 0 0 42px; padding: 14px 15px; border: 1px solid #FFE0A0; border-radius: 12px; background: #FFF9EB; }.question-card span { color: var(--sun-dark); font-size: 12px; font-weight: 700; }.question-card h3 { margin: 4px 0 0; color: #4B4434; font-size: 16px; line-height: 1.55; }
.answer-form { margin: 14px 0 0 42px; padding: 14px; border: 1px solid #DDECD1; border-radius: 12px; background: #fff; }.answer-form label { display: block; margin-bottom: 8px; color: var(--green-950); font-size: 13px; font-weight: 700; }.answer-form textarea { box-sizing: border-box; width: 100%; padding: 10px 11px; resize: vertical; color: var(--ink); border: 1px solid #D8E7CD; border-radius: 8px; outline: none; line-height: 1.6; }.answer-form textarea:focus { border-color: var(--blue); box-shadow: 0 0 0 3px rgba(30, 155, 224, .12); }.form-footer { display: flex; align-items: center; gap: 10px; margin-top: 10px; }.form-footer > span { margin-right: auto; color: #8A9A84; font-size: 12px; }.primary-button { display: inline-flex; min-height: 34px; align-items: center; justify-content: center; gap: 6px; padding: 0 12px; color: #fff; border: 1px solid var(--sun); border-radius: 8px; background: linear-gradient(135deg, #FFB400, var(--sun-dark)); box-shadow: 0 6px 14px rgba(255,138,0,.22); font-size: 13px; font-weight: 700; white-space: nowrap; }.primary-button:hover:not(:disabled) { box-shadow: 0 8px 18px rgba(255,138,0,.32); transform: translateY(-1px); }.primary-button:active:not(:disabled) { transform: translateY(1px); }.primary-button:disabled { opacity: .45; cursor: not-allowed; box-shadow: none; }.primary-button svg { width: 14px; }.reply-preview { display: flex; align-items: flex-start; justify-content: flex-end; gap: 9px; margin-top: 14px; }.reply-preview > div:last-child { max-width: 70%; padding: 10px 12px; border-radius: 12px 4px 12px 12px; background: var(--green-100); }.reply-preview p { margin: 0 0 3px; color: var(--green-800); font-size: 11px; font-weight: 700; }.reply-preview span { color: var(--ink); font-size: 13px; line-height: 1.5; }.student-avatar { order: 2; width: 30px; height: 30px; font-size: 11px; }
.step-placeholder { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; align-items: center; gap: 0 13px; padding: 20px 0 2px; text-align: left; }.placeholder-icon { display: grid; width: 44px; height: 44px; grid-row: 1 / span 2; place-items: center; border-radius: 11px; color: var(--blue-dark); background: var(--blue-bg); }.placeholder-icon svg { width: 23px; }.eyebrow { display: none; }.step-placeholder h3 { margin: 0; color: var(--green-950); font-size: 17px; letter-spacing: -.02em; }.step-placeholder p { margin: 4px 0 0; color: var(--muted); font-size: 13px; line-height: 1.55; }.step-placeholder .primary-button { grid-column: 3; grid-row: 1 / span 2; }
.coach-question { margin-top: 12px; }.answer-form { margin: 14px 0 0 42px; padding: 10px; border-color: #DDECD1; border-radius: 12px; background: #fff; }.answer-form textarea { min-height: 54px; border-color: #D8E7CD; background: #FCFEFB; }.form-footer { justify-content: flex-end; margin-top: 8px; }.text-button { min-height: 32px; padding: 0 8px; color: var(--green-800); border: 0; background: transparent; font-size: 12px; }.text-button:hover { color: var(--green-950); background: var(--green-50); border-radius: 7px; }.reply-preview { margin-top: 12px; }
@media (max-width: 1050px) { .course-demo { grid-template-columns: 210px minmax(0, 1fr); }.page-content { width: min(820px, calc(100% - 36px)); } }
@media (max-width: 840px) { .course-demo { grid-template-columns: 1fr; }.sidebar { display: none; }.page-content { width: min(100% - 32px, 720px); padding-top: 18px; }.topbar { padding: 0 16px; } }
@media (max-width: 560px) { .topbar { min-height: 54px; }.profile-name, .lesson-meta { display: none; }.lesson-heading h1 { font-size: 26px; }.learning-steps { gap: 14px; overflow-x: auto; padding-bottom: 2px; }.study-panel { padding: 20px 16px; }.coach-message { gap: 9px; }.question-card, .answer-form { margin-left: 0; }.form-footer { align-items: stretch; }.reply-preview > div:last-child { max-width: 78%; }.step-placeholder { grid-template-columns: 40px minmax(0, 1fr); gap: 0 10px; }.placeholder-icon { width: 40px; height: 40px; }.step-placeholder .primary-button { grid-column: 2; grid-row: auto; justify-self: start; margin-top: 12px; } }
/* 聊天容器填满可用空间，只有消息列表滚动。 */
.course-demo { height: 100dvh; min-height: 0; overflow: hidden; }
.sidebar { min-height: 0; overflow-y: auto; }
.workspace { display: flex; flex-direction: column; min-height: 0; }
.topbar { flex-shrink: 0; }
.page-content { box-sizing: border-box; width: 100%; max-width: none; margin: 0; padding: 12px 24px 16px; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.course-header, .learning-steps { flex-shrink: 0; margin-bottom: 10px; }
.course-hero { min-height: 0; padding: 12px 18px; }
.lesson-heading { min-height: 0; }
.lesson-heading h1 { font-size: 23px; }
.learning-layout { flex: 1; min-height: 0; overflow: auto; }
.chat-panel { box-sizing: border-box; height: 100%; min-height: 0; display: flex; flex-direction: column; padding: 0; overflow: hidden; }
.chat-panel .panel-header { flex-shrink: 0; padding: 12px 18px; }
.chat-messages { flex: 1; min-height: 0; overflow-y: auto; padding: 0 18px 16px; overscroll-behavior: contain; }
.message-body, .reply-preview > div:last-child { max-width: min(75%, 680px); overflow-wrap: anywhere; }
.chat-panel .answer-form { flex-shrink: 0; margin: 0; padding: 10px 18px; border: 0; border-top: 1px solid var(--line); border-radius: 0; }
.answer-form textarea { resize: none; }
.primary-button { color: #2C4420; }
@media (max-width: 840px) { .page-content { width: 100%; max-width: none; padding: 10px 12px 12px; } }
@media (max-width: 560px) { .course-hero { padding: 10px 12px; }.lesson-heading h1 { font-size: 20px; }.learning-steps { gap: 0; }.chat-messages { padding-inline: 12px; }.chat-panel .answer-form { padding-inline: 12px; } }
</style>

<style scoped>
/* 对齐错题本：轻量课程头、直接阅读的教练消息和一行输入区。 */
.course-hero { background: #fff; border-radius: 12px; padding: 10px 16px; }
.hero-sun, .hero-field { display: none; }
.lesson-heading h1 { font-size: 20px; margin: 2px 0; }
.subject-label { font-size: 11px; color: var(--muted); }
.lesson-heading p { display: none; }
.learning-steps { padding: 3px 8px; border-radius: 10px; }
.chat-panel { border-color: var(--line); border-radius: 12px; box-shadow: none; }
.chat-panel .panel-header { display: none; }
.chat-messages { padding: 22px clamp(14px, 3vw, 40px); }
.coach-message { margin: 0 0 18px; }
.coach-avatar, .message-name { display: none; }
.message-body { max-width: 760px; border: 0; padding: 0; background: transparent; }
.message-body p { font-size: 15px; line-height: 1.85; }
.chat-panel .conversation { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 22px clamp(14px, 3vw, 40px); scrollbar-width: thin; }
.chat-panel .messages { display: flex; flex-direction: column; gap: 18px; }
.chat-panel .message { width: 100%; max-width: 760px; box-sizing: border-box; margin: 0; color: #34432e; font-size: 15px; line-height: 1.85; }
.chat-panel .message p { margin: 0; }.chat-panel .speaker { display: block; margin-bottom: 8px; color: #637f4e; font-size: 12px; font-weight: 600; }
.chat-panel .message.user { align-self: flex-end; width: auto; max-width: min(88%, 760px); padding: 12px 16px; border-radius: 12px 12px 2px 12px; background: #f1f5e8; }.chat-panel .message.user .speaker { color: #68775c; }
.chat-panel .composer { flex-shrink: 0; padding: 8px 12px; border-top: 1px solid #e6eadf; background: #fcfdf9; }
.chat-panel .quick-actions { display: flex; justify-content: flex-start; gap: 4px; margin: 0 0 5px; }.text-button { min-height: 30px; margin: 0; padding: 5px 8px; color: #63715b; border: 0; border-radius: 7px; background: transparent; font-size: 12px; }.text-button:hover { background: #edf2e4; }
.chat-panel .input-row { display: flex; align-items: flex-end; gap: 6px; padding: 4px; border: 1px solid #cbd7bf; border-radius: 10px; background: #fff; }.chat-panel .input-row:focus-within { outline: 2px solid #548334; outline-offset: 0; }
.chat-panel .input-row textarea { flex: 1; min-width: 0; min-height: 42px; max-height: 120px; padding: 10px 12px; border: 0; background: transparent; resize: none; }.chat-panel .input-row textarea:focus { box-shadow: none; }
.chat-panel .input-row .primary-button { min-height: 38px; padding: 8px 16px; border: 0; background: #bf6000; color: #fff; box-shadow: none; }
@media(max-width:560px) { .chat-panel .conversation { padding: 16px 14px; }.lesson-heading h1 { font-size: 18px; }.chat-panel .message { font-size: 14px; } }
</style>
