<template>
  <section class="desktop-record" aria-label="识别结果">
    <header><h2>识别结果</h2><span><slot name="progress" /> 已识别 {{ questions.length }} 题</span></header>
    <p v-if="batchLimitReached" class="capacity-notice" role="status" aria-label="识别达到批次上限">本批已达 {{ batchQuestionLimit }} 题，选框内可能还有未识别的题。拖动左侧选框，只识别剩余部分。如需保留当前识别结果，请返回错题本，重新拍题新开一批再框选。</p>
    <div v-if="questions.length" class="summary" aria-label="批改概况">
      <span>正确 {{ counts.correct }}</span><span>错误 {{ counts.wrong }}</span><span>未判断 {{ counts.pending }}</span>
    </div>
    <nav v-if="questions.length" aria-label="切换题目">
      <button v-for="(item, index) in questions" :key="item.id" type="button" :disabled="(editing || confirming) && item.id !== candidateId"
        :aria-pressed="item.id === candidateId" :aria-label="`第 ${index + 1} 题`" :title="verdict(item)"
        :data-verdict="item.review?.current.verdict || 'pending'" @click="selectQuestion(item.id)">{{ index + 1 }}</button>
    </nav>
    <div v-if="previousQuestions.length" class="previous-questions" aria-label="此前编辑的题">
      <button type="button" :aria-expanded="showPrevious" :disabled="editing || confirming" @click="showPrevious = !showPrevious">{{ learning ? '此前学习的题' : '此前编辑的题' }} {{ previousQuestions.length }} 道</button>
      <p v-if="showPrevious">{{ learning ? '这些题可继续原来的学习。' : '这些题不属于当前识别结果，可继续查看或录入。' }}</p>
      <button v-for="(item, previousIndex) in showPrevious ? previousQuestions : []" :key="item.id" type="button" :disabled="(editing || confirming) && item.id !== candidateId" :aria-pressed="item.id === candidateId" @click="$emit('select', item.id)">第 {{ item.source?.questionNo || previousIndex + 1 }} 题</button>
    </div>
    <article v-if="current?.card" class="card" :key="current.id">
      <div class="card-head">
        <div><strong>{{ isPrevious ? (learning ? '此前学习 · ' : '此前编辑 · ') : '' }}第 {{ isPrevious ? current.source?.questionNo || previousIndex + 1 : index + 1 }} 题</strong><span class="kind">{{ typeName(current.card.type) }}</span></div>
        <div v-if="!learning" class="record-actions">
          <p v-if="current.savedQuestionId" class="record-subject" role="status">学科：{{ current.card.subject?.trim() || '未分类' }}</p>
          <template v-if="!current.savedQuestionId && !current.wrongQuestionId">
            <label v-if="canChooseNotebook" class="record-target">错题本
              <ElSelect model-value="" placeholder="总错题本" aria-label="选择录入的错题本" :teleported="false" :disabled="!!saving || targetSaving || editing || confirming" @change="chooseNotebook">
                <ElOption label="总错题本" value="" />
                <ElOption v-for="book in notebooks" :key="book.id" :label="book.name" :value="book.id" />
              </ElSelect>
            </label>
            <p v-else class="record-target">错题本：{{ recordNotebookName }}</p>
          </template>
          <button class="record" type="button" :disabled="!!current.savedQuestionId || !!current.wrongQuestionId || !!saving || targetSaving || editing || confirming || (current.revisionNeedsReview && running)" @click="requestRecord">{{ recordLabel }}</button>
        </div>
      </div>
      <p v-if="!learning && current.possibleDuplicate" class="duplicate-hint" role="status">可能与已录入题重复，请对照原图</p>
      <PhotoQuestionStem class="title" :text="photoCardDisplayTitle(current.card.title, current.card.options)" compact />
      <div v-for="option in current.card.options" :key="option.label" class="option"><b>{{ option.label }}.</b><span v-html="renderRichInline(option.content)" /></div>
      <figure v-if="current.recognitionEvidence?.hasVisualMaterial === true && imageUrl && sourceView" class="source-image">
        <svg :viewBox="sourceView" role="img" aria-label="原题截图" preserveAspectRatio="xMidYMid meet">
          <defs v-if="clipSource">
            <clipPath :id="sourceClipId">
              <rect v-for="(region, index) in sourceRegions" :key="index" v-bind="region.rect" />
            </clipPath>
          </defs>
          <image :href="imageUrl" :width="sourcePage?.width" :height="sourcePage?.height" :clip-path="clipSource ? `url(#${sourceClipId})` : undefined" />
        </svg>
        <figcaption>{{ sourceRegions.length ? '原题截图，请对照左侧原图' : '原题图片' }}</figcaption>
      </figure>
      <div class="answer">
        <span :class="{ 'linked-answer': learning && linkedPages.some(item => item.role === 'answer') }">原作答 <b v-if="learning && current.card.userAnswer" v-html="renderRichInline(current.card.userAnswer)" /><b v-else>{{ current.card.userAnswer || '未识别' }}</b></span>
        <span v-if="!current.revisionNeedsReview">参考答案 <b>{{ current.review?.current.correctAnswer || '暂未识别' }}</b></span>
        <span class="verdict">{{ verdict(current) }}</span>
        <button v-if="canEdit && !editing" type="button" class="edit" :disabled="!!saving || (protectedAnswer && running)" @click="startEdit">{{ protectedAnswer ? '纠正原作答' : '修改作答' }}</button>
      </div>
      <ol v-if="pendingParts.length" aria-label="原作答分问核对">
        <li v-for="part in pendingParts" :key="part.number">第 {{ part.number }} 小问：{{ part.message }}</li>
      </ol>
      <p v-if="showReferenceIssue" class="reference-issue" role="status">{{ current.error }}</p>
      <form v-if="editing" class="edit-form" @submit.prevent="saveEdit"><label>原作答 <input v-model="draftAnswer" maxlength="8000" :disabled="confirming || (protectedAnswer && !!saving)" /></label><button type="submit" :disabled="!!saving || confirming || (protectedAnswer && running)">{{ saving === current.id ? '保存中…' : '保存修改' }}</button><button type="button" :disabled="!!saving || confirming" @click="editing = false">取消</button><p>请先保存或取消修改，再切题或录入。</p></form>
      <div v-if="learning && linkedPages.length" class="linked-source">
        <p>已关联跨页材料</p>
        <div class="linked-pages"><button v-for="item in linkedPages" :key="item.pageId + item.role" type="button" @click="$emit('preview-page', item.pageId)">第 {{ item.order + 1 }} 页{{ item.role === 'material' ? '配图' : '作答' }}</button></div>
      </div>
      <div v-if="learning || (current.sessionId && (current.savedQuestionId || current.wrongQuestionId))" class="learning-action">
        <p v-if="current.coachingCompleted" class="learning-completed">本题已完成</p>
        <button v-if="canLearn" class="start-learning" type="button" :disabled="learningBusy" @click="$emit('learn', current.id, !!current.sessionId)">{{ current.coachingCompleted ? '查看学习记录' : current.sessionId ? '继续学习' : '开始学习' }}</button>
        <p v-else-if="!running" role="alert">{{ current.error || current.recognitionEvidence?.missing.join('；') || '题面尚未完整识别' }}。请补拍或重新识别。</p>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
    </article>
    <div v-else class="empty" role="status">题目会显示在这里</div>
  </section>
