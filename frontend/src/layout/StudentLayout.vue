<template>
  <AppMainLayout data-student-meadow data-student-garden :data-student-style="studentStyleTheme" user-name="同学" brand-subtitle="让每一次学习，都向阳而生" avatar-variant="sun" hide-mobile-header :focus-mode="isAiTeacherRoute || isPhotoFocusRoute" :hide-navigation="isAiTeacherRoute || isPhotoFocusRoute" :class="{ 'learning-from-today': route.query.from === 'today' || route.query.from === 'teaching-class', 'photo-capture': isPhotoCaptureRoute, 'student-home-page': route.path === '/student/dashboard' }">
    <template #topbar-leading>
      <h2 class="mobile-page-title">{{ route.path === '/student/mobile-tools' ? '工具' : route.meta.title }}</h2>
      <form class="student-global-search" role="search" @submit.prevent="searchCourses"><Search aria-hidden="true" /><input v-model="courseQuery" aria-label="搜索课程" placeholder="搜索课程、学科或教材…" type="search" /></form>
    </template>
    <template #topbar-actions>
      <router-link class="student-notifications" to="/student/attention-center" aria-label="查看待回应消息"><Bell /></router-link>
    </template>
    <template #sidebar-footer><button class="student-account-link" type="button" @click="profileDrawerOpen = true"><span class="student-account-avatar"><User /></span><span><strong>个人资料</strong><small>学生身份</small></span><Setting class="student-account-settings" /></button></template>
    <template #sidebar="{ compact }">
      <nav aria-label="学生导航" :class="{ 'compact-nav': compact }">
        <div v-for="group in navigationGroups" :key="group.title" class="nav-section">
          <p class="nav-section-title">{{ group.title }}</p>
          <el-tooltip v-for="item in group.items" :key="item.path" :content="item.label" :disabled="!compact" :trigger="['hover', 'focus']" placement="right">
            <button v-if="item.action === 'profile'" type="button" class="nav-item" :aria-label="item.label" @click="profileDrawerOpen = true">
              <span class="nav-icon" aria-hidden="true"><component :is="coachNavIcons[item.path]" /></span>
              <span class="nav-label">{{ item.label }}</span>
            </button>
            <a class="nav-item" :href="router.resolve(item.path).href" :aria-label="item.label" :class="{ 'router-link-active': isActive(item.path) }" :aria-current="isActive(item.path) ? 'page' : undefined" @click="goTo($event, item.path)" v-else>
              <span class="nav-icon" aria-hidden="true"><component :is="coachNavIcons[item.path]" /></span>
              <span class="nav-label">{{ item.label }}</span>
            </a>
          </el-tooltip>
        </div>
      </nav>
    </template>
    <div v-if="route.query.from === 'today'" class="today-return" role="navigation" aria-label="今日学习接续"><span>一次专心做一件，随时可以暂停。</span><router-link to="/student/dashboard#today-learning">返回今日安排 →</router-link></div>
    <div v-else-if="isAiTeacherRoute && route.query.from === 'teaching-class'" class="today-return" role="navigation" aria-label="教学班任务接续"><router-link to="/student/my-classes">返回我的教学班 →</router-link></div>
    <template v-if="!isPhotoCaptureRoute && !isPhotoSessionRoute" #mobile-navigation><MobileBottomNavigation v-if="!route.path.startsWith('/student/ai-teacher/wrong-question/')" :items="mobileNavigation" /></template>
    <CoachAcceptance v-if="checkCoach" :key="'03c-' + studentPageKey" :coach="checkCoach" :question-id="String(route.params.id || '')" />
    <router-view :key="studentPageKey" v-else />
    <StudentProfileDrawer v-model="profileDrawerOpen" />
  </AppMainLayout>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { trackProductEvent, startProductUsageTracking, usageModuleForPath } from '@/modules/product-analytics'
import { useRoute, useRouter } from 'vue-router'
import { House, Grid, Reading, ChatDotRound, Notebook, DataAnalysis, User, MagicStick, Search, Bell, Setting, DocumentChecked, OfficeBuilding, School } from '@element-plus/icons-vue'
import type { Component } from 'vue'
import AppMainLayout from './AppMainLayout.vue'
import MobileBottomNavigation from '@/components/MobileBottomNavigation.vue'
import StudentProfileDrawer from '@/components/StudentProfileDrawer.vue'
import { useNavigationReset } from '@/composables/useNavigationReset'
import { isStudentAiV1EntryMode } from '@/config/student-ai-entry-mode'
import { useStudentStyleTheme } from '@/modules/student-style-theme'

const coachNavIcons: Record<string, Component> = {
  '/student/dashboard': House, '/student/learn': Reading, '/student/ai-teacher': ChatDotRound,
  '/student/ai-teacher-v2': MagicStick, '/student/wrong-book': Notebook, '/student/report': DataAnalysis,
  '/student/test-center': DocumentChecked, '/student/profile': User,
  '/student/join-class': OfficeBuilding, '/student/my-classes': School,
}
const route = useRoute()
// Do not mount normal coach hooks (drafts, map generation or Agent recovery) during a paid check.
const CoachAcceptance = defineAsyncComponent(() => import('@/views/student/CoachAcceptance.vue'))
const checkCoach = computed(() => route.query.coachAcceptance !== '03c' ? undefined
  : route.name === 'StudentAiTeacher' ? 'learning' : route.name === 'StudentWrongQuestionCoach' ? 'wrong' : undefined)
