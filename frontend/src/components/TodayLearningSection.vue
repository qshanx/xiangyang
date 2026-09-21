<template>
  <section id="today-learning" class="today-learning" aria-labelledby="today-learning-title">
    <header class="today-heading"><div><h3 id="today-learning-title">今日学习</h3><p>一次专心做一件，学完再继续。</p></div><button class="quiet" :disabled="refreshing" @click="refresh">刷新安排</button></header>

    <div v-if="planStatus === 'loading'" class="state" role="status">正在读取学习安排…</div>
    <div v-else-if="planStatus === 'failed'" class="state" role="alert">课程与练习安排暂时未加载。<button class="quiet" @click="$emit('refresh')">重试</button></div>
    <article v-else-if="plan?.mainItem" class="current-item">
      <div class="current-copy"><span class="eyebrow">建议先做 · {{ kindLabel(plan.mainItem) }}</span><h4>{{ plan.mainItem.title }}</h4><p>{{ plan.mainItem.priorityReason }}</p><p v-if="plan.mainItem.sourceType === 'teacher_assignment'" class="description">复习方法 → 完成题卡 → 说明思路</p><p v-if="plan.mainItem.description" class="description">{{ plan.mainItem.description }}</p></div>
      <button class="primary" :disabled="!!startingItemRef" @click="$emit('start', plan.mainItem)">{{ startingItemRef === plan.mainItem.itemRef ? '正在进入…' : (plan.mainItem.sourceType === 'teacher_assignment' ? '进入任务' : '进入学习') }}<span aria-hidden="true"> →</span></button>
    </article>
    <div v-else class="state">暂无课程与练习安排。可以从下面选一项开始。</div>

    <div class="choices-heading"><h4>也可以先做这些</h4><span>按自己的节奏选择</span></div>
    <div class="learning-choices">
      <section class="choice-row" aria-label="错题学习">
        <span class="row-index" aria-hidden="true">01</span>
        <div class="row-body"><h4>错题学习 <span v-if="wrongStatus === 'loaded' && pendingWrong.length" class="count">{{ pendingWrong.length }} 道待处理</span></h4>
          <p v-if="wrongStatus === 'loading'" role="status">正在读取错题进度…</p>
          <p v-else-if="wrongStatus === 'failed'" role="alert">错题进度暂时未加载。<button class="quiet inline" @click="loadWrong">重试</button></p>
          <template v-else-if="nextWrong"><p>{{ nextWrong.subject || '错题' }}<template v-if="nextWrong.knowledgePoints.length"> · {{ nextWrong.knowledgePoints.join('、') }}</template></p><p class="description">{{ nextWrong.coachingStarted ? '接着上次的思路，继续处理这一题。' : '先处理一道错题，弄清思路再订正。' }}</p></template>
          <p v-else>暂无待处理错题，已有记录可以随时回顾。</p>
        </div>
        <router-link v-if="nextWrong" class="secondary" :to="{ name: 'StudentWrongQuestionCoach', params: { id: String(nextWrong.id) }, query: { from: 'today' } }">{{ nextWrong.coachingStarted ? '继续这一题' : '学习这一题' }} →</router-link>
        <router-link v-else class="text-link" to="/student/wrong-book">查看错题本 →</router-link>
      </section>

      <section class="choice-row" aria-label="词汇学习">
        <span class="row-index" aria-hidden="true">02</span>
        <div class="row-body"><h4>背单词 <span v-if="selectedScope?.dueCount" class="count">{{ selectedScope.dueCount }} 词到期复习</span></h4>
          <p v-if="vocabularyStatus === 'loading'" role="status">正在读取词汇进度…</p>
          <p v-else-if="vocabularyStatus === 'failed'" role="alert">词汇进度暂时未加载。<button class="quiet inline" @click="loadVocabulary">重试</button></p>
          <template v-else-if="scopes.length">
            <p v-if="vocabularyTiming?.isRecommendedNow && vocabularyTiming.timing?.status === 'ready'" class="description">{{ vocabularyTiming.timing.recommendedWindow }} 是你通常更容易完成背词的时段。</p>
            <label v-if="scopes.length > 1" class="scope-picker"><span class="sr-only">选择词汇教材</span><select v-model="selectedScopeKey"><option value="" disabled>选择你的教材</option><option v-for="scope in scopes" :key="vocabularyScopeKey(scope)" :value="vocabularyScopeKey(scope)">{{ scope.grade }} · {{ scope.edition }} · {{ scope.volume }}</option></select></label>
            <p v-else>{{ selectedScope?.grade }} · {{ selectedScope?.edition }} · {{ selectedScope?.volume }}</p>
            <p class="description">{{ selectedScope?.pausedCount ? '上次已暂停，可以回到词汇学习继续。' : selectedScope?.dueCount ? '先复习到期的单词，再接着学新词。' : selectedScope?.unfinishedCount ? '接着当前课时学新词，随时可以暂停。' : selectedScope ? '当前教材首学已完成，等待下次复习。' : '各教材进度分别保存。' }}</p>
          </template>
          <p v-else>教材词库准备好后，就可以开始学习。</p>
        </div>
        <router-link v-if="selectedScope" class="secondary" :to="{ path: '/student/ai-teacher/vocabulary', query: { ...scopeQuery, from: 'today' } }">{{ selectedScope.dueCount ? '去复习' : '进入背词' }} →</router-link>
      </section>

      <div v-if="plan?.optionalItems.length" class="more-arrangements">
        <button class="more-toggle" :aria-expanded="showMore" @click="showMore = !showMore">其他课程与练习 <span>{{ plan.optionalItems.length }} 项</span><span aria-hidden="true">{{ showMore ? '−' : '+' }}</span></button>
        <ul v-if="showMore"><li v-for="item in plan.optionalItems" :key="item.itemRef"><div><h4>{{ item.title }}</h4><p>{{ item.priorityReason }}</p></div><button class="secondary" :disabled="!!startingItemRef" @click="$emit('start', item)">{{ startingItemRef === item.itemRef ? '正在进入…' : '进入学习' }}</button></li></ul>
      </div>
    </div>
    <footer class="today-footer"><span>未完成的学习，下次回来接着做。</span><router-link to="/student/learn">自主选课 →</router-link></footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, type DeepReadonly } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import type { LearnerTodayPlan, TodayPlanItem } from '@/modules/learning-plan'
