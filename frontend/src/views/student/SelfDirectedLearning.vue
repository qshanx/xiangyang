<template>
  <div class="self-directed-page">
    <PageHeader title="自主学习" description="找到想学的课程，从章节目录继续学习。" />
    <form class="course-search" role="search" aria-label="查找学习课程" @submit.prevent="searchCourses">
      <input v-model="searchInput" type="search" aria-label="搜索课程名称或学科" placeholder="搜索课程名称或学科" maxlength="50" />
      <button class="search-button" type="submit">搜索</button>
      <button v-if="keyword" class="text-button" type="button" @click="clearSearch">清除搜索</button>
    </form>

    <section v-if="state === 'loading'" class="page-state" aria-busy="true">
      <span class="skeleton skeleton-title"></span>
      <span class="skeleton"></span>
    </section>

    <section v-else-if="state === 'failed'" class="page-state" role="status">
      <p>课程暂时无法加载。</p>
      <button class="primary-button" type="button" @click="loadCourses">重新加载</button>
    </section>

    <section v-else-if="courseBrowser === 'unavailable'" class="page-state">
      <h2>课程浏览暂不可用</h2>
      <p>当前没有可安全展示的课程。</p>
    </section>

    <section v-else-if="courses.length === 0" class="page-state">
      <h2>{{ keyword ? '没有找到匹配课程' : '暂时没有可学习的课程' }}</h2>
      <p>{{ keyword ? '换个课程名称或学科试试。' : '老师发布课程后，会显示在这里。' }}</p>
      <button v-if="keyword" class="text-button" type="button" @click="clearSearch">查看全部可学课程</button>
    </section>

    <template v-else>
      <section class="course-section" aria-labelledby="course-section-title">
        <div class="section-heading">
          <div>
            <h2 id="course-section-title">我的课程</h2>
            <p>选择一门课程，进入章节目录开始学习。</p>
          </div>
          <div class="section-actions">
            <span class="course-count" role="status">已显示 {{ courses.length }} 门课程{{ nextCursor ? '，还有更多' : '' }}</span>
          </div>
        </div>

        <div class="course-grid">
          <article v-for="course in courses" :key="course.courseRef" class="course-card">
            <div class="course-card-topline">
              <p class="course-subject">{{ course.safeGradeName || '未设置年级' }} · {{ course.safeSubjectName }}</p>
            </div>
            <div class="course-card-content">
              <h3>{{ course.safeTitle }}</h3>
              <div class="course-progress" role="progressbar" :aria-label="`${course.safeTitle}学习进度`" :aria-valuenow="course.progressPercent" :aria-valuemin="0" :aria-valuemax="100">
                <div class="course-progress-copy">
                  <span>已完成 {{ course.completedLessons }}/{{ course.totalLessons }} 课</span>
                  <strong>{{ course.progressPercent }}%</strong>
                </div>
                <span class="course-progress-track"><span class="course-progress-fill" :style="{ width: `${course.progressPercent}%` }"></span></span>
              </div>
            </div>
            <button class="primary-button" type="button" :aria-label="`进入课程：${course.safeTitle}`" @click="openCourse(course.courseRef)">进入课程</button>
          </article>
        </div>
        <div v-if="nextCursor" class="course-more">
          <p v-if="moreFailed" role="status">更多课程暂时没有加载出来，已显示的课程仍可查看。</p>
          <button class="search-button" type="button" :disabled="loadingMore" @click="loadMore">{{ loadingMore ? '加载中…' : moreFailed ? '重试加载更多' : '加载更多课程' }}</button>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { getStudentCourses } from '@/api/student'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { decodeLearningCourseBrowsePage, type LearningCourseBrowseItem } from '@/modules/learner-course-journey'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'

type DisplayCourse = Pick<LearningCourseBrowseItem,
  'courseRef' | 'safeTitle' | 'safeSubjectName' | 'safeGradeName' | 'completedLessons' | 'totalLessons' | 'progressPercent'>

