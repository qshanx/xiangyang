<template>
  <div class="app-main-layout" :class="{ 'focus-mode': focusMode, 'focus-nav-expanded': focusMode && !isMobile && focusNavigationExpanded, 'focus-nav-compact': focusMode && !isMobile && !focusNavigationExpanded }">
    <aside
      v-if="!props.hideNavigation"
      ref="sidebar"
      :id="sidebarId"
      class="sidebar"
      :class="{ collapsed: isCollapsed }"
      :aria-hidden="isMobile && isCollapsed"
      :inert="isMobile && isCollapsed"
      :role="mobileMenuOpen ? 'dialog' : undefined"
      :aria-modal="mobileMenuOpen || undefined"
      aria-label="主导航"
      tabindex="-1"
      @keydown="handleSidebarKeydown"
    >
      <div class="sidebar-header">
        <img class="sidebar-logo" :src="logoMark" alt="向阳学力" />
        <div v-show="!isCollapsed || (focusMode && focusNavigationExpanded)" class="sidebar-brand-text">
          <span class="sidebar-title">向阳学力</span>
          <span class="sidebar-subtitle">{{ brandSubtitle }}</span>
        </div>
        <button v-if="mobileMenuOpen" ref="closeButton" class="sidebar-close" type="button" aria-label="关闭导航" @click="isCollapsed = true">✕</button>
      </div>

      <button v-if="focusMode && !isMobile" type="button" class="focus-nav-toggle" :aria-expanded="focusNavigationExpanded" :aria-controls="sidebarId" :aria-label="focusNavigationExpanded ? '收起主导航' : '展开主导航'" @click="focusNavigationExpanded = !focusNavigationExpanded"><Fold v-if="focusNavigationExpanded" /><Expand v-else /></button>

      <div class="sidebar-menu" @click="handleNavigationClick">
        <slot name="sidebar" :compact="!isMobile && (focusMode ? !focusNavigationExpanded : isCollapsed)" />
      </div>

      <div class="sidebar-footer" v-show="!isCollapsed">
        <slot name="sidebar-footer"><span class="sidebar-version">v1.0</span></slot>
      </div>
    </aside>

    <div
      v-if="!props.hideNavigation && isMobile && !isCollapsed"
      class="sidebar-overlay"
      aria-hidden="true"
      @click="isCollapsed = true"
    ></div>

    <div class="main-area" :inert="mobileMenuOpen">
      <header v-if="!props.hideNavigation && !(props.hideMobileHeader && isMobile)" class="topbar">
        <button
          ref="menuButton"
          class="collapse-btn"
          type="button"
          :aria-controls="sidebarId"
          :aria-expanded="!isCollapsed"
          :aria-label="isCollapsed ? '打开导航' : '收起导航'"
          @click="isCollapsed = !isCollapsed"
        >
          <span class="collapse-icon">{{ isCollapsed ? '☰' : '✕' }}</span>
        </button>
        <slot name="topbar-leading"><div class="topbar-title">
          <h2 class="topbar-page">{{ pageTitle }}</h2>
          <span class="topbar-crumb">HOME / {{ pageCrumb }}</span>
        </div></slot>
        <div class="topbar-right">
          <label v-if="authStore.availableRoles.length > 1" class="role-switcher" :aria-busy="switchingRole">
            <select
              :value="authStore.activeRole"
              :disabled="switchingRole"
              aria-label="切换当前身份"
              :aria-describedby="switchingRole ? 'role-switch-status' : undefined"
              @change="handleRoleSwitch"
            >
              <option v-for="role in authStore.availableRoles" :key="role" :value="role">
                {{ roleLabel(role) }}
              </option>
            </select>
            <span v-if="switchingRole" id="role-switch-status" class="role-switch-status" role="status" aria-live="polite">正在切换身份，请稍候…</span>
          </label>
          <slot name="topbar-actions" />
          <RouterLink v-if="!isMobile && workspaceTheme === 'student' && authStore.activeRole === 'student'" to="/student/profile" class="student-profile-link" aria-label="进入个人中心">
            <span class="user-avatar" :class="'avatar-' + avatarVariant" aria-hidden="true">☀️</span>
            <span class="user-name">{{ userName }}</span>
          </RouterLink>
          <template v-else>
            <span class="user-avatar" :class="'avatar-' + avatarVariant">☀️</span>
            <span class="user-name">{{ userName }}</span>
          </template>
          <span class="user-divider"></span>
          <button class="logout-btn" @click="handleLogout">退出</button>
        </div>
      </header>

      <slot name="context-navigation" />

      <main class="content">
        <div class="content-body">
          <slot />
        </div>
      </main>
      <div v-if="$slots['mobile-navigation']" class="mobile-navigation-slot"><slot name="mobile-navigation" /></div>
    </div>
    <InstallShortcutPrompt
      v-if="showInstallReminder && installPromptMethod"
      :method="installPromptMethod"
      mode="reminder"
      @install="handleInstallReminder"
      @dismiss="completePendingLogout"
    />
    <InstallShortcutPrompt
      v-else-if="showInstallGuide && installPromptMethod"
      :method="installPromptMethod"
      mode="guide"
      @dismiss="completePendingLogout"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, useId, watch } from 'vue'
