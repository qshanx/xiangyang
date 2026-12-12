<template>
  <StudentPageHeader title="AI 教练 · 测试错题讲解" :description="source?.testTitle">
    <main class="test-page student-tests test-coach-page">
      <router-link class="test-coach-return" :to="returnTo">返回原题继续订正</router-link>
      <section v-if="source" class="question test-coach-question">
        <h2>原题{{ source.question.number ? `（${source.question.number}）` : '' }}</h2>
        <div v-if="source.question.material" v-html="coachMarkdown(source.question.material)" />
        <div v-html="coachMarkdown(source.question.stem)" />
        <ul v-if="source.question.options.length">
          <li v-for="option in source.question.options" :key="option.label">
            <strong>{{ option.label }}</strong>
            <div v-html="coachMarkdown(option.content)" />
          </li>
        </ul>
        <PrivateAsset v-for="id in source.question.imageIds" :key="id" :id="id" role="student" />
        <p><strong>原作答：</strong><span class="original-answer">{{ source.originalAnswer || (source.originalAnswerImageIds?.length ? '未填写文字作答' : '未作答') }}</span></p>
        <PrivateAsset v-for="id in source.originalAnswerImageIds" :key="id" :id="id" role="student" />
        <p><strong>原得分：</strong>{{ source.earnedCenti / 100 }} / {{ source.maxCenti / 100 }}</p>
      </section>
      <p v-if="loading" class="loading-state" role="status">{{ source ? '正在生成讲解…' : '正在读取测试错题…' }}</p>
      <div v-if="error">
        <p class="error" role="alert">{{ error }}</p>
        <button type="button" @click="loadExplanation">重试讲解</button>
      </div>
      <section v-if="analysis" class="question test-coach-explanation">
        <h2>教练讲解</h2>
        <div v-html="coachMarkdown(analysis)" />
      </section>
    </main>
  </StudentPageHeader>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { isAxiosError } from 'axios'
import request from '@/api/test-center'
import StudentPageHeader from '@/components/StudentPageHeader.vue'
import PrivateAsset from '@/components/test-center/PrivateAsset.vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import 'katex/dist/katex.min.css'

type QuestionSource = {
  testTitle: string
  question: {
    id: string
    number: string
    stem: string
    material: string
    options: { label: string; content: string }[]
    imageIds: string[]
  }
  originalAnswer: string
  originalAnswerImageIds: string[]
  earnedCenti: number
  maxCenti: number
}

const route = useRoute()
const scope = computed(() => {
  const { attemptId, questionId } = route.params
  if (typeof attemptId === 'string' && typeof questionId === 'string') return { attemptId, questionId }
})
const source = ref<QuestionSource | null>(null)
const returnTo = computed(() => ({
  name: 'StudentTestCenter',
  query: scope.value ? {
    attempt: scope.value.attemptId.toLowerCase(),
    question: source.value?.question.id ?? scope.value.questionId.toLowerCase(),
  } : {},
}))
const analysis = ref('')
const loading = ref(false)
const error = ref('')
let activeRequest: AbortController | undefined

// Figures are loaded through the scoped test asset endpoint only.
const coachMarkdown = (text: string) => renderRichMarkdown(text, false, { repairCoachBold: true }).replace(/<img\b[^>]*>/gi, '')

async function loadExplanation() {
  const current = scope.value
  if (loading.value || !current) return
  const controller = new AbortController()
  const epoch = captureSessionEpoch()
  const isCurrent = () => !controller.signal.aborted && isSessionEpochCurrent(epoch)
  const endpoint = `/student/test-center/attempts/${encodeURIComponent(current.attemptId)}/questions/${encodeURIComponent(current.questionId)}/coach`
  const config = { signal: controller.signal }
  activeRequest = controller
  loading.value = true
  error.value = ''
  try {
    if (!source.value) {
      const loaded: QuestionSource = await request.get(endpoint, config)
      if (!isCurrent()) return
      if (loaded?.question?.id?.toLowerCase() !== current.questionId.toLowerCase()) throw new Error('错题与当前测试不匹配')
      source.value = loaded
    }
    const result: { analysis: string } = await request.post(endpoint, undefined, config)
    if (!isCurrent()) return
    if (typeof result?.analysis !== 'string' || !result.analysis.trim()) throw new Error('讲解为空')
    analysis.value = result.analysis
  } catch (failure) {
    if (!isCurrent()) return
    const status = isAxiosError(failure) ? failure.response?.status : undefined
    if (status === 403 || status === 404) source.value = null
    error.value = source.value ? '暂时无法生成讲解，请重试。' : '暂时无法读取测试错题，请重试。'
  } finally {
    if (activeRequest === controller) {
      activeRequest = undefined
      loading.value = false
    }
  }
}

function clearQuestion() {
  activeRequest?.abort()
  activeRequest = undefined
  source.value = null
  analysis.value = ''
  loading.value = false
  error.value = ''
}

watch(scope, () => {
  clearQuestion()
  void loadExplanation()
}, { immediate: true, flush: 'sync' })

const stopSessionSubscription = subscribeSessionEpoch(() => {
  clearQuestion()
  error.value = '登录状态已变化，请重新读取本题。'
})
onBeforeUnmount(() => {
  activeRequest?.abort()
  stopSessionSubscription()
})
</script>

<style scoped src="../../styles/test-center.css"></style>
<style scoped>
.test-coach-return { display: inline-block; margin-bottom: 16px; color: var(--tc-accent); }
.original-answer { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
