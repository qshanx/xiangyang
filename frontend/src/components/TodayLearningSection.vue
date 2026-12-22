<template>
  <section id="today-learning" class="today-learning" aria-labelledby="today-learning-title">
    <template v-if="!learningHubOpen">
      <header class="overview-head">
        <div>
          <h2 id="today-learning-title">今日学习</h2>
        </div>
        <p class="today-time"><span>今天已学习</span><strong>{{ todayStudyHours }}<small>小时</small></strong></p>
        <button type="button" class="text-button refresh-arrangements" :disabled="refreshing" @click="refresh">刷新安排</button>
      </header>

      <div class="overview-layout">
        <article class="course-panel current-item" aria-labelledby="course-title">
          <div v-if="planStatus === 'loading'" class="state" role="status">正在读取学习安排…</div>
          <div v-else-if="planStatus === 'failed'" class="state" role="alert">课程与练习安排暂时未加载。<button type="button" class="text-button" @click="$emit('refresh')">重试</button></div>
          <div v-else-if="plan?.mainItem">
            <p class="course-kicker">建议先做 · {{ kindLabel(plan.mainItem) }}</p>
            <h3 id="course-title">{{ plan.mainItem.title }}</h3>
            <p class="course-description">{{ plan.mainItem.priorityReason }}</p>
            <p v-if="plan.mainItem.sourceType === 'teacher_assignment'" class="course-description">复习方法 → 完成题卡 → 说明思路</p>
            <p v-if="plan.mainItem.description" class="course-description">{{ plan.mainItem.description }}</p>
          </div>
          <div v-else>
            <p class="course-kicker">课程学习</p>
            <h3 id="course-title">从我的课程开始</h3>
            <p class="course-description">当前没有待接续的课时，可以先选择一门课程。</p>
          </div>
          <div class="course-actions">
            <button v-if="planStatus === 'loaded' && plan?.mainItem" type="button" class="button-primary" :disabled="!!startingItemRef" @click="$emit('start', plan.mainItem)">
              {{ startingItemRef === plan.mainItem.itemRef ? '正在进入…' : (plan.mainItem.sourceType === 'teacher_assignment' ? '进入任务' : '开始建议') }}
            </button>
            <router-link v-else-if="planStatus === 'loaded'" class="button-primary" to="/student/courses">查看课程</router-link>
            <button type="button" class="button-secondary" @click="openLearningHub"><span class="desktop-hub-label">其他学习方式</span><span class="original-hub-label">进入学习</span></button>
          </div>
        </article>

      </div>

      <div class="module-cards">
        <article class="module-card wrong-card" aria-label="错题本">
          <header class="module-head"><h3 class="module-name">错题本</h3></header>
          <div class="module-duo">
            <button type="button" class="module-cell module-cell-action" :disabled="wrongStatus !== 'loaded'" @click="openWrongHub">
              <span class="module-cell-body">
                <span class="module-label">待订正</span>
                <span v-if="wrongStatus === 'loaded'" class="module-numrow"><span class="module-num" :class="{ 'empty-count': !pendingWrongCount }">{{ pendingWrongCount }}</span><span class="module-unit">题</span></span>
                <span v-else class="module-state">{{ wrongStatus === 'failed' ? '暂时无法读取' : '读取中…' }}</span>
              </span>
              <svg class="module-chev" viewBox="0 0 14 14" width="14" height="14" fill="none" aria-hidden="true"><path d="M5 2.5L9.5 7L5 11.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <router-link class="module-cell" to="/student/wrong-book">
              <span class="module-cell-body">
                <span class="module-label">已订正</span>
                <span v-if="wrongStatus === 'loaded'" class="module-numrow"><span class="module-num module-num-muted">{{ resolvedWrongCount }}</span><span class="module-unit">题</span></span>
                <span v-else class="module-state">{{ wrongStatus === 'failed' ? '暂时无法读取' : '读取中…' }}</span>
              </span>
              <svg class="module-chev" viewBox="0 0 14 14" width="14" height="14" fill="none" aria-hidden="true"><path d="M5 2.5L9.5 7L5 11.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </router-link>
          </div>
          <router-link v-if="wrongSummary?.nextReviewWrongId" class="module-cell review-link" data-testid="wrong-question-review-today" :to="wrongQuestionReviewRoute(wrongSummary.nextReviewWrongId, 'today')">
            <span class="module-label">错题回顾</span><span>{{ wrongSummary.reviewDueCount }} 题待回顾 →</span>
          </router-link>
          <div v-if="wrongStatus === 'failed'" class="module-retry-row"><button type="button" class="text-button" @click="loadWrong">重新读取</button></div>
        </article>

        <article class="module-card words-card" aria-label="单词复习">
          <header class="module-head"><h3 class="module-name">单词复习</h3></header>
          <div class="module-duo">
            <button type="button" class="module-cell module-cell-action" :disabled="vocabularyStatus !== 'loaded'" @click="openWordsHub">
              <span class="module-cell-body">
                <span class="module-label">待复习</span>
                <span v-if="vocabularyStatus === 'loaded'" class="module-numrow"><span class="module-num" :class="{ 'empty-count': !vocabularyDueCount }">{{ vocabularyDueCount }}</span><span class="module-unit">个</span></span>
                <span v-else class="module-state">{{ vocabularyStatus === 'failed' ? '暂时无法读取' : '读取中…' }}</span>
              </span>
              <svg class="module-chev" viewBox="0 0 14 14" width="14" height="14" fill="none" aria-hidden="true"><path d="M5 2.5L9.5 7L5 11.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <button type="button" class="module-cell" :disabled="vocabularyStatus !== 'loaded'" @click="openWordsHub">
              <span class="module-cell-body">
                <span class="module-label">学习中</span>
                <span v-if="vocabularyStatus === 'loaded'" class="module-numrow"><span class="module-num module-num-muted">{{ vocabularyUnfinishedCount }}</span><span class="module-unit">个</span></span>
                <span v-else class="module-state">{{ vocabularyStatus === 'failed' ? '暂时无法读取' : '读取中…' }}</span>
              </span>
              <svg class="module-chev" viewBox="0 0 14 14" width="14" height="14" fill="none" aria-hidden="true"><path d="M5 2.5L9.5 7L5 11.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
          <div v-if="vocabularyStatus === 'failed'" class="module-retry-row"><button type="button" class="text-button" @click="loadVocabulary">重新读取</button></div>
        </article>
      </div>
      <VocabularyWeakEntry v-if="selectedScope" :scope="{ grade: selectedScope.grade, edition: selectedScope.edition, volume: selectedScope.volume }" />
      <div v-if="planStatus === 'loaded' && plan?.optionalItems.length" class="more-arrangements">
        <button type="button" class="text-button more-toggle" :aria-expanded="showMore" @click="showMore = !showMore">其他课程与练习 · {{ plan.optionalItems.length }} 项 {{ showMore ? '−' : '+' }}</button>
        <ul v-if="showMore"><li v-for="item in plan.optionalItems" :key="item.itemRef"><div><h3>{{ item.title }}</h3><p>{{ item.priorityReason }}</p></div><button type="button" class="button-secondary" :disabled="!!startingItemRef" @click="$emit('start', item)">{{ startingItemRef === item.itemRef ? '正在进入…' : '进入学习' }}</button></li></ul>
      </div>
    </template>

    <template v-else>
      <button type="button" class="back-link" @click="learningHubOpen = false">← 返回今日学习</button>
      <header class="hub-head">
        <p class="eyebrow">进入学习</p>
        <h2 id="today-learning-title" tabindex="-1">从课程开始</h2>
      </header>

      <nav class="learning-tabs" aria-label="学习内容">
        <button type="button" :aria-current="activeTab === 'course' ? 'page' : undefined" @click="activeTab = 'course'">课程学习</button>
        <button type="button" :aria-current="activeTab === 'wrong' ? 'page' : undefined" @click="activeTab = 'wrong'">错题本 <span v-if="wrongStatus === 'loaded'">{{ pendingWrongCount }}</span></button>
        <button type="button" :aria-current="activeTab === 'words' ? 'page' : undefined" @click="activeTab = 'words'">单词复习 <span v-if="vocabularyStatus === 'loaded'">{{ vocabularyDueCount }}</span></button>
      </nav>

      <article v-if="activeTab === 'course'" class="hub-panel">
        <p class="eyebrow">课程学习</p>
        <p v-if="planStatus === 'loading'" role="status">正在读取课程安排…</p>
        <p v-else-if="planStatus === 'failed'" role="alert">课程安排暂时未加载。<button type="button" class="text-button" @click="$emit('refresh')">重试</button></p>
        <template v-else>
        <h3 v-if="courseItem">{{ courseItem.title }}</h3>
        <h3 v-else>从我的课程开始</h3>
        <p>{{ courseItem?.description || courseItem?.priorityReason || '选择一门课程后，可以从最近的学习位置继续。' }}</p>
        <button v-if="courseItem" type="button" class="button-primary" :disabled="!!startingItemRef" @click="$emit('start', courseItem)">
          {{ startingItemRef === courseItem.itemRef ? '正在进入…' : '继续课程' }}
        </button>
        <router-link v-else class="button-primary" to="/student/courses">查看课程</router-link>
        </template>
      </article>

      <article v-else-if="activeTab === 'wrong'" class="hub-panel">
        <p class="eyebrow">错题本</p>
        <p v-if="wrongStatus === 'loading'" role="status">正在读取错题进度…</p>
        <template v-else-if="wrongStatus === 'failed'"><h3>错题进度暂时未加载</h3><button type="button" class="button-secondary" @click="loadWrong">重新读取</button></template>
        <template v-else-if="nextWrong">
          <span class="status-line">{{ pendingWrongCount }} 题待处理</span>
          <h3>从未完成的错题继续</h3>
          <p>{{ nextWrong.coachingStarted ? '接着上次的思路，继续处理这一题。' : '先处理一道错题，弄清思路再订正。' }}</p>
          <router-link class="button-primary" :to="{ name: 'StudentWrongQuestionCoach', params: { id: String(nextWrong.id) }, query: { from: 'today' } }">{{ nextWrong.coachingStarted ? '继续这一题' : '处理错题' }}</router-link>
        </template>
        <template v-else><h3>暂无待处理错题</h3><p>已有记录仍可在错题本中查看。</p><router-link class="button-secondary" to="/student/wrong-book">查看错题本</router-link></template>
      </article>

      <article v-else class="hub-panel">
        <p class="eyebrow">单词复习</p>
        <p v-if="vocabularyStatus === 'loading'" role="status">正在读取单词进度…</p>
        <template v-else-if="vocabularyStatus === 'failed'"><h3>单词进度暂时未加载</h3><button type="button" class="button-secondary" @click="loadVocabulary">重新读取</button></template>
        <template v-else-if="scopes.length">
          <p v-if="vocabularyTiming?.isRecommendedNow && vocabularyTiming.timing?.status === 'ready'">{{ vocabularyTiming.timing.recommendedWindow }} 是你通常更容易完成背词的时段。</p>
          <label v-if="scopes.length > 1" class="scope-picker"><span>选择教材</span><select v-model="selectedScopeKey"><option value="" disabled>选择你的教材</option><option v-for="scope in scopes" :key="vocabularyScopeKey(scope)" :value="vocabularyScopeKey(scope)">{{ scope.grade }} · {{ scope.edition }} · {{ scope.volume }}</option></select></label>
          <span v-if="selectedScope?.dueCount" class="status-line">{{ selectedScope.dueCount }} 个待复习</span>
          <h3>{{ selectedScope ? '选择教材后开始复习' : '先选择要复习的教材' }}</h3>
          <p>{{ selectedScope?.pausedCount ? '上次已暂停，可以回到词汇学习继续。' : selectedScope?.dueCount ? '先复习到期的单词，再接着学新词。' : selectedScope?.unfinishedCount ? '接着当前课时学新词，随时可以暂停。' : selectedScope ? '当前教材首学已完成，等待下次复习。' : '各教材的学习进度分别保存。' }}</p>
          <router-link v-if="selectedScope" class="button-primary" :to="{ path: '/student/ai-teacher/vocabulary', query: { ...scopeQuery, from: 'today', reviewDue: selectedScope.dueCount && !selectedScope.pausedCount ? '1' : undefined } }">{{ selectedScope.dueCount ? '开始复习' : '进入背词' }}</router-link>
        </template>
        <template v-else><h3>还没有可复习的单词</h3><p>教材词库准备好后，就可以从这里开始。</p></template>
      </article>
    </template>
  </section>