import { decodeWrongQuestionList, type WrongQuestionItem } from '@/modules/wrong-question-correction'
import { decodeVocabularyOverview, vocabularyScopeKey, type VocabularyOverviewScope } from '@/modules/today-learning-overview'

defineProps<{ plan: DeepReadonly<LearnerTodayPlan> | null; planStatus: 'loading' | 'loaded' | 'failed'; startingItemRef: string | null; vocabularyTiming?: { isRecommendedNow?: boolean; timing?: { status?: string; recommendedWindow?: string } } | null }>()
const emit = defineEmits<{ start: [item: TodayPlanItem]; refresh: [] }>()
type Status = 'loading' | 'loaded' | 'failed'
const wrongStatus = ref<Status>('loading'), vocabularyStatus = ref<Status>('loading')
const wrong = ref<WrongQuestionItem[]>([]), scopes = ref<VocabularyOverviewScope[]>([]), selectedScopeKey = ref(''), showMore = ref(false)
const pendingWrong = computed(() => wrong.value.filter(item => !item.isResolved))
const nextWrong = computed(() => pendingWrong.value.find(item => item.coachingStarted) ?? pendingWrong.value[0])
const selectedScope = computed(() => scopes.value.find(scope => vocabularyScopeKey(scope) === selectedScopeKey.value))
const scopeQuery = computed(() => selectedScope.value ? { grade: selectedScope.value.grade, edition: selectedScope.value.edition, volume: selectedScope.value.volume } : {})
const refreshing = computed(() => wrongStatus.value === 'loading' || vocabularyStatus.value === 'loading')
function kindLabel(item: TodayPlanItem) { return ({ teacher_assignment: '老师任务', spaced_retest: '到期复测', unmastered_reinforcement: '巩固练习', course_next_lesson: '课程学习', family_agreement: '家庭约定', student_choice: '自主选择' })[item.sourceType] }
let disposed = false, wrongRun = 0, vocabularyRun = 0
async function loadWrong() {
  const run = ++wrongRun, epoch = captureSessionEpoch()
  wrongStatus.value = 'loading'; wrong.value = []
  try {
    const result: any = await request.get('/student/wrong-questions')
    if (disposed || run !== wrongRun || !isSessionEpochCurrent(epoch)) return
    wrong.value = decodeWrongQuestionList(result.data ?? result); wrongStatus.value = 'loaded'
  } catch { if (!disposed && run === wrongRun && isSessionEpochCurrent(epoch)) wrongStatus.value = 'failed' }
}
async function loadVocabulary() {
  const run = ++vocabularyRun, epoch = captureSessionEpoch()
  vocabularyStatus.value = 'loading'; scopes.value = []
  try {
    const result: any = await request.get('/student/vocabulary/overview')
    if (disposed || run !== vocabularyRun || !isSessionEpochCurrent(epoch)) return
    scopes.value = decodeVocabularyOverview(result.data ?? result)
    if (!scopes.value.some(scope => vocabularyScopeKey(scope) === selectedScopeKey.value)) selectedScopeKey.value = scopes.value.length === 1 ? vocabularyScopeKey(scopes.value[0]!) : ''
    vocabularyStatus.value = 'loaded'
  } catch { if (!disposed && run === vocabularyRun && isSessionEpochCurrent(epoch)) vocabularyStatus.value = 'failed' }
}
function refresh() { emit('refresh'); void loadWrong(); void loadVocabulary() }
function onVisible() { if (document.visibilityState === 'visible') refresh() }
const unsubscribe = subscribeSessionEpoch(() => { ++wrongRun; ++vocabularyRun; wrong.value = []; scopes.value = []; selectedScopeKey.value = ''; wrongStatus.value = 'loading'; vocabularyStatus.value = 'loading' })
onMounted(() => { void loadWrong(); void loadVocabulary(); document.addEventListener('visibilitychange', onVisible) })
onUnmounted(() => { disposed = true; unsubscribe(); document.removeEventListener('visibilitychange', onVisible) })
</script>

