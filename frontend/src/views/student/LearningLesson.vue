<template>
  <div class="page garden-lesson-reader">
    <button class="back mobile-back-icon" aria-label="返回课程" type="button" @click="router.push({ name: 'StudentLearningCourses' })">返回课程</button>
    <section v-if="state === 'loading'" class="state" aria-busy="true">课时加载中…</section>
    <section v-else-if="state === 'failed'" class="state" role="status"><p>课时暂时无法加载。</p><button type="button" @click="load">重新加载</button></section>
    <template v-else-if="lesson">
      <PageHeader :title="lesson.title" :description="`${lesson.courseName} · ${lesson.chapterTitle}`" />
      <article class="content" v-html="renderedContent"></article>
      <section class="complete">
        <div><p>{{ isLearningRoundReleased ? '跟 AI 学这一课会先展示服务端学习目标；完成阅读只更新课程进度，不代表知识点已掌握。' : '完成阅读只更新课程进度，不代表知识点已掌握。' }}</p></div>
        <div class="actions">
          <button v-if="isLearningRoundReleased" type="button" @click="openLearningRound">跟 AI 学这一课</button>
          <button v-if="!lesson.completed" type="button" class="secondary" :disabled="submitting" @click="complete">{{ submitting ? '提交中…' : '完成本课阅读' }}</button>
          <span v-else>已完成本课阅读</span>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { learnerCourseJourneyApi } from '@/api/learner-course-journey'
import { createLessonCompletionIntent, decodeLearningLesson, type LearningLesson } from '@/modules/learner-course-journey'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { isLearningRoundReleased } from '@/config/learning-round-release'
import { renderRichMarkdown } from '@/utils/richMarkdown'
const route = useRoute(); const router = useRouter(); const state = ref<'loading' | 'loaded' | 'failed'>('loading'); const lesson = ref<LearningLesson>(); const submitting = ref(false)
const renderedContent = computed(() => renderRichMarkdown(lesson.value?.content ?? ''))
const completionIntent = createLessonCompletionIntent()
let loadController: AbortController | undefined
let loadRun = 0
const unsubscribe = subscribeSessionEpoch(() => { ++loadRun; loadController?.abort(); lesson.value = undefined; submitting.value = false; completionIntent.reset(); state.value = 'loading' })
function lessonRef() { return typeof route.params.lessonRef === 'string' ? route.params.lessonRef : '' }
async function load() {
  loadController?.abort(); loadController = new AbortController(); const controller = loadController; const current = ++loadRun; const epoch = captureSessionEpoch(); state.value = 'loading'; lesson.value = undefined
  try { const result = decodeLearningLesson(await learnerCourseJourneyApi.lesson(lessonRef(), controller.signal)); if (current !== loadRun || !isSessionEpochCurrent(epoch)) return; lesson.value = result; state.value = 'loaded' } catch { if (current === loadRun && isSessionEpochCurrent(epoch)) state.value = 'failed' }
}
function openLearningRound() { if (lesson.value) void router.push({ name: 'StudentAiTeacher', query: { lessonRef: lesson.value.lessonRef } }) }
async function complete() { const currentLesson = lesson.value; if (!currentLesson) return; const currentLessonRef = currentLesson.lessonRef; const epoch = captureSessionEpoch(); submitting.value = true; try { await learnerCourseJourneyApi.complete(currentLesson, completionIntent.keyFor(currentLessonRef)); if (currentLessonRef !== lessonRef() || !isSessionEpochCurrent(epoch)) return; completionIntent.acknowledgeSuccess(); await load() } catch { if (currentLessonRef === lessonRef() && isSessionEpochCurrent(epoch)) state.value = 'failed' } finally { if (currentLessonRef === lessonRef() && isSessionEpochCurrent(epoch)) submitting.value = false } }
watch(lessonRef, (next, previous) => { if (next !== previous) { completionIntent.reset(); submitting.value = false } void load() }); onMounted(load); onUnmounted(() => { ++loadRun; loadController?.abort(); completionIntent.reset(); unsubscribe() })
</script>

<style scoped>
.page { max-width: 860px; }.back { margin-bottom: var(--space-md); border: 1px solid var(--color-border); background: transparent; border-radius: var(--radius-button); padding: 7px 12px; cursor: pointer; }.state, .content, .complete { padding: var(--space-lg); border: 1px solid var(--color-border-light); border-radius: var(--radius-lg); background: var(--color-bg-card); }.content { line-height: 1.8; color: var(--color-text-primary); }.content :deep(h1), .content :deep(h2), .content :deep(h3), .content :deep(h4) { margin: 1.5em 0 .65em; color: var(--color-text-primary); line-height: 1.4; }.content :deep(h1:first-child), .content :deep(h2:first-child), .content :deep(h3:first-child) { margin-top: 0; }.content :deep(h1) { font-size: 1.6rem; }.content :deep(h2) { font-size: 1.35rem; }.content :deep(h3) { font-size: 1.15rem; }.content :deep(p) { margin: .7em 0; }.content :deep(ul), .content :deep(ol) { margin: .7em 0; padding-left: 1.6em; }.content :deep(li) { margin: .35em 0; }.content :deep(strong) { color: var(--color-brand-ink); font-weight: 700; }.content :deep(hr) { margin: 1.5rem 0; border: 0; border-top: 1px solid var(--color-border); }.content :deep(blockquote) { margin: 1rem 0; padding: .7rem 1rem; border-left: 3px solid var(--color-primary); background: var(--color-primary-bg); color: var(--color-text-secondary); }.content :deep(code) { padding: 2px 5px; border-radius: 4px; background: var(--color-primary-bg); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .92em; }.complete { display: flex; justify-content: space-between; gap: var(--space-md); align-items: center; margin-top: var(--space-md); color: var(--color-text-secondary); }.complete p { margin: 0; }.actions { display: grid; gap: var(--space-sm); flex: 0 0 auto; }.complete button { border: 0; border-radius: var(--radius-button); padding: 9px 14px; background: var(--color-primary); color: #fff; cursor: pointer; white-space: nowrap; }.complete button.secondary { background: transparent; color: var(--color-primary-dark); border: 1px solid var(--color-border); } @media (max-width: 640px) { .complete { align-items: stretch; flex-direction: column; }.complete button { width: 100%; } }
</style>
