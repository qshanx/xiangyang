<template>
  <main class="task-page">
    <PageHeader title="班级任务" description="查看当前获授权班级的任务批次，并进入回收明细。" />
    <section v-if="workspaceState.status === 'loading'" class="state-card"><el-skeleton :rows="4" animated /></section>
    <section v-else-if="workspaceState.status === 'failed'" class="state-card"><h2>班级任务暂时无法加载</h2><p>不会展示此前班级或任务信息。</p><el-button type="primary" @click="refreshWorkspace">重新加载</el-button></section>
    <section v-else-if="workspaceState.status === 'empty'" class="state-card"><h2>你目前没有可查看的班级</h2><p>请联系学校确认班级授权。</p></section>
    <template v-else>
      <section class="task-card" aria-label="授权班级任务">
        <div class="class-tabs" role="tablist" aria-label="选择班级"><button v-for="item in workspaceState.classes" :key="item.id" type="button" role="tab" :aria-selected="workspaceState.selectedClass.id === item.id" :class="{ active: workspaceState.selectedClass.id === item.id }" @click="selectClass(item.id)">{{ item.displayName }} · {{ item.learnerCount }} 人</button></div>
        <div class="heading"><div><p class="eyebrow">当前班级</p><h2>{{ workspaceState.selectedClass.displayName }}</h2></div><div class="heading-actions"><el-button plain size="small" @click="refresh">刷新任务</el-button><el-button type="primary" size="small" :disabled="!canPublish" @click="openComposer">发布任务</el-button></div></div>
        <p v-if="workspaceState.notice === 'class_changed'" class="notice">原班级已不可用，已切换到当前可查看班级。</p>
        <div class="bucket-tabs" role="tablist" aria-label="任务状态"><button v-for="item in buckets" :key="item.value" type="button" role="tab" :aria-selected="bucket === item.value" :class="{ active: bucket === item.value }" @click="selectBucket(item.value)">{{ item.label }}</button></div>
        <div v-if="state.status === 'loading'" class="state-card inner"><el-skeleton :rows="3" animated /></div>
        <div v-else-if="state.status === 'failed'" class="state-card inner"><p>任务列表暂时无法加载。</p><el-button type="primary" @click="refreshTasks">重新加载</el-button></div>
        <p v-else-if="state.items.length === 0" class="empty">当前没有这一状态的任务。</p>
        <ul v-else class="task-list"><li v-for="item in state.items" :key="item.publicationRef"><div class="task-copy"><div class="task-title"><strong>{{ item.title }}</strong><span>{{ item.publicationStatus === 'cancelled' ? '已取消' : '进行中' }}</span></div><p>{{ targetText(item) }}</p><p>{{ knowledgePointText(item) }}</p><div class="task-axes"><p><b>回收状态</b>{{ axisText(item.closure, closureLabels) }}</p><p><b>执行</b>{{ axisText(item.execution, executionLabels) }}</p><p><b>跟进</b>{{ axisText(item.followUp, followUpLabels) }}</p><p><b>效果</b>{{ axisText(item.effect, effectLabels) }}</p></div><p class="task-meta"><span :class="`completeness-${item.completeness}`">{{ completenessText(item.completeness) }}</span> · 更新于 {{ formatUpdatedAt(item.updatedAt) }}</p></div><el-button v-if="item.canReadRecovery" plain type="primary" @click="openRecovery(item.publicationRef)">查看回收</el-button></li></ul>
      </section>
      <el-drawer v-model="composerOpen" title="发布班级任务" size="min(520px, 100%)" destroy-on-close @closed="closeComposer">
        <p class="drawer-intro">请选择已授权教材范围，先校验将派发的题组，再确认发布。</p>
        <div v-if="composerScopeState.status === 'loading'" class="drawer-state"><el-skeleton :rows="6" animated /></div>
        <div v-else-if="composerScopeState.status === 'failed'" class="drawer-state"><p>可发布教材范围暂时无法加载。</p><el-button type="primary" @click="reloadComposerScopes">重新加载</el-button></div>
        <div v-else-if="composerScopeState.status === 'empty'" class="drawer-state"><p>当前班级没有可发布的教材范围。</p></div>
        <el-tabs v-else-if="composerScopeState.status === 'ready'" v-model="composerTab" class="composer-tabs"><el-tab-pane label="作业任务" name="assignment"><el-form label-position="top" class="composer-form" @submit.prevent="submitComposer">
          <el-form-item label="教材课时"><el-select v-model="composer.bindingRef" placeholder="选择课时" filterable @change="selectScope"><el-option v-for="scope in composerScopeState.scopes" :key="scope.bindingRef" :label="scopeLabel(scope)" :value="scope.bindingRef" /></el-select></el-form-item>
          <el-form-item label="知识点"><el-select v-model="composer.knowledgePointRef" placeholder="选择知识点" :disabled="!selectedScope" @change="loadQuestionSets"><el-option v-for="point in selectedScope?.knowledgePoints || []" :key="point.knowledgePointRef" :label="point.displayName" :value="point.knowledgePointRef" /></el-select></el-form-item>
          <el-form-item label="选择已入库题组"><div class="question-set-picker"><div class="form-grid"><el-select v-model="selectedQuestionSetRef" :loading="questionSetsState === 'loading'" :disabled="!composer.knowledgePointRef || questionSetsState === 'loading'" placeholder="选择已入库的 5 题测试"><el-option v-for="item in questionSets" :key="item.questionSetRef" :label="`${item.title} · ${testKindLabel(item.kind)}`" :value="item.questionSetRef" /></el-select><el-button plain @click="loadQuestionSets" :disabled="!composer.knowledgePointRef">刷新题组</el-button></div><p v-if="questionSetsState === 'loading'" class="form-help">正在读取这个知识点下的可发布题组…</p><p v-else-if="questionSetsState === 'empty'" class="form-help">这个知识点还没有已入库的固定 5 题测试。可在下方上传 Markdown 新建一套。</p><p v-else-if="questionSetsState === 'failed'" class="form-error">题组库暂时无法读取，请刷新后重试。</p><p v-else-if="selectedQuestionSet" class="form-success">已选择“{{ selectedQuestionSet.title }}”，学生将收到这套固定 5 题。</p></div></el-form-item>
          <el-form-item label="本地题库导入"><div class="markdown-import"><p class="form-help">先在本地用 <a href="/skills/question-bank-markdown.md" download>题库整理 Skill</a> 将 Word 整理为固定 Markdown。首期每个命名测试固定导入 5 题；上传后请在下方核对本次上传的题组。</p><div class="form-grid"><el-input v-model.trim="composer.testTitle" maxlength="200" placeholder="例如：第一单元测试" /><el-select v-model="composer.testKind"><el-option label="单元测试" value="unit_test" /><el-option label="期中测试" value="midterm" /><el-option label="期末测试" value="final" /><el-option label="自定义测试" value="custom" /></el-select></div><input class="native-input" type="file" accept=".md,text/markdown" :disabled="!selectedScope || !composer.knowledgePointRef || markdownImport.status === 'uploading'" @change="selectMarkdownFile" /><el-button plain type="primary" :loading="markdownImport.status === 'uploading'" :disabled="!markdownFile || !selectedScope || !composer.knowledgePointRef || !composer.testTitle" @click="importMarkdownQuestions">上传、命名并入库</el-button><p v-if="markdownImport.status === 'succeeded'" class="form-success">已冻结“{{ markdownImport.questionSetRef }}”的 5 题版本：新增 {{ markdownImport.imported }} 道{{ markdownImport.replayed ? `，复用 ${markdownImport.replayed} 道` : '' }}。生成预览时只会使用本次批次。</p><p v-else-if="markdownImport.status === 'failed'" class="form-error">{{ markdownImport.message }}</p></div></el-form-item>
          <el-form-item label="任务标题"><el-input v-model.trim="composer.title" maxlength="200" show-word-limit /></el-form-item>
          <el-form-item label="任务类型"><el-radio-group v-model="composer.taskType"><el-radio-button label="practice">练习</el-radio-button><el-radio-button label="review">复习</el-radio-button><el-radio-button label="lesson">课时</el-radio-button><el-radio-button label="daily">日常</el-radio-button></el-radio-group></el-form-item>
          <el-form-item label="发布对象"><el-radio-group v-model="composer.targetMode"><el-radio label="class">整班</el-radio><el-radio label="learners" :disabled="workspaceState.status !== 'ready'">选择学生</el-radio></el-radio-group><p v-if="workspaceState.status !== 'ready'" class="form-help">学生名单未完整确认时，只能发布给整班。</p></el-form-item>
          <el-form-item v-if="composer.targetMode === 'learners'" label="选择学生"><el-checkbox-group v-model="composer.learnerIds" class="learner-options"><el-checkbox v-for="learner in workspaceState.learners" :key="learner.id" :label="learner.id">{{ learner.displayName }}</el-checkbox></el-checkbox-group></el-form-item>
          <el-form-item label="派发题组校验"><div class="question-preview"><el-button plain type="primary" :loading="questionPreview.status === 'loading'" :disabled="!canPreviewQuestions" @click="previewQuestions">生成 5 题校验预览</el-button><p v-if="questionPreview.status === 'idle'" class="form-help">选择课时、知识点和发布对象后，可核对每位学生将收到的同一组题和参考答案。</p><p v-else-if="questionPreview.status === 'failed'" class="form-error">题组暂时无法生成，请检查题库数量后重试。</p><ol v-else-if="questionPreview.status === 'ready'" class="question-preview-list"><li v-for="(question, index) in questionPreview.questions" :key="index"><strong>第 {{ index + 1 }} 题 · {{ questionTypeLabel(question.type) }}</strong><p>{{ question.stem }}</p><p v-if="question.options.length">{{ question.options.map(option => `${option.label}. ${option.content}`).join('　') }}</p><p class="question-answer">参考答案：{{ question.correctAnswer }}</p></li></ol></div></el-form-item>
          <el-form-item label="发布说明"><el-input v-model.trim="composer.reason" type="textarea" :rows="2" maxlength="500" show-word-limit /></el-form-item>
          <div class="form-grid"><el-form-item label="预计时长（分钟）"><el-input-number v-model="composer.estimatedMinutes" :min="1" :max="240" controls-position="right" /></el-form-item><el-form-item label="计划开始"><input v-model="composer.scheduledFor" class="native-input" type="datetime-local" /></el-form-item></div>
          <el-form-item label="完成标准"><el-input v-model.trim="composer.completionCriteria" type="textarea" :rows="2" maxlength="500" show-word-limit /></el-form-item>
          <el-form-item label="完成后下一步"><el-input v-model.trim="composer.nextStep" maxlength="500" /></el-form-item>
          <el-form-item label="截止时间（可选）"><input v-model="composer.dueAt" class="native-input" type="datetime-local" /></el-form-item>
          <el-form-item label="补充说明（可选）"><el-input v-model.trim="composer.description" type="textarea" :rows="2" maxlength="2000" show-word-limit /></el-form-item>
          <el-checkbox v-model="composer.confirmed" :disabled="questionPreview.status !== 'ready'">我已逐题核对题干、选项、参考答案和发布对象。</el-checkbox>
          <p v-if="composerSubmitState.status === 'failed'" class="form-error" role="alert">发布失败，已保留当前内容。请检查后重试。</p>
          <p v-else-if="composerSubmitState.status === 'succeeded'" class="form-success" role="status">任务已发布，任务列表已刷新。</p>
          <div class="composer-actions"><el-button @click="closeComposer">取消</el-button><el-button native-type="submit" type="primary" :loading="composerSubmitState.status === 'submitting'" :disabled="!composerReady">确认发布</el-button></div>
        </el-form></el-tab-pane><el-tab-pane label="整卷试卷" name="whole-paper"><WholePaperBatches v-if="selectedScope && workspaceState.status === 'ready'" :class-ref="`class:${workspaceState.selectedClass.id}`" :course-ref="selectedScope.courseRef" :binding-ref="selectedScope.bindingRef" :learner-refs="workspaceState.learners.map(item => `student:${item.id}`)" :scope-label="scopeLabel(selectedScope)" /><p v-else class="form-help">请先选择完整授权班级和课程范围。</p></el-tab-pane></el-tabs>
      </el-drawer>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { createTeacherTaskV2, getTeacherAssignableLearningScopes, getTeacherTaskQuestionSets, getTeacherTaskWorklist, previewTeacherTaskQuestions, type TeacherTaskQuestionSet } from '@/api/teacher-task-v2'