const router = useRouter()
const mobileNavigation = [
  { to: '/student/ai-teacher', label: '学习教练', icon: ChatDotRound },
  { to: '/student/wrong-book', label: '错题本', icon: Reading, activePaths: ['/student/wrong-book', '/student/ai-teacher/wrong-question'] },
  { to: '/student/mobile-tools', label: '工具', icon: Grid, activePaths: ['/student/mobile-tools', '/student/dashboard', '/student/test-center', '/student/learn', '/student/learning-courses', '/student/learning-lessons', '/student/ai-teacher/vocabulary', '/student/join-class', '/student/my-classes'] },
  { to: '/student/profile', label: '我的', icon: User, activePaths: ['/student/profile', '/student/study-records', '/student/study-analysis', '/student/report', '/student/attention-center', '/student/collaboration-reminders'] },
]
const courseQuery = ref('')
function searchCourses() { void router.push({ path: '/student/learn', query: courseQuery.value.trim() ? { q: courseQuery.value.trim() } : {} }) }
const { navigateTo, navigationResetVersion } = useNavigationReset()
const { studentStyleTheme } = useStudentStyleTheme()
const profileDrawerOpen = ref(false)
const isAiTeacherRoute = computed(() => route.path === '/student/ai-teacher' || route.path.startsWith('/student/ai-teacher/'))
const isPhotoCaptureRoute = computed(() => route.path === '/student/photo-study')
const isPhotoSessionRoute = computed(() => route.name === 'StudentPhotoSessionCoach')
const photoViewport = window.matchMedia('(max-width: 768px)')
const photoMobile = ref(photoViewport.matches)
const updatePhotoViewport = () => { photoMobile.value = photoViewport.matches }
photoViewport.addEventListener('change', updatePhotoViewport)
onUnmounted(() => photoViewport.removeEventListener('change', updatePhotoViewport))
const isPhotoFocusRoute = computed(() => isPhotoSessionRoute.value || (isPhotoCaptureRoute.value && (photoMobile.value || route.query.collectionStyle !== 'manual_single')))
watch(() => route.path, path => {
  if (path === '/student/ai-teacher' || path === '/student/ai-teacher-v2') trackProductEvent('ai_coach', 'module_viewed')
  if (path === '/student/wrong-book') trackProductEvent('wrong_book', 'module_viewed')
}, { immediate: true })
let stopUsageTracking: (() => void) | undefined
watch(() => usageModuleForPath(route.path), module => {
  stopUsageTracking?.()
  stopUsageTracking = module ? startProductUsageTracking(module) : undefined
}, { immediate: true })
onUnmounted(() => stopUsageTracking?.())
const studentPageKey = computed(() => `${route.path}:${route.query.q || ''}:${navigationResetVersion.value}`)
const navigationGroups = computed(() => [
  { title: '学习 · STUDY', items: [
    { path: '/student/dashboard', label: '今日学习', icon: '🏠' },
    { path: '/student/learn', label: '我的课程', icon: '📚' },
    ...(photoMobile.value ? [{ path: '/student/my-classes', label: '我的教学班', icon: '🏫' }] : []),
    { path: '/student/ai-teacher', label: '学习教练', icon: '🤖' },
    ...(!isStudentAiV1EntryMode ? [{ path: '/student/ai-teacher-v2', label: 'AI对话新版', icon: '✨' }] : []),
    { path: '/student/wrong-book', label: '错题本', icon: '📕' },
    { path: '/student/test-center', label: '测试中心', icon: '📝' },
    ...(photoMobile.value ? [{ path: '/student/join-class', label: '加入教学班', icon: '🏫' }] : []),
  ] },
  { title: '成长 · GROWTH', items: [
    { path: '/student/report', label: '成长档案', icon: '📊' },
    { path: '/student/profile', label: '个人中心', icon: '👤', action: '' },
  ] },
])

