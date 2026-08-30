<template>
  <main class="page">
    <PageHeader title="教学复盘" description="生成并查看已授权班级的不可变教学复盘。" />
    <section v-if="workspaceState.status === 'loading'" class="card"><el-skeleton :rows="4" animated /></section>
    <section v-else-if="workspaceState.status === 'failed'" class="card"><h2>班级复盘暂时无法加载</h2><p>不会展示此前班级或复盘信息。</p><el-button type="primary" @click="refreshWorkspace">重新加载</el-button></section>
    <section v-else-if="workspaceState.status === 'empty'" class="card"><h2>你目前没有可查看的班级</h2><p>请联系学校确认班级授权。</p></section>
    <template v-else>
      <section v-if="notificationState.status === 'ready' && notificationState.items.length" class="card notifications">
        <div class="heading"><div><small>复盘提醒</small><h2>有 {{ notificationState.unreadCount }} 条未读复盘</h2></div></div>
        <ul><li v-for="item in notificationState.items" :key="item.notificationRef"><div><strong>{{ item.type === 'week' ? '周复盘已生成' : '月复盘已生成' }}{{ item.changeKind === 'revised' ? '（已更新）' : '' }}</strong><span>{{ item.localStart }} 至 {{ item.localEnd }} · 第 {{ item.revision }} 版</span></div><el-button plain type="primary" :loading="notificationState.markingRef === item.notificationRef" @click="openNotification(item.notificationRef)">查看复盘</el-button></li></ul>
        <p v-if="notificationState.actionError" class="error">标记已读失败，请重试。</p>
      </section>
      <section class="card">
        <div class="tabs" role="tablist" aria-label="选择班级"><button v-for="item in workspaceState.classes" :key="item.id" type="button" :class="{ active: workspaceState.selectedClass.id === item.id }" @click="selectClass(item.id)">{{ item.displayName }} · {{ item.learnerCount }} 人</button></div>
        <p v-if="workspaceState.notice === 'class_changed'" class="notice">原班级已不可用，已切换到当前可查看班级。</p>
        <div class="heading"><div><small>当前班级</small><h2>{{ workspaceState.selectedClass.displayName }}</h2></div><el-button plain size="small" @click="refreshReviews">刷新复盘</el-button></div>
        <div class="tabs" role="tablist" aria-label="复盘类型"><button v-for="item in types" :key="item.value" type="button" :class="{ active: type === item.value }" @click="type = item.value">{{ item.label }}</button></div>
        <div class="selector"><el-date-picker v-if="type === 'week'" v-model="weekAnchor" type="date" value-format="YYYY-MM-DD" placeholder="选择周锚点日期" /><el-date-picker v-else-if="type === 'month'" v-model="yearMonth" type="month" value-format="YYYY-MM" placeholder="选择月份" /><template v-else><el-date-picker v-model="stageStart" type="date" value-format="YYYY-MM-DD" placeholder="开始日期" /><span>至</span><el-date-picker v-model="stageEnd" type="date" value-format="YYYY-MM-DD" placeholder="结束日期" /></template><el-button type="primary" :loading="generationState.status === 'submitting'" @click="generate">生成复盘</el-button></div>
        <p v-if="generationState.status === 'watching'" class="notice">{{ jobLabel(generationState.job.status) }}，页面会继续等待结果。</p><p v-else-if="generationState.status === 'failed'" class="error">复盘暂时无法生成，请确认周期后重试。</p>
      </section>
      <section class="card history"><div class="heading"><div><small>历史复盘</small><h2>已生成的版本</h2></div></div><div v-if="listState.status === 'loading'"><el-skeleton :rows="3" animated /></div><div v-else-if="listState.status === 'failed'"><p>复盘记录暂时无法加载。</p><el-button type="primary" @click="refreshReviews">重新加载</el-button></div><p v-else-if="listState.status === 'empty'" class="empty">当前班级还没有已完成的复盘。选择周期后即可生成。</p><ul v-else><li v-for="item in listState.result.history" :key="item.reviewRef"><div><strong>{{ item.localStart }} 至 {{ item.localEnd }}</strong><span>第 {{ item.revision }} 版 · {{ item.summary.roster.coveredCount }}/{{ item.summary.roster.count }} 名学生已有学习输入 · {{ item.summary.tasks.totalCount }} 项任务</span></div><el-button plain type="primary" @click="openDetail(item.reviewRef)">查看详情</el-button></li></ul></section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { createTeachingReview, getLatestTeachingReview, getTeachingReviewHistory, getTeachingReviewJob, getTeachingReviewNotifications, markTeachingReviewNotificationRead, type TeachingReviewSelector } from '@/api/teaching-reviews'
import { createTeachingReviewGenerationResource, createTeachingReviewListResource, createTeachingReviewNotificationResource } from '@/modules/teaching-reviews'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { useAuthStore } from '@/stores/auth'

