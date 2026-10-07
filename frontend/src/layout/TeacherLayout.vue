<template>
  <AppMainLayout class="teacher-layout" :class="{ 'compact-teaching': isTeachingWorkspace }" :user-name="userDisplayName" :brand-subtitle="workspaceLabel" avatar-variant="blue" :workspace-theme="workspaceTheme">
    <template #sidebar>
      <template v-if="isTeachingWorkspace">
        <div class="nav-section nav-section--grouped">
          <p class="nav-section-title"><span>工作区</span><span class="nav-section-en">· WORKSPACE</span></p>
          <a class="nav-item" :href="router.resolve('/teacher/dashboard').href" :class="{ 'router-link-active': isTeachingWorkspace }" :aria-current="isTeachingWorkspace ? 'page' : undefined" @click="goTo($event, '/teacher/dashboard')">
            <span class="nav-icon" aria-hidden="true">🎓</span><span class="nav-label">教学</span>
          </a>
        </div>
        <div v-if="canReviewTextbookKnowledge" class="nav-section nav-section--grouped nav-section--orange">
          <p class="nav-section-title"><span>教材</span><span class="nav-section-en">· TEXTBOOK</span></p>
          <a class="nav-item" :href="router.resolve('/teacher/textbook-knowledge-review').href" :class="{ 'router-link-active': isActive('/teacher/textbook-knowledge-review') }" :aria-current="isActive('/teacher/textbook-knowledge-review') ? 'page' : undefined" @click="goTo($event, '/teacher/textbook-knowledge-review')"><span class="nav-icon" aria-hidden="true">🔎</span><span class="nav-label">教材识别复核</span></a>
        </div>
      </template>

      <template v-else-if="isQualityReviewer">
        <div class="nav-section nav-section--blue">
          <a class="nav-item" :href="router.resolve('/quality-review').href" :class="{ 'router-link-active': isActive('/quality-review') }" :aria-current="isActive('/quality-review') ? 'page' : undefined" @click="goTo($event, '/quality-review')">
            <span class="nav-icon" aria-hidden="true">🔎</span><span class="nav-label">AI 回答质量复核</span>
          </a>
        </div>
      </template>

      <template v-else-if="isManagementWorkspace">
        <div class="nav-section">
          <a class="nav-item" :href="router.resolve('/teacher/management').href" :class="{ 'router-link-active': isActive('/teacher/management') }" :aria-current="isActive('/teacher/management') ? 'page' : undefined" @click="goTo($event, '/teacher/management')">
            <span class="nav-icon" aria-hidden="true">🏠</span><span class="nav-label">管理工作区</span>
          </a>
        </div>
        <div class="nav-section nav-section--grouped">
          <p class="nav-section-title"><span>系统</span><span class="nav-section-en">· SYSTEM</span></p>
          <a class="nav-item" :href="router.resolve('/teacher/users').href" :class="{ 'router-link-active': isActive('/teacher/users') }" :aria-current="isActive('/teacher/users') ? 'page' : undefined" @click="goTo($event, '/teacher/users')"><span class="nav-icon" aria-hidden="true">👥</span><span class="nav-label">用户管理</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/roles').href" :class="{ 'router-link-active': isActive('/teacher/roles') }" :aria-current="isActive('/teacher/roles') ? 'page' : undefined" @click="goTo($event, '/teacher/roles')"><span class="nav-icon" aria-hidden="true">🔐</span><span class="nav-label">角色权限</span></a>
        </div>
        <div class="nav-section nav-section--grouped">
          <p class="nav-section-title"><span>基础资料</span><span class="nav-section-en">· BASE DATA</span></p>
          <a class="nav-item" :href="router.resolve('/teacher/grades').href" :class="{ 'router-link-active': isActive('/teacher/grades') }" :aria-current="isActive('/teacher/grades') ? 'page' : undefined" @click="goTo($event, '/teacher/grades')"><span class="nav-icon" aria-hidden="true">📚</span><span class="nav-label">年级管理</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/subjects').href" :class="{ 'router-link-active': isActive('/teacher/subjects') }" :aria-current="isActive('/teacher/subjects') ? 'page' : undefined" @click="goTo($event, '/teacher/subjects')"><span class="nav-icon" aria-hidden="true">📖</span><span class="nav-label">学科管理</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/textbooks').href" :class="{ 'router-link-active': isActive('/teacher/textbooks') }" :aria-current="isActive('/teacher/textbooks') ? 'page' : undefined" @click="goTo($event, '/teacher/textbooks')"><span class="nav-icon" aria-hidden="true">📗</span><span class="nav-label">教材版本</span></a>
        </div>
        <div class="nav-section nav-section--grouped nav-section--orange">
          <p class="nav-section-title"><span>资源</span><span class="nav-section-en">· CONTENT</span></p>
          <a class="nav-item" :href="router.resolve('/teacher/course-library').href" :class="{ 'router-link-active': isActive('/teacher/course-library') }" :aria-current="isActive('/teacher/course-library') ? 'page' : undefined" @click="goTo($event, '/teacher/course-library')"><span class="nav-icon" aria-hidden="true">📚</span><span class="nav-label">课程模板</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/knowledge-base').href" :class="{ 'router-link-active': isActive('/teacher/knowledge-base') }" :aria-current="isActive('/teacher/knowledge-base') ? 'page' : undefined" @click="goTo($event, '/teacher/knowledge-base')"><span class="nav-icon" aria-hidden="true">📖</span><span class="nav-label">知识库管理</span></a>
          <a v-if="canReviewTextbookKnowledge" class="nav-item" :href="router.resolve('/teacher/textbook-knowledge-review').href" :class="{ 'router-link-active': isActive('/teacher/textbook-knowledge-review') }" :aria-current="isActive('/teacher/textbook-knowledge-review') ? 'page' : undefined" @click="goTo($event, '/teacher/textbook-knowledge-review')"><span class="nav-icon" aria-hidden="true">🔎</span><span class="nav-label">教材识别复核</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/vocabulary').href" :class="{ 'router-link-active': isActive('/teacher/vocabulary') }" :aria-current="isActive('/teacher/vocabulary') ? 'page' : undefined" @click="goTo($event, '/teacher/vocabulary')"><span class="nav-icon" aria-hidden="true">🔤</span><span class="nav-label">教材词汇</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/questions').href" :class="{ 'router-link-active': isActive('/teacher/questions') }" :aria-current="isActive('/teacher/questions') ? 'page' : undefined" @click="goTo($event, '/teacher/questions')"><span class="nav-icon" aria-hidden="true">❓</span><span class="nav-label">题库管理</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/lesson-question-banks').href" :class="{ 'router-link-active': isActive('/teacher/lesson-question-banks') }" :aria-current="isActive('/teacher/lesson-question-banks') ? 'page' : undefined" @click="goTo($event, '/teacher/lesson-question-banks')"><span class="nav-icon" aria-hidden="true">🧩</span><span class="nav-label">课时固定题库</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/classes').href" :class="{ 'router-link-active': isActive('/teacher/classes') }" :aria-current="isActive('/teacher/classes') ? 'page' : undefined" @click="goTo($event, '/teacher/classes')"><span class="nav-icon" aria-hidden="true">🏫</span><span class="nav-label">班级管理</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/projects').href" :class="{ 'router-link-active': isActive('/teacher/projects') }" :aria-current="isActive('/teacher/projects') ? 'page' : undefined" @click="goTo($event, '/teacher/projects')"><span class="nav-icon" aria-hidden="true">📋</span><span class="nav-label">教学项目</span></a>
        </div>
        <div class="nav-section nav-section--grouped nav-section--blue">
          <p class="nav-section-title"><span>AI</span><span class="nav-section-en">· DATA</span></p>
          <a class="nav-item" :href="router.resolve('/teacher/models').href" :class="{ 'router-link-active': isActive('/teacher/models') }" :aria-current="isActive('/teacher/models') ? 'page' : undefined" @click="goTo($event, '/teacher/models')"><span class="nav-icon" aria-hidden="true">🤖</span><span class="nav-label">AI 模型管理</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/prompts').href" :class="{ 'router-link-active': isActive('/teacher/prompts') }" :aria-current="isActive('/teacher/prompts') ? 'page' : undefined" @click="goTo($event, '/teacher/prompts')"><span class="nav-icon" aria-hidden="true">🔧</span><span class="nav-label">指令库管理</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/tokens').href" :class="{ 'router-link-active': isActive('/teacher/tokens') }" :aria-current="isActive('/teacher/tokens') ? 'page' : undefined" @click="goTo($event, '/teacher/tokens')"><span class="nav-icon" aria-hidden="true">💰</span><span class="nav-label">Token 统计</span></a>
          <a v-if="canViewProductAnalytics(authStore.activeRole, authStore.permissions)" class="nav-item" :href="router.resolve('/teacher/product-analytics').href" :class="{ 'router-link-active': isActive('/teacher/product-analytics') }" @click="goTo($event, '/teacher/product-analytics')"><span class="nav-icon" aria-hidden="true">📈</span><span class="nav-label">客户使用分析</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/login-logs').href" :class="{ 'router-link-active': isActive('/teacher/login-logs') }" :aria-current="isActive('/teacher/login-logs') ? 'page' : undefined" @click="goTo($event, '/teacher/login-logs')"><span class="nav-icon" aria-hidden="true">🔑</span><span class="nav-label">登录日志</span></a>
          <a class="nav-item" :href="router.resolve('/teacher/audit-logs').href" :class="{ 'router-link-active': isActive('/teacher/audit-logs') }" :aria-current="isActive('/teacher/audit-logs') ? 'page' : undefined" @click="goTo($event, '/teacher/audit-logs')"><span class="nav-icon" aria-hidden="true">📋</span><span class="nav-label">审计日志</span></a>
        </div>
      </template>

      <div class="nav-section nav-section--grouped">
        <p class="nav-section-title"><span>设置</span><span class="nav-section-en">· SETTINGS</span></p>
        <a class="nav-item" :href="router.resolve('/teacher/profile').href" :class="{ 'router-link-active': isActive('/teacher/profile') }" :aria-current="isActive('/teacher/profile') ? 'page' : undefined" @click="goTo($event, '/teacher/profile')">
          <span class="nav-icon" aria-hidden="true">👤</span><span class="nav-label">个人中心</span>
        </a>
      </div>
    </template>
    <template #context-navigation>
      <nav v-if="isTeachingWorkspace" class="teacher-context-navigation" aria-label="教学导航">
        <a
          v-for="item in teachingNavigationItems"
          :key="item.path"
          class="teacher-context-tab"
          :class="{ active: isActive(item.path) }"
          :href="router.resolve(item.path).href"
          :aria-current="isActive(item.path) ? 'page' : undefined"
          @click="goTo($event, item.path)"
        >{{ item.label }}</a>
      </nav>
    </template>
    <div class="teacher-content"><router-view /></div>
  </AppMainLayout>

  <Teleport to="body">
    <div v-if="(!teacherWorkspaceV2Enabled || isManagementWorkspace) && batchStore.minimized && batchStore.isRunning" class="batch-mini-card" @click="restoreBatchProgress">
      <div class="bmc-header"><span class="bmc-title">📊 批量生成课时内容</span><span class="bmc-icon">⏳</span></div>
      <div class="bmc-body"><span class="bmc-progress-text">{{ batchStore.progress.completed + batchStore.progress.failed }}/{{ batchStore.progress.total }}</span><el-progress :percentage="batchStore.percentage" :stroke-width="6" /></div>
      <div class="bmc-footer"><span class="bmc-current">{{ batchStore.progress.current || '准备中...' }}</span><el-button text size="small" @click.stop="restoreBatchProgress" style="font-size:11px;padding:0">展开查看</el-button></div>
    </div>
    <div v-else-if="(!teacherWorkspaceV2Enabled || isManagementWorkspace) && batchStore.minimized && batchStore.isDone" class="batch-mini-card batch-mini-done" @click="restoreBatchProgress">
      <div class="bmc-header"><span class="bmc-title">📊 批量生成课时内容</span><span class="bmc-icon">{{ batchStore.progress.failed > 0 ? '⚠️' : '✅' }}</span></div>
      <div class="bmc-body"><span class="bmc-progress-text">已完成 {{ batchStore.progress.completed }}/{{ batchStore.progress.total }}{{ batchStore.progress.failed > 0 ? '，失败 ' + batchStore.progress.failed : '' }}</span><el-progress :percentage="100" :stroke-width="6" :status="batchStore.progress.failed > 0 ? 'exception' : 'success'" /></div>
      <div class="bmc-footer"><span style="font-size:11px;color:var(--color-text-secondary)">点击查看详情</span><el-button text size="small" @click.stop="batchStore.reset()" style="font-size:11px;padding:0">关闭</el-button></div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { canViewProductAnalytics } from '@/modules/product-analytics'
