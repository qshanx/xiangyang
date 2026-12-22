<template>
  <div class="coach-card-answer">
    <CoachAnswerOptions v-if="choiceOptions.length" :model-value="parts.values[0]" :options="choiceOptions" :multiple="question.type === 'multiple_choice'" :judgment="question.type === 'true_false'" :disabled="disabled" @update:model-value="setValue(0, $event)" />
    <div v-else class="blank-fields">
      <label v-for="(blank, index) in blanks" :key="blank.id">
        <span>{{ blank.label || (blanks.length > 1 ? `第${index + 1}空` : '答案') }}</span>
        <ElInput :model-value="parts.values[index]" :aria-label="blanks.length === 1 ? '题卡答案' : `题卡第${index + 1}空`" :placeholder="blank.placeholder || '请输入答案'" maxlength="500" :disabled="disabled" @update:model-value="setValue(index, $event)" @keydown.enter="submitOnEnter" />
      </label>
    </div>
    <label v-if="question.requireReason" class="reason-field"><span>说明理由</span><ElInput type="textarea" :model-value="parts.reason" aria-label="题卡理由" :rows="2" maxlength="1000" :disabled="disabled" @update:model-value="setReason($event)" /></label>
    <p v-if="isAiCoachAnswerTooLong(question, modelValue || '')" role="alert">题卡答案过长，请缩短答案，详细过程可以在对话框补充。已填内容会保留。</p>
    <p v-else-if="!disabled && !isAiCoachAnswerComplete(question, modelValue || '')" role="status">{{ parts.values.some(value => !value.trim()) ? '请先在题卡内填写答案或选择选项。' : '请补充理由，再提交答案。' }}</p>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { ElInput } from 'element-plus'
import CoachAnswerOptions from './CoachAnswerOptions.vue'
import { aiCoachAnswerParts, encodeAiCoachAnswer, isAiCoachAnswerTooLong, isAiCoachAnswerComplete, type AiCoachQuestion } from '@/utils/aiCoachQuestion'
const props = defineProps<{ question: AiCoachQuestion; modelValue?: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; submit: [] }>()
const parts = computed(() => aiCoachAnswerParts(props.question, props.modelValue || ''))
const blanks = computed(() => props.question.type === 'fill_blank' ? props.question.blanks || [{ id: 'answer', placeholder: props.question.placeholder }] : [])
const choiceOptions = computed(() => props.question.type === 'single_choice' || props.question.type === 'multiple_choice' ? props.question.options.map(option => ({ label: option.label, content: option.text })) : props.question.type === 'true_false' ? [{ label: '正确', content: '正确' }, { label: '错误', content: '错误' }] : [])
function submitOnEnter(event: Event) {
  if (!(event instanceof KeyboardEvent)) return
  // Keep Enter from clearing the candidate before Element Plus receives compositionend.
  event.preventDefault()
  if ((event.isComposing || event.keyCode === 229)
    && !window.matchMedia('(max-width: 768px), (max-width: 900px) and (max-height: 500px)').matches) return
  if (!props.disabled) emit('submit')
}
function setValue(index: number, value: string) {
  if (props.disabled) return
  const values = [...parts.value.values]; values[index] = value
  emit('update:modelValue', encodeAiCoachAnswer(props.question, values, parts.value.reason))
}
function setReason(reason: string) { if (!props.disabled) emit('update:modelValue', encodeAiCoachAnswer(props.question, parts.value.values, reason)) }
</script>
<style scoped>
.coach-card-answer,.blank-fields{display:grid;gap:12px;min-width:0}.blank-fields label,.reason-field{display:grid;gap:6px;min-width:0}.blank-fields label>span,.reason-field>span{font-size:13px;color:var(--color-text-secondary)}
:deep(.el-input__wrapper){padding:0;background:var(--color-bg-card);box-shadow:none}
:deep(.el-input__inner),:deep(.el-textarea__inner){box-sizing:border-box;width:100%;min-width:0;min-height:44px;padding:10px;border:1px solid var(--color-control-border);border-radius:8px;color:var(--color-text-primary);background:var(--color-bg-card);font:inherit}
:deep(.el-textarea__inner){resize:vertical}
:deep(.el-input__inner:focus-visible),:deep(.el-textarea__inner:focus-visible){outline:2px solid var(--color-focus-ring);outline-offset:2px}
</style>