</template>

<script setup lang="ts">
import VocabularyWeakEntry from '@/components/VocabularyWeakEntry.vue'
import { computed, onMounted, onUnmounted, ref, type DeepReadonly } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import type { LearnerTodayPlan, TodayPlanItem } from '@/modules/learning-plan'
import { getWrongQuestionSummary } from '@/api/student'
import { wrongQuestionReviewRoute, type WrongQuestionSummary } from '@/modules/wrong-question-correction'
import { decodeVocabularyOverview, vocabularyScopeKey, type VocabularyOverviewScope } from '@/modules/today-learning-overview'

const props = defineProps<{ plan: DeepReadonly<LearnerTodayPlan> | null; planStatus: 'loading' | 'loaded' | 'failed'; startingItemRef: string | null; todayStudyMinutes: number; vocabularyTiming?: { isRecommendedNow?: boolean; timing?: { status?: string; recommendedWindow?: string } } | null }>()
const emit = defineEmits<{ start: [item: TodayPlanItem]; refresh: []; wrongSummary: [summary: WrongQuestionSummary | null] }>()
type Status = 'loading' | 'loaded' | 'failed'
type LearningTab = 'course' | 'wrong' | 'words'

const wrongStatus = ref<Status>('loading')
const vocabularyStatus = ref<Status>('loading')
const wrongSummary = ref<WrongQuestionSummary | null>(null)
const scopes = ref<VocabularyOverviewScope[]>([])
const selectedScopeKey = ref('')
const learningHubOpen = ref(false)
const showMore = ref(false)
const refreshing = computed(() => wrongStatus.value === 'loading' || vocabularyStatus.value === 'loading')
function kindLabel(item: TodayPlanItem) { return ({ teacher_assignment: '老师任务', spaced_retest: '到期复测', unmastered_reinforcement: '巩固练习', course_next_lesson: '课程学习', family_agreement: '家庭约定', student_choice: '自主选择' })[item.sourceType] }
const activeTab = ref<LearningTab>('course')
const pendingWrongCount = computed(() => wrongSummary.value?.pendingCount ?? 0)
const resolvedWrongCount = computed(() => wrongSummary.value?.resolvedCount ?? 0)
const nextWrong = computed(() => {
  const summary = wrongSummary.value
  return summary?.nextWrongId ? { id: summary.nextWrongId, coachingStarted: summary.nextWrongCoachingStarted } : null
})
const vocabularyDueCount = computed(() => scopes.value.reduce((total, scope) => total + scope.dueCount, 0))
const vocabularyUnfinishedCount = computed(() => scopes.value.reduce((total, scope) => total + scope.unfinishedCount, 0))
const selectedScope = computed(() => scopes.value.find(scope => vocabularyScopeKey(scope) === selectedScopeKey.value))
const scopeQuery = computed(() => selectedScope.value ? { grade: selectedScope.value.grade, edition: selectedScope.value.edition, volume: selectedScope.value.volume } : {})
const todayStudyHours = computed(() => (Math.max(0, props.todayStudyMinutes) / 60).toFixed(1))
const courseItem = computed(() => {
  const items = props.plan ? [props.plan.mainItem, ...props.plan.optionalItems].filter((item): item is TodayPlanItem => item !== null) : []
  return items.find(item => item.sourceType === 'course_next_lesson') ?? null
})

