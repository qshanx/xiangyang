<template>
  <AppMainLayout data-student-meadow user-name="同学" brand-subtitle="学生端 · 家庭自主" avatar-variant="sun" :focus-mode="isAiTeacherRoute">
    <template #sidebar>
      <div class="nav-section">
        <p class="nav-section-title">学习 · STUDY</p>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/dashboard') }" @click="goTo('/student/dashboard')">
          <span class="nav-icon">🏠</span>
          <span class="nav-label">今日学习</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/learn') }" @click="goTo('/student/learn')">
          <span class="nav-icon">📚</span>
          <span class="nav-label">自主学习</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/ai-teacher') }" @click="goTo('/student/ai-teacher')">
          <span class="nav-icon">🤖</span>
          <span class="nav-label">AI 学习教练</span>
        </a>
        <a v-if="!isStudentAiV1EntryMode" class="nav-item" :class="{ 'router-link-active': isActive('/student/ai-teacher-v2') }" @click="goTo('/student/ai-teacher-v2')">
          <span class="nav-icon">✨</span>
          <span class="nav-label">AI对话新版</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/courses') }" @click="goTo('/student/courses')">
          <span class="nav-icon">📚</span>
          <span class="nav-label">我的课程</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/wrong-book') }" @click="goTo('/student/wrong-book')">
          <span class="nav-icon">📕</span>
          <span class="nav-label">错题本</span>
        </a>
      </div>
      <div class="nav-section">
        <p class="nav-section-title">成长 · GROWTH</p>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/report') }" @click="goTo('/student/report')">
          <span class="nav-icon">📊</span>
          <span class="nav-label">成长档案</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/attention-center') }" @click="goTo('/student/attention-center')">
          <span class="nav-icon">🔔</span>
          <span class="nav-label">待回应</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/collaboration-reminders') }" @click="goTo('/student/collaboration-reminders')">
          <span class="nav-icon">🤝</span>
          <span class="nav-label">协作提醒</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/student/profile') }" @click="goTo('/student/profile')">
          <span class="nav-icon">👤</span>
          <span class="nav-label">个人中心</span>
        </a>
      </div>
    </template>
    <router-view />
  </AppMainLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppMainLayout from './AppMainLayout.vue'
import { useNavigationReset } from '@/composables/useNavigationReset'
import { isStudentAiV1EntryMode } from '@/config/student-ai-entry-mode'

const route = useRoute()
const { navigateTo } = useNavigationReset()
const isAiTeacherRoute = computed(() => route.path === '/student/ai-teacher' || route.path.startsWith('/student/ai-teacher/'))

function goTo(path: string) { navigateTo(path) }

function isActive(basePath: string): boolean {
  // 精确匹配或子路由匹配（后接 /），防止前缀误匹配：如 ai-teacher 不应匹配 ai-teacher-v2
  return route.path === basePath || route.path.startsWith(basePath + '/')
}
</script>

<style scoped>
.nav-section { padding: 4px 12px; }
.nav-section-title { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--color-text-secondary); margin: 20px 8px 8px; padding: 0; }
.nav-item { display: flex; align-items: center; gap: 10px; padding: 9px 11px; font-size: 14px; color: var(--color-text-regular); border-radius: var(--radius-button); margin-bottom: 2px; transition: all var(--transition-fast); text-decoration: none; cursor: pointer; }
.nav-item:hover { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.nav-icon { font-size: 16px; width: 22px; text-align: center; flex-shrink: 0; }
.nav-label { white-space: nowrap; }
.nav-item.router-link-active { background: linear-gradient(120deg, rgba(124,181,24,.14), rgba(140,198,63,.07)); color: var(--color-secondary-dark); font-weight: var(--font-weight-semibold); box-shadow: inset 3px 0 0 var(--color-secondary); }
</style>
