<template>
  <div class="management-page">

    <section class="stats" aria-label="管理概览">
      <div v-if="loading" class="stat card">正在读取管理概览…</div>
      <p v-else-if="failed" class="unavailable">管理概览暂时不可用。</p>
      <template v-else-if="stats">
        <RouterLink class="stat card" to="/teacher/users"><span>学生</span><strong>{{ stats.students }} 人</strong></RouterLink>
        <RouterLink class="stat card" to="/teacher/grades"><span>年级</span><strong>{{ stats.classes }} 个</strong></RouterLink>
        <RouterLink class="stat card" to="/teacher/course-library"><span>课程模板</span><strong>{{ stats.courses }} 门</strong></RouterLink>
        <RouterLink class="stat card" to="/teacher/knowledge-base"><span>知识库</span><strong>{{ stats.knowledgeBases }} 个</strong></RouterLink>
      </template>
    </section>

    <div class="actions">
      <RouterLink v-if="canViewProductAnalytics(auth.activeRole, auth.permissions)" to="/teacher/product-analytics">客户使用分析 →</RouterLink>
      <RouterLink v-if="auth.activeRole === 'admin_super'" to="/teacher/school-organization">学校与任职</RouterLink>
      <RouterLink to="/teacher/users">用户管理</RouterLink>
      <RouterLink to="/teacher/course-library">课程模板</RouterLink>
      <RouterLink to="/teacher/knowledge-base">知识库管理</RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import request from '@/api/request'
import { useAuthStore } from '@/stores/auth'
import { canViewProductAnalytics } from '@/modules/product-analytics'
const auth = useAuthStore()

type ManagementStats = {
  students: number
  classes: number
  courses: number
  knowledgeBases: number
}

const loading = ref(true)
const failed = ref(false)
const stats = ref<ManagementStats | null>(null)

function isStats(value: unknown): value is ManagementStats {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  return ['students', 'classes', 'courses', 'knowledgeBases'].every(key =>
    typeof data[key] === 'number' && Number.isFinite(data[key]) && data[key] >= 0,
  )
}

async function loadStats() {
  loading.value = true
  failed.value = false
  try {
    const response = await request.get('/projects/dashboard/stats') as { data?: unknown }
    const result = response.data ?? response
    if (!isStats(result)) throw new Error('invalid_management_stats')
    stats.value = result
  } catch {
    stats.value = null
    failed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(loadStats)
</script>

<style scoped>
.management-page { padding: 4px 0; }p { color: var(--color-text-regular); margin: 0; }.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }.card { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }.stat { color: var(--color-text-regular); display: flex; flex-direction: column; gap: 8px; padding: 18px; text-decoration: none; }.stat strong { color: var(--color-brand-ink); font-size: 20px; }.unavailable { grid-column: 1 / -1; color: var(--color-text-secondary); }.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; }.actions a { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-button); color: var(--color-secondary-dark); padding: 10px 14px; text-decoration: none; }@media (max-width: 1024px) { .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }@media (max-width: 640px) { .stats { grid-template-columns: 1fr; } }
</style>
