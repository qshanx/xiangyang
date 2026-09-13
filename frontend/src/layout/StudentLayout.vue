<template>
  <AppMainLayout data-student-meadow class="student-layout" user-name="同学" brand-subtitle="学生端 · 家庭自主" avatar-variant="sun" :focus-mode="isAiTeacherRoute" :hide-navigation="isAiTeacherRoute" :class="{ 'book-blue-coach': isAiTeacherRoute }">
    <template #sidebar="{ compact }">
      <nav aria-label="学生导航" :class="{ 'compact-nav': compact }">
        <div v-for="group in navigationGroups" :key="group.title" class="nav-section" :class="`nav-section--${group.tone}`">
          <p class="nav-section-title"><span>{{ group.title }}</span><span class="nav-section-en">· {{ group.titleEn }}</span></p>
          <el-tooltip v-for="item in group.items" :key="item.path" :content="item.label" :disabled="!compact" :trigger="['hover', 'focus']" placement="right">
            <button v-if="item.action === 'profile'" type="button" class="nav-item" :aria-label="item.label" @click="profileDrawerOpen = true">
              <span class="nav-icon" aria-hidden="true"><component :is="coachNavigationIcons[item.path]" v-if="isAiTeacherRoute" /><template v-else>{{ item.icon }}</template></span>
              <span class="nav-label">{{ item.label }}</span>
            </button>
            <a class="nav-item" :href="router.resolve(item.path).href" :aria-label="item.label" :class="{ 'router-link-active': isActive(item.path) }" :aria-current="isActive(item.path) ? 'page' : undefined" @click="goTo($event, item.path)" v-else>
              <span class="nav-icon" aria-hidden="true"><component :is="coachNavigationIcons[item.path]" v-if="isAiTeacherRoute" /><template v-else>{{ item.icon }}</template></span>
              <span class="nav-label">{{ item.label }}</span>
            </a>
          </el-tooltip>
        </div>
      </nav>
    </template>
    <router-view :key="studentPageKey" />
    <StudentProfileDrawer v-model="profileDrawerOpen" />
  </AppMainLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { House, Reading, ChatDotRound, MagicStick, Notebook, DataAnalysis, User } from '@element-plus/icons-vue'
