<template>
  <component :is="presentation.version === 2 ? 'form' : 'section'" class="agent-presentation" @submit.prevent="submitGroup" :class="{ 'agent-grid': presentation.layout === 'grid', superseded: presentation.status === 'superseded' }" :data-presentation-id="presentation.id" aria-label="教练互动内容">
    <p v-if="presentation.status === 'superseded'" class="agent-status">这组内容已更新，请使用新的卡片。</p>
    <section v-for="block in presentation.blocks" :key="block.id" class="agent-block" :data-block-id="block.id" :data-block-type="block.type">
      <template v-if="block.type === 'choice' || block.type === 'fill_blank'">
        <div class="agent-prompt rich-copy" v-html="renderUiText(block.prompt)" />
        <component :is="presentation.version === 1 ? 'form' : 'div'" @submit.prevent.stop="submitBlock(block)">
          <CoachAnswerOptions v-if="block.type === 'choice'" :compact="presentation.version === 2 && compactChoices(block)" :legend="block.purpose === 'diagnostic' ? '选择最符合你的情况的一项' : undefined" :allow-images="false" prefer-content-label :options="choiceOptions(block)" :model-value="choiceLabel(block)" :disabled="locked(block.id)" @update:model-value="choose(block, $event)" />
          <div v-else class="agent-fields"><label v-for="field in block.fields" :key="field.id"><span>{{ field.label }}</span><el-input :model-value="draft(block.id).values?.[field.id] || ''" :aria-label="field.label" :disabled="locked(block.id)" maxlength="2000" @update:model-value="update(block.id, { values: { ...draft(block.id).values, [field.id]: String($event) } })" /></label></div>
          <label v-if="block.allowNotes" class="agent-notes"><span>补充说明（可选）</span><el-input type="textarea" :rows="2" :model-value="draft(block.id).notes || ''" aria-label="补充说明（可选）" :disabled="locked(block.id)" maxlength="2000" placeholder="也可以补充你的想法" @update:model-value="update(block.id, { notes: String($event) })" /></label>
          <p v-if="presentation.version === 1 && receipt(block.id)" class="agent-saved" role="status">已保存{{ block.purpose === 'diagnostic' ? '你的选择与补充' : '本次回答' }}。</p>
          <el-button v-else-if="presentation.version === 1" class="agent-submit" native-type="submit" :loading="pending[block.id]" :disabled="locked(block.id) || !complete(block.id)">{{ block.purpose === 'diagnostic' ? '继续交流' : '提交答案' }}</el-button>
          <p v-if="errors[block.id]" class="agent-error" role="alert">{{ errors[block.id] }}</p>
        </component>
      </template>
      <CoachAgentFlow v-else-if="block.type === 'flow'" :block="block" />
      <template v-else-if="block.type === 'steps'">
        <h3>{{ block.title }}</h3>
        <ol class="agent-steps"><li v-for="(item, index) in block.items" :key="index"><span class="step-number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span><strong>{{ item.title }}</strong><div class="rich-copy" v-html="renderUiText(item.description)" /></li></ol>
      </template>
      <template v-else-if="block.type === 'math'"><h3>{{ block.title }}</h3><div class="agent-math rich-copy" v-html="mathMarkup(block)" /></template>
    </section>
    <div v-if="presentation.version === 2 && answerable.length" class="agent-group-actions">
      <p v-if="groupReceipt" class="agent-saved" role="status">已保存这组回答，可以继续交流。</p>
      <el-button v-else class="agent-submit" native-type="submit" :loading="pending[groupId]" :disabled="locked(groupId) || !groupComplete">确认并继续</el-button>
      <p v-if="errors[groupId]" class="agent-error" role="alert">{{ errors[groupId] }}</p>
    </div>
    <p v-if="storageUnavailable && !groupReceipt" class="agent-storage-warning" role="status">当前浏览器无法保存草稿，刷新或离开页面可能丢失未保存的回答。</p>
  </component>
