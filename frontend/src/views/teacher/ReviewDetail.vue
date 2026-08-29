<template>
  <main class="page">
    <PageHeader title="复盘详情" description="仅展示服务端冻结的班级聚合与修订版本。" />
    <section v-if="workspaceState.status === 'loading' || detailState.status === 'loading'" class="card"><el-skeleton :rows="5" animated /></section>
    <section v-else-if="workspaceState.status === 'failed' || detailState.status === 'failed'" class="card"><h2>复盘详情暂时无法加载</h2><p>不会展示此前复盘内容。</p><el-button type="primary" @click="safeReturn">返回教学复盘</el-button></section>
    <section v-else-if="workspaceState.status === 'empty'" class="card"><h2>你目前没有可查看的班级</h2><p>请联系学校确认班级授权。</p></section>
    <section v-else-if="detailState.status === 'ready'" class="card">
      <div class="heading"><div><small>{{ detailState.result.detail.localStart }} 至 {{ detailState.result.detail.localEnd }}</small><h2>第 {{ detailState.result.detail.revision }} 版班级复盘</h2></div><el-button plain @click="safeReturn">返回列表</el-button></div>
      <div v-if="detailState.result.revisions.length > 1" class="tabs" role="tablist" aria-label="选择修订版本"><button v-for="item in detailState.result.revisions" :key="item.reviewRef" type="button" :class="{ active: reviewRef === item.reviewRef }" @click="selectRevision(item.reviewRef)">第 {{ item.revision }} 版</button></div>
      <div class="tabs" role="tablist" aria-label="复盘分区"><button v-for="item in tabs" :key="item.value" type="button" :class="{ active: tab === item.value }" @click="tab = item.value">{{ item.label }}</button></div>
      <section v-if="tab === 'overview'" class="grid"><article><small>学习输入</small><strong>{{ detailState.result.detail.summary.roster.coveredCount }}/{{ detailState.result.detail.summary.roster.count }} 人</strong><p>其余 {{ detailState.result.detail.summary.roster.insufficientDataCount }} 人数据待补齐</p></article><article><small>学习活动</small><strong>{{ detailState.result.detail.summary.learning.activityCount }} 条</strong><p>覆盖 {{ detailState.result.detail.summary.learning.contentCoverageCount }} 项内容</p></article><article><small>任务完成</small><strong>{{ detailState.result.detail.summary.tasks.completedCount }}/{{ detailState.result.detail.summary.tasks.totalCount }} 项</strong><p>待完成 {{ detailState.result.detail.summary.tasks.pendingCount }} 项</p></article></section>
      <section v-else-if="tab === 'tasks'" class="grid"><article><small>提前完成</small><strong>{{ detailState.result.detail.summary.tasks.cohortAtClose?.completedEarly ?? '数据待补齐' }}</strong></article><article><small>按期完成</small><strong>{{ detailState.result.detail.summary.tasks.cohortAtClose?.completedOnTime ?? '数据待补齐' }}</strong></article><article><small>期末待完成</small><strong>{{ detailState.result.detail.summary.tasks.cohortAtClose?.pendingAtClose ?? '数据待补齐' }}</strong></article><article><small>需要强化</small><strong>{{ detailState.result.detail.summary.tasks.effectAtClose?.needsReinforcement ?? '数据待补齐' }}</strong></article></section>
      <section v-else class="suggestions"><p v-if="detailState.result.detail.metadata.suggestionCandidates.length === 0">当前没有可采用的班级聚合建议。</p><article v-for="item in detailState.result.detail.metadata.suggestionCandidates" :key="item.actionType"><strong>{{ suggestionLabel(item.actionType) }}</strong><p>{{ item.evidence.numerator }}/{{ item.evidence.denominator }} 项任务符合该聚合条件。创建任务仍需在任务页重新确认。</p></article></section>
      <p class="privacy">生成于 {{ detailState.result.detail.metadata.generatedAt }}；页面不展示学生、答案、证据或私密对话。</p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { getTeachingReviewDetail, getTeachingReviewRevisions } from '@/api/teaching-reviews'
