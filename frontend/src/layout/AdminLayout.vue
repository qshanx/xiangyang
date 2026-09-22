<template>
  <AppMainLayout page-title="后台管理" user-name="管理员" avatar-variant="blue" workspace-theme="admin">
    <template #sidebar>
      <div class="nav-section">
        <p class="nav-section-title">概览 · OVERVIEW</p>
        <router-link to="/admin/dashboard" class="nav-item">
          <span class="nav-icon">📊</span>
          <span class="nav-label">后台首页</span>
        </router-link>
      </div>
      <div class="nav-section">
        <p class="nav-section-title">系统 · SYSTEM</p>
        <router-link to="/admin/users" class="nav-item">
          <span class="nav-icon">👥</span>
          <span class="nav-label">用户管理</span>
        </router-link>
        <router-link to="/admin/roles" class="nav-item">
          <span class="nav-icon">🔐</span>
          <span class="nav-label">角色权限</span>
        </router-link>
      </div>
      <div class="nav-section">
        <p class="nav-section-title">基础数据 · BASE DATA</p>
        <router-link to="/admin/grades" class="nav-item">
          <span class="nav-icon">📚</span>
          <span class="nav-label">年级管理</span>
        </router-link>
        <router-link to="/admin/subjects" class="nav-item">
          <span class="nav-icon">📖</span>
          <span class="nav-label">学科管理</span>
        </router-link>
        <router-link to="/admin/textbooks" class="nav-item">
          <span class="nav-icon">📗</span>
          <span class="nav-label">教材版本</span>
        </router-link>
      </div>
      <div class="nav-section">
        <p class="nav-section-title">配置 · CONFIG</p>
        <router-link to="/admin/knowledge-base" class="nav-item">
          <span class="nav-icon">📖</span>
          <span class="nav-label">知识库管理</span>
        </router-link>
        <router-link to="/admin/prompts" class="nav-item">
          <span class="nav-icon">🔧</span>
          <span class="nav-label">指令中心</span>
        </router-link>
        <router-link to="/admin/projects" class="nav-item">
          <span class="nav-icon">📋</span>
          <span class="nav-label">项目管理</span>
        </router-link>
        <router-link to="/admin/questions" class="nav-item">
          <span class="nav-icon">📝</span>
          <span class="nav-label">题库管理</span>
        </router-link>
        <router-link to="/admin/models" class="nav-item">
          <span class="nav-icon">🤖</span>
          <span class="nav-label">AI模型管理</span>
        </router-link>
      </div>
      <div class="nav-section">
        <p class="nav-section-title">监控 · MONITOR</p>
        <router-link to="/admin/tokens" class="nav-item">
          <span class="nav-icon">💰</span>
          <span class="nav-label">AI 调用统计</span>
        </router-link>
        <router-link to="/admin/login-logs" class="nav-item">
          <span class="nav-icon">🔑</span>
          <span class="nav-label">登录日志</span>
        </router-link>
        <router-link to="/admin/audit-logs" class="nav-item">
          <span class="nav-icon">📋</span>
          <span class="nav-label">审计日志</span>
        </router-link>
      </div>
      <div class="nav-section">
        <router-link to="/admin/settings" class="nav-item">
          <span class="nav-icon">⚙️</span>
          <span class="nav-label">系统设置</span>
        </router-link>
      </div>
    </template>
    <router-view />
  </AppMainLayout>
</template>

<script setup lang="ts">
import AppMainLayout from './AppMainLayout.vue'
</script>

<style scoped>
.nav-section {
  padding: 4px 12px;
}

.nav-section-title {
  font-size: 11px;
  letter-spacing: .14em;
  text-transform: uppercase;
  color: var(--color-text-secondary);
  margin: 20px 8px 8px;
  padding: 0;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  font-size: 14px;
  color: var(--color-text-regular);
  border-radius: var(--radius-button);
  margin-bottom: 2px;
  transition: all var(--transition-fast);
  text-decoration: none;
}

.nav-item:hover {
  background: var(--color-secondary-bg);
  color: var(--color-secondary-dark);
}

.nav-icon {
  font-size: 16px;
  width: 22px;
  text-align: center;
  flex-shrink: 0;
}

.nav-label {
  white-space: nowrap;
}

.nav-item.router-link-active {
  background: var(--color-primary-bg);
  color: var(--color-secondary-dark);
  font-weight: var(--font-weight-bold);
  box-shadow: inset 3px 0 0 var(--color-secondary);
}
</style>