import { accountActionsKey } from './account-actions'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { teacherWorkspaceV2Enabled } from '@/config/teacher-workspace'
import { Fold, Expand } from '@element-plus/icons-vue'
import logoMark from '@/assets/brand/logo-mark.png'
import InstallShortcutPrompt from '@/components/InstallShortcutPrompt.vue'
import { installShortcut, type InstallMethod } from '@/modules/install-shortcut'
import { captureSessionEpoch, isSessionEpochCurrent, isSessionTransitionInProgress, subscribeSessionEpoch } from '@/modules/auth-session'

const props = withDefaults(defineProps<{
  userName?: string
  brandSubtitle?: string
  avatarVariant?: 'sun' | 'green' | 'blue'
  workspaceTheme?: 'student' | 'teacher' | 'admin' | 'parent'
  focusMode?: boolean
  hideNavigation?: boolean
  hideMobileHeader?: boolean
}>(), {
  userName: '',
  brandSubtitle: '',
  avatarVariant: 'green',
  workspaceTheme: 'student',
  focusMode: false,
  hideNavigation: false,
  hideMobileHeader: false,
})

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const switchingRole = ref(false)
provide(accountActionsKey, { switchingRole, roleLabel, switchRole: handleRoleSwitch, logout: handleLogout })
const focusNavigationExpanded = ref(false)
const showInstallReminder = ref(false)
const showInstallGuide = ref(false)
const installPromptMethod = computed<InstallMethod | null>(() => installShortcut?.installMethod.value ?? null)
type PendingLogout = { id: number; sessionEpoch: number }
let logoutSequence = 0
let pendingLogout: PendingLogout | null = null
let unsubscribeInstalled = () => {}
let unsubscribeSessionEpoch = () => {}

/** 顶栏页标题：来自路由 meta.title */
const pageTitle = computed(() => (route.meta?.title as string) || '')
/** 顶栏面包屑：英文大写化 */
const pageCrumb = computed(() => {
  const title = (route.meta?.title as string) || ''
  const crumbMap: Record<string, string> = {
    '学习中心': 'DASHBOARD', '我的课程': 'COURSES', '课程详情': 'COURSE DETAIL', '章节学习': 'LESSON',
    '课时练习': 'PRACTICE', '老师对话': 'AI TEACHER', 'AI对话新版': 'AI CHAT', '练习中心': 'PRACTICE',
    '同步练习': 'SYNC PRACTICE', '专项突破': 'SPECIAL PRACTICE', '智能练习': 'SMART PRACTICE',
    '错题本': 'WRONG BOOK', '成长档案': 'GROWTH REPORT', '个人中心': 'PROFILE',
    '成长看板': 'DASHBOARD', '学习报告': 'REPORT', '错题概览': 'WRONG BOOK', '通知中心': 'NOTIFICATIONS',
    '教师工作台': 'WORKBENCH', '知识库管理': 'KNOWLEDGE', '课程模板': 'COURSE LIBRARY', '教学项目': 'PROJECTS',
    '学情分析': 'ANALYTICS', '年级管理': 'GRADES', '学科管理': 'SUBJECTS', '教材版本': 'TEXTBOOKS',
    'AI 模型管理': 'AI MODELS', '指令库管理': 'PROMPTS', 'Token 统计': 'TOKENS', '登录日志': 'LOGIN LOGS',
    '审计日志': 'AUDIT LOGS', '用户管理': 'USERS', '角色权限': 'ROLES',
  }
  return crumbMap[title] || 'PAGE'
})