let disposed = false
let wrongRun = 0
let vocabularyRun = 0

async function loadWrong() {
  const run = ++wrongRun
  const epoch = captureSessionEpoch()
  wrongStatus.value = 'loading'
  wrongSummary.value = null
  emit('wrongSummary', null)
  try {
    const summary = await getWrongQuestionSummary()
    if (disposed || run !== wrongRun || !isSessionEpochCurrent(epoch)) return
    wrongSummary.value = summary
    emit('wrongSummary', summary)
    wrongStatus.value = 'loaded'
  } catch {
    if (!disposed && run === wrongRun && isSessionEpochCurrent(epoch)) wrongStatus.value = 'failed'
  }
}

async function loadVocabulary() {
  const run = ++vocabularyRun
  const epoch = captureSessionEpoch()
  vocabularyStatus.value = 'loading'
  scopes.value = []
  try {
    const result: any = await request.get('/student/vocabulary/overview')
    if (disposed || run !== vocabularyRun || !isSessionEpochCurrent(epoch)) return
    scopes.value = decodeVocabularyOverview(result.data ?? result)
    if (!scopes.value.some(scope => vocabularyScopeKey(scope) === selectedScopeKey.value)) selectedScopeKey.value = scopes.value.length === 1 ? vocabularyScopeKey(scopes.value[0]!) : ''
    vocabularyStatus.value = 'loaded'
  } catch {
    if (!disposed && run === vocabularyRun && isSessionEpochCurrent(epoch)) vocabularyStatus.value = 'failed'
  }
}

