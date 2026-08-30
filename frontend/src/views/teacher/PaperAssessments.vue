<template>
  <main class="paper-page">
    <PageHeader title="试卷代收" description="为当前授权学生核对一份试卷中的 3 道题；不会自动批改整份试卷。" />
    <section v-if="workspace.status === 'loading'" class="card">正在加载授权班级和学生名单。</section>
    <section v-else-if="workspace.status === 'failed' || workspace.status === 'empty'" class="card">当前没有可用的教师授权范围。<el-button text @click="refreshWorkspace">重新加载</el-button></section>
    <template v-else>
      <section class="card" aria-label="本次记入对象">
        <h2>1. 选择记入对象</h2>
        <div class="tabs" role="tablist" aria-label="班级">
          <button v-for="item in workspace.classes" :key="item.id" type="button" :disabled="Boolean(paper)" :class="{ active: item.id === workspace.selectedClass.id }" @click="selectClass(item.id)">{{ item.displayName }}</button>
        </div>
        <div class="choices"><button v-for="learner in workspace.learners" :key="learner.id" type="button" :disabled="Boolean(paper)" :class="{ active: learner.id === learnerId }" @click="learnerId = learner.id">{{ learner.displayName }}</button></div>
        <p v-if="scopeLoading" class="muted">正在读取当前可教学课时。</p>
        <div v-else class="choices"><button v-for="scope in scopes" :key="scope.bindingId" type="button" :disabled="Boolean(paper)" :class="{ active: scope.bindingId === scopeId }" @click="scopeId = scope.bindingId">{{ scope.label }}</button></div>
        <p class="summary">班级：{{ workspace.selectedClass.displayName }} · 学生：{{ learnerName || '请选择' }} · 课时：{{ selectedScope?.label || '请选择' }}</p>
      </section>

      <section v-if="!paper" class="card">
        <h2>2. 上传并识别</h2>
        <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" :disabled="uploading" @change="chooseFile" />
        <p v-if="file" class="muted">已选择文件，上传后对象将锁定。</p>
        <el-button type="primary" :disabled="!canUpload || uploading" @click="upload">{{ uploading ? '上传并识别中' : '上传并识别' }}</el-button>
        <p v-if="error" class="error">{{ error }}</p>
      </section>

      <section v-else class="card">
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
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { getTeacherQuestionScopes } from '@/api/teacher-question-authoring'
import { uploadTeacherPaperAssessment } from '@/api/teacher-paper-assessment'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'
import { createTeacherPaperAssessmentResource } from '@/modules/teacher-paper-assessment'
import { decodeTeacherQuestionScopePage, type TeacherQuestionScopeOption } from '@/modules/teacher-question-authoring'

const context = createTeacherWorkspaceContextResource({ loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }), loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }) })
const workspace = computed(() => context.state.value)
const learnerId = ref<number | null>(null)
const scopes = ref<TeacherQuestionScopeOption[]>([])
const scopeId = ref<string | null>(null)
const scopeLoading = ref(false)
const file = ref<File | null>(null)
const uploading = ref(false)
const running = ref(false)
const error = ref('')
const paper = shallowRef<ReturnType<typeof createTeacherPaperAssessmentResource> | null>(null)
const paperState = computed(() => paper.value?.state.value || { status: 'loading' as const })
const drafts = reactive<Record<string, { text: string; answer: string }>>({})
const selected = reactive<Record<string, string>>({})
const selectedScope = computed(() => scopes.value.find(item => item.bindingId === scopeId.value) || null)
const learnerName = computed(() => (workspace.value.status === 'ready' || workspace.value.status === 'partial') ? workspace.value.learners.find(item => item.id === learnerId.value)?.displayName || '' : '')
const canUpload = computed(() => Boolean(file.value && learnerId.value && selectedScope.value))
const selectedCount = computed(() => Object.values(selected).filter(Boolean).length)
const allAnswers = computed(() => Object.entries(selected).every(([candidateRef, suggestionRef]) => Boolean(suggestionRef) && Boolean(drafts[candidateRef]?.answer.trim())))

