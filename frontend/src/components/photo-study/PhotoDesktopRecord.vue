<template>
  <section class="desktop-record" aria-label="识别结果">
    <header><h2>识别结果</h2><span><slot name="progress" /> 已识别 {{ questions.length }} 题</span></header>
    <div v-if="questions.length" class="summary" aria-label="批改概况">
      <span>正确 {{ counts.correct }}</span><span>错误 {{ counts.wrong }}</span><span>未判断 {{ counts.pending }}</span>
    </div>
    <nav v-if="questions.length" aria-label="切换题目">
      <button v-for="(item, index) in questions" :key="item.id" type="button" :disabled="!!editing && item.id !== candidateId"
        :aria-pressed="item.id === candidateId" :aria-label="`第 ${index + 1} 题`" :title="verdict(item)"
        :data-verdict="item.review?.current.verdict || 'pending'" @click="selectQuestion(item.id)">{{ index + 1 }}</button>
    </nav>
    <div v-if="previousQuestions.length" class="previous-questions" aria-label="此前编辑的题">
      <button type="button" :aria-expanded="showPrevious" :disabled="!!editing" @click="showPrevious = !showPrevious">{{ learning ? '此前学习的题' : '此前编辑的题' }} {{ previousQuestions.length }} 道</button>
      <p v-if="showPrevious">{{ learning ? '这些题可继续原来的学习。' : '这些题不属于当前识别结果，可继续查看或录入。' }}</p>
      <button v-for="(item, previousIndex) in showPrevious ? previousQuestions : []" :key="item.id" type="button" :disabled="!!editing && item.id !== candidateId" :aria-pressed="item.id === candidateId" @click="$emit('select', item.id)">第 {{ item.source?.questionNo || previousIndex + 1 }} 题</button>
    </div>
    <article v-if="current?.card" class="card" :key="current.id">
      <div class="card-head"><div><strong>{{ isPrevious ? (learning ? '此前学习 · ' : '此前编辑 · ') : '' }}第 {{ isPrevious ? current.source?.questionNo || previousIndex + 1 : index + 1 }} 题</strong><span class="kind">{{ typeName(current.card.type) }}</span></div><button v-if="!learning" class="record" type="button" :disabled="!!current.savedQuestionId || !!current.wrongQuestionId || !!saving || !!editing" @click="$emit('record', current.id)">{{ current.savedQuestionId || current.wrongQuestionId ? '已录入' : saving === current.id ? '处理中…' : saving ? '请稍候' : '录入' }}</button></div>
      <p v-if="!learning && current.possibleDuplicate" class="duplicate-hint" role="status">可能与已录入题重复，请对照原图</p>
      <div class="title" v-html="renderRichInline(photoCardDisplayTitle(current.card.title, current.card.options))" />
      <div v-for="option in current.card.options" :key="option.label" class="option"><b>{{ option.label }}.</b><span v-html="renderRichInline(option.content)" /></div>
      <figure v-if="current.recognitionEvidence?.hasVisualMaterial === true && imageUrl && sourceView" class="source-image">
        <svg :viewBox="sourceView" role="img" aria-label="原题截图" preserveAspectRatio="xMidYMid meet"><image :href="imageUrl" :width="sourcePage?.width" :height="sourcePage?.height" /></svg>
        <figcaption>{{ sourceRegions.length ? '原题截图，请对照左侧原图' : '原题图片' }}</figcaption>
      </figure>
      <div class="answer">
        <span :class="{ 'linked-answer': learning && linkedPages.some(item => item.role === 'answer') }">原作答 <b v-if="learning && current.card.userAnswer" v-html="renderRichInline(current.card.userAnswer)" /><b v-else>{{ current.card.userAnswer || '未识别' }}</b></span>
        <span>参考答案 <b>{{ current.review?.current.correctAnswer || '暂未识别' }}</b></span>
        <span class="verdict">{{ verdict(current) }}</span>
        <button v-if="!learning && !editing" type="button" class="edit" :disabled="!!current.sessionId || !!saving || editBlocked" @click="startEdit">修改作答</button>
        <button v-if="canEditQuestion && !editing" type="button" class="edit" :disabled="!!saving || editBlocked" @click="startQuestionEdit">修改题目</button>
      </div>
      <form v-if="editing === 'answer'" class="edit-form" @submit.prevent="saveEdit"><label>原作答 <input v-model="draftAnswer" maxlength="8000" /></label><button type="submit" :disabled="!!saving">{{ saving === current.id ? '保存中…' : '保存修改' }}</button><button type="button" :disabled="!!saving" @click="editing = null">取消</button><p>请先保存或取消修改，再切题或录入。</p></form>
      <form v-if="editing === 'question'" class="edit-form" aria-label="修改题目" @submit.prevent="saveQuestionEdit">
        <label class="question-editor-title">题干 <textarea v-model="draftTitle" required maxlength="16000" :disabled="!!saving" /></label>
        <template v-if="canEditOptions">
          <div v-for="(option, optionIndex) in draftOptions" :key="optionIndex" class="option-editor-row">
            <label>序号 <input v-model.trim="option.label" maxlength="10" :disabled="!!saving" :aria-label="`第 ${optionIndex + 1} 项序号`" /></label>
            <label>选项内容 <textarea v-model.trim="option.content" maxlength="4000" :disabled="!!saving" :aria-label="`第 ${optionIndex + 1} 项内容`" /></label>
            <button type="button" :disabled="!!saving" :aria-label="`删除第 ${optionIndex + 1} 项`" @click="draftOptions.splice(optionIndex, 1)">删除</button>
          </div>
          <button type="button" :disabled="!!saving || draftOptions.length >= 8" @click="draftOptions.push({ label: '', content: '' })">添加选项</button>
        </template>
        <button type="submit" :disabled="!!saving">{{ saving === current.id ? '保存中…' : '保存修改' }}</button>
        <button type="button" :disabled="!!saving" @click="editing = null">取消</button>
        <p v-if="questionError" role="alert">{{ questionError }}</p>
      </form>
      <div v-if="learning && linkedPages.length" class="linked-source">
        <p>已关联跨页材料</p>
        <div class="linked-pages"><button v-for="item in linkedPages" :key="item.pageId + item.role" type="button" @click="$emit('preview-page', item.pageId)">第 {{ item.order + 1 }} 页{{ item.role === 'material' ? '配图' : '作答' }}</button></div>
      </div>
      <div v-if="learning" class="learning-action">
        <p v-if="current.coachingCompleted" class="learning-completed">本题已完成</p>
        <button v-if="current.sessionId || photoWholePageStudyReady(current, batch)" class="start-learning" type="button" :disabled="learningBusy" @click="$emit('learn', current.id, !!current.sessionId)">{{ current.coachingCompleted ? '查看学习记录' : current.sessionId ? '继续学习' : '开始学习' }}</button>
        <p v-else-if="!running" role="alert">{{ current.error || current.recognitionEvidence?.missing.join('；') || '题面尚未完整识别' }}。请补拍或重新识别。</p>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
    </article>
    <div v-else class="empty" role="status">题目会显示在这里</div>
  </section>
