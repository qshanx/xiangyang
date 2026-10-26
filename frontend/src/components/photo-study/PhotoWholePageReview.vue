<template>
  <section class="whole-page-review" aria-label="整页题目核对">
    <p class="model-verdict">模型初判：{{ verdictLabel(candidate.review?.model.verdict) }}。请对照整页原图核对。</p>
    <div v-if="!editing" class="question-preview">
      <div class="rich-question" v-html="renderRichMarkdown(card.title)" />
      <div v-for="option in card.options" :key="option.label" class="option"><b>{{ option.label }}</b><span v-html="renderRichInline(option.content)" /></div>
      <p>原作答：<span v-if="card.userAnswer.trim()" v-html="renderRichInline(card.userAnswer)" /><span v-else>未识别到，请核对或补录</span></p>
      <p>当前判定：{{ verdictLabel(assessment.verdict) }}</p>
      <p>参考答案：<span v-if="assessment.correctAnswer.trim()" v-html="renderRichInline(assessment.correctAnswer)" /><span v-else>待核对</span></p>
      <div v-if="assessment.analysis.trim()" class="rich-question" v-html="renderRichMarkdown(assessment.analysis)" />
    </div>
    <div v-else class="review-fields">
      <label>题干<textarea :value="card.title" rows="3" :disabled="locked" @input="editCard('title', ($event.target as HTMLTextAreaElement).value)" /></label>
      <label>学科<input v-model="card.subject" :disabled="locked" /></label>
      <label>题型<select :value="card.type" :disabled="locked" @change="editCard('type', ($event.target as HTMLSelectElement).value)"><option value="single_choice">单选题</option><option value="multiple_choice">多选题</option><option value="fill_blank">填空题</option><option value="short_answer">简答题</option><option value="true_false">判断题</option></select></label>
      <div v-for="(option, index) in card.options" :key="index" class="option-fields"><label>选项标记<input :value="option.label" :disabled="locked" @input="editOption(index, 'label', ($event.target as HTMLInputElement).value)" /></label><label>选项内容<input :value="option.content" :disabled="locked" @input="editOption(index, 'content', ($event.target as HTMLInputElement).value)" /></label><button type="button" :disabled="locked" @click="removeOption(index)">删除选项 {{ option.label }}</button></div>
      <button v-if="['single_choice','multiple_choice'].includes(card.type)" type="button" :disabled="locked || card.options.length >= 8" @click="addOption">添加选项</button>
      <label>原作答<textarea :value="card.userAnswer" rows="2" :disabled="locked" @input="editCard('userAnswer', ($event.target as HTMLTextAreaElement).value)" /></label>
      <p v-if="sourceChanged" class="review-hint" role="status">题面或原作答已修改，请重新填写并核对参考答案与判定。</p>
      <label>核对判定<select v-model="assessment.verdict" :disabled="locked"><option value="pending">待判断</option><option value="wrong">答错</option><option value="correct">答对</option></select></label>
      <label>参考答案<textarea v-model="assessment.correctAnswer" rows="2" :disabled="locked" /></label>
      <label>解题说明<textarea v-model="assessment.analysis" rows="3" :disabled="locked" /></label>
    </div>
    <p class="review-decision" role="status">{{ decisionLabel }}</p>
    <div v-if="!readonly" class="review-actions">
      <button type="button" :disabled="busy" @click="editing = !editing">{{ editing ? '收起编辑' : '修改题目与判定' }}</button>
      <button type="button" :disabled="locked || !canCollect" @click="confirm('collect')">确认错题，准备收录</button>
      <button type="button" :disabled="locked || !validCard || assessment.verdict !== 'correct'" @click="confirm('correct')">确认判对</button>
      <button type="button" :disabled="locked || !validCard" @click="confirm('excluded')">本次不收录</button>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { renderRichInline, renderRichMarkdown } from '@/utils/richMarkdown'