import { createTeachingReviewDetailResource } from '@/modules/teaching-reviews'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { useAuthStore } from '@/stores/auth'

const tabs = [{ value: 'overview', label: '班级概览' }, { value: 'tasks', label: '任务完成' }, { value: 'suggestions', label: '教学建议' }] as const
const route = useRoute(); const router = useRouter(); const auth = useAuthStore(); const tab = ref<(typeof tabs)[number]['value']>('overview')
const workspace = createTeacherWorkspaceContextResource({ loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }), loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }) })
const detail = createTeachingReviewDetailResource({ detail: (classId, ref, signal) => getTeachingReviewDetail(classId, ref, signal).then(r => r.data), revisions: (classId, ref, signal) => getTeachingReviewRevisions(classId, ref, signal).then(r => r.data) })
const workspaceState = computed(() => workspace.state.value); const detailState = computed(() => detail.state.value)
const reviewRef = computed(() => typeof route.params.reviewId === 'string' ? route.params.reviewId : '')
const queryClassId = () => Array.isArray(route.query.classId) ? route.query.classId[0] : route.query.classId
function selectedClassId() { const value = workspaceState.value; return value.status === 'ready' || value.status === 'partial' ? value.selectedClass.id : null }
function loadIfAuthorized() { const id = selectedClassId(); if (id === null || queryClassId() !== String(id) || !validReviewRef(reviewRef.value)) { safeReturn(); return }; detail.refresh(id, reviewRef.value) }
function safeReturn() { detail.invalidate(); const id = selectedClassId(); void router.replace({ name: 'TeacherReviews', query: id === null ? {} : { classId: String(id) } }) }
function selectRevision(next: string) { const id = selectedClassId(); if (id !== null && validReviewRef(next)) void router.replace({ name: 'TeacherReviewDetail', params: { reviewId: next }, query: { classId: String(id) } }) }
function suggestionLabel(value: string) { return value === 'needs_reinforcement' ? '安排巩固任务' : '跟进未完成任务' }
function validReviewRef(value: string) { return /^class-teaching-review:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
watch(workspaceState, state => { if (state.status === 'ready' || state.status === 'partial') loadIfAuthorized() }); watch([() => route.query.classId, reviewRef], loadIfAuthorized); watch(() => auth.activeRole, role => { if (role !== 'teacher') { workspace.invalidate(); detail.invalidate() } })
onMounted(() => workspace.refresh(queryClassId())); onBeforeUnmount(() => { workspace.dispose(); detail.dispose() })
</script>

<style scoped>
.page { max-width: 960px; }.card { padding: 26px; border: 1px solid var(--color-border-light); border-radius: 14px; background: var(--color-bg-card); }.heading { display: flex; align-items: end; justify-content: space-between; gap: 12px; }.heading h2 { margin: 4px 0 18px; }.tabs { display: flex; gap: 8px; overflow-x: auto; padding: 8px 0; }.tabs button { flex: 0 0 auto; padding: 8px 12px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-page); cursor: pointer; }.tabs button.active { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--color-primary-dark); font-weight: 700; }.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }.grid article, .suggestions article { padding: 16px; border-radius: 10px; background: var(--color-bg-page); }.grid strong { display: block; margin: 7px 0; color: var(--color-text-primary); font-size: 22px; }.grid p, .suggestions p, small, .privacy { color: var(--color-text-secondary); font-size: 13px; }.suggestions { display: grid; gap: 10px; margin-top: 16px; }.privacy { margin: 20px 0 0; } @media (max-width: 600px) { .card { padding: 20px; }.heading { align-items: flex-start; flex-direction: column; }.heading :deep(.el-button) { width: 100%; }.grid { grid-template-columns: 1fr; } }
</style>