</template>
<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { renderRichInline } from '@/utils/richMarkdown'
import { photoCardDisplayTitle } from '@/modules/photo-study-display'
import { photoWholePageStudyReady, photoQuestionEditMatches, samePhotoChoiceOptions, validPhotoChoiceOptions, type BatchView, type CandidateView, type EditableCard, type PhotoQuestionEdit } from '@/modules/photo-study'
const props = defineProps<{ batch: BatchView; candidateId: string | null; pageId: string | null; imageUrl?: string; saving: string | null; error: string; running: boolean; learning?: boolean; learningBusy?: boolean; editBlocked?: boolean }>()
const emit = defineEmits<{ (event: 'preview-page', id: string): void; (event: 'select', id: string): void; (event: 'learn', id: string, resume: boolean): void; (event: 'record', id: string): void; (event: 'edit', id: string, answer: string): void; (event: 'edit-question', id: string, edit: PhotoQuestionEdit, revision: number): void; (event: 'dirty-state', dirty: boolean): void }>()
const questions = computed(() => {
  const page = props.batch.pages.find(item => item.id === props.pageId)
  const visible = page?.agent?.visibleCandidateIds
  return props.batch.candidates.filter(item => item.source?.kind === 'whole_page' && item.source.pageId === props.pageId && !!item.card && (props.batch.contractVersion !== 3 || !!visible?.includes(item.id)))
})
const previousQuestions = computed(() => props.batch.contractVersion === 3 ? props.batch.candidates.filter(item => item.source?.kind === 'whole_page' && item.source.pageId === props.pageId && (props.learning ? !!item.sessionId : item.recognitionEvidence?.source === 'user' && (!item.savedQuestionId && !item.wrongQuestionId || item.id === props.candidateId)) && !!item.card && !questions.value.some(visible => visible.id === item.id)) : [])
const showPrevious = ref(!!props.learning && previousQuestions.value.some(item => item.id === props.candidateId))
function selectQuestion(id: string) { showPrevious.value = false; emit('select', id) }
watch([questions, previousQuestions, showPrevious], ([items, previous, showing]) => { if (items.length && !items.some(item => item.id === props.candidateId) && !(showing && previous.some(item => item.id === props.candidateId))) emit('select', items[0].id) }, { immediate: true })
const index = computed(() => questions.value.findIndex(item => item.id === props.candidateId))
const previousIndex = computed(() => previousQuestions.value.findIndex(item => item.id === props.candidateId))
const isPrevious = computed(() => index.value < 0 && previousIndex.value >= 0)
const current = computed(() => questions.value[index.value] || (showPrevious.value ? previousQuestions.value[previousIndex.value] : null) || null)
const linkedPages = computed(() => (current.value?.regions || []).flatMap(region => {
  if (region.pageId === current.value?.source?.pageId || (region.role !== 'material' && region.role !== 'answer')) return []
  const page = props.batch.pages.find(page => page.id === region.pageId)
  return page ? [{ pageId: page.id, order: page.order, role: region.role }] : []
}))
const sourcePage = computed(() => props.batch.pages.find(item => item.id === props.pageId))
const sourceRegions = computed(() => {
  const item = current.value
  const regions = item?.savedQuestionId ? item.displayRegions : sourcePage.value?.agent?.questionFrames?.find(frame => frame.candidateId === item?.id)?.regions
  return (regions || []).filter(region => region.pageId === props.pageId)
})
const sourceView = computed(() => {
  const page = sourcePage.value
  if (!page || !page.width || !page.height) return ''
  const rects = sourceRegions.value.map(item => item.rect)
  if (!rects.length) return ''
  const left = Math.max(0, Math.min(...rects.map(rect => rect.x)) - 12)
  const top = Math.max(0, Math.min(...rects.map(rect => rect.y)) - 12)
  const right = Math.min(page.width, Math.max(...rects.map(rect => rect.x + rect.width)) + 12)
  const bottom = Math.min(page.height, Math.max(...rects.map(rect => rect.y + rect.height)) + 12)
  return `${left} ${top} ${right - left} ${bottom - top}`
})
const editing = ref<'answer' | 'question' | null>(null)
const draftAnswer = ref('')
const draftTitle = ref('')
const draftOptions = ref<EditableCard['options']>([])
const questionError = ref('')
let questionBase: { rawTitle: string; displayedTitle: string; options: EditableCard['options']; revision: number } | undefined
let submittedQuestion: { edit: PhotoQuestionEdit; title: string; options: EditableCard['options'] } | undefined
const canEditQuestion = computed(() => {
  const item = current.value
  return !props.learning && props.batch.mode === 'collect' && props.batch.contractVersion === 3 && props.batch.status === 'draft'
    && !!item?.card && !!item.review && item.status !== 'collected'
    && item.review.decision !== 'excluded' && !item.savedQuestionId && !item.wrongQuestionId && !item.sessionId
})
const canEditOptions = computed(() => ['single_choice', 'multiple_choice'].includes(current.value?.card?.type || ''))
function startEdit() {
  if (props.editBlocked) return
  draftAnswer.value = current.value?.card?.userAnswer || ''
  editing.value = 'answer'
}
function saveEdit() { if (!current.value || props.saving) return; if (draftAnswer.value === (current.value.card?.userAnswer || '')) { editing.value = null; return }; emit('edit', current.value.id, draftAnswer.value) }
function startQuestionEdit() {
  const item = current.value
  if (!item?.card || !canEditQuestion.value || props.editBlocked) return
  questionBase = questionSnapshot(item.card, item.revision)
  const { displayedTitle, options } = questionBase
  draftTitle.value = displayedTitle
  draftOptions.value = options.map(option => ({ ...option }))
  submittedQuestion = undefined
  questionError.value = ''
  editing.value = 'question'
}
function questionSnapshot(card: EditableCard, revision: number) {
  return { rawTitle: card.title, displayedTitle: photoCardDisplayTitle(card.title, card.options), options: card.options, revision }
}
function saveQuestionEdit() {
  if (!current.value || !questionBase || props.saving || props.editBlocked || !canEditQuestion.value) return
  const title = draftTitle.value.trim()
  if (!title) {
    questionError.value = '请填写题干。'
    return
  }
  const options = draftOptions.value
  const optionsChanged = !samePhotoChoiceOptions(questionBase.options, options)
  if (optionsChanged && (options.length < 2 || !validPhotoChoiceOptions(options))) {
    questionError.value = '请填写 2 到 8 个标签不同且内容完整的选项。'
    return
  }
  const edit: PhotoQuestionEdit = {}
  if (title !== questionBase.displayedTitle.trim() || optionsChanged && questionBase.displayedTitle !== questionBase.rawTitle) edit.title = title
  if (optionsChanged) edit.options = options.map(option => ({ ...option }))
  if (edit.title === undefined && edit.options === undefined) {
    editing.value = null
    return
  }
  questionError.value = ''
  submittedQuestion = { edit, title, options: options.map(option => ({ ...option })) }
  emit('edit-question', current.value.id, edit, questionBase.revision)
}
watch([draftTitle, draftOptions], () => { questionError.value = '' }, { deep: true })
watch(editing, value => emit('dirty-state', value !== null), { flush: 'sync' })
onUnmounted(() => emit('dirty-state', false))
watch(() => current.value?.id, () => { editing.value = null })
watch(() => current.value?.card?.userAnswer, value => { if (editing.value === 'answer' && value === draftAnswer.value) editing.value = null })
watch(() => current.value?.revision, () => {
  const item = current.value
  const submitted = submittedQuestion
  const base = questionBase
  if (editing.value !== 'question' || !base || !submitted || !item?.card || !photoQuestionEditMatches(item.card, submitted.edit)) return
  submittedQuestion = undefined
  if (draftTitle.value.trim() === submitted.title && samePhotoChoiceOptions(draftOptions.value, submitted.options)) {
    editing.value = null
    return
  }
  const savedQuestion = { title: submitted.edit.title ?? base.rawTitle, options: submitted.edit.options ?? base.options }
  if (photoQuestionEditMatches(item.card, savedQuestion)) {
    questionBase = questionSnapshot(item.card, item.revision)
  } else {
    questionError.value = '题目内容也已更新。请保留新输入，重新核对后再修改。'
  }
})
const counts = computed(() => { const result = { correct: 0, wrong: 0, pending: 0 }; for (const item of questions.value) { const value = item.review?.current.verdict || 'pending'; result[value]++ }; return result })
function verdict(item: CandidateView) { const value = item.review?.current.verdict; return value === 'correct' ? '回答正确' : value === 'wrong' ? '回答错误' : item.recognitionEvidence?.answerStatus === 'blank' ? '未识别到作答' : '暂无法判断' }
function typeName(type: string) { return ({ single_choice: '单选题', multiple_choice: '多选题', fill_blank: '填空题', short_answer: '解答题', true_false: '判断题' } as Record<string,string>)[type] || '题目' }
</script>
<style scoped>
.desktop-record{min-width:0;display:flex;flex-direction:column;gap:12px}header,.card-head{display:flex;align-items:center;justify-content:space-between;gap:12px}h2{font-size:18px;margin:0}header span,.summary{font-size:13px;color:var(--color-text-secondary)}.summary{display:flex;gap:8px;flex-wrap:wrap}.summary span,.kind{background:var(--color-bg-secondary);border-radius:6px;padding:5px 9px}nav{display:flex;gap:7px;flex-wrap:wrap}button{font:inherit;cursor:pointer;border:1px solid var(--color-control-border);background:var(--color-bg-card);color:var(--color-text-primary)}.card{background:var(--color-bg-card);border:1px solid var(--color-border);border-radius:12px;padding:18px;overflow:auto;max-height:calc(100vh - 320px);line-height:1.7}.card-head{margin-bottom:16px}.card-head strong{color:var(--color-secondary-dark)}.kind{margin-left:8px;font-size:12px;color:var(--color-text-secondary)}.record{padding:8px 16px;border-radius:9px}.record:disabled{opacity:.6;cursor:default}.title,.option{overflow-wrap:anywhere}.option{display:flex;gap:8px;margin-top:9px}.answer{display:flex;gap:12px 18px;flex-wrap:wrap;border-top:1px solid var(--color-border);margin-top:16px;padding-top:14px;font-size:14px;color:var(--color-text-secondary)}.answer b{color:var(--color-text-primary)}.verdict{color:var(--color-secondary-dark)}.edit{border:0;background:transparent;color:var(--color-secondary-dark);padding:2px 4px}.edit-form{display:flex;align-items:end;gap:8px;flex-wrap:wrap;margin-top:12px}.edit-form label{display:grid;gap:4px;flex:1;min-width:120px}.edit-form input{font:inherit;min-height:38px;border:1px solid var(--color-control-border);border-radius:8px;padding:6px 9px}.edit-form button{padding:7px 10px;border-radius:8px}.empty{padding:60px 20px;text-align:center;color:var(--color-text-secondary)}[role=alert]{color:var(--el-color-danger)}button:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}