import { importTeacherQuestionMarkdown } from '@/api/teacher-question-markdown-import'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { createTeacherTaskWorklistResource, type TeacherTaskWorklistItem } from '@/modules/teacher-task-v2'
import { createTeacherTaskComposerResource, type TeacherAssignableScope } from '@/modules/teacher-task-composer'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'
import { useAuthStore } from '@/stores/auth'
import WholePaperBatches from './WholePaperBatches.vue'

type QuestionPreviewState =
  | { status: 'idle' | 'loading' | 'failed' }
  | { status: 'ready'; questionPreviewRef: string; questions: Array<{ type: string; stem: string; options: Array<{ label: string; content: string }>; correctAnswer: string }> }
type MarkdownImportState = { status: 'idle' | 'uploading' } | { status: 'succeeded'; imported: number; replayed: number; importBatchRef: string; questionSetRef: string; questionSetVersion: number } | { status: 'failed'; message: string }
type QuestionSetsState = 'idle' | 'loading' | 'ready' | 'empty' | 'failed'

const buckets = [{ value: 'active', label: '进行中' }, { value: 'needs_action', label: '需要处理' }, { value: 'ended', label: '已结束' }] as const
const closureLabels: Record<string, string> = { unsubmitted: '未提交', correctionPending: '待订正', completed: '已完成', skipped: '未执行' }
const executionLabels: Record<string, string> = { pending: '待完成', completed: '已完成', skipped: '未执行' }
const followUpLabels: Record<string, string> = { awaitingCompletion: '等待完成', awaitingAssessment: '等待基础检测', awaitingTeachback: '等待讲解验证', awaitingRetest: '等待间隔复测', finished: '本轮已结束' }
const effectLabels: Record<string, string> = { notMeasurable: '未设置验证目标', pending: '等待开始', inProgress: '验证进行中', needsReinforcement: '需要强化', verifiedEffective: '已验证有效', incompleteFollowUp: '跟进未完成', notApplicable: '未执行，不评价', temporarilyUnavailable: '暂时无法验证' }
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const bucket = ref<(typeof buckets)[number]['value']>('active')
const composerOpen = ref(false)
const composerTab = ref<'assignment' | 'whole-paper'>('assignment')
const composerClassId = ref<number | null>(null)
const composer = ref(newComposer())
const questionPreview = ref<QuestionPreviewState>({ status: 'idle' })
const markdownImport = ref<MarkdownImportState>({ status: 'idle' })
const markdownFile = ref<File | null>(null)
const questionSets = ref<TeacherTaskQuestionSet[]>([])
const questionSetsState = ref<QuestionSetsState>('idle')
const selectedQuestionSetRef = ref('')
let questionPreviewRun = 0
let questionSetRun = 0
const workspace = createTeacherWorkspaceContextResource({
  loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }),
  loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }),
})
const worklist = createTeacherTaskWorklistResource((classId, selectedBucket, signal) => getTeacherTaskWorklist(classId, selectedBucket, signal).then(response => response.data))
const composerResource = createTeacherTaskComposerResource({
  listScopes: (classId, cursor, signal) => getTeacherAssignableLearningScopes(classId, cursor, signal),
  publish: (classId, input, idempotencyKey, signal) => createTeacherTaskV2(classId, input, idempotencyKey, signal),
})
const workspaceState = computed(() => workspace.state.value)
const state = computed(() => worklist.state.value)
const composerScopeState = computed(() => composerResource.scopeState.value)
const composerSubmitState = computed(() => composerResource.submitState.value)
const selectedScope = computed(() => composerScopeState.value.status === 'ready' ? composerScopeState.value.scopes.find(scope => scope.bindingRef === composer.value.bindingRef) : undefined)
const selectedQuestionSet = computed(() => questionSets.value.find(item => item.questionSetRef === selectedQuestionSetRef.value))
const canPublish = computed(() => auth.activeRole === 'teacher' && (workspaceState.value.status === 'ready' || workspaceState.value.status === 'partial'))
const canPreviewQuestions = computed(() => !!composer.value.bindingRef && !!composer.value.knowledgePointRef && !!selectedQuestionSet.value && (composer.value.targetMode === 'class' || (workspaceState.value.status === 'ready' && composer.value.learnerIds.length > 0)))
const composerReady = computed(() => composer.value.confirmed && canPreviewQuestions.value && questionPreview.value.status === 'ready' && !!composer.value.title && !!composer.value.reason && !!composer.value.completionCriteria && !!composer.value.nextStep && !!toUtc(composer.value.scheduledFor))
const queryClassId = () => Array.isArray(route.query.classId) ? route.query.classId[0] : route.query.classId
function syncRoute() { const current = workspaceState.value; if (current.status === 'ready' || current.status === 'partial') { const classId = String(current.selectedClass.id); if (queryClassId() !== classId) void router.replace({ name: 'TeacherTasks', query: { ...route.query, classId } }) } }
function refreshWorkspace() { workspace.refresh(queryClassId()) }
function refreshTasks() { const current = workspaceState.value; if (current.status === 'ready' || current.status === 'partial') worklist.refresh(current.selectedClass.id, bucket.value) }
function refresh() { refreshWorkspace() }
function selectClass(classId: number) { closeComposer(); workspace.selectClass(String(classId)); syncRoute(); refreshTasks() }
function selectBucket(value: (typeof buckets)[number]['value']) { bucket.value = value; refreshTasks() }
function openRecovery(ref: TeacherTaskWorklistItem['publicationRef']) { const id = /^teacher-task-publication:([1-9]\d*)$/.exec(ref)?.[1]; if (id) void router.push({ name: 'TeacherTaskRecovery', params: { publicationId: id }, query: { classId: queryClassId() } }) }
function targetText(item: TeacherTaskWorklistItem) {
  if (item.targetSummary.provenance === 'unavailable') return '任务对象信息待补齐'
  const label = item.targetSummary.kind === 'class' ? '整班' : item.targetSummary.kind === 'learners' ? '选择学生' : '历史任务对象'
  return item.targetSummary.learnerCount === null ? label : `${label} · ${item.targetSummary.learnerCount} 人`
}
function knowledgePointText(item: TeacherTaskWorklistItem) {
  if (item.knowledgePoints.total === 0) return '未设置知识点目标'
  const shown = item.knowledgePoints.displayNames.join('、')
  return item.knowledgePoints.truncated ? `知识点：${shown}。已展示前 20 个，共 ${item.knowledgePoints.total} 个` : `知识点：${shown}`
}
function axisText(axis: TeacherTaskWorklistItem['execution'], labels: Record<string, string>) {
  if (axis.completeness === 'unavailable') return '暂时无法验证'
  const detail = axis.counts.map(item => `${labels[item.key]} ${item.count} 人`).join(' · ')
  return axis.hasExactCounts ? detail : `数据待补齐，已知：${detail}`
}
function completenessText(value: TeacherTaskWorklistItem['completeness']) { return value === 'complete' ? '数据完整' : value === 'partial' ? '数据待补齐' : '暂时无法验证' }
function formatUpdatedAt(value: string) { return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(new Date(value)) }
function scopeLabel(scope: TeacherAssignableScope) { return `${scope.courseTitle} / ${scope.lessonTitle} / ${scope.documentTitle}` }
function questionTypeLabel(type: string) { return type === 'multiple_choice' ? '多选题' : type === 'fill_blank' ? '填空题' : type === 'true_false' ? '判断题' : '单选题' }
function testKindLabel(kind: string) { return kind === 'midterm' ? '期中测试' : kind === 'final' ? '期末测试' : kind === 'custom' ? '自定义测试' : '单元测试' }
function resetQuestionSets() { questionSetRun += 1; questionSets.value = []; questionSetsState.value = 'idle'; selectedQuestionSetRef.value = '' }
function selectScope() { composer.value.knowledgePointRef = ''; composer.value.confirmed = false; markdownFile.value = null; markdownImport.value = { status: 'idle' }; resetQuestionSets(); resetQuestionPreview() }
function openComposer() { const current = workspaceState.value; if (current.status !== 'ready' && current.status !== 'partial') return; composerTab.value = 'assignment'; composer.value = newComposer(); resetQuestionSets(); resetQuestionPreview(); composerResource.beginSession(); composerClassId.value = current.selectedClass.id; composerOpen.value = true; composerResource.refreshScopes(current.selectedClass.id) }
function closeComposer() { composerTab.value = 'assignment'; composerOpen.value = false; composerClassId.value = null; composer.value = newComposer(); resetQuestionSets(); resetQuestionPreview(); composerResource.endSession() }
function reloadComposerScopes() { const current = workspaceState.value; if (current.status === 'ready' || current.status === 'partial') composerResource.refreshScopes(current.selectedClass.id) }
function submitComposer() {
  const current = workspaceState.value
  const scheduledFor = toUtc(composer.value.scheduledFor); const dueAt = composer.value.dueAt ? toUtc(composer.value.dueAt) : undefined
  if ((current.status !== 'ready' && current.status !== 'partial') || (composer.value.targetMode === 'learners' && current.status !== 'ready') || !scheduledFor || (composer.value.dueAt && !dueAt) || !composerReady.value) return
  if (questionPreview.value.status !== 'ready') return
  composerResource.submit(current.selectedClass.id, {
    bindingRef: composer.value.bindingRef, knowledgePointRef: composer.value.knowledgePointRef, title: composer.value.title, ...(composer.value.description ? { description: composer.value.description } : {}), taskType: composer.value.taskType, reason: composer.value.reason, estimatedMinutes: composer.value.estimatedMinutes, completionCriteria: composer.value.completionCriteria, nextStep: composer.value.nextStep, scheduledFor, questionPreviewRef: questionPreview.value.questionPreviewRef, ...(dueAt ? { dueAt } : {}), ...(composer.value.targetMode === 'learners' ? { learnerIds: composer.value.learnerIds } : {}),
  }, () => { refreshTasks(); composerResource.refreshScopes(current.selectedClass.id) })
}
function loadQuestionSets() {
  const current = workspaceState.value
  const scope = selectedScope.value
  resetQuestionPreview()
  selectedQuestionSetRef.value = ''
  questionSets.value = []
  if (!scope || !composer.value.knowledgePointRef || (current.status !== 'ready' && current.status !== 'partial')) { questionSetsState.value = 'idle'; return }
  const run = ++questionSetRun
  questionSetsState.value = 'loading'
  getTeacherTaskQuestionSets(current.selectedClass.id, { bindingRef: scope.bindingRef, knowledgePointRef: composer.value.knowledgePointRef })
    .then(value => {
      if (run !== questionSetRun) return
      const items = decodeQuestionSets(value)
      questionSets.value = items
      questionSetsState.value = items.length ? 'ready' : 'empty'
    })
    .catch(() => { if (run === questionSetRun) questionSetsState.value = 'failed' })
}
function previewSignature() { return JSON.stringify({ bindingRef: composer.value.bindingRef, knowledgePointRef: composer.value.knowledgePointRef, importBatchRef: selectedQuestionSet.value?.importBatchRef || null, targetMode: composer.value.targetMode, learnerIds: [...composer.value.learnerIds].sort((left, right) => left - right) }) }
function resetQuestionPreview() { questionPreviewRun += 1; composer.value.confirmed = false; questionPreview.value = { status: 'idle' } }
function selectMarkdownFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  if (!file || !/\.md$/i.test(file.name) || file.size > 300_000) { markdownFile.value = null; markdownImport.value = { status: 'failed', message: '请选择不超过 300KB 的 .md 题库文件。' }; return }
  markdownFile.value = file; markdownImport.value = { status: 'idle' }
}
function importMarkdownQuestions() {
  const current = workspaceState.value
  const scope = selectedScope.value
  const file = markdownFile.value
  if (!file || !scope || !composer.value.knowledgePointRef || (current.status !== 'ready' && current.status !== 'partial')) return
  markdownImport.value = { status: 'uploading' }
  const requestId = globalThis.crypto?.randomUUID?.() || `teacher-markdown-import-${Date.now()}-${Math.random().toString(36).slice(2)}`
  importTeacherQuestionMarkdown({ classId: current.selectedClass.id, bindingRef: scope.bindingRef, courseRef: scope.courseRef, lessonRef: scope.lessonRef, knowledgePointRef: composer.value.knowledgePointRef, testTitle: composer.value.testTitle, testKind: composer.value.testKind, file }, requestId)
    .then(value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid')
      const result = value as Record<string, unknown>
      if (Object.keys(result).sort().join(',') !== 'importBatchRef,imported,questionSetRef,questionSetVersion,replayed' || !Number.isSafeInteger(result.imported) || !Number.isSafeInteger(result.replayed) || !Number.isSafeInteger(result.questionSetVersion) || typeof result.importBatchRef !== 'string' || !/^question-import-batch:[0-9a-f-]{36}$/i.test(result.importBatchRef) || typeof result.questionSetRef !== 'string' || !/^question-set:[0-9a-f-]{36}$/i.test(result.questionSetRef)) throw new Error('invalid')
      markdownImport.value = { status: 'succeeded', imported: result.imported as number, replayed: result.replayed as number, importBatchRef: result.importBatchRef, questionSetRef: result.questionSetRef, questionSetVersion: result.questionSetVersion as number }
      const imported: TeacherTaskQuestionSet = { importBatchRef: result.importBatchRef, questionSetRef: result.questionSetRef, title: composer.value.testTitle, kind: composer.value.testKind, questionCount: 5, createdAt: new Date().toISOString() }
      questionSets.value = [imported, ...questionSets.value.filter(item => item.questionSetRef !== imported.questionSetRef)]
      questionSetsState.value = 'ready'; selectedQuestionSetRef.value = imported.questionSetRef; resetQuestionPreview()
    })
    .catch(() => { markdownImport.value = { status: 'failed', message: '导入失败。请按 Skill 模板检查题目、答案和解析。' } })
}
function previewQuestions() {
  const current = workspaceState.value
  if (!canPreviewQuestions.value || (current.status !== 'ready' && current.status !== 'partial')) return
  const signature = previewSignature(); const run = ++questionPreviewRun
  questionPreview.value = { status: 'loading' }
  const idempotencyKey = globalThis.crypto?.randomUUID?.() || `teacher-question-preview-${Date.now()}-${Math.random().toString(36).slice(2)}`
  previewTeacherTaskQuestions(current.selectedClass.id, {
    bindingRef: composer.value.bindingRef, knowledgePointRef: composer.value.knowledgePointRef, importBatchRef: selectedQuestionSet.value?.importBatchRef || '',
    ...(composer.value.targetMode === 'learners' ? { learnerIds: composer.value.learnerIds } : {}),
  }, idempotencyKey).then(value => {
    if (run !== questionPreviewRun || signature !== previewSignature()) return
    questionPreview.value = decodeQuestionPreview(value)
  }).catch(() => { if (run === questionPreviewRun) questionPreview.value = { status: 'failed' } })
}
function decodeQuestionSets(value: unknown): TeacherTaskQuestionSet[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('teacher_task_question_sets_invalid')
  const root = value as Record<string, unknown>
  if (Object.keys(root).sort().join(',') !== 'items' || !Array.isArray(root.items)) throw new Error('teacher_task_question_sets_invalid')
  const items = root.items.map(value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('teacher_task_question_sets_invalid')
    const item = value as Record<string, unknown>
    if (Object.keys(item).sort().join(',') !== 'createdAt,importBatchRef,kind,questionCount,questionSetRef,title'
      || typeof item.importBatchRef !== 'string' || !/^question-import-batch:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(item.importBatchRef)
      || typeof item.questionSetRef !== 'string' || !/^question-set:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(item.questionSetRef)
      || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 200 || typeof item.kind !== 'string' || !['unit_test', 'midterm', 'final', 'custom'].includes(item.kind)
      || item.questionCount !== 5 || typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt))) throw new Error('teacher_task_question_sets_invalid')
    return { importBatchRef: item.importBatchRef, questionSetRef: item.questionSetRef, title: item.title, kind: item.kind, questionCount: item.questionCount, createdAt: item.createdAt }
  })
  if (items.length > 100 || new Set(items.map(item => item.questionSetRef)).size !== items.length) throw new Error('teacher_task_question_sets_invalid')
  return items
}
function decodeQuestionPreview(value: unknown): Extract<QuestionPreviewState, { status: 'ready' }> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('teacher_task_question_preview_invalid')
  const root = value as Record<string, unknown>
  if (Object.keys(root).sort().join(',') !== 'questionPreviewRef,questions,replayed' || typeof root.replayed !== 'boolean'
    || typeof root.questionPreviewRef !== 'string' || !/^teacher-task-question-preview:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(root.questionPreviewRef)
    || !Array.isArray(root.questions) || root.questions.length !== 5) throw new Error('teacher_task_question_preview_invalid')
  const questions = root.questions.map(value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('teacher_task_question_preview_invalid')
    const question = value as Record<string, unknown>
    if (Object.keys(question).sort().join(',') !== 'correctAnswer,options,stem,type' || typeof question.type !== 'string' || !question.type.trim()
      || typeof question.stem !== 'string' || !question.stem.trim() || typeof question.correctAnswer !== 'string' || !question.correctAnswer.trim()
      || !Array.isArray(question.options)) throw new Error('teacher_task_question_preview_invalid')
    const options = question.options.map(value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('teacher_task_question_preview_invalid')
      const option = value as Record<string, unknown>
      if (Object.keys(option).sort().join(',') !== 'content,label' || typeof option.label !== 'string' || !option.label.trim() || typeof option.content !== 'string' || !option.content.trim()) throw new Error('teacher_task_question_preview_invalid')
      return { label: option.label, content: option.content }
    })
    if (new Set(options.map(option => option.label)).size !== options.length) throw new Error('teacher_task_question_preview_invalid')
    return { type: question.type, stem: question.stem, options, correctAnswer: question.correctAnswer }
  })
  return { status: 'ready', questionPreviewRef: root.questionPreviewRef, questions }
}
function localDateTime() { const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset()); return now.toISOString().slice(0, 16) }
function newComposer() { return { bindingRef: '', knowledgePointRef: '', testTitle: '', testKind: 'unit_test' as const, title: '', description: '', taskType: 'practice' as const, reason: '', estimatedMinutes: 20, completionCriteria: '', nextStep: '', scheduledFor: localDateTime(), dueAt: '', targetMode: 'class' as 'class' | 'learners', learnerIds: [] as number[], confirmed: false } }
function toUtc(value: string) { if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null; const date = new Date(value); return Number.isFinite(date.getTime()) ? date.toISOString() : null }
watch(workspaceState, current => { if (current.status === 'ready' || current.status === 'partial') { if (composerOpen.value && composerClassId.value !== current.selectedClass.id) closeComposer(); syncRoute(); refreshTasks() } })
watch(() => previewSignature(), () => { if (questionPreview.value.status !== 'idle') resetQuestionPreview() })
watch(() => route.query.classId, value => { const current = workspaceState.value; if (current.status === 'ready' || current.status === 'partial') { if (composerOpen.value) closeComposer(); workspace.selectClass(Array.isArray(value) ? value[0] : value); syncRoute(); refreshTasks() } })
watch(() => auth.activeRole, role => { if (role !== 'teacher') { composerOpen.value = false; workspace.invalidate(); worklist.dispose(); composerResource.dispose() } })
onMounted(refreshWorkspace)
onBeforeUnmount(() => { workspace.dispose(); worklist.dispose(); composerResource.dispose() })
</script>

