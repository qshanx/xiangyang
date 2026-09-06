<template>
  <ManagementDashboard v-if="showLegacyManagementDashboard" />
  <div v-else class="teacher-page">
    <header class="page-header">
      <span class="eyebrow">TEACHING WORKSPACE</span>
      <h1>教师工作台</h1>
      <p>只展示当前教师被授权班级的工作入口；班级范围由服务端授权结果决定。</p>
    </header>

    <section v-if="classState.status === 'loading'" class="card state-card">正在读取授权班级…</section>
    <section v-else-if="classState.status === 'failed'" class="card state-card">
      <h2>暂时无法确认班级授权范围</h2>
      <p>为避免显示过期上下文，当前不提供班级工作入口。</p>
      <button class="btn btn-plain" @click="classes.refresh()">重新读取</button>
    </section>
    <section v-else-if="classOptions.length === 0" class="card state-card">
      <h2>暂无授权班级</h2>
      <p v-if="managementRole">先配置班级、添加学生，并将当前账号分配为任课老师；完成后切回教师身份即可发布任务。</p>
      <p v-else>请联系管理员在“班级管理 → 任课老师”中为当前教师绑定班级。</p>
      <button v-if="managementRole" class="btn btn-plain" @click="openClassManagement">配置班级与学生</button>
    </section>
    <template v-else-if="selectedClass">
      <nav v-if="classOptions.length > 1" class="class-tabs" aria-label="选择授权班级">
        <button v-for="item in classOptions" :key="item.id" class="class-tab" :class="{ active: item.id === selectedClass.id }" @click="selectClass(item.id)">{{ item.displayName }}</button>
      </nav>
      <section class="card class-summary">
        <span class="eyebrow">CURRENT CLASS</span>
        <h2>{{ selectedClass.displayName }}</h2>
        <p>当前授权范围共 {{ selectedClass.learnerCount }} 名学生。</p>
      </section>
      <section class="action-grid" aria-label="班级教学入口">
        <button class="card action-card" @click="goTo('/teacher/students')"><span>👥</span><strong>学生名册</strong><small>查看授权名册</small></button>
        <button class="card action-card" @click="goTo(`/teacher/tasks?classId=${selectedClass.id}`)"><span>✅</span><strong>班级任务</strong><small>管理本班任务</small></button>
        <button class="card action-card" @click="goTo(`/teacher/analytics?classId=${selectedClass.id}`)"><span>📊</span><strong>学情分析</strong><small>查看服务端裁剪后的班级摘要</small></button>
        <button class="card action-card" @click="goTo(`/teacher/reviews?classId=${selectedClass.id}`)"><span>🗂️</span><strong>教学复盘</strong><small>查看周期复盘和历史修订</small></button>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { learningInsightHttpAdapter } from '@/api/learning-insight'
import { useAuthStore } from '@/stores/auth'
import { createAuthorizedTeachingClassListResource } from '@/modules/learning-insight'
import { teacherWorkspaceV2Enabled } from '@/config/teacher-workspace'
import ManagementDashboard from '@/views/admin/ManagementDashboard.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const managementRoles = new Set(['admin_super', 'admin_authorized', 'admin_regular'])
const managementRole = computed(() => authStore.availableRoles.find(role => managementRoles.has(role)) ?? null)
const showLegacyManagementDashboard = computed(() =>
  !teacherWorkspaceV2Enabled && managementRoles.has(authStore.activeRole),
)
const classes = createAuthorizedTeachingClassListResource(() => learningInsightHttpAdapter.listAuthorizedClasses())
const classState = computed(() => classes.state.value)
const selectedClassId = ref<number | null>(null)
const classOptions = computed(() => classState.value.status === 'loaded'
  ? classState.value.result.classes.flatMap(item => {
      const match = /^class:([1-9]\d*)$/.exec(item.classRef)
      const id = match ? Number(match[1]) : NaN
      return Number.isSafeInteger(id) && item.displayName.trim() && item.learnerCount >= 0
        ? [{ id, displayName: item.displayName, learnerCount: item.learnerCount }]
        : []
    })
  : [])
const selectedClass = computed(() => classOptions.value.find(item => item.id === selectedClassId.value) ?? classOptions.value[0] ?? null)

function selectClass(classId: number) {
  selectedClassId.value = classId
  void router.replace({ query: { ...route.query, classId: String(classId) } })
}
function goTo(path: string) { void router.push(path) }
async function openClassManagement() {
  if (!managementRole.value) return
  await authStore.switchActiveRole(managementRole.value)
  await router.push('/teacher/classes')
}
function queryClassId(): number | null {
  const value = Array.isArray(route.query.classId) ? route.query.classId[0] : route.query.classId
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : null
}

watch(classOptions, options => { selectedClassId.value = options.some(item => item.id === queryClassId()) ? queryClassId() : options[0]?.id ?? null }, { immediate: true })
watch(() => route.query.classId, () => { const id = queryClassId(); if (classOptions.value.some(item => item.id === id)) selectedClassId.value = id })
watch(() => authStore.activeRole, role => { if (role === 'teacher') classes.refresh(); else selectedClassId.value = null })
onMounted(() => {
  if (!showLegacyManagementDashboard.value) classes.refresh()
})
</script>

<style scoped>
.page-header { margin-bottom: 24px; }.eyebrow { color: var(--color-secondary-dark); font-size: 11px; font-weight: var(--font-weight-bold); letter-spacing: .12em; }.page-header h1, .class-summary h2, .state-card h2 { color: var(--color-brand-ink); margin: 6px 0; }.page-header p, .class-summary p, .state-card p { color: var(--color-text-regular); margin: 0; line-height: 1.7; }.card { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }.state-card { padding: 28px; text-align: center; }.class-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }.class-tab, .btn { border: 0; border-radius: var(--radius-button); cursor: pointer; font: inherit; }.class-tab { background: var(--color-bg-secondary); color: var(--color-text-regular); padding: 8px 14px; }.class-tab.active { background: var(--gradient-green); color: #fff; font-weight: var(--font-weight-bold); }.class-summary { padding: 24px; }.action-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-top: 16px; }.action-card { align-items: flex-start; cursor: pointer; display: flex; flex-direction: column; gap: 8px; padding: 20px; text-align: left; transition: transform var(--transition-fast), box-shadow var(--transition-fast); }.action-card:hover { box-shadow: var(--shadow-md); transform: translateY(-2px); }.action-card span { font-size: 24px; }.action-card strong { color: var(--color-brand-ink); font-size: var(--font-size-md); }.action-card small { color: var(--color-text-secondary); line-height: 1.5; }.btn-plain { background: var(--color-secondary-bg); color: var(--color-secondary-dark); margin-top: 16px; padding: 8px 14px; }@media (max-width: 1024px) { .action-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }@media (max-width: 640px) { .action-grid { grid-template-columns: 1fr; } }
</style>
