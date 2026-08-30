<template>
  <main class="paper-page">
    <PageHeader title="试卷代收" :description="mode === 'micro_3' ? '为当前授权学生核对一份试卷中的 3 道题；不会自动批改整份试卷。' : '为当前授权学生整理一份整卷草稿；只有服务器判定可确认后才可记入。'" />
    <section v-if="workspace.status === 'loading'" class="card">正在加载授权班级和学生名单。</section>
    <section v-else-if="workspace.status === 'failed' || workspace.status === 'empty'" class="card">当前没有可用的教师授权范围。<el-button text @click="refreshWorkspace">重新加载</el-button></section>
    <template v-else>
      <section class="card" aria-label="核对模式">
        <div class="tabs" role="tablist" aria-label="试卷核对模式">
          <button type="button" :class="{ active: mode === 'micro_3' }" :disabled="Boolean(paper || wholePaper)" @click="mode = 'micro_3'">三题核对</button>
          <button type="button" :class="{ active: mode === 'whole_paper' }" :disabled="Boolean(paper || wholePaper)" @click="mode = 'whole_paper'">整卷批改</button>
        </div>
      </section>
      <section class="card" aria-label="本次记入对象">
        <h2>1. 选择记入对象</h2>
        <div class="tabs" role="tablist" aria-label="班级">
          <button v-for="item in workspace.classes" :key="item.id" type="button" :disabled="Boolean(paper || wholePaper)" :class="{ active: item.id === workspace.selectedClass.id }" @click="selectClass(item.id)">{{ item.displayName }}</button>
        </div>
        <div class="choices"><button v-for="learner in workspace.learners" :key="learner.id" type="button" :disabled="Boolean(paper || wholePaper)" :class="{ active: learner.id === learnerId }" @click="learnerId = learner.id">{{ learner.displayName }}</button></div>
        <p v-if="scopeLoading" class="muted">正在读取当前可教学课时。</p>
        <div v-else class="choices"><button v-for="scope in scopes" :key="scope.bindingId" type="button" :disabled="Boolean(paper || wholePaper)" :class="{ active: scope.bindingId === scopeId }" @click="scopeId = scope.bindingId">{{ scope.label }}</button></div>
        <p class="summary">班级：{{ workspace.selectedClass.displayName }} · 学生：{{ learnerName || '请选择' }} · 课时：{{ selectedScope?.label || '请选择' }}</p>
      </section>

      <section v-if="!paper && !wholePaper" class="card">
        <h2>2. 上传并识别</h2>
        <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" :disabled="uploading" @change="chooseFile" />
        <p v-if="file" class="muted">已选择文件，上传后对象将锁定。</p>
        <el-button type="primary" :disabled="!canUpload || uploading" @click="upload">{{ uploading ? '上传并识别中' : mode === 'whole_paper' ? '上传整卷并识别' : '上传并识别' }}</el-button>
        <p v-if="error" class="error">{{ error }}</p>
      </section>

      <section v-if="mode === 'micro_3' && paper" class="card">
        <h2>3. 核对并确认 3 题</h2>
        <p v-if="paperState.status === 'loading'" class="muted">正在加载核对内容。</p>
        <p v-else-if="paperState.status === 'failed'" class="error">核对内容暂时无法加载。<el-button text @click="paper?.refresh()">重新加载</el-button></p>
        <template v-else-if="paperState.view.state === 'confirmed'"><p>已确认记入。学习结果仅通过既有授权投影查看。</p></template>
        <template v-else-if="paperState.view.state !== 'review_required'"><p class="muted">识别尚未完成，请稍后刷新。</p></template>
        <template v-else>
          <p class="summary">已选 {{ selectedCount }} / 3 题。先保存核对文字和学生原答案，再选择题库建议。</p>
          <article v-for="(candidate, index) in paperState.view.candidates" :key="candidate.candidateRef" class="candidate">
            <h3>候选 {{ index + 1 }}</h3>
            <label>核对文字<textarea v-model="drafts[candidate.candidateRef].text" maxlength="4000" /></label>
            <label>学生原答案<input v-model="drafts[candidate.candidateRef].answer" maxlength="4000" /></label>
            <el-button plain size="small" :disabled="running" @click="save(candidate.candidateRef)">保存核对</el-button>
            <div v-if="candidate.suggestions.length" class="suggestions"><label v-for="suggestion in candidate.suggestions" :key="suggestion.suggestionRef"><input v-model="selected[candidate.candidateRef]" type="radio" :value="suggestion.suggestionRef" /> {{ suggestion.sourceLabel }}：{{ suggestion.stem }}</label></div>
            <p v-else class="muted">这道题暂不能自动批改。</p>
          </article>
          <div class="actions"><el-button :disabled="running || selectedCount !== 3 || !allAnswers" @click="fixSelection">固定 3 题</el-button><el-button type="primary" :disabled="running || !selectionFixed" @click="confirm">确认该生答案并批改</el-button></div>
          <p v-if="error" class="error">{{ error }}</p>
        </template>
      </section>

      <section v-else-if="wholePaper" class="card">
        <h2>3. 整卷批改草稿</h2>
        <p v-if="wholePaperState.status === 'loading'" class="muted">正在读取整卷草稿状态。</p>
        <p v-else-if="wholePaperState.status === 'failed'" class="error">整卷草稿暂时无法加载。<el-button text @click="wholePaper?.refresh()">重新加载</el-button></p>
        <template v-else>
          <p v-if="wholePaperState.view.state === 'confirmed'">整卷结果已确认并记入；此处保持只读。</p>
          <p v-else-if="wholePaperState.view.state === 'abandoned'">整卷草稿已放弃，未写入学习结果。</p>
          <template v-else>
            <p class="summary">服务器当前状态：{{ wholePaperState.view.state }}。{{ wholePaperState.view.state === 'ready_to_confirm' ? '整卷已满足确认条件，请核对后记入。' : '整卷仍在整理或批改中，暂不可记入。' }}</p>
            <template v-if="canReviseWholePaper(wholePaperState.view.state)">
              <h3>OCR 页面</h3>
              <article v-for="page in wholePaperState.view.pageBlocks" :key="page.blockRef" class="ocr-page">
                <strong>第 {{ page.pageNumber }} 页</strong>
                <pre>{{ page.text || '（本页未识别到文字）' }}</pre>
              </article>
              <h3>人工批改题目</h3>
              <article v-for="item in wholePaperItems" :key="item.itemRef || `new-${item.ordinal}`" class="candidate">
                <h4>第 {{ item.ordinal }} 题</h4>
                <label>题面<textarea v-model="item.questionText" maxlength="20000" /></label>
                <label>学生作答<textarea v-model="item.studentAnswer" maxlength="4000" /></label>
                <div class="score-fields"><label>满分（分）<input v-model.number="item.maxPoints" type="number" min="0" max="100000" step="0.01" /></label><label>得分（分）<input v-model.number="item.earnedPoints" type="number" min="0" :max="item.maxPoints || 0" step="0.01" /></label></div>
              </article>
              <div class="actions"><el-button plain :disabled="running || wholePaperItems.length >= 100" @click="addWholePaperItem">新增题目</el-button><el-button type="primary" :disabled="running || !wholePaperItemsComplete" @click="saveWholePaperItems">保存整卷批改</el-button></div>
            </template>
            <div class="actions">
              <el-button v-if="canAbandonWholePaper(wholePaperState.view.state)" :disabled="running" @click="abandonWholePaper">放弃整卷草稿</el-button>
              <el-button v-if="wholePaperState.view.state === 'ready_to_confirm'" type="primary" :disabled="running" @click="confirmWholePaper">确认整卷结果</el-button>
            </div>
            <p v-if="error" class="error">{{ error }}</p>
          </template>
        </template>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { getTeacherQuestionScopes } from '@/api/teacher-question-authoring'
