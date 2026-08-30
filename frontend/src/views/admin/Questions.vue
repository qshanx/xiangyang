<template>
  <div class="questions-page">
    <PageHeader title="题库管理" description="在已授权课程范围内维护题目草稿并发布" />

    <el-card class="question-toolbar">
      <template v-if="workspaceState.status === 'loading'">正在加载可管理班级…</template>
      <template v-else-if="workspaceState.status === 'failed'">
        可管理班级暂时无法加载。<el-button link type="primary" @click="refreshWorkspace">重新加载</el-button>
      </template>
      <template v-else-if="workspaceState.status === 'empty'">当前教师没有可管理的班级。</template>
      <template v-else>
        <el-form inline>
          <el-form-item label="班级">
            <el-select :model-value="workspaceState.selectedClass.id" style="width: 180px" @update:model-value="selectClass">
              <el-option v-for="item in workspaceState.classes" :key="item.id" :label="item.displayName" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="课程范围">
            <el-select v-model="selectedScopeId" :loading="scopesLoading" placeholder="选择课程与课时" style="width: 310px">
              <el-option v-for="item in scopes" :key="item.bindingId" :label="item.label" :value="item.bindingId" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="stateFilter" style="width: 120px">
              <el-option label="全部" value="all" /><el-option label="草稿" value="draft" /><el-option label="已发布" value="published" /><el-option label="已停用" value="retired" />
            </el-select>
          </el-form-item>
          <el-button :disabled="!scope" @click="reloadQuestions">刷新</el-button>
          <el-button type="primary" :disabled="!scope" @click="openCreate">新建填空题</el-button>
        </el-form>
      </template>
    </el-card>

    <el-card v-if="scope" class="question-list" v-loading="questionsLoading">
      <template #header><span>{{ scope.label }}</span></template>
      <div v-if="questionError" class="question-state">题库暂时无法加载。<el-button link type="primary" @click="reloadQuestions">重试</el-button></div>
      <div v-else-if="!questionsLoading && questions.length === 0" class="question-state">该范围内暂无题目草稿或已发布题目。</div>
      <el-table v-else :data="questions" stripe>
        <el-table-column label="题干" min-width="280"><template #default="{ row }"><span class="question-title">{{ row.title }}</span></template></el-table-column>
        <el-table-column label="题型" width="100"><template #default="{ row }">{{ typeLabel(row.type) }}</template></el-table-column>
        <el-table-column label="难度" width="90"><template #default="{ row }">{{ difficultyLabel(row.difficulty) }}</template></el-table-column>
        <el-table-column label="状态" width="130"><template #default="{ row }"><el-tag size="small" :type="stateTag(row.authoringState)">{{ stateLabel(row.authoringState) }}</el-tag></template></el-table-column>
        <el-table-column label="来源" min-width="120"><template #default="{ row }">{{ row.sourceLabel || row.origin }}</template></el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="{ row }">
            <el-button v-if="canEdit(row)" link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button v-if="canPublish(row)" link type="success" :loading="publishingId === row.questionId" @click="publish(row)">发布</el-button>
            <el-button v-if="canBind(row)" link type="primary" :loading="bindingId === row.questionId" @click="openBind(row)">关联课时</el-button>
            <el-button v-if="canCopy(row)" link type="primary" :loading="copyingId === row.questionId" @click="copy(row)">复制为草稿</el-button>
            <el-button v-if="canRetire(row)" link type="warning" :loading="retiringId === row.questionId" @click="retire(row)">停用</el-button>
            <span v-if="row.authoringState === 'draft' && row.type !== 'fill_blank'" class="unsupported">仅可查看</span>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="nextCursor" class="load-more"><el-button :loading="questionsLoading" @click="loadMore">加载更多</el-button></div>
    </el-card>

    <el-dialog v-model="editorOpen" :title="editing ? '编辑填空题草稿' : '新建填空题草稿'" width="600px" :close-on-click-modal="false" @closed="resetEditor">
      <el-alert type="info" :closable="false" show-icon title="当前最小闭环只提供填空题编辑：现有契约不暴露选择题选项写入，避免创建无法发布的草稿。" />
      <el-form label-position="top" class="question-editor">
        <el-form-item label="题干" required><el-input v-model.trim="form.title" type="textarea" :rows="3" maxlength="20000" show-word-limit /></el-form-item>
        <el-form-item label="答案" required><el-input v-model.trim="form.correctAnswer" maxlength="20000" /></el-form-item>
        <el-form-item label="解析" required><el-input v-model.trim="form.analysis" type="textarea" :rows="3" maxlength="20000" show-word-limit /></el-form-item>
        <el-form-item label="来源标记" required><el-input v-model.trim="form.sourceLabel" maxlength="200" placeholder="例如：教师手工录入" /></el-form-item>
        <el-form-item label="难度" required><el-radio-group v-model="form.difficulty"><el-radio :value="1">基础</el-radio><el-radio :value="2">适中</el-radio><el-radio :value="3">挑战</el-radio></el-radio-group></el-form-item>
      </el-form>
      <template #footer><el-button @click="editorOpen = false">取消</el-button><el-button type="primary" :loading="saving" :disabled="!formReady" @click="save">保存草稿</el-button></template>
    </el-dialog>

    <el-dialog v-model="bindingOpen" title="关联课时与知识点" width="520px" :close-on-click-modal="false" @closed="resetBinding">
      <el-alert type="info" :closable="false" show-icon title="发布后的题目不可再编辑；关联后才会用于练习。" />
      <el-form label-position="top" class="question-editor">
        <el-form-item label="课时"><el-input :model-value="scope?.label" disabled /></el-form-item>
        <el-form-item label="主要知识点" required><el-select v-model="primaryKnowledgePointId" placeholder="请选择知识点" style="width: 100%"><el-option v-for="point in scope?.knowledgePoints || []" :key="point.knowledgePointId" :label="point.displayName" :value="point.knowledgePointId" /></el-select></el-form-item>
      </el-form>
      <template #footer><el-button @click="bindingOpen = false">取消</el-button><el-button type="primary" :loading="bindingId !== undefined" :disabled="!primaryKnowledgePointId" @click="bind">确认关联</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from '@/components/PageHeader.vue'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { bindTeacherPublishedQuestion, copyTeacherQuestionAsDraft, createTeacherQuestionDraft, getTeacherQuestionScopes, listTeacherQuestions, publishTeacherQuestionDraft, readTeacherQuestion, retireTeacherPublishedQuestion, reviseTeacherQuestionDraft, type FillBlankQuestionDraft } from '@/api/teacher-question-authoring'
