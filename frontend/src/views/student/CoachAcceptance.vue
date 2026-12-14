<template>
  <section class="coach-check" aria-label="03C 限时验收">
    <div class="check-content">
      <header>
        <div>
          <span class="check-note">03C · 限时验收</span>
          <h1>{{ coach === 'learning' ? '学习教练' : '错题本教练' }}</h1>
        </div>
        <el-button v-if="active" :disabled="pending === 'revoke'" @click="run('revoke')">撤回验收</el-button>
      </header>
      <p v-if="feedback" role="alert">{{ feedback }}</p>
      <p v-if="!state" role="status">{{ pending ? '正在核对验收状态…' : '验收状态不可用，请刷新核对。' }}</p>
      <template v-else-if="active && turn">
        <nav aria-label="验收题目">
          <router-link :to="home">学习教练</router-link>
          <router-link :to="wrongPath">错题本教练</router-link>
          <span class="check-note">有效至 {{ deadline }} · 每个教练限一次</span>
        </nav>
        <div class="check-question" v-html="renderRichMarkdown(turn.question)"></div>
        <div v-if="turn.answer" v-coach-answers="true" class="check-answer">
          <article class="assistant" data-status="complete">
            <div class="coach-prose" :class="coach === 'learning' ? 'msg-text' : 'rich-copy'" v-html="reply"></div>
          </article>
        </div>
        <div v-else-if="turn.claimed || pending === 'ask'" role="status" class="check-note">
          {{ pending === 'ask' ? '正在等待教练回答，请勿重复发送…' : '本题机会已占用，尚无完整回答。刷新只核对结果，不会重新发送。' }}
        </div>
        <div v-else>
          <p class="check-note">只发送这道合成题。失败也会占用一次机会，不会切换模型或重试。</p>
          <el-button type="primary" :disabled="!!pending" @click="run('ask')">发送本题</el-button>
        </div>
      </template>
      <template v-else-if="state.state === 'inactive' && coach === 'learning'">
        <p>仅限指定验收账号。开通后 30 分钟内可撤回，最晚于 12 月 16 日零时结束。</p>
        <p class="check-note">两个教练各限一道合成题，合计上限 5 元。先核对可用额度，开通不会自动发题。</p>
        <label for="check-ticket">本次验收凭证</label>
        <el-input id="check-ticket" v-model="ticket" autocomplete="off" type="password" :disabled="!!pending" maxlength="75" />
        <el-button type="primary" :disabled="!ticket || !!pending" @click="run('open')">核对并启用</el-button>
      </template>
      <p v-else-if="state.state === 'revoked'" role="status">验收已撤回，不能再次启用。</p>
      <p v-else-if="state.state === 'expired'" role="status">验收已到期，不能再次启用。</p>
      <p v-else>该题不在验收范围内。<router-link :to="home">返回学习教练验收</router-link></p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import type { CoachCheckKind, CoachPresentationCheck } from '@/modules/coach-agent-ui'
import { componentHeaders, renderCoachMarkdown } from '@/utils/coachComponents'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { vCoachAnswers } from './coachAnswerLayout'

const props = defineProps<{ coach: CoachCheckKind; questionId?: string }>()
const endpoint = '/student/coach-acceptance'
const home = '/student/ai-teacher?coachAcceptance=03c'
const state = ref<CoachPresentationCheck>()
const active = computed(() => state.value?.state === 'active' ? state.value : undefined)
const wrongPath = computed(() => '/student/ai-teacher/wrong-question/' + active.value?.wrongQuestionId + '?coachAcceptance=03c')
const turn = computed(() => props.coach === 'wrong' && String(active.value?.wrongQuestionId) !== props.questionId
  ? undefined : active.value?.[props.coach])
const reply = computed(() => renderCoachMarkdown(turn.value?.answer || '', {
  enabled: !!active.value, allowData: props.coach === 'learning', input: turn.value?.question,
  repairCoachBold: props.coach === 'learning',
}))
const deadline = computed(() => active.value && new Date(active.value.expiresAt).toLocaleTimeString('zh-CN', {
  hour: '2-digit', minute: '2-digit', hour12: false,
}))
type Action = 'status' | 'open' | 'ask' | 'revoke'
const ticket = ref(''), pending = ref<Action>(), feedback = ref('')
const epoch = captureSessionEpoch()
let generation = 0, timer = 0
function clear() {
  generation++
  window.clearTimeout(timer)
  ticket.value = feedback.value = ''
  pending.value = undefined
  state.value = undefined
}
function adopt(value: CoachPresentationCheck) {
  window.clearTimeout(timer)
  if (value.state === 'active') {
    const left = Date.parse(value.expiresAt) - Date.now()
    if (!Number.isFinite(left) || left <= 0) { state.value = { state: 'expired' }; return }
    timer = window.setTimeout(() => { clear(); state.value = { state: 'expired' } }, left)
  }
  state.value = value
}
async function run(action: Action) {
  if (!isSessionEpochCurrent(epoch) || (pending.value && action !== 'revoke')) return
  if (action === 'ask' && (!turn.value || turn.value.claimed)) return
  const id = ++generation
  const current = () => id === generation && isSessionEpochCurrent(epoch)
  pending.value = action
  feedback.value = ''
  const body = action === 'open' ? { ticket: ticket.value } : action === 'ask' ? { coach: props.coach } : {}
  ticket.value = ''
  try {
    const result = action === 'status' ? await request.get(endpoint)
      : await request.post(endpoint + '/' + action, body, { headers: componentHeaders(action === 'ask') })
    if (current()) adopt(result.data)
  } catch {
    if (!current()) return
    feedback.value = action === 'open' ? '未确认启用，请核对验收凭证、时限和模型额度。'
      : action === 'revoke' ? '未确认撤回，请核对当前状态。' : '未取得完整结果，已停止发送。'
    // A POST may have committed even if its response was lost. Never replay it.
    state.value = undefined
    if (action !== 'status') {
      const latest = await request.get(endpoint).catch(() => null)
      if (current() && latest) adopt(latest.data)
    }
  } finally {
    if (current()) pending.value = undefined
  }
}
function refresh() { if (!pending.value && active.value) void run('status') }
const stop = subscribeSessionEpoch(clear)
onMounted(() => { window.addEventListener('focus', refresh); void run('status') })
onUnmounted(() => { window.removeEventListener('focus', refresh); stop(); clear() })
</script>

<style scoped>
.coach-check { height: 100%; overflow: auto; color: var(--color-text-primary); background: var(--color-bg-card); }
.check-content { width: min(860px, 100% - 40px); margin: 0 auto; padding: 32px 0 60px; line-height: 1.65; }
header, nav { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
header { justify-content: space-between; }
h1 { margin: 0; font-size: 22px; }
nav { margin: 18px 0 24px; padding-bottom: 12px; border-bottom: 1px solid var(--color-border); }
nav a { color: var(--color-text-secondary); text-decoration: none; }
nav a.router-link-exact-active { color: var(--color-primary); font-weight: 600; }
nav .check-note { margin-left: auto; }
.check-note { font-size: 14px; color: var(--color-text-secondary); }
.check-question { background: var(--color-bg); border-radius: 14px; padding: 14px 18px; margin: 0 0 24px; }
.check-question :deep(p) { margin: 0; }
.el-input { display: flex; max-width: 440px; margin: 8px 0 16px; }
</style>
<style scoped src="./coachProse.css" />
<style scoped src="./coachAnswerLayout.css" />