const types = [{ value: 'week', label: '周复盘' }, { value: 'month', label: '月复盘' }, { value: 'stage', label: '阶段总结' }] as const
const route = useRoute(); const router = useRouter(); const auth = useAuthStore(); const type = ref<(typeof types)[number]['value']>('week')
const weekAnchor = ref(''); const yearMonth = ref(''); const stageStart = ref(''); const stageEnd = ref('')
const workspace = createTeacherWorkspaceContextResource({ loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }), loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }) })
const list = createTeachingReviewListResource({ latest: (id, signal) => getLatestTeachingReview(id, signal).then(r => r.data), history: (id, signal) => getTeachingReviewHistory(id, signal).then(r => r.data) })
const generation = createTeachingReviewGenerationResource({ create: (id, value, key, signal) => createTeachingReview(id, value, key, signal).then(r => r.data), job: (ref, signal) => getTeachingReviewJob(ref, signal).then(r => r.data) })
const notifications = createTeachingReviewNotificationResource({ list: signal => getTeachingReviewNotifications(signal).then(r => r.data), markRead: (ref, signal) => markTeachingReviewNotificationRead(ref, signal).then(r => r.data) })
const workspaceState = computed(() => workspace.state.value); const listState = computed(() => list.state.value); const generationState = computed(() => generation.state.value); const notificationState = computed(() => notifications.state.value)
const queryClassId = () => Array.isArray(route.query.classId) ? route.query.classId[0] : route.query.classId
function classId() { const value = workspaceState.value; return value.status === 'ready' || value.status === 'partial' ? value.selectedClass.id : null }
function syncRoute() { const id = classId(); if (id !== null && queryClassId() !== String(id)) void router.replace({ name: 'TeacherReviews', query: { ...route.query, classId: String(id) } }) }
function refreshWorkspace() { workspace.refresh(queryClassId()) }
function refreshReviews() { const id = classId(); if (id !== null) list.refresh(id) }
function selectClass(id: number) { workspace.selectClass(String(id)); syncRoute(); refreshReviews() }
function selected(): TeachingReviewSelector | null { if (type.value === 'week') return date(weekAnchor.value) ? { type: 'week', anchorDate: weekAnchor.value } : null; if (type.value === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth.value) ? { type: 'month', yearMonth: yearMonth.value } : null; return date(stageStart.value) && date(stageEnd.value) && stageStart.value <= stageEnd.value && distance(stageStart.value, stageEnd.value) <= 365 ? { type: 'stage', startDate: stageStart.value, endDate: stageEnd.value } : null }
function generate() { const id = classId(); const value = selected(); if (id === null || value === null) return; generation.submit(id, value, ref => { refreshReviews(); openDetail(ref) }) }
function openDetail(reviewRef: string) { const id = classId(); if (id !== null) void router.push({ name: 'TeacherReviewDetail', params: { reviewId: reviewRef }, query: { classId: String(id) } }) }
function openNotification(notificationRef: string) { notifications.markRead(notificationRef, notification => { const classId = Number(notification.classRef.slice(6)); void router.push({ name: 'TeacherReviewDetail', params: { reviewId: notification.reviewRef }, query: { classId: String(classId) } }) }) }
function jobLabel(status: string) { return ({ pending: '等待生成', processing: '生成中' } as Record<string, string>)[status] || '正在处理' }
function date(value: string) { const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00.000Z`) : NaN; return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value }; function distance(start: string, end: string) { return Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) }
watch(workspaceState, state => { if (state.status === 'ready' || state.status === 'partial') { syncRoute(); refreshReviews() } }); watch(() => route.query.classId, value => { const state = workspaceState.value; if (state.status === 'ready' || state.status === 'partial') { workspace.selectClass(Array.isArray(value) ? value[0] : value); syncRoute(); refreshReviews() } }); watch(() => auth.activeRole, role => { if (role !== 'teacher') { workspace.invalidate(); list.invalidate(); generation.stop(); notifications.invalidate() } })
onMounted(() => { refreshWorkspace(); notifications.refresh() }); onBeforeUnmount(() => { workspace.dispose(); list.dispose(); generation.dispose(); notifications.dispose() })
</script>

<style scoped>
.page { max-width: 960px; }.card { padding: 26px; border: 1px solid var(--color-border-light); border-radius: 14px; background: var(--color-bg-card); }.notifications, .history { margin-top: 18px; }.tabs, .selector { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; overflow-x: auto; padding-bottom: 8px; }.tabs button { flex: 0 0 auto; padding: 8px 12px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-page); cursor: pointer; }.tabs button.active { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--color-primary-dark); font-weight: 700; }.heading { display: flex; align-items: end; justify-content: space-between; gap: 12px; margin: 18px 0 14px; }.heading h2 { margin: 4px 0 0; }.notice { margin: 12px 0; padding: 10px 12px; border-radius: 8px; background: var(--color-primary-bg); }.notice, .error, small, span { color: var(--color-text-secondary); font-size: 13px; }.error { color: var(--color-danger); }.empty { padding: 28px 12px; text-align: center; color: var(--color-text-secondary); } ul { margin: 0; padding: 0; list-style: none; } li { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 15px 0; border-top: 1px solid var(--color-border-light); } strong, span { display: block; } span { margin-top: 5px; } @media (max-width: 600px) { .card { padding: 20px; }.heading, li { align-items: flex-start; flex-direction: column; }.selector :deep(.el-date-editor), .selector :deep(.el-button), li :deep(.el-button) { width: 100%; } }
</style>
