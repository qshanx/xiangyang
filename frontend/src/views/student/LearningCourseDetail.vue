<template>
  <div class="page garden-course-detail">
    <button class="back mobile-back-icon" aria-label="返回课程" type="button" @click="router.push({ name: 'StudentLearningCourses' })">返回课程</button>
    <section v-if="state === 'loading'" class="state" aria-busy="true">课程加载中…</section>
    <section v-else-if="state === 'failed'" class="state" role="status"><p>课程暂时无法加载。</p><button type="button" @click="load">重新加载</button></section>
    <template v-else-if="course">
      <header class="garden-course-hero"><span class="garden-course-symbol" aria-hidden="true"><Reading /></span><div><PageHeader :title="course.name" :description="`${course.grade} · ${course.subject}`" /><p>已完成 {{ course.completedLessons }} / {{ course.totalLessons }} 课</p><progress :value="course.progress" max="100" aria-label="课程完成进度" /></div><span class="garden-course-percent">{{ course.progress }}<small>%</small></span></header>
      <section v-for="unit in course.units" :key="unit.unitRef" class="unit"><h2>{{ unit.title }}</h2><button v-for="(lesson, index) in unit.lessons" :key="lesson.lessonRef" type="button" class="lesson" :disabled="!lesson.hasContent" @click="openLesson(lesson.lessonRef)"><span class="garden-lesson-number">{{ lesson.completed ? '✓' : String(index + 1).padStart(2, '0') }}</span><span class="garden-lesson-copy"><strong>{{ lesson.title }}</strong><small>{{ lesson.hasContent ? `${lesson.durationMinutes} 分钟 · 五步学习` : '内容暂不可用' }}</small></span><span class="garden-lesson-action">{{ lesson.completed ? '再学一次' : '开始学习' }}<ArrowRight aria-hidden="true" /></span></button></section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { Reading, ArrowRight } from '@element-plus/icons-vue'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { decodeLearningCourse, type LearningCourseDetail } from '@/modules/learner-course-journey'
const route = useRoute(); const router = useRouter(); const state = ref<'loading' | 'loaded' | 'failed'>('loading'); const course = ref<LearningCourseDetail>()
function courseRef() { return typeof route.params.courseRef === 'string' ? route.params.courseRef : '' }
async function load() { state.value = 'loading'; course.value = undefined; try { course.value = decodeLearningCourse(await learnerCourseJourneyApi.course(courseRef())); state.value = 'loaded' } catch { state.value = 'failed' } }
function openLesson(lessonRef: string) { void router.push({ name: 'StudentLesson', params: { id: lessonRef.split(':')[1] }, query: { returnTo: route.fullPath } }) }
watch(courseRef, load); onMounted(load)
</script>

<style scoped>
.page { max-width: 960px; }.back { margin-bottom: var(--space-md); border: 1px solid var(--color-border); background: transparent; border-radius: var(--radius-button); padding: 7px 12px; cursor: pointer; }.state, .unit { padding: var(--space-lg); border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); background: var(--color-bg-card); }.unit { margin-top: var(--space-md); }.unit h2 { margin: 0 0 var(--space-sm); font-size: var(--font-size-md); }.lesson { width: 100%; display: flex; justify-content: space-between; gap: var(--space-md); padding: var(--space-sm); border: 0; border-top: 1px solid var(--color-border-light); background: transparent; color: var(--color-text-primary); text-align: left; cursor: pointer; }.lesson:disabled { color: var(--color-text-secondary); cursor: not-allowed; }.lesson small { color: var(--color-text-secondary); }
</style>