import '@/styles/management-layout.scss'
import { useRoute, useRouter } from 'vue-router'
import AppMainLayout from './AppMainLayout.vue'
import { useBatchGenerateStore } from '@/stores/batchGenerate'
import { useAuthStore } from '@/stores/auth'
import { useNavigationReset } from '@/composables/useNavigationReset'
import { teacherWorkspaceV2Enabled } from '@/config/teacher-workspace'

const managementRoles = new Set(['admin_super', 'admin_authorized', 'admin_regular'])
const batchStore = useBatchGenerateStore()
const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()
const { navigateTo } = useNavigationReset()

const isTeachingWorkspace = computed(() => authStore.activeRole === 'teacher')
const isQualityReviewer = computed(() => authStore.activeRole === 'admin_quality_reviewer')
const isManagementWorkspace = computed(() => managementRoles.has(authStore.activeRole))
const canReviewTextbookKnowledge = computed(() => authStore.activeRole === 'admin_super' || (
  ['teacher', 'admin_authorized'].includes(authStore.activeRole)
  && authStore.permissions.includes('course:view')
  && authStore.permissions.includes('knowledge_base:view')
))
const workspaceTheme = computed<'teacher' | 'admin'>(() => isTeachingWorkspace.value ? 'teacher' : 'admin')
const teachingNavigationItems = [
  { path: '/teacher/dashboard', label: '看板' },
  { path: '/teacher/students', label: '学生名册' },
  { path: '/teacher/tasks', label: '班级任务' },
  { path: '/teacher/test-center', label: '测试管理' },
  { path: '/teacher/paper-assessments', label: '试卷代收' },
  { path: '/teacher/analytics', label: '学情分析' },
  { path: '/teacher/reviews', label: '教学复盘' },
]
const workspaceLabel = computed(() => isQualityReviewer.value ? '质量复核' : teacherWorkspaceV2Enabled && isManagementWorkspace.value ? '管理工作区' : '教师端 · 班级教学')
const userDisplayName = computed(() => {
  if (authStore.activeRole === 'admin_super') return '超级管理员'
  if (authStore.activeRole === 'admin_authorized') return '授权管理员'
  if (authStore.activeRole === 'admin_regular') return '普通管理员'
  if (authStore.activeRole === 'admin_quality_reviewer') return '质量审核员'
  return '老师'
})