function refresh() {
  emit('refresh')
  void loadWrong()
  void loadVocabulary()
}

function openLearningHub() {
  activeTab.value = 'course'
  learningHubOpen.value = true
}

function openWrongHub() {
  activeTab.value = 'wrong'
  learningHubOpen.value = true
}

function openWordsHub() {
  activeTab.value = 'words'
  learningHubOpen.value = true
}

function onVisible() {
  if (document.visibilityState === 'visible') refresh()
}

const unsubscribe = subscribeSessionEpoch(() => {
  ++wrongRun
  ++vocabularyRun
  wrongSummary.value = null
  emit('wrongSummary', null)
  scopes.value = []
  selectedScopeKey.value = ''
  wrongStatus.value = 'loading'
  vocabularyStatus.value = 'loading'
})

onMounted(() => {
  void loadWrong()
  void loadVocabulary()
  document.addEventListener('visibilitychange', onVisible)
})
onUnmounted(() => {
  disposed = true
  unsubscribe()
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<style scoped>
.review-link { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:10px; min-height:44px; }
.more-arrangements { margin-top:18px; }.more-arrangements ul { padding:0; list-style:none; }.more-arrangements li { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding:14px 0; border-top:1px solid var(--color-border); }.more-arrangements h3 { margin:0; font-size:16px; }.more-arrangements p { margin:4px 0; font-size:13px; color:var(--color-text-secondary); }
.today-learning { color:var(--color-text-primary); margin:0 0 34px; }
button,select { font:inherit; } button { cursor:pointer; } button:disabled { cursor:wait; opacity:.58; }
button:focus-visible,a:focus-visible,select:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:3px; }
.eyebrow { margin:0 0 8px; color:var(--color-brand-ink); font-size:13px; font-weight:760; letter-spacing:.06em; }
.overview-head { display:flex; align-items:end; justify-content:space-between; gap:32px; }
.overview-head h2,.hub-head h2 { margin:0; color:var(--color-brand-ink); font-size:clamp(32px,4.3vw,48px); letter-spacing:-.055em; line-height:1.12; }
.today-time { min-width:210px; margin:0; padding:4px 0 4px 24px; border-left:1px solid var(--color-border); }
.today-time span { display:block; color:var(--color-text-secondary); font-size:14px; font-weight:650; }.today-time strong { display:block; margin-top:2px; color:var(--color-brand-ink); font-size:34px; font-weight:780; letter-spacing:-.065em; line-height:1.05; font-variant-numeric:tabular-nums; }.today-time small { margin-left:4px; color:var(--color-text-secondary); font-size:14px; font-weight:650; letter-spacing:0; }
.overview-layout { display:grid; grid-template-columns:minmax(0,1fr); margin-top:44px; }
.course-panel { display:flex; flex-direction:column; justify-content:space-between; padding:36px 42px; border:1px solid var(--color-border); border-radius:22px; background:var(--gradient-panel-hero); }.course-kicker { margin:0 0 18px; color:var(--color-brand-ink); font-size:15px; font-weight:760; }.course-panel h3,.hub-panel h3 { max-width:640px; margin:0 0 8px; color:var(--color-brand-ink); font-size:clamp(24px,2.4vw,31px); letter-spacing:-.045em; line-height:1.25; }.course-description,.hub-panel > p:not(.eyebrow) { max-width:590px; margin:0; color:var(--color-text-secondary); font-size:15px; }
.course-actions { display:flex; flex-wrap:wrap; align-items:center; gap:12px; margin-top:30px; }.button-primary,.button-secondary { display:inline-flex; min-height:46px; align-items:center; justify-content:center; border-radius:10px; padding:0 20px; font-size:14px; font-weight:720; text-decoration:none; transition:background-color 160ms ease,border-color 160ms ease,color 160ms ease; }.button-primary { border:1px solid var(--color-primary); background:var(--gradient-sun); color:var(--color-text-on-bright); }.button-primary:hover { border-color:var(--color-primary-dark); background:var(--color-primary); }.button-secondary { border:1px solid transparent; background:transparent; color:var(--color-brand-ink); }.button-secondary:hover { border-color:var(--color-border); background:var(--color-secondary-bg); }
.module-cards { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:20px; margin-top:20px; }
.module-card { padding:4px 22px 10px; border:1px solid var(--color-border); border-radius:22px; background:var(--color-bg-card); }
.module-head { padding:16px 2px 0; }
.module-name { margin:0; color:var(--color-brand-ink); font-size:15px; font-weight:760; }
.module-duo { display:grid; grid-template-columns:1fr 1fr; }
.module-cell { display:flex; align-items:center; justify-content:space-between; gap:10px; min-width:0; padding:14px 6px 16px 2px; border:0; border-radius:10px; background:transparent; font:inherit; color:inherit; text-align:left; text-decoration:none; cursor:pointer; transition:background-color 160ms ease; }
.module-cell:hover { background:var(--color-secondary-bg); }
.module-cell:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:2px; }
.module-cell:disabled { cursor:default; opacity:1; }
.module-cell + .module-cell { border-left:1px solid var(--color-border); padding-left:18px; }
.module-cell-body { min-width:0; }
.module-label { display:block; color:var(--color-text-secondary); font-size:14px; font-weight:650; }
.module-numrow { display:flex; align-items:baseline; gap:4px; margin-top:4px; font-variant-numeric:tabular-nums; }
.module-num { color:var(--color-primary-dark); font-size:31px; font-weight:780; letter-spacing:-.065em; line-height:1.05; }
.module-num-muted { color:var(--color-text-secondary); }
.desktop-hub-label { display:none; }
@media (min-width:769px) {
  .original-hub-label { display:none; }
  .desktop-hub-label { display:inline; }
  .module-num.empty-count { color:var(--color-text-secondary); font-weight:600; }
  .today-learning .overview-head { align-items:center; justify-content:start; gap:22px; }
  .today-learning .overview-head h2 { font-size:clamp(30px, 2.6vw, 38px); letter-spacing:-.025em; }
  .today-learning .today-time { min-width:0; display:flex; align-items:baseline; gap:8px; padding:2px 0 2px 22px; }
  .today-learning .today-time strong { font-size:21px; letter-spacing:normal; }
  .today-learning .refresh-arrangements { margin-left:auto; }
  .today-learning .course-kicker { color:var(--color-secondary-dark); }
  .today-learning .module-head { padding-top:18px; }
  .today-learning .module-cell:focus-visible { outline:2px solid var(--color-secondary); outline-offset:-3px; border-radius:10px; }
}
.module-unit { color:var(--color-text-secondary); font-size:14px; font-weight:650; }
.module-state { display:block; margin-top:4px; color:var(--color-text-secondary); font-size:14px; font-weight:650; }
.module-chev { flex:none; margin-right:2px; color:var(--color-text-secondary); }
.module-retry-row { padding:0 2px 12px; }
@media (min-width:761px) {
  .today-learning { margin-bottom:8px; }
  .overview-layout { margin-top:24px; }
  .course-panel { padding:28px 32px; }
  .course-kicker { margin-bottom:10px; }
  .course-actions { margin-top:18px; }
  .module-cards { margin-top:16px; }
  .module-card { padding:2px 18px 8px; }
  .module-head { padding-top:12px; }
  .module-cell { padding-top:11px; padding-bottom:12px; }
}
.state { margin-top:32px; padding:24px; border-radius:14px; background:var(--color-bg-secondary); color:var(--color-text-secondary); font-size:14px; }.text-button { min-height:40px; margin-left:8px; border:0; background:transparent; color:var(--color-brand-ink); font-weight:700; }
.back-link { display:inline-flex; min-height:44px; align-items:center; border:0; background:transparent; color:var(--color-brand-ink); font-size:14px; font-weight:720; }.hub-head { margin:22px 0 30px; }.hub-head > p:not(.eyebrow) { max-width:600px; margin:10px 0 0; color:var(--color-text-secondary); }.learning-tabs { display:flex; gap:8px; margin-bottom:28px; border-bottom:1px solid var(--color-border); }.learning-tabs button { position:relative; min-height:46px; border:0; border-radius:10px 10px 0 0; padding:0 16px; background:transparent; color:var(--color-text-secondary); font-size:15px; font-weight:720; }.learning-tabs button:hover { background:var(--color-secondary-bg); color:var(--color-brand-ink); }.learning-tabs button[aria-current="page"] { color:var(--color-brand-ink); }.learning-tabs button[aria-current="page"]::after { position:absolute; right:14px; bottom:-1px; left:14px; height:3px; border-radius:3px 3px 0 0; background:var(--color-brand-ink); content:""; }.learning-tabs span { margin-left:5px; color:var(--color-focus-ring); font-size:12px; font-variant-numeric:tabular-nums; }
.hub-panel { padding:clamp(28px,5vw,48px); border:1px solid var(--color-border); border-radius:22px; background:var(--color-bg-card); }.hub-panel > p:not(.eyebrow) { margin-bottom:28px; }.status-line { display:inline-block; margin:0 0 20px; padding:6px 10px; border-radius:999px; background:var(--color-secondary-bg); color:var(--color-brand-ink); font-size:13px; font-weight:700; }.scope-picker { display:grid; gap:8px; max-width:440px; margin:0 0 20px; color:var(--color-text-secondary); font-size:14px; font-weight:650; }.scope-picker select { min-height:42px; border:1px solid var(--color-border); border-radius:8px; padding:0 10px; color:var(--color-text-primary); background:var(--color-bg-card); }
@media (max-width:760px) { .overview-head { align-items:start; flex-direction:column; gap:22px; }.today-time { width:100%; min-width:0; padding:16px 0 0; border-top:1px solid var(--color-border); border-left:0; }.overview-layout { margin-top:32px; }.module-cards { grid-template-columns:1fr; gap:14px; }.learning-tabs { gap:0; overflow-x:auto; scrollbar-width:none; }.learning-tabs::-webkit-scrollbar { display:none; }.learning-tabs button { flex:0 0 auto; padding:0 12px; font-size:14px; }.hub-head { margin-bottom:22px; } }
@media (max-width: 760px) {
  .overview-head { gap: 12px; }
  .overview-head h2, .hub-head h2 { font-size: 24px; letter-spacing: normal; }
  .today-time { padding-top: 10px; }
  .overview-layout { margin-top: 16px; }
  .course-panel { min-height: 0; padding: 20px; }
  .course-actions { margin-top: 18px; }
}
</style>