</template>
<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import CoachAnswerOptions from './CoachAnswerOptions.vue'
import CoachAgentFlow from './CoachAgentFlow.vue'
import { renderRichMarkdown } from '@/utils/richMarkdown'
import { renderGeometryDiagram } from '@/utils/geometryDiagram'
import { coachAgentDraftActor, coachAgentDraftKey, coachAgentSubmission, coachAgentGroupSubmission, readCoachAgentGroupDraft, coachUiSubmissionAnswers, coachUiAnswerableBlocks, readCoachAgentDraft, writeCoachAgentDraft, validateCoachUiSubmission, type CoachAgentDraft, type CoachUiBlock, type CoachUiPresentation, type CoachUiSubmission } from '@/modules/coach-agent-ui'
const props = defineProps<{ presentation: CoachUiPresentation; conversation: string; disabled?: boolean; submit: (value: CoachUiSubmission) => Promise<void> }>()
const renderUiText = (source: string) => renderRichMarkdown(source).replace(/<img\b[^>]*>/gi, '')
const drafts = reactive<Record<string, CoachAgentDraft>>(Object.create(null)), pending = reactive<Record<string, boolean>>(Object.create(null)), errors = reactive<Record<string, string>>(Object.create(null))
let scopeRevision = 0
const groupId = '$group', groupRequestId = ref(''), storageUnavailable = ref(false)
const answerable = computed(() => coachUiAnswerableBlocks(props.presentation))
const groupReceipt = computed(() => props.presentation.version === 2 ? props.presentation.submissions.find(value => value.version === 2) : undefined)
const key = (id: string) => coachAgentDraftKey(coachAgentDraftActor(), props.conversation, props.presentation, id)
const receipt = (id: string) => props.presentation.version === 2 ? groupReceipt.value : props.presentation.submissions.find(value => value.version === 1 && value.blockId === id)
const draft = (id: string) => drafts[id] || {}
const locked = (id: string) => !!props.disabled || !!pending[id] || (props.presentation.version === 2 && (!!pending[groupId] || (id !== groupId && !!groupRequestId.value))) || props.presentation.status !== 'active' || !!receipt(id)
watch([() => props.conversation, () => props.presentation.id, () => props.presentation.version, () => coachAgentDraftActor()], () => {
  scopeRevision++
  groupRequestId.value = ''; storageUnavailable.value = false
  for (const id of Object.keys(drafts)) delete drafts[id]
  for (const id of Object.keys(pending)) delete pending[id]
  for (const id of Object.keys(errors)) delete errors[id]
  try {
    sessionStorage.getItem(key(groupId) || '')
    if (props.presentation.version === 2) {
      const saved = readCoachAgentGroupDraft(sessionStorage, key(groupId))
      groupRequestId.value = saved.requestId || ''
      for (const block of answerable.value) drafts[block.id] = saved.answers[block.id] || {}
    } else for (const block of props.presentation.blocks) drafts[block.id] = readCoachAgentDraft(sessionStorage, key(block.id))
  } catch { storageUnavailable.value = true }
}, { immediate: true })
watch(() => props.presentation.submissions, values => {
  for (const value of values) {
    for (const answer of coachUiSubmissionAnswers(value)) {
      drafts[answer.blockId] = { optionId: answer.optionId, values: answer.values, notes: answer.notes }
      delete errors[answer.blockId]
      if (value.version === 1) persist(key(answer.blockId), null)
    }
    if (value.version === 2) { groupRequestId.value = ''; delete errors[groupId]; persist(key(groupId), null) }
  }
}, { immediate: true, deep: true })
function persist(storageKey: string | null, value: Parameters<typeof writeCoachAgentDraft>[2]) {
  try { if (!writeCoachAgentDraft(sessionStorage, storageKey, value)) storageUnavailable.value = true } catch { storageUnavailable.value = true }
}
const groupDraft = () => ({ answers: Object.fromEntries(answerable.value.map(block => [block.id, draft(block.id)])), ...(groupRequestId.value ? { requestId: groupRequestId.value } : {}) })
function update(id: string, patch: CoachAgentDraft) {
  if (locked(id)) return
  drafts[id] = { ...draft(id), ...patch, requestId: undefined }
  delete errors[id]
  if (props.presentation.version === 2) persist(key(groupId), groupDraft())
  else persist(key(id), drafts[id])
}
type Choice = Extract<CoachUiBlock, { type: 'choice' }>
const compactChoices = (block: Choice) => block.options.every(option => option.label.length <= 18 && !/[\n$`]/.test(option.label))
const choiceOptions = (block: Choice) => block.options.map((option, index) => ({ label: String.fromCharCode(65 + index), content: option.label }))
const choiceLabel = (block: Choice) => { const index = block.options.findIndex(option => option.id === draft(block.id).optionId); return index < 0 ? '' : String.fromCharCode(65 + index) }
function choose(block: Choice, label: string) { const option = block.options[label.charCodeAt(0) - 65]; if (option) update(block.id, { optionId: option.id }) }
const complete = (id: string) => validateCoachUiSubmission(props.presentation, coachAgentSubmission(props.presentation, id, { ...draft(id), requestId: 'preview' }))
const groupComplete = computed(() => validateCoachUiSubmission(props.presentation, coachAgentGroupSubmission(props.presentation, { ...groupDraft(), requestId: 'preview' })))
async function submitGroup() {
  if (props.presentation.version !== 2 || locked(groupId) || !groupComplete.value) return
  const scope = scopeRevision, submission = coachAgentGroupSubmission(props.presentation, groupDraft())
  groupRequestId.value = submission.requestId
  persist(key(groupId), groupDraft())
  pending[groupId] = true; delete errors[groupId]
  try {
    await props.submit(submission)
    await nextTick()
    if (scope === scopeRevision && !groupReceipt.value) errors[groupId] = '尚未确认这组回答是否保存，输入已保留。请重试以同步记录。'
  } catch { if (scope === scopeRevision && !groupReceipt.value) errors[groupId] = '尚未确认这组回答是否保存，输入已保留。请重试以同步记录。' }
  finally { if (scope === scopeRevision) pending[groupId] = false }
}
async function submitBlock(block: CoachUiBlock) {
  if (props.presentation.version !== 1 || locked(block.id) || !complete(block.id)) return
  const scope = scopeRevision
  const submission = coachAgentSubmission(props.presentation, block.id, draft(block.id))
  drafts[block.id] = { ...draft(block.id), requestId: submission.requestId }
  persist(key(block.id), drafts[block.id])
  pending[block.id] = true; delete errors[block.id]
  try {
    await props.submit(submission)
    await nextTick()
    if (scope === scopeRevision && !receipt(block.id)) errors[block.id] = '尚未确认保存，输入已保留。可以同步记录，或再次提交。'
  } catch { if (scope === scopeRevision && !receipt(block.id)) errors[block.id] = '本次提交未完成，输入已保留，请重试。' }
  finally { if (scope === scopeRevision) pending[block.id] = false }
}
function mathMarkup(block: Extract<CoachUiBlock, { type: 'math' }>) {
  if (block.format === 'geometry') return renderGeometryDiagram(block.source)
  try { return renderRichMarkdown('```math-diagram\n' + JSON.stringify(JSON.parse(block.source)) + '\n```') }
  catch { return '<p role="status">图示暂时无法显示，可以继续和教练讨论。</p>' }
}
</script>
<style scoped>
.agent-math :deep(.math-diagram table){border-collapse:collapse;margin:12px 0;min-width:420px;font-size:14px;line-height:1.6}
.agent-math :deep(.math-diagram th),.agent-math :deep(.math-diagram td){padding:7px 12px;text-align:left;white-space:nowrap;border-bottom:1px solid var(--color-border-light)}
.agent-math :deep(.math-diagram figcaption){color:var(--color-text-secondary);font-size:13px}
.agent-presentation{display:grid;gap:16px;min-width:0;margin:16px 0;padding:16px;border:1px solid var(--color-border);border-radius:14px;background:var(--color-bg-card);overflow-wrap:anywhere}.agent-block,.agent-block form{min-width:0}.agent-block h3{margin:0 0 12px;font-size:1em;font-weight:650}.agent-prompt{font-weight:600;line-height:1.75}.agent-prompt :deep(p){margin:0}.agent-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.agent-grid>.agent-status,.agent-grid>.agent-group-actions,.agent-grid>.agent-storage-warning{grid-column:1/-1}.agent-fields{display:grid;gap:12px;margin:14px 0}.agent-fields label,.agent-notes{display:grid;gap:6px;min-width:0}.agent-notes{margin:12px 0;font-size:13px;color:var(--color-text-secondary)}.agent-submit{margin-top:12px;min-height:44px;padding:10px 20px;border-color:var(--color-primary);background:var(--color-primary);color:var(--color-text-on-bright);font-weight:600}.agent-submit:not(:disabled):hover{border-color:var(--color-primary-dark);background:var(--color-primary-dark);color:var(--color-text-on-bright)}.agent-submit:focus-visible{outline:2px solid var(--color-focus-ring);outline-offset:3px}.agent-saved,.agent-status{font-size:13px;color:var(--color-text-secondary);margin:10px 0}.agent-storage-warning{font-size:13px;color:var(--color-text-secondary)}.agent-group-actions{min-width:0}.agent-error{font-size:13px;color:var(--color-danger)}.agent-steps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;list-style:none;padding:0;margin:0}.agent-steps li{display:grid;align-content:start;gap:6px;min-width:0;border-radius:10px;padding:14px;background:var(--color-bg-secondary);line-height:1.65}.step-number{font-size:12px;color:var(--color-text-secondary)}.agent-steps :deep(p){margin:0}.agent-math{max-width:100%;overflow-x:auto}.agent-math :deep(svg){max-width:100%;height:auto}.agent-block :deep(.katex-display){max-width:100%;overflow-x:auto}.superseded{border-style:dashed}@media(max-width:600px){.agent-grid{grid-template-columns:minmax(0,1fr)}.agent-presentation{padding:12px;border-radius:12px}.agent-steps{gap:8px}.agent-steps li{padding:10px}.agent-submit{width:100%}}@media(max-width:350px){.agent-steps{grid-template-columns:minmax(0,1fr)}}
</style>
