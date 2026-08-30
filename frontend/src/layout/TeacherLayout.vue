<template>
  <AppMainLayout :user-name="userDisplayName" :brand-subtitle="workspaceLabel" avatar-variant="blue">
    <template #sidebar>
      <template v-if="isTeachingWorkspace">
        <div class="nav-section">
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/dashboard') }" @click="goTo('/teacher/dashboard')">
            <span class="nav-icon">🏠</span><span class="nav-label">教师工作台</span>
          </a>
        </div>
        <div class="nav-section">
          <p class="nav-section-title">教学 · TEACHING</p>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/students') }" @click="goTo('/teacher/students')">
            <span class="nav-icon">👥</span><span class="nav-label">学生名册</span>
          </a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/tasks') }" @click="goTo('/teacher/tasks')">
            <span class="nav-icon">✅</span><span class="nav-label">班级任务</span>
          </a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/paper-assessments') }" @click="goTo('/teacher/paper-assessments')">
            <span class="nav-icon">📝</span><span class="nav-label">试卷代收</span>
          </a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/collaboration-reminders') }" @click="goTo('/teacher/collaboration-reminders')">
            <span class="nav-icon">🤝</span><span class="nav-label">学习协作</span>
          </a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/reviews') }" @click="goTo('/teacher/reviews')">
            <span class="nav-icon">🗂️</span><span class="nav-label">教学复盘</span>
          </a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/analytics') }" @click="goTo('/teacher/analytics')">
            <span class="nav-icon">📊</span><span class="nav-label">学情分析</span>
          </a>
        </div>
      </template>

      <template v-else-if="isQualityReviewer">
        <div class="nav-section">
          <a class="nav-item" :class="{ 'router-link-active': isActive('/quality-review') }" @click="goTo('/quality-review')">
            <span class="nav-icon">🔎</span><span class="nav-label">AI 回答质量复核</span>
          </a>
        </div>
      </template>

      <template v-else-if="isManagementWorkspace">
        <div class="nav-section">
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/management') }" @click="goTo('/teacher/management')">
            <span class="nav-icon">🏠</span><span class="nav-label">管理工作区</span>
          </a>
        </div>
        <div class="nav-section">
          <p class="nav-section-title">系统 · SYSTEM</p>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/users') }" @click="goTo('/teacher/users')"><span class="nav-icon">👥</span><span class="nav-label">用户管理</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/roles') }" @click="goTo('/teacher/roles')"><span class="nav-icon">🔐</span><span class="nav-label">角色权限</span></a>
        </div>
        <div class="nav-section">
          <p class="nav-section-title">基础资料 · BASE DATA</p>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/grades') }" @click="goTo('/teacher/grades')"><span class="nav-icon">📚</span><span class="nav-label">年级管理</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/subjects') }" @click="goTo('/teacher/subjects')"><span class="nav-icon">📖</span><span class="nav-label">学科管理</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/textbooks') }" @click="goTo('/teacher/textbooks')"><span class="nav-icon">📗</span><span class="nav-label">教材版本</span></a>
        </div>
        <div class="nav-section">
          <p class="nav-section-title">资源 · CONTENT</p>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/course-library') }" @click="goTo('/teacher/course-library')"><span class="nav-icon">📚</span><span class="nav-label">课程模板</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/knowledge-base') }" @click="goTo('/teacher/knowledge-base')"><span class="nav-icon">📖</span><span class="nav-label">知识库管理</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/questions') }" @click="goTo('/teacher/questions')"><span class="nav-icon">❓</span><span class="nav-label">题库管理</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/classes') }" @click="goTo('/teacher/classes')"><span class="nav-icon">🏫</span><span class="nav-label">班级管理</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/projects') }" @click="goTo('/teacher/projects')"><span class="nav-icon">📋</span><span class="nav-label">教学项目</span></a>
        </div>
        <div class="nav-section">
          <p class="nav-section-title">AI · DATA</p>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/models') }" @click="goTo('/teacher/models')"><span class="nav-icon">🤖</span><span class="nav-label">AI 模型管理</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/prompts') }" @click="goTo('/teacher/prompts')"><span class="nav-icon">🔧</span><span class="nav-label">指令库管理</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/tokens') }" @click="goTo('/teacher/tokens')"><span class="nav-icon">💰</span><span class="nav-label">Token 统计</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/login-logs') }" @click="goTo('/teacher/login-logs')"><span class="nav-icon">🔑</span><span class="nav-label">登录日志</span></a>
          <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/audit-logs') }" @click="goTo('/teacher/audit-logs')"><span class="nav-icon">📋</span><span class="nav-label">审计日志</span></a>
        </div>
      </template>

      <div class="nav-section">
        <p class="nav-section-title">设置 · SETTINGS</p>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/teacher/profile') }" @click="goTo('/teacher/profile')">
          <span class="nav-icon">👤</span><span class="nav-label">个人中心</span>
        </a>
      </div>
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

function goTo(path: string) { navigateTo(path) }
function isActive(basePath: string): boolean { return route.path === basePath || route.path.startsWith(`${basePath}/`) }
</script>

<style scoped>
.nav-section { padding: 4px 12px; }
.nav-section-title { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--color-text-secondary); margin: 20px 8px 8px; padding: 0; }
.nav-item { display: flex; align-items: center; gap: 10px; padding: 9px 11px; font-size: 14px; color: var(--color-text-regular); border-radius: var(--radius-button); margin-bottom: 2px; transition: all var(--transition-fast); text-decoration: none; cursor: pointer; }
.nav-item:hover { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.nav-icon { font-size: 16px; width: 22px; text-align: center; flex-shrink: 0; }
.nav-label { white-space: nowrap; }
.nav-item.router-link-active { background: linear-gradient(120deg, rgba(124,181,24,.14), rgba(140,198,63,.07)); color: var(--color-secondary-dark); font-weight: var(--font-weight-bold); box-shadow: inset 3px 0 0 var(--color-secondary); }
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
.batch-mini-card { position: fixed; bottom: 24px; right: 24px; width: 300px; background: #fff; border-radius: 10px; box-shadow: 0 4px 20px rgba(0,0,0,0.15); padding: 12px 16px; z-index: 9999; cursor: pointer; transition: all 0.2s; border: 1px solid #DFEECB; }
.batch-mini-card:hover { box-shadow: 0 6px 28px rgba(0,0,0,0.2); transform: translateY(-1px); }
.batch-mini-done { border-left: 4px solid #5E9A0E; }
.bmc-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.bmc-title { font-size: 13px; font-weight: 600; color: var(--color-text-primary); }
.bmc-icon { font-size: 16px; }
.bmc-body { margin-bottom: 4px; }
.bmc-progress-text { font-size: 12px; color: var(--color-text-secondary); display: block; margin-bottom: 4px; }
.bmc-footer { display: flex; align-items: center; justify-content: space-between; margin-top: 4px; }
.bmc-current { font-size: 11px; color: var(--color-text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 180px; }
</style>
