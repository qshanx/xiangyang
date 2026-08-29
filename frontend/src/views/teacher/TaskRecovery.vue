<template>
  <main class="task-page">
    <PageHeader title="任务回收" description="查看已授权任务的完成与跟进状态。" />
    <section v-if="workspaceState.status === 'loading' || state.status === 'loading'" class="state-card"><el-skeleton :rows="4" animated /></section>
    <section v-else-if="workspaceState.status === 'failed' || state.status === 'failed'" class="state-card"><h2>任务回收暂时无法加载</h2><p>不会展示此前班级或任务的信息。</p><el-button type="primary" @click="refresh">重新加载</el-button></section>
    <section v-else-if="workspaceState.status === 'empty'" class="state-card"><h2>你目前没有可查看的班级</h2><p>请联系学校确认班级授权。</p></section>
    <section v-else class="recovery-card" aria-label="任务回收明细">
      <div class="heading"><div><p class="eyebrow">已授权任务</p><h2>任务回收明细</h2></div><el-button plain @click="backToWorklist">返回任务列表</el-button></div>
      <p v-if="state.items.length === 0" class="empty">该任务暂无可回收的目标。</p>
      <ul v-else class="target-list">
        <li v-for="(item, index) in state.items" :key="index"><strong>目标 {{ index + 1 }}</strong><span>执行：{{ executionLabel(item.execution) }}</span><span>跟进：{{ followUpLabel(item.followUpStep) }}</span><span>成效：{{ effectLabel(item.effect) }}</span></li>
      </ul>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { getTeacherTaskRecovery } from '@/api/teacher-task-v2'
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
const queryClassId = () => Array.isArray(route.query.classId) ? route.query.classId[0] : route.query.classId
const publicationId = () => typeof route.params.publicationId === 'string' && /^[1-9]\d*$/.test(route.params.publicationId) ? Number(route.params.publicationId) : null
function refresh() { workspace.refresh(queryClassId()) }
function loadRecovery() { const id = publicationId(); if (id !== null) recovery.refresh(id) }
function backToWorklist() { void router.push({ name: 'TeacherTasks', query: { classId: queryClassId() } }) }
function executionLabel(value: string) { return ({ pending: '待完成', completed: '已完成', skipped: '已跳过' } as Record<string, string>)[value] || '未知' }
function followUpLabel(value: string) { return ({ awaiting_completion: '等待完成', awaiting_assessment: '等待评估', awaiting_teachback: '等待讲解', awaiting_retest: '等待复测', finished: '已结束' } as Record<string, string>)[value] || '未知' }
function effectLabel(value: string) { return ({ not_measurable: '暂不可评估', pending: '等待评估', in_progress: '跟进中', needs_reinforcement: '需要巩固', verified_effective: '已验证有效', incomplete_follow_up: '跟进未完成', not_applicable: '不适用', temporarily_unavailable: '暂不可用' } as Record<string, string>)[value] || '未知' }
watch(workspaceState, current => { if ((current.status === 'ready' || current.status === 'partial') && state.value.status === 'loading') loadRecovery() })
watch(() => auth.activeRole, role => { if (role !== 'teacher') { workspace.invalidate(); recovery.dispose() } })
onMounted(refresh)
onBeforeUnmount(() => { workspace.dispose(); recovery.dispose() })
</script>

<style scoped>
.task-page { max-width: 960px; }.state-card, .recovery-card { padding: 26px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }.state-card { color: var(--color-text-secondary); }.state-card h2 { margin-top: 0; color: var(--color-text-primary); }.heading { display: flex; align-items: end; justify-content: space-between; gap: 12px; }.heading h2 { margin: 4px 0 0; color: var(--color-text-primary); }.eyebrow, .target-list span { margin: 0; color: var(--color-text-secondary); font-size: 13px; }.empty { padding: 28px 16px; color: var(--color-text-secondary); text-align: center; }.target-list { display: grid; gap: 10px; margin: 20px 0 0; padding: 0; list-style: none; }.target-list li { display: grid; grid-template-columns: minmax(110px, 1fr) repeat(3, minmax(120px, 1fr)); gap: 12px; padding: 14px; border-radius: 10px; background: var(--color-bg-page); }.target-list strong { color: var(--color-text-primary); } @media (max-width: 600px) { .state-card, .recovery-card { padding: 20px; }.heading { align-items: flex-start; flex-direction: column; }.heading :deep(.el-button) { width: 100%; }.target-list li { grid-template-columns: 1fr; gap: 6px; } }
</style>
