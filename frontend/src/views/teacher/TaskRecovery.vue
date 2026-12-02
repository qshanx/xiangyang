<template>
  <main class="task-page">
    <section v-if="workspaceState.status === 'loading' || state.status === 'loading'" class="state-card"><el-skeleton :rows="4" animated /></section>
    <section v-else-if="workspaceState.status === 'failed' || state.status === 'failed'" class="state-card"><h2>任务回收暂时无法加载</h2><p>请重试任务回收明细。</p><el-button type="primary" @click="refresh">重新加载</el-button></section>
    <section v-else-if="workspaceState.status === 'empty'" class="state-card"><h2>你目前没有可查看的班级</h2><p>请联系学校确认班级授权。</p></section>
    <section v-else class="recovery-card" aria-label="任务回收明细">
      <div class="heading"><div><p class="eyebrow">已授权任务</p><h2>任务回收明细</h2></div><el-button plain @click="backToWorklist">返回任务列表</el-button></div>
      <p v-if="state.items.length === 0" class="empty">该任务暂无可回收的目标。</p>
      <ul v-else class="target-list">
        <li v-for="(item, index) in state.items" :key="index"><strong>目标 {{ index + 1 }}</strong><span>执行：{{ executionLabel(item.execution) }}</span><span>跟进：{{ followUpLabel(item.followUpStep) }}</span><span>成效：{{ effectLabel(item.effect) }}</span></li>
      </ul>
    </section>
    <section v-if="departedState.status !== 'unavailable'" class="recovery-card departed-card" aria-labelledby="departed-task-title">
      <h2 id="departed-task-title">退出成员的遗留任务</h2>
      <el-skeleton v-if="departedState.status === 'loading'" :rows="2" animated />
      <div v-else-if="departedState.status === 'failed'" role="alert">
        <p>遗留任务暂时无法加载。</p>
        <el-button @click="refreshDepartedTasks">重试</el-button>
      </div>
      <p v-else-if="departedState.items.length === 0" class="empty">没有退出成员的待完成或已关闭任务。</p>
      <ul v-else class="departed-list">
        <li v-for="task in departedState.items" :key="task.taskId" data-testid="departed-class-task">
          <div><strong>{{ task.learnerName }}</strong><p>{{ task.status === 'closed' ? '已关闭' : '待完成' }}</p></div>
          <el-button
            v-if="task.status === 'pending'" plain type="danger"
            :loading="closingTaskId === task.taskId"
            :disabled="closingTaskId !== null && closingTaskId !== task.taskId"
            @click="closeTask(task)"
          >关闭任务</el-button>
        </li>
      </ul>
    </section>
  </main>
</template>

<script setup lang="ts">
import { isAxiosError } from 'axios'
import { ElMessage, ElMessageBox } from 'element-plus'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getTeacherTaskRecovery } from '@/api/teacher-task-v2'
import { closeDepartedClassTask, listDepartedClassTasks, type DepartedClassTask } from '@/api/teaching-class-membership'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { createTeacherTaskRecoveryResource } from '@/modules/teacher-task-v2'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const workspace = createTeacherWorkspaceContextResource({
  loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }),
  loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }),
})
const recovery = createTeacherTaskRecoveryResource((publicationId, signal) => getTeacherTaskRecovery(publicationId, signal).then(response => response.data))
const workspaceState = computed(() => workspace.state.value)
const state = computed(() => recovery.state.value)
type DepartedState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'unavailable' }
  | { status: 'ready'; items: DepartedClassTask[] }
const departedState = ref<DepartedState>({ status: 'loading' })
const closingTaskId = ref<number | null>(null)
const queryClassId = () => Array.isArray(route.query.classId) ? route.query.classId[0] : route.query.classId
const publicationId = () => {
  const value = route.params.publicationId
  if (route.name !== 'TeacherTaskRecovery' || typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) && id <= 2_147_483_647 ? id : null
}
let departedRead: AbortController | undefined
let active = true
let targetVersion = 0

function refresh() {
  workspace.refresh(queryClassId())
  void refreshDepartedTasks()
}

function loadRecovery() { const id = publicationId(); if (id !== null) recovery.refresh(id) }

async function refreshDepartedTasks() {
  departedRead?.abort()
  const id = publicationId()
  if (id === null || auth.activeRole !== 'teacher') {
    departedState.value = { status: 'unavailable' }
    return
  }
  const read = new AbortController()
  departedRead = read
  const epoch = captureSessionEpoch()
  const current = () => active && !read.signal.aborted && publicationId() === id && isSessionEpochCurrent(epoch)
  departedState.value = { status: 'loading' }
  try {
    const data = await listDepartedClassTasks(id, read.signal)
    if (current()) departedState.value = { status: 'ready', items: data.tasks }
  } catch (error) {
    if (!current()) return
    departedState.value = { status: isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0) ? 'unavailable' : 'failed' }
  }
}

