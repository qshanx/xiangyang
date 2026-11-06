<template>
  <section class="whole-page-review" aria-label="整页题目核对">
    <p class="model-verdict">模型初判：{{ verdictLabel(candidate.review?.model.verdict) }}。请对照整页原图核对。</p>
    <div v-if="!editing" class="question-preview" role="region" aria-label="题目内容" tabindex="0">
      <div class="rich-question" v-html="renderRichMarkdown(previewTitle)" />
      <div v-for="option in card.options" :key="option.label" class="option"><b>{{ option.label }}</b><span v-html="renderRichInline(option.content)" /></div>
      <p>原作答：<span v-if="card.userAnswer.trim()" v-html="renderRichInline(card.userAnswer)" /><span v-else>未识别到，请核对或补录</span></p>
      <p>当前判定：{{ verdictLabel(assessment.verdict) }}</p>
      <p>参考答案：<span v-if="assessment.correctAnswer.trim()" v-html="renderRichInline(assessment.correctAnswer)" /><span v-else>待核对</span></p>
      <div v-if="assessment.analysis.trim()" class="rich-question" v-html="renderRichMarkdown(assessment.analysis)" />
    </div>
    <div v-else class="review-fields">
      <label>题干<ElInput :model-value="card.title" type="textarea" :rows="3" :maxlength="16000" :disabled="locked" @update:model-value="editCard('title', $event)" /></label>
      <label>学科<ElInput :model-value="card.subject || ''" :maxlength="80" :disabled="locked" @update:model-value="card.subject = $event || null" /></label>
      <label>题型<ElSelect :model-value="card.type" :disabled="locked" @update:model-value="editCard('type', String($event))"><ElOption value="single_choice" label="单选题" /><ElOption value="multiple_choice" label="多选题" /><ElOption value="fill_blank" label="填空题" /><ElOption value="short_answer" label="简答题" /><ElOption value="true_false" label="判断题" /></ElSelect></label>
      <div v-for="(option, index) in card.options" :key="index" class="option-fields"><ElInput :model-value="option.label" aria-label="选项标记" :maxlength="10" :disabled="locked" @update:model-value="editOption(index, 'label', $event)" /><ElInput :model-value="option.content" :aria-label="`选项 ${option.label} 内容`" :maxlength="4000" :disabled="locked" @update:model-value="editOption(index, 'content', $event)" /><ElButton native-type="button" :disabled="locked" :aria-label="`删除选项 ${option.label}`" @click="removeOption(index)">删除</ElButton></div>
      <ElButton v-if="['single_choice','multiple_choice'].includes(card.type)" native-type="button" :disabled="locked || card.options.length >= 8" @click="addOption">添加选项</ElButton>
      <label>原作答<ElInput :model-value="card.userAnswer" type="textarea" :rows="2" :maxlength="8000" :disabled="locked" @update:model-value="editCard('userAnswer', $event)" /></label>
      <p v-if="sourceChanged" class="review-hint" role="status">题面或原作答已修改，请重新填写并核对参考答案与判定。</p>
      <label>核对判定<ElSelect v-model="assessment.verdict" data-testid="photo-review-verdict" :disabled="locked"><ElOption value="pending" label="待判断" /><ElOption value="wrong" label="答错" /><ElOption value="correct" label="答对" /></ElSelect></label>
      <label>参考答案<ElInput v-model="assessment.correctAnswer" type="textarea" :rows="2" :maxlength="4000" :disabled="locked" /></label>
      <label>解题说明<ElInput v-model="assessment.analysis" type="textarea" :rows="3" :maxlength="8000" :disabled="locked" /></label>
    </div>
    <p v-if="editing && !validCard" role="alert">请补全题干和选项后保存。</p>
    <div v-if="!readonly" class="review-actions">
      <ElButton v-if="!editing" native-type="button" :disabled="busy" @click="editing = true">修改</ElButton>
      <template v-else>
        <ElButton native-type="button" :disabled="locked || !validCard" @click="save">保存修改</ElButton>
        <ElButton native-type="button" :disabled="busy" @click="cancelEdit">取消</ElButton>
      </template>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElButton, ElInput, ElOption, ElSelect } from 'element-plus'