function refreshWorkspace() { context.refresh() }
function selectClass(id: number) { learnerId.value = null; scopeId.value = null; scopes.value = []; context.selectClass(String(id)) }
function chooseFile(event: Event) { file.value = (event.target as HTMLInputElement).files?.[0] || null }
function key(action: string) { return globalThis.crypto?.randomUUID?.() || `teacher-paper-${action}-${Date.now()}` }
async function loadScopes(classId: number) { scopeLoading.value = true; try { scopes.value = decodeTeacherQuestionScopePage(await getTeacherQuestionScopes(classId), classId); scopeId.value = scopes.value[0]?.bindingId || null } catch { scopes.value = []; scopeId.value = null } finally { scopeLoading.value = false } }
async function upload() {
  if (!file.value || !learnerId.value || !selectedScope.value || workspace.value.status !== 'ready' && workspace.value.status !== 'partial') return
  uploading.value = true; error.value = ''
  try { const value = await uploadTeacherPaperAssessment({ classId: workspace.value.selectedClass.id, studentId: learnerId.value, lessonId: selectedScope.value.lessonId, file: file.value }, key('upload')) as { attemptRef?: unknown }; const id = typeof value.attemptRef === 'string' && /^paper-assessment:([1-9]\d*)$/.exec(value.attemptRef)?.[1]; if (!id) throw new Error('teacher_paper_prepare_invalid'); paper.value = createTeacherPaperAssessmentResource(Number(id)); paper.value.refresh() } catch { error.value = '上传或识别暂时不可用，请检查授权范围后重试。' } finally { uploading.value = false }
}
async function save(candidateRef: string) { const draft = drafts[candidateRef]; if (!draft?.text.trim() || !draft.answer.trim() || !paper.value) return; await action(() => paper.value!.review(candidateRef, draft.text, draft.answer)); for (const ref of Object.keys(selected)) delete selected[ref]; selectionFixed.value = false }
const selectionFixed = ref(false)
async function fixSelection() { if (!paper.value || selectedCount.value !== 3 || !allAnswers.value) return; await action(async () => { await paper.value!.select(Object.entries(selected).filter(([, suggestionRef]) => Boolean(suggestionRef)).map(([candidateRef, suggestionRef]) => ({ candidateRef, suggestionRef, answer: drafts[candidateRef].answer }))); selectionFixed.value = true }) }
async function confirm() { if (!paper.value || !selectionFixed.value) return; await action(async () => { await paper.value!.confirm(); selectionFixed.value = false }) }
async function action(work: () => Promise<void>) { running.value = true; error.value = ''; try { await work() } catch { error.value = '操作未完成，请重新加载后重试。' } finally { running.value = false } }

watch(workspace, value => { if (value.status === 'ready' || value.status === 'partial') void loadScopes(value.selectedClass.id) })
watch(paperState, value => { if (value.status !== 'loaded') return; for (const item of value.view.candidates) drafts[item.candidateRef] ||= { text: item.text, answer: item.answer } })
onMounted(refreshWorkspace)
onBeforeUnmount(() => { context.dispose(); paper.value?.dispose() })
</script>

<style scoped>
.paper-page { max-width: 980px; }.card, .candidate { margin-top: 18px; padding: 22px; border: 1px solid var(--color-border-light); border-radius: 14px; background: var(--color-bg-card); }.tabs, .choices, .actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }.tabs button, .choices button { border: 1px solid var(--color-border); background: var(--color-bg-page); border-radius: 8px; padding: 8px 12px; cursor: pointer; }.tabs button.active, .choices button.active { border-color: var(--color-primary); color: var(--color-primary-dark); background: var(--color-primary-bg); }.summary, .muted { color: var(--color-text-secondary); }.candidate { padding: 16px; }.candidate label { display: grid; gap: 6px; margin: 12px 0; }.candidate textarea, .candidate input { width: 100%; box-sizing: border-box; padding: 8px; border: 1px solid var(--color-border); border-radius: 8px; font: inherit; }.candidate textarea { min-height: 84px; }.suggestions label { display: block; padding: 8px; background: var(--color-bg-page); border-radius: 8px; }.error { color: var(--color-danger); } @media (max-width: 640px) { .card { padding: 16px; }.actions :deep(.el-button) { width: 100%; margin: 0; } }
</style>