const router = useRouter()
const state = ref<'loading' | 'loaded' | 'failed'>('loading')
const courses = ref<readonly DisplayCourse[]>([])
const courseBrowser = ref<'enabled' | 'unavailable'>('unavailable')
const searchInput = ref('')
const keyword = ref('')
const nextCursor = ref<string | null>(null)
const loadingMore = ref(false)
const moreFailed = ref(false)
let controller: AbortController | undefined
let run = 0
const unsubscribe = subscribeSessionEpoch(() => { ++run; controller?.abort(); courses.value = []; nextCursor.value = null; loadingMore.value = false; courseBrowser.value = 'unavailable'; state.value = 'loading' })

async function loadCourses() {
  controller?.abort(); controller = new AbortController(); const current = ++run; const epoch = captureSessionEpoch(); state.value = 'loading'; courses.value = []; courseBrowser.value = 'unavailable'
  nextCursor.value = null; loadingMore.value = false; moreFailed.value = false
  try {
    const loadedCourses = decodeLearningCourseBrowsePage(await learnerCourseJourneyApi.courses({ limit: 3, ...(keyword.value ? { keyword: keyword.value } : {}) }, controller.signal))
    if (current !== run || !isSessionEpochCurrent(epoch)) return
    courseBrowser.value = 'enabled'
    courses.value = loadedCourses.items
    nextCursor.value = loadedCourses.nextCursor
    state.value = 'loaded'
  } catch {
    try {
      const fallbackCourses = decodeLegacyCourses(await getStudentCourses(controller.signal), keyword.value)
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      courseBrowser.value = 'enabled'
      courses.value = fallbackCourses
      state.value = 'loaded'
    } catch { if (current === run && isSessionEpochCurrent(epoch)) state.value = 'failed' }
  }
}

function openCourse(courseRef: string) { void router.push({ name: 'StudentLearningCourseDetail', params: { courseRef } }) }
function searchCourses() { keyword.value = searchInput.value.trim(); void loadCourses() }
function clearSearch() { searchInput.value = ''; keyword.value = ''; void loadCourses() }

async function loadMore() {
  if (!nextCursor.value || loadingMore.value) return
  const current = run; const epoch = captureSessionEpoch()
  loadingMore.value = true; moreFailed.value = false
  try {
    const page = decodeLearningCourseBrowsePage(await learnerCourseJourneyApi.courses({ limit: 3, cursor: nextCursor.value, ...(keyword.value ? { keyword: keyword.value } : {}) }, controller?.signal))
    if (current !== run || !isSessionEpochCurrent(epoch)) return
    const known = new Set(courses.value.map(course => course.courseRef))
    courses.value = [...courses.value, ...page.items.filter(course => !known.has(course.courseRef))]
    nextCursor.value = page.nextCursor
  } catch (error: any) {
    if (current !== run || !isSessionEpochCurrent(epoch)) return
    if (error?.response?.status === 401 || error?.response?.status === 403) {
      courses.value = []; nextCursor.value = null; state.value = 'failed'
    } else moreFailed.value = true
  } finally { if (current === run && isSessionEpochCurrent(epoch)) loadingMore.value = false }
}

onMounted(loadCourses)
onUnmounted(() => { ++run; controller?.abort(); courses.value = []; courseBrowser.value = 'unavailable'; unsubscribe() })