<style scoped>
.today-learning { color:var(--color-text-primary,#294334); margin:16px 0; }
.today-heading,.choices-heading,.current-item,.choice-row,.today-footer,.more-arrangements li { display:flex; align-items:center; justify-content:space-between; gap:14px; }
.today-heading { margin-bottom:10px; }.today-heading > div { display:flex; align-items:baseline; gap:12px; flex-wrap:wrap; }.today-heading h3 { font-size:18px; margin:0; }.today-heading p { margin:0; font-size:13px; color:#68796e; }
button,select { font:inherit; }button { cursor:pointer; }button:disabled { opacity:.55; cursor:wait; }button:focus-visible,a:focus-visible,select:focus-visible { outline:3px solid #80a77c; outline-offset:4px; }
.quiet,.text-link,.today-footer a { color:#426c46; background:none; border:0; font-size:13px; text-decoration:none; }.quiet { min-height:40px; padding:8px 0; white-space:nowrap; }
.current-item { background:#f0f5eb; border:1px solid #dce7d5; border-radius:14px; padding:14px 18px; }.current-copy { min-width:0; }.eyebrow { font-size:12px; color:#5b775b; }.current-item h4 { font-size:17px; line-height:1.4; margin:4px 0; overflow-wrap:anywhere; }.current-item p,.row-body p,.more-arrangements p { margin:4px 0 0; font-size:13px; line-height:1.5; color:#617366; }.current-item p.description,.row-body .description { color:#778379; font-size:13px; }
.primary,.secondary { display:inline-flex; justify-content:center; align-items:center; gap:8px; min-height:44px; box-sizing:border-box; border-radius:8px; padding:10px 18px; white-space:nowrap; font-size:14px; text-decoration:none; flex-shrink:0; }.primary { background:#477744; border:1px solid #477744; color:white; font-weight:600; }.primary:hover { background:#386237; }.secondary { color:#426c46; border:1px solid #d6e1d2; background:#fff; }.secondary:hover { background:#f4f7f0; }
.choices-heading { margin:12px 0 6px; }.choices-heading h4 { font-size:14px; margin:0; font-weight:600; }.choices-heading > span { color:#7c887e; font-size:12px; }.learning-choices { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); border:1px solid #e2e8dd; border-radius:12px; background:var(--color-bg-card,#fff); overflow:hidden; }.choice-row { padding:14px 16px; align-items:flex-start; gap:10px; flex-wrap:wrap; }.choice-row + .choice-row { border-left:1px solid #edf0e9; }.choice-row > .secondary,.choice-row > .text-link { margin-left:24px; }.row-body { flex-basis:calc(100% - 30px); }
.more-arrangements { grid-column:1 / -1; border-top:1px solid #edf0e9; }.choice-row:last-child { border-bottom:0; }.row-index { font-size:12px; color:#98a391; align-self:flex-start; padding-top:5px; }.row-body { flex:1; min-width:0; }.row-body h4 { display:flex; align-items:center; gap:12px; flex-wrap:wrap; font-size:15px; margin:0 0 3px; }.count { font-size:12px; color:#788269; font-weight:400; }.scope-picker { display:block; margin:4px 0; }.scope-picker select { width:100%; max-width:360px; min-height:36px; color:#617366; background:transparent; border:1px solid #dce4d6; border-radius:6px; padding:5px 8px; font-size:13px; }.inline { padding:0 6px; }.state { padding:24px; background:#f7f9f4; border-radius:10px; color:#6a786b; font-size:14px; }
.more-toggle { display:flex; align-items:center; gap:12px; width:100%; border:0; background:transparent; padding:10px 16px; color:#526b55; text-align:left; font-size:14px; }.more-toggle span { font-size:12px; color:#7c887e; }.more-toggle span:last-child { margin-left:auto; font-size:18px; }.more-arrangements ul { list-style:none; padding:0 16px; margin:0; }.more-arrangements li { border-top:1px solid #edf0e9; padding:10px 0; }.more-arrangements h4 { margin:0; font-size:14px; }.today-footer { margin-top:8px; color:#869080; font-size:12px; }.sr-only { position:absolute; width:1px; height:1px; clip-path:inset(50%); overflow:hidden; }
@media(max-width:760px) { .learning-choices { grid-template-columns:1fr; }.choice-row + .choice-row { border-left:0; border-top:1px solid #edf0e9; }.today-heading { gap:10px; }.today-heading > div { gap:2px; }.today-heading h3 { font-size:19px; }.current-item { align-items:flex-start; flex-direction:column; padding:14px 16px; gap:10px; }.current-item h4 { font-size:17px; }.current-item .primary { width:100%; }.choice-row { padding:12px 16px; gap:12px; flex-wrap:wrap; }.row-body { flex-basis:calc(100% - 34px); }.choice-row > .secondary,.choice-row > .text-link { margin-left:26px; }.choices-heading { gap:10px; }.choices-heading > span { font-size:11px; }.more-arrangements li { flex-wrap:wrap; gap:10px; }.today-footer { align-items:flex-start; gap:14px; line-height:1.6; }.today-footer a { white-space:nowrap; } }
</style>
