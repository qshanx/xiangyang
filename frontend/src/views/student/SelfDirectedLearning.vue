<template>
  <div class="self-directed-page">
    <PageHeader title="自主学习" description="从已授权课程中选择你想学习的内容。" />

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
      <h2>暂时没有可学习的课程</h2>
      <p>老师发布课程后，会显示在这里。</p>
    </section>

    <template v-else>
      <section class="course-section" aria-labelledby="course-section-title">
        <div class="section-heading">
          <div>
            <p class="section-kicker">LEARNING PATH</p>
            <h2 id="course-section-title">我的课程</h2>
            <p>选择一门课程，进入章节目录开始学习。</p>
          </div>
          <div class="section-actions">
            <span class="course-count">{{ courses.length }} 门已授权</span>
            <button v-if="courses.length > 3" class="text-button" type="button" @click="viewAllCourses">查看全部课程</button>
          </div>
        </div>

        <div class="course-grid">
          <article v-for="(course, index) in featuredCourses" :key="course.courseRef" class="course-card">
            <div class="course-card-topline">
              <p class="course-subject">{{ course.safeGradeName || '未设置年级' }} · {{ course.safeSubjectName }}</p>
              <span class="course-index" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
            </div>
            <div class="course-card-content">
              <h3>{{ course.safeTitle }}</h3>
              <div class="course-progress" :aria-label="`学习进度 ${course.progressPercent}%`">
                <div class="course-progress-copy">
                  <span>已完成 {{ course.completedLessons }}/{{ course.totalLessons }} 课</span>
                  <strong>{{ course.progressPercent }}%</strong>
                </div>
                <span class="course-progress-track"><span class="course-progress-fill" :style="{ width: `${course.progressPercent}%` }"></span></span>
              </div>
            </div>
            <button class="primary-button" type="button" @click="openCourse(course.courseRef)">进入课程</button>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { decodeLearningCourseBrowsePage, decodeLearningEntry, type LearningCourseBrowseItem } from '@/modules/learner-course-journey'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'

const router = useRouter()
const state = ref<'loading' | 'loaded' | 'failed'>('loading')
const courses = ref<readonly LearningCourseBrowseItem[]>([])
const courseBrowser = ref<'enabled' | 'unavailable'>('unavailable')
const featuredCourses = computed(() => courses.value.slice(0, 3))
let controller: AbortController | undefined
let run = 0
const unsubscribe = subscribeSessionEpoch(() => { ++run; controller?.abort(); courses.value = []; courseBrowser.value = 'unavailable'; state.value = 'loading' })

async function loadCourses() {
  controller?.abort(); controller = new AbortController(); const current = ++run; const epoch = captureSessionEpoch(); state.value = 'loading'; courses.value = []; courseBrowser.value = 'unavailable'
  try {
    const entry = decodeLearningEntry(await learnerCourseJourneyApi.entry(controller.signal))
    const loadedCourses = entry.courseBrowser === 'enabled'
      ? decodeLearningCourseBrowsePage(await learnerCourseJourneyApi.courses({ limit: 3 }, controller.signal)).items
      : []
    if (current !== run || !isSessionEpochCurrent(epoch)) return
    courseBrowser.value = entry.courseBrowser
    courses.value = loadedCourses
    state.value = 'loaded'
  } catch { if (current === run && isSessionEpochCurrent(epoch)) state.value = 'failed' }
}

function openCourse(courseRef: string) { void router.push({ name: 'StudentLearningCourseDetail', params: { courseRef } }) }
function viewAllCourses() { void router.push({ name: 'StudentLearningCourses' }) }

onMounted(loadCourses)
onUnmounted(() => { ++run; controller?.abort(); courses.value = []; courseBrowser.value = 'unavailable'; unsubscribe() })
</script>