function decodeLegacyCourses(value: unknown, search: string): readonly DisplayCourse[] {
  const payload = isRecord(value) && Array.isArray(value.data) ? value.data : value
  if (!Array.isArray(payload)) throw new Error('student_courses_invalid')
  const normalizedSearch = search.normalize('NFKC').toLocaleLowerCase('zh-CN')
  return Object.freeze(payload.map((course) => {
    if (!isRecord(course) || !positiveInteger(course.id) || !text(course.name) || !text(course.subject)
      || typeof course.grade !== 'string' || !nonnegativeInteger(course.totalLessons) || !nonnegativeInteger(course.completedLessons)
      || course.completedLessons > course.totalLessons || !percentage(course.progress)) {
      throw new Error('student_course_invalid')
    }
    return Object.freeze({
      courseRef: `course:${course.id}`,
      safeTitle: course.name,
      safeSubjectName: course.subject,
      safeGradeName: course.grade || null,
      completedLessons: course.completedLessons,
      totalLessons: course.totalLessons,
      progressPercent: course.progress,
    })
  }).filter(course => !normalizedSearch || course.safeTitle.normalize('NFKC').toLocaleLowerCase('zh-CN').includes(normalizedSearch)
    || course.safeSubjectName.normalize('NFKC').toLocaleLowerCase('zh-CN').includes(normalizedSearch)))
}

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
function positiveInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function nonnegativeInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function percentage(value: unknown): value is number { return nonnegativeInteger(value) && value <= 100 }
</script>

<style scoped>
.self-directed-page {
  max-width: 1120px;
  --learning-growth: var(--color-secondary-dark);
  --learning-info: var(--color-brand-blue-dark);
  --learning-border: var(--color-border);
  --learning-text: var(--color-text-primary);
  --learning-muted: var(--color-text-regular);
}
.page-state, .course-section { border: 1px solid var(--learning-border); border-radius: var(--radius-lg); background: var(--color-bg-card); box-shadow: var(--shadow-sm); }
.page-state { min-height: 152px; padding: var(--space-xl); display: grid; align-content: center; gap: var(--space-sm); color: var(--color-text-secondary); }
.page-state h2, .page-state p { margin: 0; }.page-state h2 { color: var(--learning-text); font-size: var(--font-size-lg); }
.skeleton { display: block; width: 72%; height: 14px; border-radius: 999px; background: var(--color-bg-secondary); }.skeleton-title { width: 42%; height: 22px; }
.course-section { padding: clamp(20px, 3vw, 32px); }.section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-lg); margin-bottom: 24px; }
.section-kicker { margin: 0 0 6px; color: var(--learning-growth); font-size: 11px; font-weight: 800; letter-spacing: .18em; }.section-heading h2 { color: var(--color-brand-ink); font-size: 22px; margin: 0; }.section-heading > div > p:not(.section-kicker) { color: var(--learning-muted); font-size: var(--font-size-sm); margin: 6px 0 0; }
.section-actions { display: flex; align-items: center; gap: 16px; }.course-count { flex: none; border: 1px solid rgba(30, 155, 224, .32); border-radius: 999px; padding: 7px 11px; color: var(--learning-info); background: var(--color-brand-blue-bg); font-size: 12px; font-weight: 700; white-space: nowrap; }
.course-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }.course-card { --course-tone: var(--color-primary); --course-tone-deep: var(--color-primary-dark); --course-tint: var(--color-primary-bg); min-width: 0; display: flex; min-height: 264px; flex-direction: column; gap: 22px; padding: 22px; border: 1px solid var(--learning-border); border-radius: var(--radius-lg); background: var(--color-bg-card); box-shadow: var(--shadow-sm); transition: transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease; }
.course-card:nth-child(2) { --course-tone: var(--color-brand-blue); --course-tone-deep: var(--color-brand-blue-dark); --course-tint: var(--color-brand-blue-bg); }.course-card:nth-child(3) { --course-tone: var(--color-secondary); --course-tone-deep: var(--color-secondary-dark); --course-tint: var(--color-secondary-bg); }.course-card:hover { border-color: var(--course-tone); box-shadow: var(--shadow-card-hover); transform: translateY(-3px); }.course-card-topline { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }.course-subject { margin: 0; border-radius: 999px; padding: 4px 9px; color: var(--course-tone-deep); background: var(--course-tint); font-size: 11px; font-weight: 800; line-height: 1.5; }.course-index { color: var(--course-tone); font-size: 18px; font-weight: 800; line-height: 1; }
.course-card-content { display: grid; gap: 18px; }.course-card h3 { color: var(--learning-text); font-size: 18px; line-height: 1.55; margin: 0; overflow-wrap: anywhere; }.course-progress { display: grid; gap: 8px; color: var(--learning-muted); font-size: 12px; }.course-progress-copy { display: flex; align-items: center; justify-content: space-between; gap: 10px; }.course-progress-copy strong { color: var(--learning-growth); font-size: 13px; }.course-progress-track { display: block; height: 6px; overflow: hidden; border-radius: 999px; background: var(--color-bg-secondary); }.course-progress-fill { display: block; height: 100%; min-width: 0; border-radius: inherit; background: var(--gradient-green); transition: width 180ms ease; }
.primary-button, .text-button { min-height: 40px; border-radius: var(--radius-button); font-size: var(--font-size-sm); font-weight: 800; cursor: pointer; }.primary-button { width: 100%; margin-top: auto; border: 0; padding: 9px 16px; background: var(--gradient-sun); box-shadow: var(--shadow-primary); color: var(--color-text-inverse); }.primary-button:hover { filter: brightness(.96); }.primary-button:active { transform: translateY(1px); }.text-button { border: 0; padding: 8px 0; background: transparent; color: var(--learning-info); white-space: nowrap; }.primary-button:focus-visible, .text-button:focus-visible { outline: 3px solid var(--color-primary-light); outline-offset: 2px; }
@media (max-width: 760px) { .course-section, .page-state { padding: 20px; }.section-heading { align-items: stretch; flex-direction: column; }.section-actions { justify-content: space-between; }.text-button { align-self: flex-start; }.course-grid { grid-template-columns: minmax(0, 1fr); }.course-card { min-height: 0; padding: 20px; }.primary-button { width: 100%; } }

