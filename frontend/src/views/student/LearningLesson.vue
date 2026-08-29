<template>
  <div class="page">
    <button class="back" type="button" @click="router.push({ name: 'StudentLearningCourses' })">返回课程</button>
    <section v-if="state === 'loading'" class="state" aria-busy="true">课时加载中…</section>
    <section v-else-if="state === 'failed'" class="state" role="status"><p>课时暂时无法加载。</p><button type="button" @click="load">重新加载</button></section>
    <template v-else-if="lesson"><PageHeader :title="lesson.title" :description="`${lesson.courseName} · ${lesson.chapterTitle}`" /><article class="content">{{ lesson.content }}</article><section class="complete"><p>完成课时阅读只会更新课程进度，不代表知识点已掌握。</p><button v-if="!lesson.completed" type="button" :disabled="submitting" @click="complete">{{ submitting ? '提交中…' : '完成本课阅读' }}</button><span v-else>已完成本课阅读</span></section></template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { createLessonCompletionIntent, decodeLearningLesson, type LearningLesson } from '@/modules/learner-course-journey'
const route = useRoute(); const router = useRouter(); const state = ref<'loading' | 'loaded' | 'failed'>('loading'); const lesson = ref<LearningLesson>(); const submitting = ref(false)
const completionIntent = createLessonCompletionIntent()
function lessonRef() { return typeof route.params.lessonRef === 'string' ? route.params.lessonRef : '' }
async function load() { state.value = 'loading'; lesson.value = undefined; try { lesson.value = decodeLearningLesson(await learnerCourseJourneyApi.lesson(lessonRef())); state.value = 'loaded' } catch { state.value = 'failed' } }
async function complete() { submitting.value = true; try { await learnerCourseJourneyApi.complete(lessonRef(), completionIntent.keyFor(lessonRef())); completionIntent.acknowledgeSuccess(); await load() } catch { state.value = 'failed' } finally { submitting.value = false } }
watch(lessonRef, (next, previous) => { if (next !== previous) completionIntent.reset(); void load() }); onMounted(load)
</script>

<style scoped>
.page { max-width: 860px; }.back { margin-bottom: var(--space-md); border: 1px solid var(--color-border); background: transparent; border-radius: var(--radius-button); padding: 7px 12px; cursor: pointer; }.state, .content, .complete { padding: var(--space-lg); border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); background: var(--color-bg-card); }.content { white-space: pre-wrap; line-height: 1.8; color: var(--color-text-primary); }.complete { display: flex; justify-content: space-between; gap: var(--space-md); align-items: center; margin-top: var(--space-md); color: var(--color-text-secondary); }.complete p { margin: 0; }.complete button { border: 0; border-radius: var(--radius-button); padding: 9px 14px; background: var(--color-primary); color: #fff; cursor: pointer; white-space: nowrap; } @media (max-width: 640px) { .complete { align-items: stretch; flex-direction: column; }.complete button { width: 100%; } }
</style>
