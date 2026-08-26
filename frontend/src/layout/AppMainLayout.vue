<template>
  <div class="app-main-layout">
    <aside
      class="sidebar"
      :class="{ collapsed: isCollapsed }"
      :aria-hidden="isMobile && isCollapsed"
      :inert="isMobile && isCollapsed"
    >
      <div class="sidebar-header">
        <img class="sidebar-logo" :src="logoMark" alt="向阳学力" />
        <span v-show="!isCollapsed" class="sidebar-title">向阳学力</span>
      </div>

      <!-- 侧边栏装饰线 -->
      <div class="sidebar-ornament"></div>

      <div class="sidebar-menu">
        <slot name="sidebar" />
      </div>

      <div class="sidebar-footer" v-show="!isCollapsed">
        <span class="sidebar-version">v1.0</span>
      </div>
    </aside>

    <button
      v-if="isMobile && !isCollapsed"
      class="sidebar-overlay"
      type="button"
      aria-label="关闭导航"
      @click="isCollapsed = true"
    ></button>

    <div class="main-area">
      <header class="topbar">
        <button
          class="collapse-btn"
          type="button"
          :aria-label="isCollapsed ? '打开导航' : '收起导航'"
          @click="isCollapsed = !isCollapsed"
        >
          <span class="collapse-icon">{{ isCollapsed ? '☰' : '✕' }}</span>
        </button>
        <div class="topbar-right">
          <span class="user-avatar">☀️</span>
          <span class="user-name">{{ userName }}</span>
          <span class="user-divider"></span>
          <button class="logout-btn" @click="handleLogout">退出</button>
        </div>
      </header>

      <main class="content">
        <div class="content-body">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import logoMark from '@/assets/brand/logo-mark.png'

defineProps<{
  userName?: string
}>()

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const viewportQuery = window.matchMedia('(max-width: 768px)')
const isMobile = ref(viewportQuery.matches)
const isCollapsed = ref(viewportQuery.matches)

function handleViewportChange(event: MediaQueryListEvent) {
  isMobile.value = event.matches
  isCollapsed.value = event.matches
}

watch(() => route.fullPath, () => {
  if (isMobile.value) isCollapsed.value = true
})

onMounted(() => viewportQuery.addEventListener('change', handleViewportChange))
onBeforeUnmount(() => viewportQuery.removeEventListener('change', handleViewportChange))

function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>

<style scoped>
/* ─── 整体布局 ─── */
.app-main-layout {
  display: flex;
  height: 100vh;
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

.sidebar-header {
  height: 60px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 20px;
  flex-shrink: 0;
}

.sidebar-logo {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
  background: #fff;
  box-shadow: 0 4px 12px rgba(255, 149, 0, 0.25);
}

.sidebar-title {
  font-size: 16px;
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
  white-space: nowrap;
}

.sidebar-ornament {
  height: 2px;
  margin: 0 16px;
  background: linear-gradient(90deg, var(--color-secondary), var(--color-primary));
  border-radius: 1px;
  flex-shrink: 0;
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
  border: 1px solid var(--color-border-light);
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

.topbar-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}

.user-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: linear-gradient(135deg, #8CC63F, var(--color-secondary-dark));
  color: #fff;
  font-size: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
}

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
  border: 1px solid var(--color-border-light);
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

/* ─── 内容区 ─── */
.content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.content-body {
  flex: 1;
  padding: 24px;
  overflow-y: auto;
  width: 100%;
  box-sizing: border-box;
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
  .topbar { padding: 0 12px; gap: 8px; }
  .topbar-right { gap: 8px; }
  .user-divider { display: none; }
  .logout-btn { padding: 6px 10px; }
  .content-body { padding: 16px; }
}
</style>
