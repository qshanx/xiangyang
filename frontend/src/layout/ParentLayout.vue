<template>
  <AppMainLayout class="parent-layout" page-title="学习报告" user-name="家长" brand-subtitle="家长端 · 陪伴成长" avatar-variant="green">
    <template #sidebar="{ compact }">
      <nav aria-label="家长导航" :class="{ 'compact-nav': compact }">
        <div class="nav-section">
          <p class="nav-section-title"><span>了解孩子</span><span class="nav-section-en">· FAMILY</span></p>
          <el-tooltip v-for="item in navigationItems" :key="item.path" :content="item.label" :disabled="!compact" :trigger="['hover', 'focus']" placement="right">
            <a class="nav-item" :href="router.resolve(item.path).href" :aria-label="item.label" :class="{ 'router-link-active': isActive(item.path) }" :aria-current="isActive(item.path) ? 'page' : undefined" @click="goTo($event, item.path)">
              <span class="nav-icon" aria-hidden="true">{{ item.icon }}</span><span class="nav-label">{{ item.label }}</span>
            </a>
          </el-tooltip>
        </div>
      </nav>
    </template>
    <router-view />
  </AppMainLayout>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import AppMainLayout from './AppMainLayout.vue'
import { useNavigationReset } from '@/composables/useNavigationReset'

const route = useRoute()
const router = useRouter()
const { navigateTo } = useNavigationReset()
const navigationItems = [
  { path: '/parent/dashboard', label: '学习报告', icon: '📊' },
  { path: '/parent/profile', label: '个人中心', icon: '👤' },
]

function goTo(event: MouseEvent, path: string) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigateTo(path)
}
function isActive(basePath: string): boolean { return route.path === basePath || route.path.startsWith(basePath + '/') || basePath === '/parent/dashboard' && route.path === '/parent/report' }
</script>

<style scoped>
.parent-layout :deep(.sidebar-menu) { padding: 16px 12px; }
.nav-section { padding: 10px; background: var(--color-secondary-bg); border-radius: var(--radius-lg); }
.nav-section-title { display: flex; align-items: baseline; gap: 6px; font-size: 15px; font-weight: var(--font-weight-extrabold); color: var(--color-brand-ink); border-bottom: 1px solid var(--color-border); margin: 0 0 5px; padding: 0 4px 9px; }
.nav-section-en { font-size: 9px; font-weight: var(--font-weight-regular); letter-spacing: .02em; }
.nav-item { display: flex; width: 100%; align-items: center; gap: 10px; min-height: 44px; box-sizing: border-box; padding: 7px 8px; font-size: 13px; color: var(--color-text-regular); border: 1px solid transparent; border-radius: var(--radius-md); margin-bottom: 2px; transition: background-color var(--transition-fast), color var(--transition-fast); text-decoration: none; cursor: pointer; }
.nav-item:hover { background: var(--color-bg-card); color: var(--color-brand-ink); }
.nav-icon { display: inline-flex; align-items: center; justify-content: center; font-size: 16px; width: 24px; height: 24px; flex-shrink: 0; }
.nav-label { white-space: nowrap; }
.nav-item.router-link-active { background: var(--gradient-sun); color: var(--color-text-on-bright); font-weight: var(--font-weight-bold); }
.nav-item.router-link-active::after { content: '›'; margin-left: auto; font-size: 20px; font-weight: var(--font-weight-regular); line-height: 1; }
.nav-item:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
@media (min-width: 769px) {
  .parent-layout :deep(.sidebar:not(.collapsed)) { width: 260px; }
  .parent-layout :deep(.sidebar.collapsed .sidebar-menu) { padding: 16px 8px; }
  .compact-nav .nav-section { padding: 0; background: transparent; }
  .compact-nav .nav-section-title, .compact-nav .nav-item::after { display: none; }
  .compact-nav .nav-item { justify-content: center; padding: 6px 0; }
}
.compact-nav .nav-label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 380px) {
  .parent-layout :deep(.user-avatar), .parent-layout :deep(.user-name) { display: none; }
  .parent-layout :deep(.logout-btn) { white-space: nowrap; flex-shrink: 0; }
}
@media (prefers-reduced-motion: reduce) { .nav-item { transition: none; } }
</style>