async function goTo(event: MouseEvent, path: string) {
  // 保留链接的新标签页/复制地址行为；普通点击仍支持当前入口重置。
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  if (isPhotoCaptureRoute.value) {
    // Let the capture page's leave guard run before any navigation reset/remount.
    await router.push(path)
    return
  }
  if (isAiTeacherRoute.value) {
    if (path !== route.path) {
      await router.push(path)
      return
    }
    // 历史会话 URL 带有 session。再次进入 AI 教练时先清掉它，
    // 再重挂载页面，避免重新挂载仍按旧 session 恢复历史对话。
    if (path === '/student/ai-teacher' && route.query.session !== undefined) {
      await router.push(path)
      navigateTo(path)
    }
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
  if (basePath === '/student/wrong-book' && isPhotoCaptureRoute.value && route.query.collectionStyle === 'manual_single') return true
  if (!photoMobile.value && basePath === '/student/profile' && ['/student/my-classes', '/student/join-class'].includes(route.path)) return true
  // 精确匹配或子路由匹配，避免 ai-teacher 误匹配 ai-teacher-v2。
  return route.path === basePath || route.path.startsWith(basePath + '/')
}
</script>

<style scoped>
.student-home-page :deep(.content-body) { padding-top:24px; padding-bottom:24px; }
.photo-capture :deep(.mobile-navigation-slot){display:none}
.mobile-page-title { display:none; }
@media (min-width:769px) {
  .student-global-search { min-width:0; }
  :deep(.topbar-right) { flex-shrink:0; }
}
@media (min-width:769px) and (max-width:980px) {
  :deep(.topbar) { gap:8px; padding-inline:12px; }
  :deep(.topbar-right) { gap:6px; }
}
@media (max-width:768px) {
  .student-home-page :deep(.content-body) { padding:16px; }
  .mobile-page-title { display:block; margin:0; font-size:18px; flex:1; }
  [data-student-garden] { --color-bg:#f7faf8; --color-bg-page:#f7faf8; --color-text-primary:#253630; --color-text-regular:#4c6156; --color-primary:#3d806a; --color-primary-dark:#326f5c; --color-brand-ink:#253630; --color-border:#dce6e0; --color-border-light:#e6eee9; --color-focus-ring:#3d806a; background:#f7faf8; }
  [data-student-garden] :deep(.content-body) { background:#f7faf8; }
  [data-student-garden].focus-mode :deep(.content-body) { display:flex; flex-direction:column; min-height:0; }
  [data-student-garden].focus-mode :deep(.content-body:has(.vocabulary-coach)) { display:block; overflow-y:auto; }
  [data-student-garden].focus-mode :deep(.content-body:has(.vocabulary-coach.is-studying)) { padding:0; }
  [data-student-garden] :deep(.main-area:has(.vocabulary-coach.is-studying) .mobile-navigation-slot) { display:none; }
  [data-student-garden] :deep(.vocabulary-coach .vocabulary-header) { padding:0 0 12px; border:0; background:none; }
  [data-student-garden] :deep(.wrong-coach), [data-student-garden] :deep(.vocabulary-coach) { --color-primary:var(--color-mobile-notebook-action); --color-primary-dark:var(--color-mobile-notebook-action); }
  [data-student-garden].focus-mode :deep(.ai-teacher-page) { height:100%; min-height:0; flex:1; --workspace-canvas:#f7faf8; --workspace-sidebar:#fff; --workspace-ink:#253630; --workspace-tint:#e1f2e9; --workspace-green:#326f5c; }
  [data-student-garden] :deep(.student-global-search) { display:none; }
  [data-student-garden] :deep(.welcome-message p), [data-student-garden] :deep(.welcome-actions small) { display:none; }
  [data-student-garden] :deep(.chat-main::before) { display:none; }
  [data-student-garden] :deep(.chat-main), [data-student-garden] :deep(.messages-area) { background:#f7faf8; }
}
.learning-from-today.focus-mode :deep(.content-body) { display:flex; flex-direction:column; }
.learning-from-today.focus-mode :deep(.ai-teacher-page) { flex:1; min-height:0; height:auto; }
.today-return { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:10px 16px; margin-bottom:16px; border:1px solid #dce7d5; border-radius:8px; background:#f5f8f0; color:#6b7a66; font-size:13px; flex-shrink:0; }
.today-return a { color:#426c46; text-decoration:none; white-space:nowrap; min-height:32px; display:inline-flex; align-items:center; }
.today-return a:focus-visible { outline:3px solid #80a77c; outline-offset:3px; }
@media (max-width:768px) {
  .learning-from-today :deep(.content-body:has(.wrong-coach) > .today-return) { display:none; }
}
@media(max-width:600px) { .today-return { padding:8px 12px; font-size:12px; }.today-return > span { display:none; } }


.nav-section { padding: 4px 12px; }
.nav-section-title { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--color-text-secondary); margin: 20px 8px 8px; padding: 0; }
.nav-item { display: flex; width: 100%; align-items: center; gap: 10px; padding: 9px 11px; font: inherit; font-size: 14px; color: var(--color-text-regular); border: 1px solid transparent; border-radius: var(--radius-button); margin-bottom: 2px; transition: background-color var(--transition-fast), border-color var(--transition-fast); text-align: left; text-decoration: none; background: transparent; cursor: pointer; }
.nav-item:hover { background: var(--color-secondary-bg); color: var(--color-brand-ink); }
.nav-icon { font-size: 16px; width: 22px; text-align: center; flex-shrink: 0; }
.nav-label { white-space: nowrap; }
.nav-item.router-link-active { background: rgba(124,181,24,.12); border-color: rgba(94,154,14,.32); color: var(--color-brand-ink); font-weight: var(--font-weight-semibold); }
.nav-item:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
.compact-nav .nav-section { padding: 4px 8px; }
.compact-nav .nav-section-title { display: none; }
.compact-nav .nav-item { justify-content: center; padding: 10px 0; min-height: 44px; }
.compact-nav .nav-label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); }
</style>
