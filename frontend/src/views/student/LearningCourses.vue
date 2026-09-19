<template>
  <div class="page garden-course-list">
    <PageHeader title="我的课程" description="只显示当前已授权的课程。" />
    <section v-if="state === 'loading'" class="state" aria-busy="true">课程加载中…</section>
    <section v-else-if="state === 'failed'" class="state" role="status"><p>课程暂时无法加载。</p><button type="button" @click="load">重新加载</button></section>
    <section v-else-if="courses.length === 0" class="state"><p>暂时没有可学习的课程。</p><button type="button" @click="router.push({ name: 'StudentSelfDirectedLearning' })">返回自主学习</button></section>
    <section v-else class="list">
      <article v-for="course in courses" :key="course.courseRef" class="card">
        <span class="garden-subject-mark" aria-hidden="true">{{ course.safeSubjectName.slice(0, 1) }}</span><div class="garden-course-list-copy"><p>{{ course.safeGradeName || '未设置年级' }} · {{ course.safeSubjectName }}</p><h2>{{ course.safeTitle }}</h2><span>已完成 {{ course.completedLessons }}/{{ course.totalLessons }} 课 · {{ course.progressPercent }}%</span><progress :value="course.progressPercent" max="100" :aria-label="`${course.safeTitle}完成进度`" /></div>
        <button type="button" @click="router.push({ name: 'StudentLearningCourseDetail', params: { courseRef: course.courseRef } })">查看课程</button>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { decodeLearningCourseBrowsePage, type LearningCourseBrowseItem } from '@/modules/learner-course-journey'

const router = useRouter()
const state = ref<'loading' | 'loaded' | 'failed'>('loading')
const courses = ref<readonly LearningCourseBrowseItem[]>([])
async function load() { state.value = 'loading'; try { courses.value = decodeLearningCourseBrowsePage(await learnerCourseJourneyApi.courses()).items; state.value = 'loaded' } catch { courses.value = []; state.value = 'failed' } }
onMounted(load)
</script>

<style scoped>
.page { max-width: 960px; }.state, .card { padding: var(--space-lg); border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); background: var(--color-bg-card); }.state { display: grid; gap: var(--space-sm); color: var(--color-text-secondary); }.state button, .card button { width: max-content; border: 0; border-radius: var(--radius-button); padding: 8px 14px; background: var(--color-primary); color: #fff; cursor: pointer; }.list { display: grid; gap: var(--space-md); }.card { display: flex; justify-content: space-between; gap: var(--space-md); align-items: center; }.card p, .card h2, .card span { margin: 0; }.card p, .card span { color: var(--color-text-secondary); font-size: var(--font-size-sm); }.card h2 { margin: 4px 0; color: var(--color-text-primary); font-size: var(--font-size-lg); } @media (max-width: 640px) { .card { align-items: stretch; flex-direction: column; }.card button { width: 100%; } }
</style>