import { uploadTeacherPaperAssessment, uploadTeacherWholePaperAssessment } from '@/api/teacher-paper-assessment'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'
import { createTeacherPaperAssessmentResource, createTeacherWholePaperAssessmentResource } from '@/modules/teacher-paper-assessment'
import { decodeTeacherQuestionScopePage, type TeacherQuestionScopeOption } from '@/modules/teacher-question-authoring'

const context = createTeacherWorkspaceContextResource({ loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }), loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }) })
const workspace = computed(() => context.state.value)
const learnerId = ref<number | null>(null)
const scopes = ref<TeacherQuestionScopeOption[]>([])
const scopeId = ref<string | null>(null)
const scopeLoading = ref(false)
const file = ref<File | null>(null)
const mode = ref<'micro_3' | 'whole_paper'>('micro_3')
const uploading = ref(false)
const running = ref(false)
const error = ref('')
const paper = shallowRef<ReturnType<typeof createTeacherPaperAssessmentResource> | null>(null)
const wholePaper = shallowRef<ReturnType<typeof createTeacherWholePaperAssessmentResource> | null>(null)
const paperState = computed(() => paper.value?.state.value || { status: 'loading' as const })
const wholePaperState = computed(() => wholePaper.value?.state.value || { status: 'loading' as const })
const drafts = reactive<Record<string, { text: string; answer: string }>>({})
const selected = reactive<Record<string, string>>({})
const wholePaperItems = reactive<Array<{ itemRef?: string, ordinal: number, questionText: string, studentAnswer: string, maxPoints: number, earnedPoints: number }>>([])
const selectedScope = computed(() => scopes.value.find(item => item.bindingId === scopeId.value) || null)
const learnerName = computed(() => (workspace.value.status === 'ready' || workspace.value.status === 'partial') ? workspace.value.learners.find(item => item.id === learnerId.value)?.displayName || '' : '')
const canUpload = computed(() => Boolean(file.value && learnerId.value && selectedScope.value))
const selectedCount = computed(() => Object.values(selected).filter(Boolean).length)
const allAnswers = computed(() => Object.entries(selected).every(([candidateRef, suggestionRef]) => Boolean(suggestionRef) && Boolean(drafts[candidateRef]?.answer.trim())))
const wholePaperItemsComplete = computed(() => wholePaperItems.length > 0 && wholePaperItems.every(item => item.questionText.trim() && item.studentAnswer.trim() && Number.isFinite(item.maxPoints) && Number.isFinite(item.earnedPoints) && item.maxPoints >= 0 && item.earnedPoints >= 0 && item.earnedPoints <= item.maxPoints))

