<template>
  <AppMainLayout page-title="成长看板" user-name="家长" brand-subtitle="家长端 · 有限支持" avatar-variant="green">
    <template #sidebar>
      <div class="nav-section">
        <p class="nav-section-title">了解孩子 · FAMILY</p>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/parent/dashboard') }" @click="goTo('/parent/dashboard')">
          <span class="nav-icon">🏠</span><span class="nav-label">成长看板</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/parent/report') }" @click="goTo('/parent/report')">
          <span class="nav-icon">📊</span><span class="nav-label">学习报告</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/parent/wrong-book') }" @click="goTo('/parent/wrong-book')">
          <span class="nav-icon">📕</span><span class="nav-label">错题概览</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/parent/notifications') }" @click="goTo('/parent/notifications')">
          <span class="nav-icon">🔔</span><span class="nav-label">通知中心</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/parent/collaboration-reminders') }" @click="goTo('/parent/collaboration-reminders')">
          <span class="nav-icon">🤝</span><span class="nav-label">学习协作</span>
        </a>
        <a class="nav-item" :class="{ 'router-link-active': isActive('/parent/profile') }" @click="goTo('/parent/profile')">
          <span class="nav-icon">👤</span><span class="nav-label">个人中心</span>
        </a>
      </div>
    </template>
    <router-view />
  </AppMainLayout>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import AppMainLayout from './AppMainLayout.vue'
import { useNavigationReset } from '@/composables/useNavigationReset'

const route = useRoute()
const { navigateTo } = useNavigationReset()

function goTo(path: string) { navigateTo(path) }
function isActive(basePath: string): boolean { return route.path === basePath || route.path.startsWith(basePath + '/') }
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
