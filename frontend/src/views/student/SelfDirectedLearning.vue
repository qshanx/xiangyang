<template>
  <div ref="pageRoot" class="self-directed-page">
    <div class="page-heading">
      <PageHeader title="我的课程" description="继续课程学习，或按年级、学科查找教材。" />
      <label class="grade-select">
        <span>筛选年级</span>
        <select v-model="view.grade" :disabled="state !== 'loaded'" @change="changeGrade">
          <option v-for="option in grades" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
    </div>

    <section v-if="state === 'loading'" class="page-state" role="status" aria-busy="true">
      <span class="skeleton skeleton-title"></span><span class="skeleton"></span>
      <p>正在整理可学习的课程…</p>
    </section>
    <section v-else-if="state === 'failed'" class="page-state" role="status">
      <h2>课程暂时无法加载</h2><p>本次课程列表未完整加载，请重新加载。</p>
      <button class="secondary-button" type="button" @click="loadCourses">重新加载</button>
    </section>
    <section v-else-if="state === 'unavailable'" class="page-state" role="status">
      <h2>课程浏览暂不可用</h2><p>当前没有可安全展示的课程。</p>
    </section>
    <template v-else>
      <section v-if="resume && resumeCourse" class="continue-card" aria-labelledby="continue-title">
        <div class="continue-copy">
          <p class="eyebrow">继续学习</p>
          <h2 id="continue-title">{{ resumeCourse.safeTitle }}</h2>
          <p class="muted">{{ resumeCourse.safeGradeName || '未分类' }} · {{ resumeCourse.safeSubjectName }}</p>
          <div class="continue-progress">
            <span>已完成 {{ resume.progress.completedLessons }} / {{ resume.progress.totalLessons }} 课</span>
            <strong>{{ resume.progress.percent }}%</strong>
          </div>
          <span class="progress-track" aria-hidden="true"><span :style="{ width: `${resume.progress.percent}%` }"></span></span>
        </div>
        <button class="primary-button" type="button" @click="continueLearning">继续学习 <span aria-hidden="true">→</span></button>
      </section>
      <p v-else-if="continuationFailed" class="continuation-note" role="status">续学位置暂时无法读取，仍可从下方课程目录学习。</p>

      <section ref="catalogue" class="course-section" aria-labelledby="course-section-title">
        <div class="section-heading">
          <div class="section-title"><h2 id="course-section-title">课程书架</h2><span class="count-badge">{{ pageResult.total }} 门</span></div>
          <button v-if="hasFilters" class="text-button" type="button" @click="resetFilters">重置筛选</button>
        </div>
        <div class="subject-tabs" role="group" aria-label="筛选学科">
          <button v-for="option in subjects" :key="option.value" type="button" :aria-pressed="view.subject === option.value" :class="{ active: view.subject === option.value }" @click="selectSubject(option.value)">{{ option.label }}</button>
        </div>
        <div class="filter-row">
          <form class="course-search" role="search" aria-label="查找学习课程" @submit.prevent="searchCourses">
            <input v-model="searchInput" type="search" aria-label="搜索课程、学科或教材版本" placeholder="搜索课程、学科或教材版本" maxlength="50" @input="queueSearch" />
            <button v-if="searchInput" class="text-button" type="button" @click="clearSearch">清除</button>
            <button class="secondary-button" type="submit">搜索</button>
          </form>
          <label class="status-select"><span class="sr-only">筛选学习状态</span>
            <select v-model="view.status" @change="filtersChanged"><option value="all">全部状态</option><option value="not_started">未开始</option><option value="in_progress">学习中</option><option value="completed">已完成</option></select>
          </label>
        </div>

        <div v-if="pageResult.items.length" class="course-grid">
          <article v-for="course in pageResult.items" :key="course.courseRef" class="course-card">
            <div class="course-card-topline"><span class="subject-mark" aria-hidden="true">{{ course.safeSubjectName.slice(0, 1) }}</span><span class="status-label">{{ statusLabel(course) }}</span></div>
            <h3>{{ course.safeTitle }}</h3>
            <p class="course-meta">{{ course.safeGradeName || '未分类' }} · {{ course.safeSubjectName }}</p>
            <div class="course-progress" role="progressbar" :aria-label="`${course.safeTitle}学习进度`" :aria-valuenow="course.progressPercent" :aria-valuemin="0" :aria-valuemax="100">
              <div class="progress-copy"><span>已完成 {{ course.completedLessons }} / {{ course.totalLessons }} 课</span><strong>{{ course.progressPercent }}%</strong></div>
              <span class="progress-track"><span :style="{ width: `${course.progressPercent}%` }"></span></span>
            </div>
            <button class="course-link" type="button" :aria-label="`查看章节：${course.safeTitle}`" @click="openCourse(course.courseRef)">查看章节 <span aria-hidden="true">→</span></button>
          </article>
        </div>
        <section v-else class="empty-state" role="status">
          <h3>{{ courses.length ? '没有找到符合条件的课程' : '暂时没有可学习的课程' }}</h3>
          <p>{{ courses.length ? '调整年级、学科或搜索条件，查看其他课程。' : '老师发布课程后，会显示在这里。' }}</p>
          <button v-if="hasFilters" class="secondary-button" type="button" @click="resetFilters">查看全部可学课程</button>
        </section>
        <div class="pagination">
          <span role="status" aria-live="polite">{{ pageResult.total ? `显示 ${pageResult.start}–${pageResult.end} 门，共 ${pageResult.total} 门` : '暂无匹配课程' }}</span>
          <nav v-if="pageResult.pages > 1" class="pagination-buttons" aria-label="课程分页">
            <button type="button" :disabled="pageResult.page === 1" aria-label="上一页" @click="selectPage(pageResult.page - 1)">‹</button>
            <button v-for="page in pageNumbers" :key="page" type="button" :aria-label="`第 ${page} 页`" :aria-current="pageResult.page === page ? 'page' : undefined" @click="selectPage(page)">{{ page }}</button>
            <button type="button" :disabled="pageResult.page === pageResult.pages" aria-label="下一页" @click="selectPage(pageResult.page + 1)">›</button>
          </nav>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { getStudentAccount, getStudentCourses } from '@/api/student'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { decodeLearningCourseBrowsePage, decodeLearningEntry, shouldRefreshLearningCourseBrowseContinuation, type LearningContinuation } from '@/modules/learner-course-journey'