function refreshWorkspace() { context.refresh() }
function selectClass(id: number) { learnerId.value = null; scopeId.value = null; scopes.value = []; context.selectClass(String(id)) }
function chooseFile(event: Event) { file.value = (event.target as HTMLInputElement).files?.[0] || null }
function key(action: string) { return globalThis.crypto?.randomUUID?.() || `teacher-paper-${action}-${Date.now()}` }
async function loadScopes(classId: number) { scopeLoading.value = true; try { scopes.value = decodeTeacherQuestionScopePage(await getTeacherQuestionScopes(classId), classId); scopeId.value = scopes.value[0]?.bindingId || null } catch { scopes.value = []; scopeId.value = null } finally { scopeLoading.value = false } }
async function upload() {
  if (!file.value || !learnerId.value || !selectedScope.value || workspace.value.status !== 'ready' && workspace.value.status !== 'partial') return
  uploading.value = true; error.value = ''
  try {
    if (mode.value === 'whole_paper') {
      const value = await uploadTeacherWholePaperAssessment({ classId: workspace.value.selectedClass.id, studentId: learnerId.value, courseId: selectedScope.value.courseId, bindingId: selectedScope.value.bindingId, file: file.value }, key('whole-paper-upload')) as { attemptRef?: unknown }
      const ref = typeof value.attemptRef === 'string' && /^reviewed-whole-paper:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(value.attemptRef)?.[1]
      if (!ref) throw new Error('teacher_whole_paper_prepare_invalid')
      wholePaper.value = createTeacherWholePaperAssessmentResource(ref)
      await wholePaper.value.refresh()
    } else {
      const value = await uploadTeacherPaperAssessment({ classId: workspace.value.selectedClass.id, studentId: learnerId.value, lessonId: selectedScope.value.lessonId, file: file.value }, key('upload')) as { attemptRef?: unknown }
      const id = typeof value.attemptRef === 'string' && /^paper-assessment:([1-9]\d*)$/.exec(value.attemptRef)?.[1]
      if (!id) throw new Error('teacher_paper_prepare_invalid')
      paper.value = createTeacherPaperAssessmentResource(Number(id))
      paper.value.refresh()
    }
    file.value = null
  } catch { error.value = '上传或识别暂时不可用，请检查授权范围后重试。' } finally { uploading.value = false }
}
async function save(candidateRef: string) { const draft = drafts[candidateRef]; if (!draft?.text.trim() || !draft.answer.trim() || !paper.value) return; await action(() => paper.value!.review(candidateRef, draft.text, draft.answer)); for (const ref of Object.keys(selected)) delete selected[ref]; selectionFixed.value = false }
const selectionFixed = ref(false)
async function fixSelection() { if (!paper.value || selectedCount.value !== 3 || !allAnswers.value) return; await action(async () => { await paper.value!.select(Object.entries(selected).filter(([, suggestionRef]) => Boolean(suggestionRef)).map(([candidateRef, suggestionRef]) => ({ candidateRef, suggestionRef, answer: drafts[candidateRef].answer }))); selectionFixed.value = true }) }
async function confirm() { if (!paper.value || !selectionFixed.value) return; await action(async () => { await paper.value!.confirm(); selectionFixed.value = false }) }
function canAbandonWholePaper(state: string) { return ['created', 'recognizing', 'recognition_failed', 'review_required', 'grading', 'ready_to_confirm'].includes(state) }
function canReviseWholePaper(state: string) { return ['review_required', 'ready_to_confirm'].includes(state) }
function addWholePaperItem() { wholePaperItems.push({ ordinal: Math.max(0, ...wholePaperItems.map(item => item.ordinal)) + 1, questionText: '', studentAnswer: '', maxPoints: 0, earnedPoints: 0 }) }
async function saveWholePaperItems() {
  if (!wholePaper.value || !wholePaperItemsComplete.value) return
  await action(() => wholePaper.value!.revise(wholePaperItems.map(item => ({
    ...(item.itemRef ? { itemRef: item.itemRef } : {}), ordinal: item.ordinal,
    maxPointsCenti: Math.round(item.maxPoints * 100), earnedPointsCenti: Math.round(item.earnedPoints * 100),
    questionText: item.questionText, studentAnswer: item.studentAnswer,
  }))))
}
async function confirmWholePaper() {
  if (!wholePaper.value || wholePaperState.value.status !== 'loaded' || wholePaperState.value.view.state !== 'ready_to_confirm') return
  if (!window.confirm('确认整卷结果并记入吗？确认后不能直接修改。')) return
  await action(() => wholePaper.value!.confirm())
}
async function abandonWholePaper() {
  if (!wholePaper.value || wholePaperState.value.status !== 'loaded' || !canAbandonWholePaper(wholePaperState.value.view.state)) return
  if (!window.confirm('放弃这份整卷草稿吗？草稿将不能恢复，且不会写入学习结果。')) return
  await action(() => wholePaper.value!.abandon())
}
async function action(work: () => Promise<void>) { running.value = true; error.value = ''; try { await work() } catch { error.value = '操作未完成，请重新加载后重试。' } finally { running.value = false } }