import { decodeTeacherQuestionDetail, decodeTeacherQuestionList, decodeTeacherQuestionScopePage, type TeacherQuestionListItem, type TeacherQuestionScopeOption } from '@/modules/teacher-question-authoring'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'

type Filter = 'all' | 'draft' | 'published' | 'retired'
type EditorForm = { title: string; correctAnswer: string; analysis: string; sourceLabel: string; difficulty: 1 | 2 | 3 }

const workspace = createTeacherWorkspaceContextResource({
  loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }),
  loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }),
})
const workspaceState = computed(() => workspace.state.value)
const scopes = ref<TeacherQuestionScopeOption[]>([])
const selectedScopeId = ref('')
const scopesLoading = ref(false)
const questions = ref<TeacherQuestionListItem[]>([])
const nextCursor = ref<string>()
const questionsLoading = ref(false)
const questionError = ref(false)
const stateFilter = ref<Filter>('all')
const editorOpen = ref(false)
const editing = ref<TeacherQuestionListItem>()
const form = ref<EditorForm>(newEditorForm())
const saving = ref(false)
const publishingId = ref<number>()
const bindingId = ref<number>()
const bindingOpen = ref(false)
const bindingQuestion = ref<TeacherQuestionListItem>()
const primaryKnowledgePointId = ref<number>()
const copyingId = ref<number>()
const retiringId = ref<number>()
let scopeRun = 0
let listRun = 0

const scope = computed(() => scopes.value.find(item => item.bindingId === selectedScopeId.value))
const formReady = computed(() => Boolean(form.value.title.trim() && form.value.correctAnswer.trim() && form.value.analysis.trim() && form.value.sourceLabel.trim()))

onMounted(refreshWorkspace)
onBeforeUnmount(workspace.dispose)
watch(workspaceState, state => { if (state.status === 'ready' || state.status === 'partial') void loadScopes(state.selectedClass.id) })
watch([selectedScopeId, stateFilter], () => { void reloadQuestions() })