function restoreBatchProgress() {
  if (!batchStore.courseId) return
  if (route.path === '/teacher/course-library') batchStore.restore()
  else void router.push(`/teacher/course-library?batchOpen=${Date.now()}`)
}

function goTo(event: MouseEvent, path: string) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigateTo(path)
}
function isActive(basePath: string): boolean { return route.path === basePath || route.path.startsWith(`${basePath}/`) }
</script>

<style scoped>
.teacher-layout :deep(.sidebar-header) { background: var(--gradient-panel-hero); }
.teacher-layout :deep(.sidebar-menu) { padding: 16px 12px; }
.nav-section {
  --nav-accent: var(--color-brand-ink);
  --nav-tint: var(--color-secondary-bg);
  padding: 0;
}
.nav-section + .nav-section { margin-top: 16px; }
.nav-section--grouped { background: var(--nav-tint); padding: 10px; border-radius: var(--radius-lg); }
.nav-section--orange { --nav-accent: var(--color-focus-ring); --nav-tint: var(--color-primary-bg); }
.nav-section--blue { --nav-accent: color-mix(in oklch, var(--color-brand-blue-dark) 85%, black); --nav-tint: var(--color-brand-blue-bg); }
.nav-section-title { display: flex; align-items: baseline; gap: 6px; font-size: 15px; font-weight: var(--font-weight-extrabold); text-transform: uppercase; color: var(--nav-accent); border-bottom: 1px solid color-mix(in oklch, var(--nav-accent) 18%, white); margin: 0 0 5px; padding: 0 4px 9px; }
.nav-section-en { font-size: 9px; font-weight: var(--font-weight-regular); letter-spacing: .02em; }
.nav-item { display: flex; width: 100%; align-items: center; gap: 10px; padding: 7px 8px; min-height: 44px; box-sizing: border-box; font: inherit; font-size: 13px; color: var(--color-text-regular); background: transparent; border: 1px solid transparent; border-radius: var(--radius-md); margin: 0 0 2px; transition: background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast); text-align: left; text-decoration: none; cursor: pointer; }
.nav-item:hover { background: var(--color-bg-card); color: var(--color-brand-ink); }
.nav-icon { display: inline-flex; align-items: center; justify-content: center; font-size: 16px; width: 24px; height: 24px; border-radius: var(--radius-sm); flex-shrink: 0; }
.nav-label { white-space: nowrap; }
.nav-item.router-link-active { background: var(--gradient-sun); color: var(--color-text-on-bright); font-weight: var(--font-weight-bold); }
.nav-item.router-link-active::after { content: '›'; margin-left: auto; font-size: 20px; font-weight: var(--font-weight-regular); line-height: 1; }
.nav-item:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
.teacher-context-navigation { display: flex; flex-shrink: 0; align-items: stretch; gap: 4px; min-height: 56px; padding: 0 34px; overflow-x: auto; background: var(--color-bg-card); border-bottom: 1px solid var(--color-border-light); scrollbar-width: thin; }
.teacher-context-tab { display: inline-flex; flex: 0 0 auto; align-items: center; min-height: 56px; padding: 0 14px; border-bottom: 3px solid transparent; color: var(--color-text-secondary); font-size: 14px; font-weight: var(--font-weight-medium); text-decoration: none; white-space: nowrap; transition: color var(--transition-fast), border-color var(--transition-fast), background-color var(--transition-fast); }
.teacher-context-tab:hover { color: var(--color-brand-ink); background: var(--color-secondary-bg); }
.teacher-context-tab.active { border-bottom-color: var(--color-primary); color: var(--color-brand-ink); font-weight: var(--font-weight-bold); }
.teacher-context-tab:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: -3px; }
@media (min-width: 769px) {
  .teacher-layout :deep(.sidebar:not(.collapsed)) { width: 260px; }
  .teacher-layout.compact-teaching :deep(.sidebar:not(.collapsed)) { width: 200px; }
  .teacher-layout.compact-teaching :deep(.sidebar:not(.collapsed) .sidebar-header) { padding: 0 14px; }
  .teacher-layout :deep(.sidebar.collapsed .sidebar-menu) { padding: 16px 8px; }
  .teacher-layout :deep(.sidebar.collapsed .nav-section) { padding: 0; background: transparent; }
  .teacher-layout :deep(.sidebar.collapsed .nav-section + .nav-section) { margin-top: 12px; }
  .teacher-layout :deep(.sidebar.collapsed .nav-section-title),
  .teacher-layout :deep(.sidebar.collapsed .nav-item::after) { display: none; }
  .teacher-layout :deep(.sidebar.collapsed .nav-label) { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); }
  .teacher-layout :deep(.sidebar.collapsed .nav-item) { justify-content: center; padding: 6px 0; margin-left: 0; }
}
@media (max-width: 768px) {
  .teacher-context-navigation { min-height: 48px; padding: 0 12px; }
  .teacher-context-tab { min-height: 48px; padding: 0 12px; font-size: 13px; }
}
@media (prefers-reduced-motion: reduce) {
  .nav-item, .teacher-context-tab { transition: none; }
}
.teacher-content { width: 100%; min-height: 100%; }
.teacher-content :deep(.teacher-page) { width: 100%; margin: 0; padding: 0; box-sizing: border-box; }
.teacher-content :deep(.ph-title) { font-size: 24px; font-weight: 700; color: var(--color-text-primary); margin: 0; line-height: 1.3; }
.teacher-content :deep(.ph-desc) { font-size: 13px; color: var(--color-text-secondary); margin: 6px 0 0; line-height: 1.5; }
.teacher-content :deep(.empty-state) { text-align: center; padding: 80px 20px; }
.teacher-content :deep(.empty-state .empty-icon) { font-size: 48px; margin-bottom: 16px; }
.teacher-content :deep(.empty-state h3) { font-size: 18px; font-weight: 600; color: var(--color-text-primary); margin: 0 0 8px; }
.teacher-content :deep(.empty-state p) { font-size: 14px; color: var(--color-text-secondary); margin: 0; }
</style>

<style>
.batch-mini-card { position: fixed; bottom: 24px; right: 24px; width: 300px; background: var(--color-bg-card); border-radius: 10px; box-shadow: var(--shadow-lg); padding: 12px 16px; z-index: 9999; cursor: pointer; transition: all 0.2s; border: 1px solid var(--color-border); }
.batch-mini-card:hover { box-shadow: 0 6px 28px rgba(0,0,0,0.2); transform: translateY(-1px); }
.batch-mini-done { border-left: 4px solid var(--color-success); }
.bmc-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.bmc-title { font-size: 13px; font-weight: 600; color: var(--color-text-primary); }
.bmc-icon { font-size: 16px; }
.bmc-body { margin-bottom: 4px; }
.bmc-progress-text { font-size: 12px; color: var(--color-text-secondary); display: block; margin-bottom: 4px; }
.bmc-footer { display: flex; align-items: center; justify-content: space-between; margin-top: 4px; }
.bmc-current { font-size: 11px; color: var(--color-text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 180px; }
</style>
