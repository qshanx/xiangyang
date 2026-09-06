<template>
  <main class="roster-page">
    <PageHeader title="学生名册" description="查看当前获授权班级中的在班学生。" />

    <section v-if="state.status === 'loading'" class="state-card"><el-skeleton :rows="4" animated /></section>
    <section v-else-if="state.status === 'failed'" class="state-card"><h2>学生名册暂时无法加载</h2><p>不会显示旧班级或旧学生信息。</p><el-button type="primary" @click="refresh">重新加载</el-button></section>
    <section v-else-if="state.status === 'empty'" class="state-card"><h2>你目前没有可查看的班级</h2><p>请联系学校确认班级授权。</p></section>
    <template v-else>
      <section class="roster-card" aria-label="授权班级与学生名册">
        <div class="class-tabs" role="tablist" aria-label="选择班级">
          <button v-for="item in state.classes" :key="item.id" type="button" role="tab" :aria-selected="state.selectedClass.id === item.id" :class="{ active: state.selectedClass.id === item.id }" @click="selectClass(item.id)">{{ item.displayName }} · {{ item.learnerCount }} 人</button>
        </div>
        <div class="roster-heading"><div><p class="eyebrow">当前班级</p><h2>{{ state.selectedClass.displayName }}</h2></div><el-button plain size="small" @click="refresh">刷新名册</el-button></div>
        <p v-if="state.notice === 'class_changed'" class="notice">原班级已不可用，已为你切换到当前可查看班级。</p>
        <p v-else-if="state.notice === 'roster_unavailable'" class="notice">学生名册暂时无法加载，请稍后重试。</p>
        <p v-else-if="state.notice === 'count_changed'" class="notice">名单刚刚发生变化，当前展示 {{ state.learners.length }} 人。</p>
        <el-input :model-value="rosterQuery" aria-label="按学生姓名筛选" clearable placeholder="输入学生姓名筛选" @update:model-value="setRosterQuery" />
        <p v-if="state.notice !== 'roster_unavailable'" class="roster-count">当前展示 {{ state.learners.length }} 人</p>
        <div v-if="state.notice === 'roster_unavailable'" class="roster-empty">学生名册暂时无法加载。</div>
        <div v-else-if="state.selectedClass.learnerCount === 0" class="roster-empty"><p>这个班级暂无在班学生。</p><el-button type="primary" @click="openClassSetup">去加入学生</el-button></div>
        <div v-else-if="state.learners.length === 0" class="roster-empty">没有找到符合条件的学生。</div>
        <ul v-else class="roster-list">
          <li v-for="learner in state.learners" :key="learner.id"><div><strong>{{ learner.displayName }}</strong><span>在班</span></div><el-button plain type="primary" @click="openInsight(learner.id)">查看学情</el-button></li>
        </ul>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { createTeacherWorkspaceContextResource } from '@/modules/teacher-workspace-context'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const resource = createTeacherWorkspaceContextResource({
  loadAuthorizedClasses: signal => learningInsightHttpAdapter.listAuthorizedClasses({ signal }),
  loadAuthorizedLearners: signal => learningInsightHttpAdapter.listAuthorizedLearners({ signal }),
})
const state = computed(() => resource.state.value)
const rosterQuery = ref('')
const routeClassId = () => Array.isArray(route.query.classId) ? route.query.classId[0] : route.query.classId
function syncRoute() {
  const current = state.value
  if (current.status !== 'ready' && current.status !== 'partial') return
  const classId = String(current.selectedClass.id)
  if (routeClassId() === classId) return
  void router.replace({ name: 'TeacherStudents', query: { ...route.query, classId } })
}
function refresh() { resource.refresh(routeClassId()) }
function selectClass(classId: number) { resource.selectClass(String(classId)); syncRoute() }
function setRosterQuery(value: string) { rosterQuery.value = value; resource.setRosterQuery(value) }
function openClassSetup() { void router.push({ name: 'TeacherMyClasses' }) }
function openInsight(studentId: number) {
  const current = state.value
  if (current.status !== 'ready' && current.status !== 'partial') return
  void router.push({ name: 'TeacherAnalytics', query: { classId: String(current.selectedClass.id), studentId: String(studentId) } })
}

watch(() => route.query.classId, value => {
  const current = state.value
  if (current.status === 'ready' || current.status === 'partial') { resource.selectClass(Array.isArray(value) ? value[0] : value); syncRoute() }
})
watch(state, syncRoute)
watch(() => auth.activeRole, role => { if (role !== 'teacher') resource.invalidate() })
onMounted(refresh)
onBeforeUnmount(() => resource.dispose())
</script>

<style scoped>
.roster-page { max-width: 960px; }.state-card, .roster-card { padding: 26px; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 14px; }.state-card { color: var(--color-text-secondary); }.state-card h2 { margin-top: 0; color: var(--color-text-primary); }.class-tabs { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 8px; }.class-tabs button { flex: 0 0 auto; padding: 8px 12px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-page); color: var(--color-text-regular); cursor: pointer; }.class-tabs button.active { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--color-primary-dark); font-weight: 700; }.roster-heading { display: flex; align-items: end; justify-content: space-between; gap: 12px; margin: 22px 0 16px; }.roster-heading h2 { margin: 4px 0 0; color: var(--color-text-primary); }.eyebrow, .roster-count, .notice, .roster-list span { color: var(--color-text-secondary); font-size: 13px; }.eyebrow { margin: 0; }.notice { margin: 0 0 14px; padding: 10px 12px; border-radius: 8px; background: var(--color-primary-bg); }.roster-count { margin: 12px 0; }.roster-empty { padding: 30px 16px; color: var(--color-text-secondary); text-align: center; background: var(--color-bg-page); border-radius: 10px; }.roster-empty p { margin: 0 0 14px; }.roster-list { margin: 16px 0 0; padding: 0; list-style: none; }.roster-list li { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 15px 0; border-top: 1px solid var(--color-border-light); }.roster-list strong, .roster-list span { display: block; }.roster-list span { margin-top: 5px; } @media (max-width: 600px) { .state-card, .roster-card { padding: 20px; }.roster-heading, .roster-list li { align-items: flex-start; flex-direction: column; }.roster-heading :deep(.el-button), .roster-list :deep(.el-button) { width: 100%; } }
</style>