const viewportQuery = window.matchMedia('(max-width: 768px)')
const isMobile = ref(viewportQuery.matches)
const isCollapsed = ref(viewportQuery.matches)
const sidebarId = useId()
const sidebar = ref<HTMLElement | null>(null)
const menuButton = ref<HTMLButtonElement | null>(null)
const closeButton = ref<HTMLButtonElement | null>(null)
const mobileMenuOpen = computed(() => !props.hideNavigation && isMobile.value && !isCollapsed.value)

function applyWorkspaceTheme(theme: typeof props.workspaceTheme) {
  document.documentElement.dataset.workspaceTheme = theme
}

watch(() => props.workspaceTheme, applyWorkspaceTheme, { immediate: true })

watch(mobileMenuOpen, async (open) => {
  await nextTick()
  if (open !== mobileMenuOpen.value) return
  if (open) closeButton.value?.focus()
  else if (menuButton.value?.getClientRects().length) menuButton.value.focus()
}, { flush: 'post' })

function handleSidebarKeydown(event: KeyboardEvent) {
  if (!mobileMenuOpen.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    isCollapsed.value = true
    return
  }
  if (event.key !== 'Tab') return
  const items = Array.from(sidebar.value?.querySelectorAll<HTMLElement>(
    'a[href], button:not(:disabled), select:not(:disabled), input:not(:disabled), [tabindex="0"]',
  ) ?? []).filter(item => item.tabIndex >= 0 && item.getClientRects().length > 0)
  const first = items[0]
  const last = items[items.length - 1]
  if (!first || !last) { event.preventDefault(); return }
  if (event.shiftKey && (document.activeElement === first || document.activeElement === sidebar.value)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function handleNavigationClick(event: MouseEvent) {
  if (!isMobile.value || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  if ((event.target as HTMLElement).closest('a[href], button')) isCollapsed.value = true
}

function handleViewportChange(event: MediaQueryListEvent) {
  isMobile.value = event.matches
  isCollapsed.value = event.matches
}

watch(() => route.fullPath, () => {
  if (isMobile.value) isCollapsed.value = true
})

onMounted(() => {
  viewportQuery.addEventListener('change', handleViewportChange)
  unsubscribeInstalled = installShortcut?.subscribeInstalled(completePendingLogout) ?? (() => {})
  unsubscribeSessionEpoch = subscribeSessionEpoch(() => {
    if (pendingLogout && !isSessionEpochCurrent(pendingLogout.sessionEpoch)) invalidatePendingLogout()
  })
})
onBeforeUnmount(() => {
  viewportQuery.removeEventListener('change', handleViewportChange)
  unsubscribeInstalled()
  unsubscribeSessionEpoch()
  invalidatePendingLogout()
  if (document.documentElement.dataset.workspaceTheme === props.workspaceTheme) delete document.documentElement.dataset.workspaceTheme
})

function handleLogout() {
  if (!isMobile.value && authStore.activeRole === 'student' && installShortcut?.shouldPromptOnStudentLogout()) {
    pendingLogout = { id: ++logoutSequence, sessionEpoch: captureSessionEpoch() }
    installShortcut.markPromptSeen()
    showInstallReminder.value = true
    return
  }
  const operation = { id: ++logoutSequence, sessionEpoch: captureSessionEpoch() }
  pendingLogout = operation
  completeLogout(operation)
}

async function handleInstallReminder() {
  const controller = installShortcut
  const operation = pendingLogout
  if (!operation) return
  if (controller?.installMethod.value === 'native') {
    await controller.requestNativeInstall()
    completeLogout(operation)
    return
  }
  showInstallReminder.value = false
  if (controller?.installMethod.value) showInstallGuide.value = true
  else completeLogout(operation)
}

function completePendingLogout() {
  if (pendingLogout) completeLogout(pendingLogout)
}

function completeLogout(operation: PendingLogout) {
  if (pendingLogout !== operation || !isSessionEpochCurrent(operation.sessionEpoch)) return
  pendingLogout = null
  showInstallReminder.value = false
  showInstallGuide.value = false
  authStore.logout()
  void router.push('/login')
}

function invalidatePendingLogout() {
  pendingLogout = null
  logoutSequence += 1
  showInstallReminder.value = false
  showInstallGuide.value = false
}

function getRoleHome(role: string): string {
  if (role === 'student') return '/student/dashboard'
  if (role === 'parent') return '/parent/dashboard'
  if (role === 'teacher') return '/teacher/dashboard'
  return teacherWorkspaceV2Enabled ? '/teacher/management' : '/teacher/dashboard'
}

function roleLabel(role: string): string {
  if (role === 'student') return '学生'
  if (role === 'parent') return '家长'
  if (role === 'teacher') return '教师'
  return '管理员'
}

async function handleRoleSwitch(event: Event) {
  const nextRole = (event.target as HTMLSelectElement).value
  if (switchingRole.value || !authStore.availableRoles.includes(nextRole) || nextRole === authStore.activeRole) return
  switchingRole.value = true
  try {
    const switched = await authStore.switchActiveRole(nextRole)
    if (switched && isSessionEpochCurrent(switched.epoch)) window.location.assign(getRoleHome(authStore.activeRole))
  } catch {
    if (!authStore.isLoggedIn && !isSessionTransitionInProgress()) void router.replace('/login')
  } finally {
    switchingRole.value = false
  }
}
</script>

<style scoped>
/* ─── 整体布局 ─── */
.app-main-layout {
  display: flex;
  height: 100vh;
  height: 100dvh;
  background: var(--color-bg);
}

/* ─── 侧边栏 ─── */
.sidebar {
  width: 220px;
  background: #fff;
  border-right: 1px solid var(--color-border-light);
  display: flex;
  flex-direction: column;
  transition: width var(--transition-normal);
  overflow: hidden;
  flex-shrink: 0;
}

.sidebar.collapsed {
  width: 64px;
}

.sidebar-overlay { display: none; }

.sidebar-close { margin-left: auto; flex-shrink: 0; width: 44px; height: 44px; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); background: var(--color-bg); color: var(--color-text-primary); cursor: pointer; }

.sidebar-header {
  min-height: 78px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 20px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--color-border-light);
}

.sidebar-logo {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
  background: #fff;
  box-shadow: var(--shadow-primary);
}

.sidebar-brand-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.sidebar-title {
  font-size: 17px;
  font-weight: 800;
  color: var(--color-brand-ink);
  white-space: nowrap;
  line-height: 1.3;
}

.sidebar-subtitle {
  font-size: 11px;
  color: var(--color-text-placeholder);
  white-space: nowrap;
  margin-top: 2px;
}

.sidebar-menu {
  flex: 1;
  overflow-y: auto;
  padding: 12px 0;
}

.sidebar-menu::-webkit-scrollbar {
  width: 4px;
}

.sidebar-menu::-webkit-scrollbar-thumb {
  background: var(--color-border);
  border-radius: 2px;
}

.sidebar-footer {
  padding: 12px 20px;
  border-top: 1px solid var(--color-border-light);
  flex-shrink: 0;
}

.sidebar-version {
  font-size: var(--font-size-xs);
  color: var(--color-text-placeholder);
}

.sidebar.collapsed .sidebar-header {
  justify-content: center;
  padding: 0;
}

/* ─── 主区域 ─── */
.main-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

/* ─── 顶部栏 ─── */
.topbar {
  height: 60px;
  background: #fff;
  border-bottom: 1px solid var(--color-border-light);
  display: flex;
  align-items: center;
  padding: 0 20px;
  gap: 16px;
  flex-shrink: 0;
}

.collapse-btn {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: var(--color-bg);
  border: 1px solid var(--color-control-border, var(--color-border-light));
  border-radius: var(--radius-md);
  color: var(--color-text-regular);
  font-size: 14px;
  transition: all var(--transition-fast);
}

.collapse-btn:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
  background: var(--color-primary-bg);
}