async function closeTask(task: DepartedClassTask) {
  const id = publicationId()
  if (id === null || closingTaskId.value !== null || task.status !== 'pending') return
  const epoch = captureSessionEpoch()
  const version = targetVersion
  const current = () => active && targetVersion === version && publicationId() === id && isSessionEpochCurrent(epoch)
  closingTaskId.value = task.taskId
  try {
    try {
      await ElMessageBox.confirm(
        `关闭后，「${task.learnerName}」仍可看到这项任务，但无法继续作答。`,
        '关闭遗留任务？', { confirmButtonText: '确认关闭', cancelButtonText: '取消', type: 'warning' },
      )
    } catch { return }
    if (!current()) return
    await closeDepartedClassTask(id, task.taskId)
    if (!current()) return
    ElMessage.success('任务已关闭')
    await refreshDepartedTasks()
    if (current() && (workspaceState.value.status === 'ready' || workspaceState.value.status === 'partial')) loadRecovery()
  } catch {
    if (current()) {
      ElMessage.error('关闭状态暂时无法确认，正在重新读取任务')
      await refreshDepartedTasks()
    }
  } finally {
    if (current()) closingTaskId.value = null
  }
}
function backToWorklist() { void router.push({ name: 'TeacherTasks', query: { classId: queryClassId() } }) }
function executionLabel(value: string) { return ({ pending: '待完成', completed: '已完成', skipped: '已跳过' } as Record<string, string>)[value] || '未知' }
function followUpLabel(value: string) { return ({ awaiting_completion: '等待完成', awaiting_assessment: '等待评估', awaiting_teachback: '等待讲解', awaiting_retest: '等待复测', finished: '已结束' } as Record<string, string>)[value] || '未知' }
function effectLabel(value: string) { return ({ not_measurable: '暂不可评估', pending: '等待评估', in_progress: '跟进中', needs_reinforcement: '需要巩固', verified_effective: '已验证有效', incomplete_follow_up: '跟进未完成', not_applicable: '不适用', temporarily_unavailable: '暂不可用' } as Record<string, string>)[value] || '未知' }
watch(workspaceState, current => { if ((current.status === 'ready' || current.status === 'partial') && state.value.status === 'loading') loadRecovery() })
watch(publicationId, id => {
  ++targetVersion
  closingTaskId.value = null
  void refreshDepartedTasks()
  if (id !== null && (workspaceState.value.status === 'ready' || workspaceState.value.status === 'partial')) loadRecovery()
})
watch(() => auth.activeRole, role => { if (role !== 'teacher') { workspace.invalidate(); recovery.dispose() } })
const unsubscribe = subscribeSessionEpoch(() => {
  ++targetVersion
  departedRead?.abort()
  departedState.value = { status: 'unavailable' }
  closingTaskId.value = null
})
onMounted(refresh)
onBeforeUnmount(() => {
  active = false
  departedRead?.abort()
  unsubscribe()
  workspace.dispose()
  recovery.dispose()
})
</script>

<style scoped>
.task-page { max-width: 960px; }.state-card, .recovery-card { padding: 26px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }.state-card { color: var(--color-text-secondary); }.state-card h2 { margin-top: 0; color: var(--color-text-primary); }.heading { display: flex; align-items: end; justify-content: space-between; gap: 12px; }.heading h2 { margin: 4px 0 0; color: var(--color-text-primary); }.eyebrow, .target-list span { margin: 0; color: var(--color-text-secondary); font-size: 13px; }.empty { padding: 28px 16px; color: var(--color-text-secondary); text-align: center; }.target-list { display: grid; gap: 10px; margin: 20px 0 0; padding: 0; list-style: none; }.target-list li { display: grid; grid-template-columns: minmax(110px, 1fr) repeat(3, minmax(120px, 1fr)); gap: 12px; padding: 14px; border-radius: 10px; background: var(--color-bg-page); }.target-list strong { color: var(--color-text-primary); } @media (max-width: 600px) { .state-card, .recovery-card { padding: 20px; }.heading { align-items: flex-start; flex-direction: column; }.heading :deep(.el-button) { width: 100%; }.target-list li { grid-template-columns: 1fr; gap: 6px; } }
.departed-card { margin-top: 18px; }
.departed-card h2 { margin-top: 0; color: var(--color-text-primary); }
.departed-list { list-style: none; padding: 0; margin: 0; }
.departed-list li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-top: 1px solid var(--color-border-light); }
.departed-list p { margin: 4px 0 0; color: var(--color-text-secondary); }
</style>
