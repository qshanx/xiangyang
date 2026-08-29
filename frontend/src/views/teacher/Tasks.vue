<template>
  <main class="task-page">
    <PageHeader title="班级任务" description="查看当前获授权班级的任务批次，并进入回收明细。" />
    <section v-if="workspaceState.status === 'loading'" class="state-card"><el-skeleton :rows="4" animated /></section>
    <section v-else-if="workspaceState.status === 'failed'" class="state-card"><h2>班级任务暂时无法加载</h2><p>不会展示此前班级或任务信息。</p><el-button type="primary" @click="refreshWorkspace">重新加载</el-button></section>
    <section v-else-if="workspaceState.status === 'empty'" class="state-card"><h2>你目前没有可查看的班级</h2><p>请联系学校确认班级授权。</p></section>
    <template v-else>
      <section class="task-card" aria-label="授权班级任务">
        <div class="class-tabs" role="tablist" aria-label="选择班级"><button v-for="item in workspaceState.classes" :key="item.id" type="button" role="tab" :aria-selected="workspaceState.selectedClass.id === item.id" :class="{ active: workspaceState.selectedClass.id === item.id }" @click="selectClass(item.id)">{{ item.displayName }} · {{ item.learnerCount }} 人</button></div>
        <div class="heading"><div><p class="eyebrow">当前班级</p><h2>{{ workspaceState.selectedClass.displayName }}</h2></div><el-button plain size="small" @click="refresh">刷新任务</el-button></div>
        <p v-if="workspaceState.notice === 'class_changed'" class="notice">原班级已不可用，已切换到当前可查看班级。</p>
        <div class="bucket-tabs" role="tablist" aria-label="任务状态"><button v-for="item in buckets" :key="item.value" type="button" role="tab" :aria-selected="bucket === item.value" :class="{ active: bucket === item.value }" @click="selectBucket(item.value)">{{ item.label }}</button></div>
        <div v-if="state.status === 'loading'" class="state-card inner"><el-skeleton :rows="3" animated /></div>
        <div v-else-if="state.status === 'failed'" class="state-card inner"><p>任务列表暂时无法加载。</p><el-button type="primary" @click="refreshTasks">重新加载</el-button></div>
        <p v-else-if="state.items.length === 0" class="empty">当前没有这一状态的任务。</p>
        <ul v-else class="task-list"><li v-for="item in state.items" :key="item.publicationRef"><div><strong>{{ item.title }}</strong><span>{{ item.publicationStatus === 'cancelled' ? '已取消' : '进行中' }} · 待完成 {{ item.pendingCount }} 人 · 已完成 {{ item.completedCount }} 人</span></div><el-button v-if="item.canReadRecovery" plain type="primary" @click="openRecovery(item.publicationRef)">查看回收</el-button></li></ul>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { getTeacherTaskWorklist } from '@/api/teacher-task-v2'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { createTeacherTaskWorklistResource, type TeacherTaskWorklistItem } from '@/modules/teacher-task-v2'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'
import { useAuthStore } from '@/stores/auth'

const buckets = [{ value: 'active', label: '进行中' }, { value: 'needs_action', label: '需要处理' }, { value: 'ended', label: '已结束' }] as const
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const bucket = ref<(typeof buckets)[number]['value']>('active')
const workspace = createTeacherWorkspaceContextResource({
  loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }),
  loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }),
})
const worklist = createTeacherTaskWorklistResource((classId, selectedBucket, signal) => getTeacherTaskWorklist(classId, selectedBucket, signal).then(response => response.data))
const workspaceState = computed(() => workspace.state.value)
const state = computed(() => worklist.state.value)
const queryClassId = () => Array.isArray(route.query.classId) ? route.query.classId[0] : route.query.classId
function syncRoute() { const current = workspaceState.value; if (current.status === 'ready' || current.status === 'partial') { const classId = String(current.selectedClass.id); if (queryClassId() !== classId) void router.replace({ name: 'TeacherTasks', query: { ...route.query, classId } }) } }
function refreshWorkspace() { workspace.refresh(queryClassId()) }
function refreshTasks() { const current = workspaceState.value; if (current.status === 'ready' || current.status === 'partial') worklist.refresh(current.selectedClass.id, bucket.value) }
function refresh() { refreshWorkspace() }
function selectClass(classId: number) { workspace.selectClass(String(classId)); syncRoute(); refreshTasks() }
function selectBucket(value: (typeof buckets)[number]['value']) { bucket.value = value; refreshTasks() }
function openRecovery(ref: TeacherTaskWorklistItem['publicationRef']) { const id = /^teacher-task-publication:([1-9]\d*)$/.exec(ref)?.[1]; if (id) void router.push({ name: 'TeacherTaskRecovery', params: { publicationId: id }, query: { classId: queryClassId() } }) }
watch(workspaceState, current => { if (current.status === 'ready' || current.status === 'partial') { syncRoute(); refreshTasks() } })
watch(() => route.query.classId, value => { const current = workspaceState.value; if (current.status === 'ready' || current.status === 'partial') { workspace.selectClass(Array.isArray(value) ? value[0] : value); syncRoute(); refreshTasks() } })
watch(() => auth.activeRole, role => { if (role !== 'teacher') { workspace.invalidate(); worklist.dispose() } })
onMounted(refreshWorkspace)
onBeforeUnmount(() => { workspace.dispose(); worklist.dispose() })
</script>

<style scoped>
.task-page { max-width: 960px; }.state-card, .task-card { padding: 26px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }.state-card { color: var(--color-text-secondary); }.state-card h2 { margin-top: 0; color: var(--color-text-primary); }.inner { margin-top: 16px; }.class-tabs, .bucket-tabs { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 8px; }.class-tabs button, .bucket-tabs button { flex: 0 0 auto; padding: 8px 12px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-page); color: var(--color-text-regular); cursor: pointer; }.class-tabs button.active, .bucket-tabs button.active { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--color-primary-dark); font-weight: 700; }.heading { display: flex; align-items: end; justify-content: space-between; gap: 12px; margin: 22px 0 16px; }.heading h2 { margin: 4px 0 0; color: var(--color-text-primary); }.eyebrow, .task-list span, .notice { margin: 0; color: var(--color-text-secondary); font-size: 13px; }.notice { margin: 14px 0; padding: 10px 12px; border-radius: 8px; background: var(--color-primary-bg); }.empty { padding: 30px 16px; color: var(--color-text-secondary); text-align: center; }.task-list { margin: 16px 0 0; padding: 0; list-style: none; }.task-list li { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 15px 0; border-top: 1px solid var(--color-border-light); }.task-list strong, .task-list span { display: block; }.task-list span { margin-top: 5px; } @media (max-width: 600px) { .state-card, .task-card { padding: 20px; }.heading, .task-list li { align-items: flex-start; flex-direction: column; }.heading :deep(.el-button), .task-list :deep(.el-button) { width: 100%; } }
</style>