import { decodeStudentAccount } from '@/modules/student-account'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import {
  defaultShelfView, isShelfAuthorizationError, loadAuthorizedShelf, readShelfPreference,
  recallShelfView, reconcileShelfView, retainShelfView, shelfCourseStatus, shelfGradeOptions,
  shelfPage, shelfPreferenceKey, shelfSubjectOptions, writeShelfPreference, type ShelfCourse,
} from '@/modules/course-shelf'

const router = useRouter()
const route = useRoute()
const pageRoot = ref<HTMLElement>()
const catalogue = ref<HTMLElement>()
const state = ref<'loading' | 'loaded' | 'failed' | 'unavailable'>('loading')
const courses = ref<readonly ShelfCourse[]>([])
const view = ref(defaultShelfView())
const searchInput = ref('')
const resume = ref<LearningContinuation | null>(null)
const continuationFailed = ref(false)
const grades = computed(() => shelfGradeOptions(courses.value))
const subjects = computed(() => shelfSubjectOptions(courses.value, view.value.grade))
const pageResult = computed(() => shelfPage(courses.value, view.value))
const resumeCourse = computed(() => courses.value.find(course => course.courseRef === resume.value?.courseRef))
const hasFilters = computed(() => view.value.grade !== 'all' || view.value.subject !== 'all' || view.value.status !== 'all' || !!view.value.query)
const pageNumbers = computed(() => {
  const start = Math.max(1, Math.min(pageResult.value.page - 2, pageResult.value.pages - 4))
  return Array.from({ length: Math.min(5, pageResult.value.pages) }, (_, index) => start + index)
})
let controller: AbortController | undefined
let run = 0
let ownerEpoch = captureSessionEpoch()
let preferenceKey: string | undefined
let searchTimer: ReturnType<typeof setTimeout> | undefined
let disposed = false
const unsubscribe = subscribeSessionEpoch(() => {
  ++run; controller?.abort(); clearTimeout(searchTimer)
  courses.value = []; resume.value = null; continuationFailed.value = false
  view.value = defaultShelfView(); searchInput.value = ''; preferenceKey = undefined; state.value = 'loading'
})