.option-editor-row{display:grid;grid-template-columns:72px minmax(0,1fr) auto;gap:8px;align-items:end;width:100%}
.option-editor-row label{min-width:0}.option-editor-row input,.option-editor-row textarea{box-sizing:border-box;width:100%}
.edit-form .question-editor-title{flex-basis:100%}.question-editor-title textarea,.option-editor-row textarea{min-height:54px;resize:vertical;font:inherit;border:1px solid var(--color-control-border);border-radius:8px;padding:6px 9px}
.previous-questions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px}.previous-questions button{border-radius:8px;padding:6px 10px}.previous-questions button[aria-pressed=true]{background:var(--color-bg-secondary);font-weight:700}.previous-questions p{flex-basis:100%;margin:0;color:var(--color-text-secondary)}
.source-image{margin:14px 0 0}.source-image svg{display:block;width:100%;max-height:320px}.source-image figcaption{font-size:12px;color:var(--color-text-secondary);margin-top:4px}
.linked-source{margin-top:16px;border-top:1px solid var(--color-border);padding-top:12px}.linked-source p{margin:0 0 8px;font-weight:600}.linked-pages{display:flex;gap:8px;flex-wrap:wrap}.linked-pages button{min-height:36px;padding:4px 10px;border-radius:8px}.linked-answer{flex-basis:100%;white-space:pre-line}
nav button {
  box-sizing: border-box;
  width: 36px;
  height: 36px;
  padding: 0;
  border-radius: 50%;
  background: #fff;
}
nav button[data-verdict="correct"] { background: #326c38; color: #fff; }
nav button[data-verdict="wrong"] { background: #a83232; color: #fff; }
nav button[aria-pressed="true"] { border-width: 3px; }
.learning-action{margin-top:16px}.learning-completed{margin:0 0 8px;color:var(--color-secondary-dark);font-weight:600}.start-learning{min-height:44px;border:0;border-radius:999px;padding:8px 16px;background:var(--gradient-sun);color:var(--color-text-on-bright);font-weight:700}.start-learning:disabled{opacity:.6;cursor:default}
</style>
