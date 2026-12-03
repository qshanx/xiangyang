<template>
  <main class="mobile-tools-page">
    <section class="primary-tools" aria-label="常用工具">
      <button type="button" @click="router.push('/student/ai-teacher/vocabulary')"><strong>词汇学习</strong><Reading aria-hidden="true" /></button>
      <button type="button" @click="router.push('/student/dashboard#today-learning')"><strong>今日安排</strong><Calendar aria-hidden="true" /></button>
    </section>

    <WrongQuestionReviewHomeCard v-if="!guest" :summary="wrongSummary" mobile />

    <section aria-labelledby="learning-entry-title">
      <h2 id="learning-entry-title" class="sr-only">学习工具</h2>
      <div class="entry-grid">
        <button v-if="!guest" type="button" @click="router.push('/student/my-classes')"><School aria-hidden="true" /><strong>我的教学班</strong></button>
        <button v-if="!guest" type="button" @click="router.push({ path: '/student/photo-study', query: { mode: 'solve', returnTo: '/student/mobile-tools' } })"><Camera aria-hidden="true" /><strong>拍题解题</strong></button>
        <button type="button" @click="router.push('/student/learn')"><Collection aria-hidden="true" /><strong>我的课程</strong></button>
        <button type="button" @click="router.push('/student/test-center')"><Reading aria-hidden="true" /><strong>测试中心</strong></button>
        <button v-if="!guest" type="button" @click="router.push('/student/join-class')"><OfficeBuilding aria-hidden="true" /><strong>加入教学班</strong></button>
      </div>
      <router-link v-if="hasTrialConversation" class="today-link" to="/?tab=chat">继续体验对话 →</router-link>
    </section>

  </main>
</template>

<script setup lang="ts">
import { Collection, Reading, Calendar, Camera, OfficeBuilding, School } from '@element-plus/icons-vue'
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getWrongQuestionSummary } from '@/api/student'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import type { WrongQuestionSummary } from '@/modules/wrong-question-correction'
import WrongQuestionReviewHomeCard from '@/components/WrongQuestionReviewHomeCard.vue'

const router = useRouter()
const props = defineProps<{ guest?: boolean }>()
const wrongSummary = ref<WrongQuestionSummary | null>(null)
let summaryRun = 0

async function loadReviewSummary() {
  if (props.guest) return
  const epoch = captureSessionEpoch()
  const run = ++summaryRun
  try {
    const summary = await getWrongQuestionSummary()
    if (run === summaryRun && isSessionEpochCurrent(epoch)) wrongSummary.value = summary
  } catch {
    if (run === summaryRun && isSessionEpochCurrent(epoch)) wrongSummary.value = null
  }
}

function refreshVisibleSummary() {
  if (document.visibilityState === 'visible') void loadReviewSummary()
}

onMounted(() => {
  if (props.guest) return
  void loadReviewSummary()
  document.addEventListener('visibilitychange', refreshVisibleSummary)
})
const unsubscribe = subscribeSessionEpoch(() => { wrongSummary.value = null })
onUnmounted(() => {
  ++summaryRun
  unsubscribe()
  document.removeEventListener('visibilitychange', refreshVisibleSummary)
})
const hasTrialConversation = sessionStorage.getItem('home-coach-has-conversation') === '1' || !!sessionStorage.getItem('home-coach-draft')
</script>

<style scoped>
.mobile-tools-page { display: grid; gap: 28px; max-width: 760px; margin: 0 auto; padding-bottom: 24px; }
.today-link { display:flex; align-items:center; min-height:44px; margin-top:12px; color:#326f5c; text-decoration:none; }
.entry-grid button:focus-visible { outline:3px solid #3d806a; outline-offset:3px; }
@media (min-width: 769px) { .mobile-tools-page { display: none; } }
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.primary-tools { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.primary-tools button { position:static; display:flex; flex-direction:column; align-items:flex-start; justify-content:space-between; gap:18px; min-height:174px; margin:0; padding:22px 18px; border:0; border-radius:26px; background:#e1f2e9; box-shadow:none; color:#253630; font:inherit; text-align:left; cursor:pointer; }
.primary-tools button:nth-child(2) { background:#edf3e5; }
.primary-tools strong { font-size:21px; }
.primary-tools svg { align-self:flex-end; width:52px; height:52px; color:#72a88e; }
.entry-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
.entry-grid button { display:flex; flex-direction:column; justify-content:center; align-items:center; gap:14px; min-height:100px; padding:12px 0; border:0; border-radius:16px; background:transparent; color:#253630; font:inherit; text-align:center; cursor:pointer; }
.entry-grid svg { width:27px; height:27px; color:#568d75; }
.entry-grid strong { font-size:14px; font-weight:500; }
.primary-tools button:focus-visible { outline:3px solid #3d806a; outline-offset:3px; }
.primary-tools button:active,.entry-grid button:active { background:#d4e9dc; }
</style>