<style scoped>
.self-directed-page {
  max-width: 1120px;
  --meadow-deep: #315f2d;
  --meadow-green: #79aa42;
  --meadow-green-soft: #eaf5dd;
  --meadow-line: #d6e8c1;
  --meadow-orange: #f28d1d;
  --meadow-orange-dark: #d97411;
  --meadow-orange-soft: #fff0d8;
}
.page-state, .course-section { border: 1px solid var(--meadow-line); border-radius: 20px; background: var(--color-bg-card); box-shadow: 0 14px 34px rgba(71, 113, 31, .08); }
.page-state { min-height: 152px; padding: var(--space-xl); display: grid; align-content: center; gap: var(--space-sm); color: var(--color-text-secondary); }
.page-state h2, .page-state p { margin: 0; }.page-state h2 { color: var(--meadow-deep); font-size: var(--font-size-lg); }
.skeleton { display: block; width: 72%; height: 14px; border-radius: 999px; background: var(--meadow-green-soft); }.skeleton-title { width: 42%; height: 22px; }
.course-section { padding: clamp(20px, 3vw, 32px); }.section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-lg); margin-bottom: 24px; }
.section-kicker { margin: 0 0 6px; color: var(--meadow-green); font-size: 11px; font-weight: 800; letter-spacing: .12em; }.section-heading h2 { color: var(--meadow-deep); font-size: 22px; margin: 0; }.section-heading > div > p:not(.section-kicker) { color: var(--color-text-secondary); font-size: var(--font-size-sm); margin: 6px 0 0; }
.section-actions { display: flex; align-items: center; gap: 16px; }.course-count { flex: none; border: 1px solid var(--meadow-line); border-radius: 999px; padding: 7px 11px; color: var(--meadow-green); background: var(--meadow-green-soft); font-size: 12px; font-weight: 700; white-space: nowrap; }
.course-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }.course-card { min-width: 0; display: flex; min-height: 264px; flex-direction: column; gap: 22px; padding: 22px; border: 1px solid var(--meadow-line); border-radius: 16px; background: linear-gradient(150deg, #fff 0%, #fbfef7 100%); transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease; }
.course-card:hover { border-color: var(--meadow-green); transform: translateY(-2px); box-shadow: 0 12px 24px rgba(71, 113, 31, .1); }.course-card-topline { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }.course-subject { margin: 0; color: var(--meadow-green); font-size: var(--font-size-xs); font-weight: 800; line-height: 1.5; }.course-index { color: #accb88; font-size: 18px; font-weight: 800; line-height: 1; }
.course-card-content { display: grid; gap: 18px; }.course-card h3 { color: var(--meadow-deep); font-size: 18px; line-height: 1.55; margin: 0; overflow-wrap: anywhere; }.course-progress { display: grid; gap: 8px; color: var(--color-text-secondary); font-size: 12px; }.course-progress-copy { display: flex; align-items: center; justify-content: space-between; gap: 10px; }.course-progress-copy strong { color: var(--meadow-green); font-size: 13px; }.course-progress-track { display: block; height: 6px; overflow: hidden; border-radius: 999px; background: var(--meadow-green-soft); }.course-progress-fill { display: block; height: 100%; min-width: 0; border-radius: inherit; background: var(--meadow-green); transition: width 180ms ease; }
.primary-button, .text-button { min-height: 40px; border-radius: 12px; font-size: var(--font-size-sm); font-weight: 800; cursor: pointer; }.primary-button { width: 100%; margin-top: auto; border: 0; padding: 9px 16px; background: var(--meadow-orange); box-shadow: 0 6px 12px rgba(242, 141, 29, .2); color: #fff; }.primary-button:hover { background: var(--meadow-orange-dark); }.primary-button:active { transform: translateY(1px); box-shadow: none; }.text-button { border: 0; padding: 8px 0; background: transparent; color: var(--meadow-green); white-space: nowrap; }.primary-button:focus-visible, .text-button:focus-visible { outline: 3px solid var(--meadow-orange-soft); outline-offset: 2px; }
@media (max-width: 760px) { .course-section, .page-state { padding: 20px; }.section-heading { align-items: stretch; flex-direction: column; }.section-actions { justify-content: space-between; }.text-button { align-self: flex-start; }.course-grid { grid-template-columns: minmax(0, 1fr); }.course-card { min-height: 0; padding: 20px; }.primary-button { width: 100%; } }
</style>
