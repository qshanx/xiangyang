<template>
<div class="quiz-flow">
  <template v-if="!result">
    <p class="qf-meta">第 {{ index + 1 }} / {{ assessment.questions.length }} 题</p>
    <div class="qf-card">
      <p class="qf-stem">{{ current.stem }}</p>
      <div v-if="current.options.length" class="qf-options">
        <label v-for="option in current.options" :key="option.label" :class="{ picked: answer === option.label }">
          <input type="radio" :name="current.questionRef" :value="option.label" v-model="answer" />
          <span>{{ option.label }}. {{ option.content }}</span>
        </label>
      </div>
      <textarea v-else v-model="answer" rows="3" placeholder="写下你的答案" />
    </div>
    <div class="qf-actions">
      <button v-if="index > 0" class="qf-btn ghost" @click="index -= 1" :disabled="submitting">上一题</button>
      <button v-if="index < assessment.questions.length - 1" class="qf-btn" @click="next" :disabled="!answer.trim()">下一题</button>
      <button v-else class="qf-btn" @click="submit" :disabled="!answer.trim() || submitting">提交小测</button>
    </div>
  </template>
  <template v-else>
    <p class="qf-score">得分：{{ result.objectiveScore }}</p>
    <div v-for="item in result.items" :key="item.questionRef" :class="['qf-result', item.status]">
      <span>{{ statusLabel(item.status) }}</span>
      <span v-if="item.correctAnswer" class="qf-answer">正确答案：{{ item.correctAnswer }}</span>
    </div>
  </template>
</div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { learningAssessmentApi } from '@/api/learning-assessment'
import type { LearningAssessment } from '@/modules/learning-assessment'

type QuizResult = {
  assessmentRef: string
  objectiveScore: string
  writtenReviewRequired: boolean
  items: Array<{ questionRef: string; status: string; correctAnswer?: string }>
}

const props = defineProps<{ assessment: LearningAssessment; finished: boolean }>()
const emit = defineEmits<{ (event: 'submitted', result: QuizResult): void; (event: 'done'): void }>()

const index = ref(0)
const answers = ref<Array<{ questionRef: string; answer: string }>>(props.assessment.questions.map(question => ({ questionRef: question.questionRef, answer: '' })))
const answer = computed({
  get: () => answers.value[index.value]?.answer ?? '',
  set: (value: string) => { if (answers.value[index.value]) answers.value[index.value].answer = value },
})
const submitting = ref(false)
const result = ref<QuizResult | null>(null)

const current = computed(() => props.assessment.questions[index.value])

function next() {
  if (index.value < props.assessment.questions.length - 1) index.value += 1
}

async function submit() {
  submitting.value = true
  try {
    const submitted = await learningAssessmentApi.submit(props.assessment.assessmentRef, answers.value)
    result.value = submitted as unknown as QuizResult
    emit('submitted', { assessmentRef: submitted.assessmentRef, objectiveScore: submitted.objectiveScore, writtenReviewRequired: submitted.writtenReviewRequired, items: [...submitted.items] })
    emit('done')
  } finally {
    submitting.value = false
  }
}

function statusLabel(status: string) {
  if (status === 'correct') return '✓ 答对了'
  if (status === 'incorrect') return '✗ 答错了，需要订正'
  return '⏳ 简答题待 AI 判定'
}
</script>

<style scoped>
.quiz-flow { margin-top: 12px; }
.qf-meta { font-size: 13px; color: #8a9a84; }
.qf-card { border: 1px solid #e3ebe0; border-radius: 12px; padding: 16px; background: #fbfdfa; }
.qf-stem { font-size: 15px; font-weight: 600; margin: 0 0 12px; white-space: pre-wrap; }
.qf-options { display: flex; flex-direction: column; gap: 8px; }
.qf-options label { display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; border: 1px solid #dce5d8; border-radius: 8px; cursor: pointer; font-size: 14px; }
.qf-options label.picked { border-color: #4f7942; background: #eef6ec; }
textarea { width: 100%; border: 1px solid #d7e1d3; border-radius: 8px; padding: 8px 10px; font-size: 14px; box-sizing: border-box; }
.qf-actions { display: flex; gap: 10px; margin-top: 12px; }
.qf-btn { border-radius: 999px; border: 1px solid #4f7942; background: #4f7942; color: #fff; padding: 8px 18px; font-size: 14px; cursor: pointer; }
.qf-btn.ghost { background: #fff; color: #4f7942; }
.qf-btn:disabled { opacity: 0.5; cursor: default; }
.qf-score { font-weight: 700; font-size: 16px; }
.qf-result { padding: 8px 12px; border-radius: 8px; font-size: 14px; margin-bottom: 6px; display: flex; gap: 12px; }
.qf-result.correct { background: #eef6ec; color: #2f5d2a; }
.qf-result.incorrect { background: #fdeeee; color: #a33; }
.qf-result.pending_rubric_review { background: #fdf6e3; color: #b8860b; }
.qf-answer { color: #5b6b55; }
</style>