/* 课程选择页只保留一层白卡，课程数量不足时也不拉成半屏宽。 */
.self-directed-page { max-width: 1180px; }
.course-section { padding: 4px 0 0; border: 0; background: transparent; box-shadow: none; }
.section-heading { margin-bottom: 18px; }
.section-heading h2 { color: var(--learning-text); }
.section-heading > div > p:not(.section-kicker) { color: var(--learning-muted); }
.course-count { padding: 0; border: 0; border-radius: 0; background: transparent; color: var(--learning-muted); font-size: var(--font-size-sm); font-weight: 600; }
.course-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 360px)); justify-content: start; gap: 18px; }
.course-card { min-height: 248px; gap: 20px; padding: 24px; border-color: rgba(44, 68, 32, .12) !important; box-shadow: 0 1px 2px rgba(44, 68, 32, .04) !important; }
.course-card:hover { border-color: var(--course-tone) !important; box-shadow: var(--shadow-card-hover) !important; transform: translateY(-2px); }
.course-card-topline { justify-content: flex-start; }
.course-card-content { gap: 16px; }
.course-card h3 { font-size: 17px; }
.course-progress-track { height: 5px; }
.primary-button, .text-button { min-height: 44px; }
.course-search { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 24px; max-width: 620px; }
.course-search input { flex: 1; min-width: 160px; min-height: 44px; padding: 10px 12px; border: 1px solid var(--color-control-border); border-radius: var(--radius-button); color: var(--learning-text); background: var(--color-bg-card); font: inherit; }
.course-search input::placeholder { color: var(--color-text-placeholder); }
.search-button { min-height: 44px; padding: 10px 16px; border: 1px solid var(--color-control-border); border-radius: var(--radius-button); color: var(--learning-text); background: var(--color-bg-card); font: inherit; cursor: pointer; }
.search-button:disabled { cursor: wait; }
.course-search input:focus-visible, .search-button:focus-visible, .primary-button:focus-visible, .text-button:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
.course-more { margin-top: 20px; color: var(--learning-muted); }
.course-progress-copy strong { color: var(--color-brand-ink); }
.course-subject { color: var(--color-text-primary); }

@media (max-width: 760px) {
  .course-section { padding: 4px 0 0; }
  .page-state { padding: 20px; }
}
</style>