function ownsRead(current: number, epoch: number, signal: AbortSignal) {
  return !disposed && current === run && !signal.aborted && isSessionEpochCurrent(epoch)
}
async function loadCourses() {
  controller?.abort()
  const request = new AbortController(); controller = request
  const current = ++run; const epoch = captureSessionEpoch(); ownerEpoch = epoch
  state.value = 'loading'; courses.value = []; resume.value = null; continuationFailed.value = false; preferenceKey = undefined
  if (!isSessionEpochCurrent(epoch)) return
  try {
    const [loaded, entryResult, key] = await Promise.all([
      loadAuthorizedShelf({
        page: async (query, signal) => decodeLearningCourseBrowsePage(await learnerCourseJourneyApi.courses(query, signal)),
        legacy: getStudentCourses,
        isStale: shouldRefreshLearningCourseBrowseContinuation,
      }, request.signal),
      readContinuation(request.signal),
      readPreferenceKey(request.signal),
    ])
    if (!ownsRead(current, epoch, request.signal)) return
    if (entryResult.entry?.courseBrowser === 'unavailable') { state.value = 'unavailable'; return }
    preferenceKey = key
    view.value = reconcileShelfView(loaded, recallShelfView(epoch) ?? readShelfPreference(storage(), key) ?? defaultShelfView())
    if (typeof route.query.q === 'string') view.value = { ...defaultShelfView(), query: route.query.q.slice(0, 50) }
    searchInput.value = view.value.query
    courses.value = loaded
    resume.value = entryResult.entry?.continuation ?? null
    continuationFailed.value = entryResult.failed
    state.value = 'loaded'
    persistView()
    await nextTick()
    requestAnimationFrame(() => { if (ownsRead(current, epoch, request.signal)) scrollHost().scrollTo({ top: view.value.scrollTop, behavior: 'auto' }) })
  } catch {
    if (!ownsRead(current, epoch, request.signal)) return
    request.abort(); courses.value = []; resume.value = null; state.value = 'failed'
  }
}
async function readContinuation(signal: AbortSignal) {
  try { return { entry: decodeLearningEntry(await learnerCourseJourneyApi.entry(signal)), failed: false } }
  catch (error) { if (isShelfAuthorizationError(error)) throw error; return { entry: null, failed: true } }
}
async function readPreferenceKey(signal: AbortSignal) {
  try {
    // The account name scopes UI preferences only; enrollment.gradeName is never a filter default.
    const account = decodeStudentAccount(await getStudentAccount(signal))
    return await shelfPreferenceKey(account.username)
  } catch (error) { if (isShelfAuthorizationError(error)) throw error; return undefined }
}
function storage(): Storage | undefined { try { return window.localStorage } catch { return undefined } }
function persistView() {
  if (state.value !== 'loaded' || !isSessionEpochCurrent(ownerEpoch)) return
  retainShelfView(ownerEpoch, view.value)
  writeShelfPreference(storage(), preferenceKey, view.value)
}
function scrollHost(): HTMLElement | Window {
  let element = pageRoot.value?.parentElement
  while (element && element !== document.body) {
    if (/(auto|scroll)/.test(getComputedStyle(element).overflowY) && element.scrollHeight > element.clientHeight) return element
    element = element.parentElement
  }
  return window
}
function savePosition() {
  if (state.value !== 'loaded') return
  clearTimeout(searchTimer)
  const query = searchInput.value.trim()
  if (query !== view.value.query) view.value.page = 1
  view.value.query = query
  const host = scrollHost()
  view.value.scrollTop = host === window ? window.scrollY : (host as HTMLElement).scrollTop
  persistView()
}
function filtersChanged() { view.value.page = 1; view.value.scrollTop = 0; persistView() }
function changeGrade() { view.value.subject = 'all'; filtersChanged() }
function selectSubject(subject: string) { view.value.subject = subject; filtersChanged() }
function queueSearch() { clearTimeout(searchTimer); searchTimer = setTimeout(searchCourses, 250) }
function searchCourses() { clearTimeout(searchTimer); view.value.query = searchInput.value.trim(); filtersChanged() }
function clearSearch() { searchInput.value = ''; searchCourses() }
function resetFilters() { clearTimeout(searchTimer); view.value = defaultShelfView(); searchInput.value = ''; persistView() }
async function selectPage(page: number) {
  view.value.page = Math.max(1, Math.min(pageResult.value.pages, page)); persistView()
  await nextTick(); catalogue.value?.scrollIntoView({ block: 'start', behavior: 'auto' }); savePosition()
}
function statusLabel(course: ShelfCourse) { return { all: '', not_started: '未开始', in_progress: '学习中', completed: '已完成' }[shelfCourseStatus(course)] }
function openCourse(courseRef: string) {
  void router.push({ name: 'StudentLearningCourseDetail', params: { courseRef }, query: { from: 'shelf' } })
}
function continueLearning() {
  if (resume.value && resumeCourse.value) void router.push({ name: 'StudentLessonFiveStep', params: { lessonRef: resume.value.lessonRef } })
}
onBeforeRouteLeave(savePosition)
onMounted(loadCourses)
onUnmounted(() => { disposed = true; ++run; controller?.abort(); clearTimeout(searchTimer); unsubscribe() })
</script>

