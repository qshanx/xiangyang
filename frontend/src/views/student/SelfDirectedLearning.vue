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
          <button v-if="courses.length > 3" class="text-button" type="button" @click="viewAllCourses">查看全部课程</button>
        </div>

        <div class="course-grid">
          <article v-for="course in featuredCourses" :key="course.courseRef" class="course-card">
            <div>
              <p class="course-subject">{{ course.grade }} · {{ course.subject }}</p>
              <h3>{{ course.name }}</h3>
              <p class="course-progress">已完成 {{ course.completedLessons }}/{{ course.totalLessons }} 课</p>
            </div>
            <button class="primary-button" type="button" @click="openCourse(course.courseRef)">进入课程</button>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { decodeLearningCourses, decodeLearningEntry, type LearningCourse } from '@/modules/learner-course-journey'

const router = useRouter()
const state = ref<'loading' | 'loaded' | 'failed'>('loading')
const courses = ref<readonly LearningCourse[]>([])
const featuredCourses = computed(() => courses.value.slice(0, 3))

async function loadCourses() {
  state.value = 'loading'
  try {
    decodeLearningEntry(await learnerCourseJourneyApi.entry())
    courses.value = decodeLearningCourses(await learnerCourseJourneyApi.courses())
    state.value = 'loaded'
  } catch {
    courses.value = []
    state.value = 'failed'
  }
}

function openCourse(courseRef: string) { void router.push({ name: 'StudentLearningCourseDetail', params: { courseRef } }) }
function viewAllCourses() { void router.push({ name: 'StudentLearningCourses' }) }

onMounted(loadCourses)
</script>

<style scoped>
.self-directed-page { max-width: 960px; }
.page-state, .course-section { background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }
.page-state { min-height: 152px; padding: var(--space-xl); display: grid; align-content: center; gap: var(--space-sm); color: var(--color-text-secondary); }
.page-state h2, .page-state p { margin: 0; }.page-state h2 { color: var(--color-text-primary); font-size: var(--font-size-lg); }
.skeleton { display: block; width: 72%; height: 14px; border-radius: var(--radius-sm); background: var(--color-bg-secondary); }.skeleton-title { width: 42%; height: 22px; }
.course-section { padding: var(--space-lg); }.section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-lg); }
.section-heading h2 { color: var(--color-text-primary); font-size: var(--font-size-lg); margin: 0; }.section-heading p, .course-progress { color: var(--color-text-secondary); font-size: var(--font-size-sm); margin: var(--space-xs) 0 0; }
.course-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-md); }.course-card { min-width: 0; display: flex; min-height: 184px; flex-direction: column; justify-content: space-between; gap: var(--space-lg); padding: var(--space-lg); border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: var(--color-primary-bg); }
.course-subject { color: var(--color-primary-dark); font-size: var(--font-size-xs); font-weight: var(--font-weight-semibold); margin: 0 0 var(--space-xs); }.course-card h3 { color: var(--color-text-primary); font-size: var(--font-size-base); line-height: 1.5; margin: 0; overflow-wrap: anywhere; }
.primary-button, .text-button { min-height: 36px; border-radius: var(--radius-button); font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); cursor: pointer; }.primary-button { justify-self: start; border: 0; padding: 8px 16px; background: var(--color-primary); color: #fff; }.primary-button:hover { background: var(--color-primary-dark); }.text-button { border: 0; padding: 8px 0; background: transparent; color: var(--color-primary-dark); white-space: nowrap; }.primary-button:focus-visible, .text-button:focus-visible { outline: 3px solid var(--color-secondary); outline-offset: 2px; }
@media (max-width: 760px) { .course-section, .page-state { padding: var(--space-md); }.section-heading { align-items: stretch; flex-direction: column; }.text-button { align-self: flex-start; }.course-grid { grid-template-columns: minmax(0, 1fr); }.course-card { min-height: 0; padding: var(--space-md); }.primary-button { width: 100%; } }
</style>