function refreshWorkspace() { workspace.refresh() }
function selectClass(classId: number) { workspace.selectClass(String(classId)) }
async function loadScopes(classId: number) {
  const current = ++scopeRun
  scopesLoading.value = true
  scopes.value = []
  selectedScopeId.value = ''
  questions.value = []
  nextCursor.value = undefined
  try {
    const decoded = decodeTeacherQuestionScopePage(await getTeacherQuestionScopes(classId), classId)
    if (current !== scopeRun) return
    scopes.value = decoded
    selectedScopeId.value = decoded[0]?.bindingId || ''
    if (!decoded.length) ElMessage.info('该班级没有可管理的课程内容范围')
  } catch {
    if (current === scopeRun) ElMessage.error('课程范围暂时无法加载')
  } finally {
    if (current === scopeRun) scopesLoading.value = false
  }
}
async function reloadQuestions() { await loadQuestions(undefined, false) }
async function loadMore() { await loadQuestions(nextCursor.value, true) }
async function loadQuestions(cursor: string | undefined, append: boolean) {
  const currentScope = scope.value
  if (!currentScope) return
  const current = ++listRun
  questionsLoading.value = true
  questionError.value = false
  try {
    const page = decodeTeacherQuestionList(await listTeacherQuestions(currentScope, stateFilter.value === 'all' ? undefined : stateFilter.value, cursor))
    if (current !== listRun || scope.value?.bindingId !== currentScope.bindingId) return
    questions.value = append ? [...questions.value, ...page.items] : page.items
    nextCursor.value = page.nextCursor
  } catch {
    if (current === listRun) questionError.value = true
  } finally {
    if (current === listRun) questionsLoading.value = false
  }
}
function openCreate() { editing.value = undefined; form.value = newEditorForm(); editorOpen.value = true }
async function openEdit(item: TeacherQuestionListItem) {
  const currentScope = scope.value
  if (!currentScope || !canEdit(item)) return
  try {
    const detail = decodeTeacherQuestionDetail(await readTeacherQuestion(item.questionId, currentScope))
    if (!canEdit(detail)) throw new Error('not_editable')
    editing.value = detail
    form.value = { title: detail.title, correctAnswer: detail.correctAnswer, analysis: detail.analysis || '', sourceLabel: detail.sourceLabel || '', difficulty: detail.difficulty }
    editorOpen.value = true
  } catch { ElMessage.error('草稿详情无法编辑，请刷新后重试') }
}
async function save() {
  const currentScope = scope.value
  if (!currentScope || !formReady.value || saving.value) return
  saving.value = true
  const draft: FillBlankQuestionDraft = { type: 'fill_blank', content: { format: 'plain-text' }, ...form.value }
  try {
    if (editing.value) {
      if (!editing.value.contentVersion) throw new Error('missing_content_version')
      await reviseTeacherQuestionDraft(editing.value.questionId, currentScope, editing.value.contentVersion, draft, requestKey('revise'))
      ElMessage.success('草稿已保存')
    } else {
      await createTeacherQuestionDraft(currentScope, draft, requestKey('create'))
      ElMessage.success('草稿已创建')
    }
    editorOpen.value = false
    await reloadQuestions()
  } catch { ElMessage.error('保存失败，题目范围或版本可能已变化') } finally { saving.value = false }
}
async function publish(item: TeacherQuestionListItem) {
  const currentScope = scope.value
  if (!currentScope || !canPublish(item) || publishingId.value) return
  publishingId.value = item.questionId
  try {
    await publishTeacherQuestionDraft(item.questionId, currentScope, item.contentVersion!, requestKey('publish'))
    ElMessage.success('题目已发布')
    await reloadQuestions()
  } catch { ElMessage.error('发布失败，请确认草稿完整且版本未变化') } finally { publishingId.value = undefined }
}
function openBind(item: TeacherQuestionListItem) {
  if (!canBind(item)) return
  bindingQuestion.value = item
  primaryKnowledgePointId.value = undefined
  bindingOpen.value = true
}
async function bind() {
  const currentScope = scope.value
  const item = bindingQuestion.value
  if (!currentScope || !item || !canBind(item) || !primaryKnowledgePointId.value || bindingId.value) return
  bindingId.value = item.questionId
  try {
    await bindTeacherPublishedQuestion(item.questionId, currentScope, primaryKnowledgePointId.value, item.placementVersion!, requestKey('bind'))
    bindingOpen.value = false
    ElMessage.success('题目已关联，可用于练习')
    await reloadQuestions()
  } catch { ElMessage.error('关联失败，请确认课程范围、知识点和题目状态未变化') } finally { bindingId.value = undefined }
}
async function copy(item: TeacherQuestionListItem) {
  const currentScope = scope.value
  if (!currentScope || !canCopy(item) || copyingId.value) return
  copyingId.value = item.questionId
  try {
    await copyTeacherQuestionAsDraft(item.questionId, currentScope, requestKey('copy'))
    stateFilter.value = 'draft'
    ElMessage.success('已复制为新的草稿，请修改后重新发布')
  } catch { ElMessage.error('复制失败，请确认题目状态和当前课程范围') } finally { copyingId.value = undefined }
}
async function retire(item: TeacherQuestionListItem) {
  const currentScope = scope.value
  if (!currentScope || !canRetire(item) || retiringId.value || !item.contentVersion) return
  try {
    const { value } = await ElMessageBox.prompt('停用后不会再用于新的练习，历史作答与引用会保留。', '停用题目', {
      inputPlaceholder: '请填写停用原因',
      inputValidator: value => value.trim() ? true : '请填写停用原因',
      confirmButtonText: '确认停用',
      cancelButtonText: '取消',
    })
    retiringId.value = item.questionId
    await retireTeacherPublishedQuestion(item.questionId, currentScope, item.contentVersion, value.trim(), requestKey('retire'))
    ElMessage.success('题目已停用，历史引用保持不变')
    await reloadQuestions()
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') ElMessage.error('停用失败，请确认题目版本和当前课程范围')
  } finally { retiringId.value = undefined }
}
function resetEditor() { editing.value = undefined; form.value = newEditorForm() }
function resetBinding() { bindingQuestion.value = undefined; primaryKnowledgePointId.value = undefined }
function newEditorForm(): EditorForm { return { title: '', correctAnswer: '', analysis: '', sourceLabel: '教师手工录入', difficulty: 2 } }
function requestKey(action: string) { return `teacher-question-${action}:${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}` }
function canEdit(item: TeacherQuestionListItem) { return item.isOwner && item.authoringState === 'draft' && item.type === 'fill_blank' && Number.isSafeInteger(item.contentVersion) && (item.contentVersion as number) > 0 }
function canPublish(item: TeacherQuestionListItem) { return canEdit(item) && Boolean(item.sourceLabel) }
function canBind(item: TeacherQuestionListItem) { return item.isOwner && item.authoringState === 'published_unbound' && item.type === 'fill_blank' && Number.isSafeInteger(item.placementVersion) && item.placementVersion === 0 && Boolean(scope.value?.knowledgePoints.length) }
function canCopy(item: TeacherQuestionListItem) { return item.isOwner && item.type === 'fill_blank' && (item.authoringState === 'published_unbound' || item.authoringState === 'published_ready') }
function canRetire(item: TeacherQuestionListItem) { return item.isOwner && (item.authoringState === 'published_unbound' || item.authoringState === 'published_ready') && Number.isSafeInteger(item.contentVersion) && (item.contentVersion as number) > 0 }
function typeLabel(type: TeacherQuestionListItem['type']) { return ({ choice: '选择题', single_choice: '单选题', multiple_choice: '多选题', true_false: '判断题', fill_blank: '填空题' })[type] }
function difficultyLabel(value: 1 | 2 | 3) { return ({ 1: '基础', 2: '适中', 3: '挑战' })[value] }
function stateLabel(value: TeacherQuestionListItem['authoringState']) { return ({ draft: '草稿', published_unbound: '已发布待绑定', published_ready: '已发布', retired: '已停用', legacy_locked: '历史锁定' })[value] }
function stateTag(value: TeacherQuestionListItem['authoringState']) { return value === 'draft' ? 'info' : value.startsWith('published') ? 'success' : value === 'retired' ? 'warning' : 'danger' }
</script>

<style scoped>
.question-toolbar { margin-bottom: 16px; }
.question-list { min-height: 280px; }
.question-state { padding: 56px 12px; text-align: center; color: var(--color-text-secondary); }
.question-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
.unsupported { color: var(--color-text-secondary); font-size: 12px; }
.load-more { display: flex; justify-content: center; padding-top: 16px; }
.question-editor { margin-top: 18px; }
@media (max-width: 768px) { .question-toolbar :deep(.el-form--inline .el-form-item) { display: flex; margin-right: 0; } .question-toolbar :deep(.el-select) { width: 100% !important; } }
</style>