</template>
<script setup lang="ts">
import { computed, onUnmounted, ref, useId, watch } from 'vue'
import { ElMessageBox, ElOption, ElSelect } from 'element-plus'
import { renderRichInline } from '@/utils/richMarkdown'
import PhotoQuestionStem from './PhotoQuestionStem.vue'
import { pendingPhotoParts, photoCardDisplayTitle } from '@/modules/photo-study-display'
import { canCorrectRecordedPhotoAnswer, photoWholePageStudyReady, type BatchView, type CandidateView } from '@/modules/photo-study'
import type { WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'
const props = defineProps<{ batch: BatchView; candidateId: string | null; pageId: string | null; imageUrl?: string; saving: string | null; recordState?: 'unknown' | 'saved' | 'retry'; error: string; running: boolean; learning?: boolean; learningBusy?: boolean; notebooks?: WrongQuestionNotebook[]; targetSaving?: boolean; targetLocked?: boolean }>()
const emit = defineEmits<{ (event: 'preview-page', id: string): void; (event: 'select', id: string): void; (event: 'learn', id: string, resume: boolean): void; (event: 'record', id: string, confirmed: boolean, revision: number): void; (event: 'target', id: number): void; (event: 'edit', id: string, answer: string, confirmed: boolean, revision: number): void; (event: 'dirty-state', dirty: boolean): void }>()
const canChooseNotebook = computed(() => !props.targetLocked && !props.running && !props.batch.targetNotebookId && !!props.notebooks?.length
  && !props.batch.candidates.some(item => item.savedQuestionId || item.wrongQuestionId))
const recordNotebookName = computed(() => props.batch.targetNotebookId
  ? props.notebooks?.find(book => book.id === props.batch.targetNotebookId)?.name || '指定错题本'
  : '总错题本')
function chooseNotebook(id: string | number) {
  if (typeof id === 'number' && canChooseNotebook.value && !props.targetSaving) emit('target', id)
}
const questions = computed(() => {
  const page = props.batch.pages.find(item => item.id === props.pageId)
  const visible = page?.agent?.visibleCandidateIds
  return props.batch.candidates.filter(item => item.source?.kind === 'whole_page' && item.source.pageId === props.pageId && !!item.card && (props.batch.contractVersion !== 3 || !!visible?.includes(item.id)))
})
const previousQuestions = computed(() => props.batch.contractVersion === 3 ? props.batch.candidates.filter(item => item.source?.kind === 'whole_page' && item.source.pageId === props.pageId && (props.learning ? !!item.sessionId : item.recognitionEvidence?.source === 'user' && (!item.savedQuestionId && !item.wrongQuestionId || item.id === props.candidateId)) && !!item.card && !questions.value.some(visible => visible.id === item.id)) : [])
const showPrevious = ref(previousQuestions.value.some(item => item.id === props.candidateId && (props.learning || item.revisionNeedsReview || item.lineage?.predecessorIds?.length)))
watch(previousQuestions, items => {
  if (items.some(item => item.id === props.candidateId && (item.revisionNeedsReview || item.lineage?.predecessorIds?.length))) showPrevious.value = true
})
function selectQuestion(id: string) { showPrevious.value = false; emit('select', id) }
watch([questions, previousQuestions, showPrevious], ([items, previous, showing]) => { if (items.length && !items.some(item => item.id === props.candidateId) && !(showing && previous.some(item => item.id === props.candidateId))) emit('select', items[0].id) }, { immediate: true })
const index = computed(() => questions.value.findIndex(item => item.id === props.candidateId))
const previousIndex = computed(() => previousQuestions.value.findIndex(item => item.id === props.candidateId))
const isPrevious = computed(() => index.value < 0 && previousIndex.value >= 0)
const current = computed(() => questions.value[index.value] || (showPrevious.value ? previousQuestions.value[previousIndex.value] : null) || null)
const recordLabel = computed(() => {
  const item = current.value
  if (item?.savedQuestionId || item?.wrongQuestionId) return '已录入'
  if (props.recordState === 'saved') return props.saving ? '已录入' : '核对进度'
  if (props.saving) return props.saving === item?.id ? '处理中…' : '请稍候'
  if (props.recordState === 'unknown') return '核对录入结果'
  if (props.recordState === 'retry') return '重试录入'
  return item?.revisionNeedsReview ? '核对并录入' : '加入错题本'
})
const canLearn = computed(() => !!current.value && (!!current.value.sessionId || photoWholePageStudyReady(current.value, props.batch)))
const referenceIssues = [
  '首轮识别校验未通过，参考答案与选项标签或题型不匹配，请重新核对',
  '独立验算校验未通过，参考答案与选项标签或题型不匹配，请重新核对',
]
const showReferenceIssue = computed(() => {
  const candidate = current.value
  return !candidate?.revisionNeedsReview && referenceIssues.includes(candidate?.error || '') && candidate?.recognitionEvidence?.complete === true &&
    !candidate.review?.current.correctAnswer && (!props.learning || canLearn.value)
})
const linkedPages = computed(() => (current.value?.regions || []).flatMap(region => {
  if (region.pageId === current.value?.source?.pageId || (region.role !== 'material' && region.role !== 'answer')) return []
  const page = props.batch.pages.find(page => page.id === region.pageId)
  return page ? [{ pageId: page.id, order: page.order, role: region.role }] : []
}))
const sourcePage = computed(() => props.batch.pages.find(item => item.id === props.pageId))
const batchQuestionLimit = 20
const batchLimitReached = computed(() => props.batch.status === 'draft' && !props.running && sourcePage.value?.agent?.status === 'ready' && props.batch.candidates.length >= batchQuestionLimit)
const sourceRegions = computed(() => {
  const item = current.value
  const regions = item?.revisionNeedsReview
    ? item.displayRegions || item.regions
    : item?.savedQuestionId ? item.displayRegions : sourcePage.value?.agent?.questionFrames?.find(frame => frame.candidateId === item?.id)?.regions
  return (regions || []).filter(region => region.pageId === props.pageId)
})
const sourceClipId = `photo-source-${useId()}`
const clipSource = computed(() => props.learning && sourceRegions.value.length > 1)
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
const editing = ref(false), confirming = ref(false), draftAnswer = ref('')
const protectedAnswer = computed(() => !!current.value && canCorrectRecordedPhotoAnswer(current.value, props.batch))
const canEdit = computed(() => {
  const item = current.value
  return !props.learning && props.recordState !== 'unknown' && props.recordState !== 'saved' && !!item && !item.wrongQuestionId && !item.revisionNeedsReview
    && (item.savedQuestionId ? protectedAnswer.value : !item.sessionId && !item.coachingCompleted)
})
let disposed = false
let protectedEditRevision: number | null = null
function startEdit() {
  const item = current.value
  if (!item || !canEdit.value) return
  protectedEditRevision = protectedAnswer.value ? item.revision : null
  draftAnswer.value = item.card?.userAnswer || ''
  editing.value = true
}
async function confirmAction(item: CandidateView, message: string, title: string, confirmButtonText: string, cancelButtonText: string) {
  const batchId = props.batch.id, id = item.id, revision = item.revision
  confirming.value = true
  try {
    await ElMessageBox.confirm(message, title, { confirmButtonText, cancelButtonText, type: 'warning' })
    return !disposed && props.batch.id === batchId && current.value?.id === id && current.value.revision === revision && !props.saving && !props.running
  } catch { return false }
  finally { confirming.value = false }
}
async function saveEdit() {
  const item = current.value, answer = draftAnswer.value, protectedRevision = protectedAnswer.value
  if (!item || !canEdit.value || props.saving || confirming.value) return
  const id = item.id, revision = protectedEditRevision ?? item.revision
  if (answer === (item.card?.userAnswer || '')) { editing.value = false; return }
  if (protectedRevision && (props.running || !await confirmAction(
    item, item.sessionId
      ? '原图、旧作答和辅导记录将保留为历史。新版不会继承学习进度，核对后可重新录入。'
      : '旧版作答与原图会保留。这道题会暂时退出已录入列表，核对新版后可重新录入。',
    '纠正原作答', '确认纠正，建立新版本', '继续编辑',
  ))) return
  emit('edit', id, answer, protectedRevision, revision)
}
async function requestRecord() {
  const item = current.value
  if (!item || item.savedQuestionId || item.wrongQuestionId || props.saving || props.targetSaving || editing.value || confirming.value) return
  const id = item.id, revision = item.revision, corrected = item.revisionNeedsReview === true
  if (corrected && (props.running || !await confirmAction(
    item, '请对照原图核对题目和修改后的原作答。确认后，这道题会重新录入。',
    '核对新版原作答', '确认录入', '继续核对',
  ))) return
  emit('record', id, corrected, revision)
}
watch(editing, value => emit('dirty-state', value), { flush: 'sync' })
onUnmounted(() => { disposed = true; emit('dirty-state', false) })
watch(() => current.value?.id, () => { editing.value = false })
watch(() => current.value?.card?.userAnswer, value => { if (editing.value && value === draftAnswer.value) editing.value = false })
const counts = computed(() => { const result = { correct: 0, wrong: 0, pending: 0 }; for (const item of questions.value) { const value = item.review?.current.verdict || 'pending'; result[value]++ }; return result })
function verdict(item: CandidateView) {
  if (item.revisionNeedsReview) return '待核对'
  const value = item.review?.current.verdict
  if (value === 'correct') return '回答正确'
  if (value === 'wrong') return '回答错误'
  const evidence = item.recognitionEvidence
  if (evidence?.answerStatus === 'blank') return '未识别到作答'
  if (evidence?.complete === false) return '题面不完整，请核对原图'
  if (evidence?.answerStatus === 'partial' || evidence?.answerStatus === 'unreadable') return '原作答未识别完整，请核对原图'
  if (!item.review?.current.correctAnswer.trim()) return '未取得参考答案，原作答未批改'
  return '原作答待核对，不计对错'
}
const pendingParts = computed(() => {
  const item = current.value
  if (props.running || !item?.card || !item.review || item.revisionNeedsReview || item.review.current.verdict !== 'pending' || !item.recognitionEvidence?.complete || item.recognitionEvidence.answerStatus === 'blank') return []
  return pendingPhotoParts(item.card.title, item.card.userAnswer, item.review.current.correctAnswer, item.recognitionEvidence.answerStatus === 'readable')
})
function typeName(type: string) { return ({ single_choice: '单选题', multiple_choice: '多选题', fill_blank: '填空题', short_answer: '解答题', true_false: '判断题' } as Record<string,string>)[type] || '题目' }
</script>
<style scoped>
.card-head{flex-wrap:wrap}.record-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.record-actions p{margin:0}
.record-target,.record-subject{color:var(--color-text-secondary);font-size:13px}.record-target .el-select{width:132px}label.record-target{display:flex;align-items:center;gap:6px}
.desktop-record{min-width:0;display:flex;flex-direction:column;gap:12px}header,.card-head{display:flex;align-items:center;justify-content:space-between;gap:12px}h2{font-size:18px;margin:0}header span,.summary{font-size:13px;color:var(--color-text-secondary)}.summary{display:flex;gap:8px;flex-wrap:wrap}.summary span,.kind{background:var(--color-bg-secondary);border-radius:6px;padding:5px 9px}nav{display:flex;gap:7px;flex-wrap:wrap}button{font:inherit;cursor:pointer;border:1px solid var(--color-control-border);background:var(--color-bg-card);color:var(--color-text-primary)}.card{background:var(--color-bg-card);border:1px solid var(--color-border);border-radius:12px;padding:18px;overflow:auto;max-height:calc(100vh - 320px);line-height:1.7}.card-head{margin-bottom:16px}.card-head strong{color:var(--color-secondary-dark)}.kind{margin-left:8px;font-size:12px;color:var(--color-text-secondary)}.record{padding:8px 16px;border-radius:9px}.record:disabled{opacity:.6;cursor:default}.title,.option{overflow-wrap:anywhere}.option{display:flex;gap:8px;margin-top:9px}.answer{display:flex;gap:12px 18px;flex-wrap:wrap;border-top:1px solid var(--color-border);margin-top:16px;padding-top:14px;font-size:14px;color:var(--color-text-secondary)}.answer b{color:var(--color-text-primary)}.verdict{color:var(--color-secondary-dark)}.edit{border:0;background:transparent;color:var(--color-secondary-dark);padding:2px 4px}.edit-form{display:flex;align-items:end;gap:8px;flex-wrap:wrap;margin-top:12px}.edit-form label{display:grid;gap:4px;flex:1;min-width:120px}.edit-form input{font:inherit;min-height:38px;border:1px solid var(--color-control-border);border-radius:8px;padding:6px 9px}.edit-form button{padding:7px 10px;border-radius:8px}.empty{padding:60px 20px;text-align:center;color:var(--color-text-secondary)}[role=alert]{color:var(--el-color-danger)}button:focus-visible{outline:3px solid var(--color-focus-ring);outline-offset:2px}
.previous-questions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px}.previous-questions button{border-radius:8px;padding:6px 10px}.previous-questions button[aria-pressed=true]{background:var(--color-bg-secondary);font-weight:700}.previous-questions p{flex-basis:100%;margin:0;color:var(--color-text-secondary)}
.capacity-notice{margin:0;padding:8px 12px;border-radius:8px;background:var(--color-bg-secondary);font-size:13px;line-height:1.6}
.source-image{margin:14px 0 0}.source-image svg{display:block;width:100%;max-height:320px}.source-image figcaption{font-size:12px;color:var(--color-text-secondary);margin-top:4px}
.linked-source{margin-top:16px;border-top:1px solid var(--color-border);padding-top:12px}.linked-source p{margin:0 0 8px;font-weight:600}.linked-pages{display:flex;gap:8px;flex-wrap:wrap}.linked-pages button{min-height:36px;padding:4px 10px;border-radius:8px}.linked-answer{flex-basis:100%;white-space:pre-line}
.reference-issue{margin:8px 0 0;font-size:13px;color:var(--color-text-secondary)}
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