.topbar-title {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.topbar-page {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-brand-ink);
  margin: 0;
  line-height: 1.3;
  white-space: nowrap;
}

.topbar-crumb {
  font-size: 11px;
  color: var(--color-text-placeholder);
  letter-spacing: .1em;
  margin-top: 2px;
  text-transform: uppercase;
  white-space: nowrap;
}

.topbar-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}

.role-switcher { display: flex; align-items: center; flex-shrink: 0; }

.role-switcher select {
  min-width: 88px;
  min-height: 36px;
  padding: 6px 10px;
  border: 1px solid var(--color-control-border, var(--color-border-light));
  border-radius: var(--radius-md);
  background: var(--color-primary-bg);
  color: var(--color-text-primary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.role-switcher select:disabled { cursor: wait; opacity: .65; }

.role-switch-status {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.student-profile-link {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  border-radius: var(--radius-md);
  text-decoration: none;
}
.student-profile-link:hover .user-name { text-decoration: underline; }

.user-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: #fff;
  font-size: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-sun { background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary-dark)); }
.avatar-green { background: var(--gradient-green); }
.avatar-blue { background: linear-gradient(135deg, var(--color-brand-blue), var(--color-brand-blue-dark)); }

.user-name {
  font-size: 14px;
  color: var(--color-text-regular);
  font-weight: var(--font-weight-medium);
}

.user-divider {
  width: 1px;
  height: 20px;
  background: var(--color-border-light);
}

.logout-btn {
  padding: 6px 14px;
  font-size: 13px;
  color: var(--color-text-secondary);
  border: 1px solid var(--color-control-border, var(--color-border-light));
  border-radius: var(--radius-md);
  background: none;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.logout-btn:hover {
  color: var(--color-danger);
  border-color: var(--color-danger);
  background: #fef0f0;
}

.collapse-btn:focus-visible,
.sidebar-close:focus-visible,
.role-switcher select:focus-visible,
.logout-btn:focus-visible {
  outline: 3px solid var(--color-focus-ring, var(--color-primary-dark));
  outline-offset: 2px;
}

/* ─── 内容区 ─── */
.content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  container-type: inline-size;
}

.content-body {
  flex: 1;
  padding: 30px 34px 60px;
  overflow-y: auto;
  width: 100%;
  box-sizing: border-box;
}

.focus-nav-toggle { display: grid; place-items: center; flex-shrink: 0; width: calc(100% - 24px); min-height: 40px; margin: 12px; border: 1px solid #dfe6dd; border-radius: 9px; background: #fff; color: #63736a; cursor: pointer; }
.focus-nav-toggle svg { width: 20px; height: 20px; }
.focus-nav-toggle:focus-visible { outline: 3px solid #285b31; outline-offset: 2px; }
.focus-mode.focus-nav-expanded .sidebar { width: 208px; }
.focus-mode { --color-bg: #f6f8f4; --color-border-light: #dfe6dd; --color-primary: #397b3e; --color-primary-bg: #eff5ec; --color-primary-dark: #285b31; --color-brand-ink: #203c2d; --color-focus-ring: #285b31; }

/* 对话/答题类工作台需要将空间还给核心任务，但仍保留可识别的主导航。 */
.focus-nav-compact .sidebar {
  width: 76px;
}

.focus-nav-compact .sidebar-header {
  justify-content: center;
  padding: 0;
}

.focus-nav-compact .sidebar-brand-text,
.focus-mode .sidebar-footer {
  display: none;
}

.focus-mode .sidebar-menu {
  padding-top: 8px;
}

.focus-nav-compact .sidebar-menu :deep(.nav-section-title),
.focus-nav-compact .sidebar-menu :deep(.nav-label) {
  display: none;
}

.focus-nav-compact .sidebar-menu :deep(.nav-section) {
  padding: 0 8px;
}

.focus-nav-compact .sidebar-menu :deep(.nav-item) {
  justify-content: center;
  min-height: 48px;
  padding: 10px;
}

.focus-nav-compact .sidebar-menu :deep(.nav-icon) {
  width: auto;
  font-size: 18px;
}

.focus-mode .content-body {
  padding: 0;
  overflow: hidden;
}

.focus-mode .topbar { display: none; }
.mobile-navigation-slot { display:none; }
@media (max-width: 768px) {
  .focus-mode .topbar { display: flex; min-height: 48px; height: 48px; padding: 4px 12px; }
  .focus-mode .topbar-crumb, .focus-mode .topbar-right { display: none; }
  .focus-mode .topbar-page { font-size: 14px; }
}

.focus-mode .main-area,
.focus-mode .content {
  height: 100%;
}

@media (max-width: 768px) {
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 1001;
    width: min(82vw, 280px);
    box-shadow: var(--shadow-lg);
    transform: translateX(0);
    transition: transform var(--transition-normal);
  }

  .sidebar.collapsed {
    width: min(82vw, 280px);
    transform: translateX(-100%);
    pointer-events: none;
  }

  .sidebar-overlay {
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: block;
    padding: 0;
    border: 0;
    background: rgb(0 0 0 / 35%);
  }

  .main-area { width: 100%; }
  .mobile-navigation-slot { display:block; flex:0 0 auto; }
  .main-area:has(.mobile-navigation-slot) .content { min-height:0; }
  .topbar { padding: 0 12px; gap: 8px; }
  .topbar-crumb { display: none; }
  .topbar-right { gap: 8px; }
  .role-switcher select { min-height: 44px; }
  .user-avatar, .user-name { display: none; }
  .user-divider { display: none; }
  .logout-btn { padding: 6px 10px; }
  .content-body { padding: 16px; }
}
</style>