import type { Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppMainLayout from './AppMainLayout.vue'
import StudentProfileDrawer from '@/components/StudentProfileDrawer.vue'
import { useNavigationReset } from '@/composables/useNavigationReset'
import { isStudentAiV1EntryMode } from '@/config/student-ai-entry-mode'

const route = useRoute()
const router = useRouter()
const { navigateTo, navigationResetVersion } = useNavigationReset()
const profileDrawerOpen = ref(false)
const isAiTeacherRoute = computed(() => route.path === '/student/ai-teacher' || route.path.startsWith('/student/ai-teacher/'))
const studentPageKey = computed(() => `${route.path}:${navigationResetVersion.value}`)
const coachNavigationIcons: Record<string, Component> = {
  '/student/dashboard': House,
  '/student/learn': Reading,
  '/student/ai-teacher': ChatDotRound,
  '/student/ai-teacher-v2': MagicStick,
  '/student/wrong-book': Notebook,
  '/student/report': DataAnalysis,
  '/student/profile': User,
}
const navigationGroups = [
  { title: '学习', titleEn: 'STUDY', tone: 'study', items: [
    { path: '/student/dashboard', label: '今日学习', icon: '🏠' },
    { path: '/student/learn', label: '我的课程', icon: '📚' },
    { path: '/student/ai-teacher', label: 'AI 学习教练', icon: '🤖' },
    ...(!isStudentAiV1EntryMode ? [{ path: '/student/ai-teacher-v2', label: 'AI对话新版', icon: '✨' }] : []),
    { path: '/student/wrong-book', label: '错题本', icon: '📕' },
  ] },
  { title: '成长', titleEn: 'GROWTH', tone: 'growth', items: [
    { path: '/student/report', label: '成长档案', icon: '📊' },
    { path: '/student/profile', label: '个人中心', icon: '👤', action: 'profile' },
  ] },
]

function goTo(event: MouseEvent, path: string) {
  // 保留链接的新标签页/复制地址行为；普通点击仍支持当前入口重置。
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  // Coach drafts must survive cancelled navigation; the generic reset remounts before guards resolve.
  if (isAiTeacherRoute.value) {
    if (path !== route.path) void router.push(path)
    return
  }
  navigateTo(path)
}

onMounted(() => {
  if (route.query._navReset === undefined) return
  const { _navReset: _legacyReset, ...query } = route.query
  void router.replace({ query })
})

function isActive(basePath: string): boolean {
  // 精确匹配或子路由匹配，避免 ai-teacher 误匹配 ai-teacher-v2。
  return route.path === basePath || route.path.startsWith(basePath + '/')
}
</script>

<style scoped>
.student-layout:not(.focus-mode) :deep(.sidebar-menu) { padding: 16px 12px; }
.nav-section { --nav-accent: var(--color-brand-ink); --nav-tint: var(--color-secondary-bg); padding: 10px; background: var(--nav-tint); border-radius: var(--radius-lg); }
.nav-section + .nav-section { margin-top: 16px; }
.nav-section--growth { --nav-accent: color-mix(in oklch, var(--color-brand-blue-dark) 85%, black); --nav-tint: var(--color-brand-blue-bg); }
.nav-section-title { display: flex; align-items: baseline; gap: 6px; font-size: 15px; font-weight: var(--font-weight-extrabold); text-transform: uppercase; color: var(--nav-accent); border-bottom: 1px solid color-mix(in oklch, var(--nav-accent) 18%, white); margin: 0 0 5px; padding: 0 4px 9px; }
.nav-section-en { font-size: 9px; font-weight: var(--font-weight-regular); letter-spacing: .02em; }
.nav-item { display: flex; width: 100%; align-items: center; gap: 10px; min-height: 44px; box-sizing: border-box; padding: 7px 8px; font: inherit; font-size: 13px; color: var(--color-text-regular); border: 1px solid transparent; border-radius: var(--radius-md); margin-bottom: 2px; transition: background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast); text-align: left; text-decoration: none; background: transparent; cursor: pointer; }
.nav-item:hover { background: var(--color-bg-card); color: var(--color-brand-ink); }
.nav-icon { display: inline-flex; align-items: center; justify-content: center; font-size: 16px; width: 24px; height: 24px; border-radius: var(--radius-sm); flex-shrink: 0; }
.nav-label { white-space: nowrap; }
.student-layout.focus-mode .nav-icon svg { width: 21px; height: 21px; }
.student-layout.focus-mode .nav-item { color: #617266; }
.student-layout.focus-mode .nav-item:hover { background: #f1f5ed; color: #356442; }
.student-layout.focus-mode .nav-item.router-link-active { background: #e8f0e2; color: #356442; border-color: #dce6d5; }
@media (prefers-color-scheme: dark) {
  .student-layout.focus-mode :deep(.sidebar),
  .student-layout.focus-mode :deep(.sidebar-header) { background: #1b261f; border-color: #3e5143; }
  .student-layout.focus-mode .nav-item { color: #b1c0b4; }
  .student-layout.focus-mode .nav-item:hover,
  .student-layout.focus-mode .nav-item.router-link-active { background: #2b3e30; color: #9ecda7; border-color: #3e5143; }
}
.nav-item.router-link-active { background: var(--gradient-sun); color: var(--color-text-on-bright); font-weight: var(--font-weight-bold); }
.nav-item.router-link-active::after { content: '›'; margin-left: auto; font-size: 20px; font-weight: var(--font-weight-regular); line-height: 1; }
.nav-item:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
@media (min-width: 769px) {
  .student-layout:not(.focus-mode) :deep(.sidebar:not(.collapsed)) { width: 260px; }
  .student-layout:not(.focus-mode) :deep(.sidebar.collapsed .sidebar-menu) { padding: 16px 8px; }
  .compact-nav .nav-section { padding: 0; background: transparent; }
  .compact-nav .nav-section + .nav-section { margin-top: 12px; }
  .compact-nav .nav-section-title,
  .compact-nav .nav-item::after { display: none; }
  .compact-nav .nav-item { justify-content: center; padding: 6px 0; margin-left: 0; }
}
.compact-nav .nav-label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); }
@media (prefers-reduced-motion: reduce) { .nav-item { transition: none; } }
.student-layout.book-blue-coach.focus-mode .nav-item.router-link-active { background:#edf1f4; border-color:transparent; color:#195674; box-shadow:none; }
.student-layout.book-blue-coach.focus-mode .nav-item:hover { background:#eaf4fa; color:#195674; }
</style>