import { renderRichInline, renderRichMarkdown } from '@/utils/richMarkdown'
import { decodePhotoReviewCard, validPhotoChoiceOptions, type CandidateView, type EditableCard, type PhotoAssessment, type PhotoReviewCommand } from '@/modules/photo-study'
const props = defineProps<{ candidate: CandidateView; busy: boolean; readonly: boolean; editRequest?: number }>()
const emit = defineEmits<{ review: [string, EditableCard, PhotoAssessment, PhotoReviewCommand['decision']]; dirty: [boolean] }>()
const copyCard = () => structuredClone({ ...props.candidate.card!, options: props.candidate.card!.options.map(option => ({ ...option })) })
const card = ref<EditableCard>(copyCard()), assessment = ref<PhotoAssessment>({ ...props.candidate.review!.current })
const editing = ref(false), sourceChanged = ref(false)
const locked = computed(() => props.busy || props.readonly)
watch(() => props.editRequest, value => { if (value && !locked.value) editing.value = true }, { immediate: true })
// Suppress only an exact trailing copy of all structured options; keep source/edit text intact.
const previewTitle = computed(() => {
  if (!card.value.options.length || !validPhotoChoiceOptions(card.value.options)) return card.value.title
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  const options = card.value.options.map(option => `${escape(option.label)}\\s*[.．、:：)）]\\s*${escape(option.content.trim())}`).join('\\s*')
  const repeated = new RegExp(`(?:^|\\s)${options}\\s*$`, 'u').exec(card.value.title)
  return repeated ? card.value.title.slice(0, repeated.index).trimEnd() : card.value.title
})
const validCard = computed(() => !!decodePhotoReviewCard(card.value) && validPhotoChoiceOptions(card.value.options) && (!['single_choice', 'multiple_choice'].includes(card.value.type) || card.value.options.length >= 2))
const dirty = computed(() => JSON.stringify(card.value) !== JSON.stringify(props.candidate.card) || JSON.stringify(assessment.value) !== JSON.stringify(props.candidate.review!.current))
function verdictLabel(value: string | undefined) { return value === 'wrong' ? '答错' : value === 'correct' ? '答对' : '待判断' }
function invalidateAssessment() { assessment.value = { verdict: 'pending', correctAnswer: '', analysis: '' }; sourceChanged.value = true }
function editCard(key: 'title' | 'userAnswer' | 'type', value: string) { if (locked.value || card.value[key] === value) return; card.value[key] = value; invalidateAssessment() }
function editOption(index: number, key: 'label' | 'content', value: string) { if (locked.value || card.value.options[index][key] === value) return; card.value.options[index][key] = value; invalidateAssessment() }
function addOption() { if (locked.value || card.value.options.length >= 8) return; card.value.options.push({ label: String.fromCharCode(65 + card.value.options.length), content: '' }); invalidateAssessment() }
function removeOption(index: number) { if (locked.value) return; card.value.options.splice(index, 1); invalidateAssessment() }
function save() {
  if (locked.value || !validCard.value) return
  if (!dirty.value) { editing.value = false; return }
  emit('review', props.candidate.id, JSON.parse(JSON.stringify(card.value)), { ...assessment.value }, 'pending')
}
function cancelEdit() {
  card.value = copyCard(); assessment.value = { ...props.candidate.review!.current }
  sourceChanged.value = false; editing.value = false
}
watch([() => props.candidate.id, () => props.candidate.revision], () => { card.value = copyCard(); assessment.value = { ...props.candidate.review!.current }; sourceChanged.value = false; editing.value = false })
watch(dirty, value => emit('dirty', value), { immediate: true })
</script>
<style scoped>
.whole-page-review,.question-preview,.review-fields,.review-fields label{display:grid;gap:10px;min-width:0}.whole-page-review p{margin:0;line-height:1.65;overflow-wrap:anywhere}.model-verdict,.review-hint{color:var(--color-text-secondary)}.review-guidance{color:var(--color-text-primary)}.rich-question{min-width:0;max-width:100%;overflow-wrap:anywhere;overflow-x:auto;line-height:1.7}.option{display:flex;gap:10px;min-width:0}.option>span{min-width:0;overflow-wrap:anywhere}.review-fields :deep(.el-input__wrapper),.review-fields :deep(.el-select__wrapper){min-height:44px;box-sizing:border-box}.review-fields :deep(.el-textarea__inner){min-height:44px;font:inherit;resize:vertical}.review-fields :deep(.el-input__inner),.review-fields :deep(.el-select__input){font:inherit}.review-fields .el-input,.review-fields .el-select{width:100%;min-width:0}.option-fields{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:8px;align-items:center}.option-fields button{white-space:nowrap}.review-actions{display:flex;flex-wrap:wrap;gap:8px}.review-actions button,.review-fields button{min-height:44px;height:auto;margin:0;white-space:normal;padding:8px 12px;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card);color:var(--color-text-primary);font:inherit;cursor:pointer}.review-actions button:disabled,.review-fields button:disabled{opacity:.5;cursor:not-allowed}.review-decision{font-weight:600;color:var(--color-secondary-dark)}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}@media(max-width:480px){.review-actions button,.review-fields button{flex:1 1 130px}.whole-page-review{font-size:16px}}
</style>