<style scoped>
.self-directed-page { max-width: 1120px; margin-inline: auto; color: var(--color-text-primary); }
.page-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 20px; }
.page-heading :deep(.page-header) { margin-bottom: 0; }
.grade-select { display: flex; flex-shrink: 0; align-items: center; gap: 12px; padding-top: 6px; color: var(--color-text-secondary); font-size: 13px; }
select, input, button { font: inherit; }
select { max-width: 100%; min-height: 42px; padding: 8px 14px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-bg-card); color: var(--color-text-primary); cursor: pointer; }
.grade-select select { min-width: 140px; }
button { cursor: pointer; }
button:disabled, select:disabled { opacity: .5; cursor: not-allowed; }
button:focus-visible, select:focus-visible, input:focus-visible { outline: 3px solid var(--color-primary-light); outline-offset: 3px; }
.page-state, .empty-state { padding: 32px; border: 1px solid var(--color-border); border-radius: 20px; background: var(--color-bg-card); }
.page-state { display: grid; justify-items: start; gap: 12px; min-height: 180px; align-content: center; }
.page-state h2, .page-state p, .empty-state h3 { margin: 0; }
.page-state p, .empty-state p, .muted, .continuation-note { color: var(--color-text-secondary); font-size: 13px; line-height: 1.7; }
.skeleton { display: block; width: min(400px, 80%); height: 12px; border-radius: 99px; background: var(--color-bg-secondary); }.skeleton-title { width: min(240px, 60%); height: 20px; }
.continue-card { display: flex; align-items: center; justify-content: space-between; gap: 32px; padding: 28px 32px; border: 1px solid var(--color-border); border-radius: 22px; background: var(--color-bg-card); margin-bottom: 32px; }
.continue-copy { width: min(520px, 100%); min-width: 0; }.eyebrow { margin: 0 0 12px; font-size: 12px; font-weight: 700; color: var(--color-secondary-dark); }.continue-copy h2 { margin: 0; font-size: 23px; line-height: 1.5; overflow-wrap: anywhere; }.continue-copy .muted { margin: 6px 0 20px; }
.continue-progress, .progress-copy { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; color: var(--color-text-secondary); margin-bottom: 9px; }.continue-progress strong, .progress-copy strong { color: var(--color-secondary-dark); }
.progress-track { display: block; height: 5px; overflow: hidden; border-radius: 99px; background: var(--color-bg-secondary); }.progress-track > span { display: block; height: 100%; border-radius: inherit; background: var(--gradient-green); }
.primary-button { flex-shrink: 0; display: flex; justify-content: space-between; gap: 30px; align-items: center; min-height: 46px; padding: 12px 20px; border: 0; border-radius: var(--radius-button); background: var(--gradient-sun); color: var(--color-brand-ink, var(--color-text-primary)); font-size: 14px; font-weight: 700; box-shadow: var(--shadow-primary); }
.course-section { scroll-margin-top: 24px; }.section-heading, .section-title { display: flex; align-items: center; gap: 12px; }.section-heading { justify-content: space-between; margin-bottom: 18px; }.section-heading h2 { margin: 0; font-size: 20px; }.count-badge { padding: 3px 8px; border-radius: 99px; background: var(--color-bg-card); color: var(--color-text-secondary); font-size: 12px; }
.subject-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; }.subject-tabs button { min-height: 40px; padding: 8px 15px; border: 1px solid transparent; border-radius: 99px; background: transparent; color: var(--color-text-secondary); font-size: 13px; }.subject-tabs button.active { border-color: var(--color-border); background: var(--color-bg-card); color: var(--color-secondary-dark); font-weight: 700; }
.filter-row { display: flex; gap: 16px; justify-content: space-between; margin-bottom: 20px; }.course-search { display: flex; gap: 10px; flex: 1; max-width: 560px; min-width: 0; }.course-search input { min-width: 0; width: 100%; min-height: 42px; padding: 10px 14px; border: 1px solid var(--color-border); border-radius: 12px; color: var(--color-text-primary); background: var(--color-bg-card); font-size: 13px; }.status-select { max-width: 100%; }.status-select select { font-size: 13px; }
.secondary-button { flex-shrink: 0; min-height: 42px; padding: 8px 14px; border: 1px solid var(--color-border); border-radius: 12px; color: var(--color-secondary-dark); background: var(--color-bg-card); font-size: 13px; font-weight: 600; }.text-button { flex-shrink: 0; min-height: 40px; border: 0; padding: 6px 4px; background: transparent; color: var(--color-secondary-dark); font-size: 13px; }
.course-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }.course-card { display: flex; flex-direction: column; min-width: 0; padding: 22px; border: 1px solid var(--color-border); border-radius: 18px; background: var(--color-bg-card); transition: border-color .15s ease, box-shadow .15s ease; }.course-card:hover { border-color: var(--color-secondary); box-shadow: var(--shadow-sm); }.course-card-topline { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 18px; }.subject-mark { display: grid; place-items: center; width: 38px; height: 42px; border-radius: 8px; border: 1px solid var(--color-border); background: var(--color-secondary-bg); color: var(--color-secondary-dark); font-size: 17px; font-weight: 700; }.status-label { color: var(--color-text-secondary); font-size: 11px; }.course-card h3 { margin: 0 0 8px; font-size: 17px; line-height: 1.55; overflow-wrap: anywhere; }.course-meta { margin: 0 0 24px; font-size: 12px; color: var(--color-text-secondary); }.course-progress { margin-top: auto; }.course-link { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 44px; margin-top: 18px; padding: 12px 0 0; border: 0; border-top: 1px solid var(--color-border); color: var(--color-secondary-dark); background: transparent; font-size: 13px; font-weight: 600; text-align: left; }
.empty-state { text-align: center; padding-block: 48px; }.empty-state h3 { font-size: 17px; }.pagination { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; margin: 24px 0; font-size: 12px; color: var(--color-text-secondary); }.pagination-buttons { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }.pagination-buttons button { min-width: 36px; height: 36px; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-bg-card); color: var(--color-text-primary); }.pagination-buttons button[aria-current="page"] { background: var(--color-secondary-bg); border-color: var(--color-secondary); color: var(--color-secondary-dark); font-weight: 700; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
@media (max-width: 960px) { .course-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 640px) { .page-heading { flex-direction: column; gap: 6px; }.grade-select { width: 100%; justify-content: space-between; }.continue-card { padding: 22px; flex-direction: column; align-items: stretch; gap: 22px; }.continue-copy { width: 100%; }.continue-copy h2 { font-size: 20px; }.primary-button { justify-content: center; }.filter-row { flex-wrap: wrap; gap: 10px; }.course-search { flex-basis: 100%; }.status-select { margin-left: auto; }.course-grid { grid-template-columns: minmax(0, 1fr); }.pagination { justify-content: center; }.course-card { padding: 20px; } }
@media (prefers-reduced-motion: reduce) { .course-card { transition: none; } }
</style>