watch(workspace, value => { if (value.status === 'ready' || value.status === 'partial') void loadScopes(value.selectedClass.id) })
watch(paperState, value => { if (value.status !== 'loaded') return; for (const item of value.view.candidates) drafts[item.candidateRef] ||= { text: item.text, answer: item.answer } })
watch(wholePaperState, value => {
  if (value.status !== 'loaded') return
  wholePaperItems.splice(0, wholePaperItems.length, ...value.view.items.filter(item => item.state === 'active').map(item => ({
    itemRef: item.itemRef, ordinal: item.ordinal, questionText: item.questionText || '', studentAnswer: item.studentAnswer || '',
    maxPoints: (item.maxPointsCenti || 0) / 100, earnedPoints: (item.earnedPointsCenti || 0) / 100,
  })))
})
onMounted(refreshWorkspace)
onBeforeUnmount(() => { context.dispose(); paper.value?.dispose(); wholePaper.value?.dispose() })
</script>

<style scoped>
.paper-page { max-width: 980px; }.card, .candidate, .ocr-page { margin-top: 18px; padding: 22px; border: 1px solid var(--color-border-light); border-radius: 14px; background: var(--color-bg-card); }.tabs, .choices, .actions, .score-fields { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }.tabs button, .choices button { border: 1px solid var(--color-border); background: var(--color-bg-page); border-radius: 8px; padding: 8px 12px; cursor: pointer; }.tabs button.active, .choices button.active { border-color: var(--color-primary); color: var(--color-primary-dark); background: var(--color-primary-bg); }.summary, .muted { color: var(--color-text-secondary); }.candidate { padding: 16px; }.candidate label, .score-fields label { display: grid; gap: 6px; margin: 12px 0; }.candidate textarea, .candidate input { width: 100%; box-sizing: border-box; padding: 8px; border: 1px solid var(--color-border); border-radius: 8px; font: inherit; }.candidate textarea { min-height: 84px; }.suggestions label { display: block; padding: 8px; background: var(--color-bg-page); border-radius: 8px; }.ocr-page pre { white-space: pre-wrap; overflow-wrap: anywhere; }.error { color: var(--color-danger); } @media (max-width: 640px) { .card { padding: 16px; }.actions :deep(.el-button) { width: 100%; margin: 0; } }
</style>