import { decodePhotoReviewCard, type CandidateView, type EditableCard, type PhotoAssessment, type PhotoReviewCommand } from '@/modules/photo-study'
const props = defineProps<{ candidate: CandidateView; busy: boolean; readonly: boolean }>()
const emit = defineEmits<{ review: [string, EditableCard, PhotoAssessment, PhotoReviewCommand['decision']]; dirty: [boolean] }>()
const copyCard = () => structuredClone({ ...props.candidate.card!, options: props.candidate.card!.options.map(option => ({ ...option })) })
const card = ref<EditableCard>(copyCard()), assessment = ref<PhotoAssessment>({ ...props.candidate.review!.current })
const editing = ref(false), sourceChanged = ref(false)
const locked = computed(() => props.busy || props.readonly)
const validCard = computed(() => !!decodePhotoReviewCard(card.value) && new Set(card.value.options.map(option => option.label.trim())).size === card.value.options.length && (!['single_choice', 'multiple_choice'].includes(card.value.type) || card.value.options.length >= 2))
const canCollect = computed(() => validCard.value && assessment.value.verdict === 'wrong' && !!card.value.userAnswer.trim() && !!assessment.value.correctAnswer.trim() && !!assessment.value.analysis.trim())
const dirty = computed(() => JSON.stringify(card.value) !== JSON.stringify(props.candidate.card) || JSON.stringify(assessment.value) !== JSON.stringify(props.candidate.review!.current))
const decisionLabel = computed(() => props.candidate.status === 'collected' ? '已收录' : ({ pending: '尚未确认', collect: '已确认，待提交收录', correct: '已确认判对', excluded: '已确认本次不收录' })[props.candidate.review!.decision])
function verdictLabel(value: string | undefined) { return value === 'wrong' ? '答错' : value === 'correct' ? '答对' : '待判断' }
function invalidateAssessment() { assessment.value = { verdict: 'pending', correctAnswer: '', analysis: '' }; sourceChanged.value = true }
function editCard(key: 'title' | 'userAnswer' | 'type', value: string) { if (locked.value || card.value[key] === value) return; card.value[key] = value; invalidateAssessment() }
function editOption(index: number, key: 'label' | 'content', value: string) { if (locked.value || card.value.options[index][key] === value) return; card.value.options[index][key] = value; invalidateAssessment() }
function addOption() { if (locked.value || card.value.options.length >= 8) return; card.value.options.push({ label: String.fromCharCode(65 + card.value.options.length), content: '' }); invalidateAssessment() }
function removeOption(index: number) { if (locked.value) return; card.value.options.splice(index, 1); invalidateAssessment() }
function confirm(decision: PhotoReviewCommand['decision']) {
  if (locked.value || !validCard.value || decision === 'collect' && !canCollect.value || decision === 'correct' && assessment.value.verdict !== 'correct') return
  emit('review', props.candidate.id, JSON.parse(JSON.stringify(card.value)), { ...assessment.value }, decision)
}
watch(() => [props.candidate.id, props.candidate.revision], () => { card.value = copyCard(); assessment.value = { ...props.candidate.review!.current }; sourceChanged.value = false })
watch(dirty, value => emit('dirty', value), { immediate: true })
</script>
<style scoped>
.whole-page-review,.question-preview,.review-fields,.review-fields label{display:grid;gap:10px;min-width:0}.whole-page-review p{margin:0;line-height:1.65;overflow-wrap:anywhere}.model-verdict,.review-hint{color:var(--color-text-secondary)}.rich-question{min-width:0;max-width:100%;overflow-wrap:anywhere;overflow-x:auto;line-height:1.7}.option{display:flex;gap:10px;min-width:0}.option>span{min-width:0;overflow-wrap:anywhere}.review-fields input,.review-fields textarea,.review-fields select{box-sizing:border-box;width:100%;min-height:44px;padding:8px;border:1px solid var(--color-control-border);border-radius:8px;font:inherit;background:var(--color-bg-card);color:var(--color-text-primary)}.review-fields textarea{resize:vertical}.option-fields{display:grid;grid-template-columns:70px minmax(0,1fr);gap:8px}.review-actions{display:flex;flex-wrap:wrap;gap:8px}.review-actions button,.review-fields button{min-height:44px;padding:8px 12px;border:1px solid var(--color-control-border);border-radius:10px;background:var(--color-bg-card);color:var(--color-text-primary);font:inherit;cursor:pointer}.review-actions button:disabled,.review-fields button:disabled{opacity:.5;cursor:not-allowed}.review-decision{font-weight:600;color:var(--color-secondary-dark)}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}@media(max-width:480px){.review-actions button,.review-fields button{flex:1 1 130px}.whole-page-review{font-size:16px}}
</style>
