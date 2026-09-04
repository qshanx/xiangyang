<template>
  <section v-if="assessmentRef" class="assessment-workspace">
    <AssessmentAnswerCard :assessment-ref="assessmentRef" :title="title" :description="description" @close="emit('close')" @completed="emit('completed', $event)" />
  </section>
  <section v-else class="assessment-workspace assessment-launcher" aria-label="学习测评">
    <header class="assessment-heading">
      <div>
        <p class="eyebrow">{{ kindLabel }} · 题库作答</p>
        <h2>{{ title }}</h2>
        <p>{{ description }}</p>
      </div>
      <button type="button" class="back-button" @click="emit('close')">返回对话学习</button>
    </header>
    <section v-if="state === 'idle'" class="assessment-state">
      <h3>准备好开始了吗？</h3>
      <p>题目会依据当前课程、课时和知识点从题库中生成；提交后的作答与批改会保存到本次学习记录。</p>
      <button type="button" class="primary-button" @click="start">开始{{ kindLabel }}</button>
    </section>
    <section v-else-if="state === 'loading'" class="assessment-state" aria-busy="true">正在从课程题库准备题目…</section>
    <section v-else class="assessment-state" role="status">
      <h3>暂时不能开始测试</h3>
      <p>{{ errorMessage }}</p>
      <button type="button" class="secondary-button" @click="start">重新尝试</button>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AssessmentAnswerCard from '@/components/student/AssessmentAnswerCard.vue'
import { learningAssessmentApi } from '@/api/learning-assessment'
import { numericReference, type LearningAssessmentKind } from '@/modules/learning-assessment'

const props = defineProps<{
  kind: LearningAssessmentKind
  title: string
  description: string
  lessonRef?: string
  knowledgePointRef?: string
  learningRoundRef?: string
  assessmentRef?: string
}>()
const emit = defineEmits<{ close: []; completed: [assessmentRef: string] }>()
const state = ref<'idle' | 'loading' | 'failed'>('idle')
const assessmentRef = ref(props.assessmentRef || '')
const errorMessage = ref('')
const kindLabel = computed(() => props.kind === 'pre_class' ? '课前小测' : '课后小测')

watch(() => props.assessmentRef, (next) => { assessmentRef.value = next || '' })

async function start() {
  state.value = 'loading'; errorMessage.value = ''
  try {
    const assessment = props.kind === 'pre_class' ? await createPreClass() : await createPostClass()
    assessmentRef.value = assessment.assessmentRef
  } catch (error: any) {
    errorMessage.value = error?.response?.data?.message || error?.message || '题库暂时无法提供本次测试，请稍后重试。'
    state.value = 'failed'
  }
}
async function createPreClass() {
  const lessonId = numericReference(props.lessonRef, 'lesson')
  const knowledgePointId = numericReference(props.knowledgePointRef, 'knowledge-point')
  if (!lessonId || !knowledgePointId) throw new Error('当前学习范围不完整')
  return learningAssessmentApi.createPreClass({ lessonId, knowledgePointId })
}
async function createPostClass() {
  const learningRoundId = numericReference(props.learningRoundRef, 'learning-round')
  if (!learningRoundId) throw new Error('请先完成本节学习，再开始课后小测。')
  return learningAssessmentApi.createPostClass({ learningRoundId })
}
</script>

<style scoped>
.assessment-workspace { min-height: 0; overflow: auto; background: #f8fcf4; }.assessment-launcher { padding: 24px clamp(16px, 4vw, 48px) 34px; }.assessment-heading,.assessment-state { max-width: 920px; margin-left: auto; margin-right: auto; }.assessment-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 18px; }.assessment-heading h2,.assessment-heading p,.assessment-state h3,.assessment-state p { margin: 0; }.assessment-heading h2 { color: #294326; font-size: 24px; line-height: 1.4; }.assessment-heading p:not(.eyebrow) { margin-top: 6px; color: #70846a; }.eyebrow { color: #63942a; font-size: 13px; font-weight: 800; }.back-button,.secondary-button,.primary-button { min-height: 38px; border-radius: 10px; padding: 8px 13px; font: inherit; font-weight: 800; cursor: pointer; }.back-button,.secondary-button { border: 1px solid #cde1bc; background: #fff; color: #46752b; }.primary-button { border: 0; background: #5e971f; color: #fff; }.assessment-state { border: 1px solid #d8e9ca; border-radius: 16px; padding: 24px; background: #fff; color: #5d7357; }.assessment-state h3 { color: #294326; font-size: 20px; }.assessment-state p { margin: 8px 0 18px; line-height: 1.65; } @media (max-width: 640px) { .assessment-launcher { padding: 16px; }.assessment-heading { align-items: stretch; flex-direction: column; }.back-button,.primary-button,.secondary-button { width: 100%; }.assessment-heading h2 { font-size: 21px; } }
</style>
