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
            <h2 id="course-section-title">我的课程</h2>
            <p>选择一门课程，进入章节目录开始学习。</p>
          </div>
          <div class="section-actions">
            <span class="course-count">{{ courses.length }} 门已授权</span>
            <button v-if="courses.length > 3" class="text-button" type="button" @click="viewAllCourses">查看全部课程</button>
          </div>
        </div>

        <div class="course-grid">
          <article v-for="course in featuredCourses" :key="course.courseRef" class="course-card">
            <div class="course-card-topline">
              <p class="course-subject">{{ course.safeGradeName || '未设置年级' }} · {{ course.safeSubjectName }}</p>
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
.primary-button, .text-button { min-height: 42px; }

@media (max-width: 760px) {
  .course-section { padding: 4px 0 0; }
  .page-state { padding: 20px; }
}
</style>