<style scoped>
.task-page { max-width: 960px; }.state-card, .task-card { padding: 26px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }.state-card { color: var(--color-text-secondary); }.state-card h2 { margin-top: 0; color: var(--color-text-primary); }.inner { margin-top: 16px; }.class-tabs, .bucket-tabs { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 8px; }.class-tabs button, .bucket-tabs button { flex: 0 0 auto; padding: 8px 12px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-page); color: var(--color-text-regular); cursor: pointer; }.class-tabs button.active, .bucket-tabs button.active { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--color-primary-dark); font-weight: 700; }.heading, .heading-actions { display: flex; align-items: end; gap: 8px; }.heading { justify-content: space-between; gap: 12px; margin: 22px 0 16px; }.heading h2 { margin: 4px 0 0; color: var(--color-text-primary); }.eyebrow, .task-list span, .notice { margin: 0; color: var(--color-text-secondary); font-size: 13px; }.notice { margin: 14px 0; padding: 10px 12px; border-radius: 8px; background: var(--color-primary-bg); }.empty { padding: 30px 16px; color: var(--color-text-secondary); text-align: center; }.task-list { display: grid; gap: 12px; margin: 16px 0 0; padding: 0; list-style: none; }.task-list li { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px; border: 1px solid var(--color-border-light); border-radius: 10px; background: var(--color-bg-page); }.task-copy { min-width: 0; }.task-title { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }.task-list strong { color: var(--color-text-primary); }.task-list p, .task-list span { margin: 5px 0 0; color: var(--color-text-secondary); font-size: 13px; }.task-axes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }.task-axes p { margin: 0; padding: 8px; border-radius: 8px; background: var(--color-bg-card); line-height: 1.5; }.task-axes b { display: block; color: var(--color-text-primary); font-size: 12px; }.task-meta { margin-top: 12px !important; }.completeness-complete { color: var(--color-success) !important; }.completeness-partial, .completeness-unavailable { color: var(--color-warning) !important; }.drawer-intro, .form-help { margin: 0 0 16px; color: var(--color-text-secondary); line-height: 1.6; }.drawer-state { padding: 20px 0; }.composer-form :deep(.el-select), .composer-form :deep(.el-input-number), .native-input { width: 100%; }.form-grid { display: grid; grid-template-columns: 1fr 1.4fr; gap: 12px; }.native-input { min-height: 32px; padding: 0 11px; border: 1px solid var(--color-border-light); border-radius: 4px; background: var(--color-bg-page); color: var(--color-text-primary); }.learner-options { display: grid; gap: 8px; max-height: 220px; overflow: auto; padding: 10px; border: 1px solid var(--color-border-light); border-radius: 8px; }.form-error { margin: 12px 0 0; color: var(--color-danger); }.form-success { margin: 12px 0 0; color: var(--color-success); }.composer-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; } @media (max-width: 600px) { .state-card, .task-card, .task-list li { padding: 20px; }.heading, .task-list li { align-items: flex-start; flex-direction: column; }.heading-actions, .composer-actions { width: 100%; }.heading-actions :deep(.el-button), .composer-actions :deep(.el-button) { flex: 1; }.task-axes, .form-grid { grid-template-columns: 1fr; width: 100%; }.heading :deep(.el-button), .task-list :deep(.el-button) { width: 100%; } }
</style>
