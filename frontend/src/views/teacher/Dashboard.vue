<template>
<div class="teacher-page">
  <PageHeader title="教师工作台" description="查看教学概况和待办事项" />

    <!-- ═══ 顶部问候区（meadow 简洁式） ═══ -->
    <div class="t-hi">
      <h1>{{ greeting }}，<em>{{ userName }}。</em></h1>
      <p>{{ todayStr }} · {{ roleLabel }} · 今天有 <b>{{ pendingTotal }} 项待处理</b>。{{ dailyQuote }}</p>
    </div>

    <!-- ═══ 数据概览卡片 ═══ -->
    <div class="stats-row">
      <div class="stat-card" @click="goTo('/teacher/users')">
        <div class="stat-icon stat-icon-students">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ stats.students }}</span>
          <span class="stat-label">学生</span>
        </div>
      </div>
      <div class="stat-card" @click="goTo('/teacher/grades')">
        <div class="stat-icon stat-icon-classes">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ stats.classes }}</span>
          <span class="stat-label">年级</span>
        </div>
      </div>
      <div class="stat-card" @click="goTo('/teacher/course-library')">
        <div class="stat-icon stat-icon-courses">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ stats.courses }}</span>
          <span class="stat-label">课程</span>
        </div>
      </div>
      <div class="stat-card" @click="goTo('/teacher/knowledge-base')">
        <div class="stat-icon stat-icon-kb">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ stats.knowledgeBases }}</span>
          <span class="stat-label">知识库</span>
        </div>
      </div>
    </div>

    <!-- ═══ 主体区域：两列布局 ═══ -->
    <div class="main-grid">
      <!-- 左列：待处理事项 + AI建议 -->
      <div class="main-col">
        <!-- 待处理事项 -->
        <div class="section-card">
          <div class="section-header">
            <h3 class="section-title">📋 待处理事项</h3>
            <span class="section-count">{{ pendingItems.filter(i => i.count > 0).length }} 项</span>
          </div>
          <div class="pending-list">
            <div class="pending-item" v-for="item in pendingItems" :key="item.key" @click="handlePendingClick(item)">
              <div class="pending-icon">{{ item.icon }}</div>
              <div class="pending-body">
                <span class="pending-title">{{ item.title }}</span>
                <span v-if="item.count > 0" class="pending-count">{{ item.count }}</span>
                <span v-else class="pending-none">暂无</span>
              </div>
              <span class="pending-arrow">→</span>
            </div>
            <div v-if="pendingItems.every(i => i.count === 0)" class="pending-empty">
              <p>🎉 暂无待处理事项</p>
            </div>
          </div>
        </div>

        <!-- AI教学建议 -->
        <div class="section-card">
          <div class="section-header">
            <h3 class="section-title">🤖 AI 教学建议</h3>
          </div>
          <div class="suggestion-list">
            <div class="suggestion-item" v-for="(s, i) in suggestions" :key="i">
              <div class="sugg-icon">{{ s.icon }}</div>
              <div class="sugg-body">
                <div class="sugg-title">{{ s.title }}</div>
                <div class="sugg-reason">{{ s.reason }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 右列：快捷入口 -->
      <div class="main-col">
        <div class="section-card">
          <div class="section-header">
            <h3 class="section-title">⚡ 快捷入口</h3>
          </div>
          <div class="quick-grid">
            <div class="quick-card" v-for="item in quickLinks" :key="item.path" @click="goTo(item.path)">
              <div class="quick-icon" :style="{ background: item.bg }">{{ item.icon }}</div>
              <span class="quick-label">{{ item.label }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, computed, onMounted } from 'vue'
import request from '@/api/request'
import { useNavigationReset } from '@/composables/useNavigationReset'

const { navigateTo } = useNavigationReset()

// ─── 用户信息 ───
const userName = ref('老师')
const roleLabel = ref('教师')
const todayStr = ref('')

// ─── 统计概览（安全调用，失败保持 0） ───
const stats = ref({
  students: 0,
  classes: 0,
  courses: 0,
  knowledgeBases: 0,
})

// ─── 问候语 ───
const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 12) return '早上好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const pendingTotal = computed(() => pendingItems.value.reduce((sum, item) => sum + (item.count > 0 ? 1 : 0), 0))

const dailyQuote = computed(() => {
  const quotes = [
    '教育不是注满一桶水，而是点燃一把火。',
    '每朵花都有自己的花期，每个孩子都有自己的节奏。',
    '今天的努力是明天的底气，坚持就是最好的教学。',
  ]
  const d = new Date()
  return quotes[d.getDate() % quotes.length]
})

// ─── 快捷入口 ───
const quickLinks = [
  { path: '/teacher/knowledge-base', label: '知识库管理', icon: '📖', bg: '#E8F5FD' },
  { path: '/teacher/course-library', label: '课程模板', icon: '📚', bg: '#FFF6E0' },
  { path: '/teacher/projects', label: '教学项目', icon: '📋', bg: '#F0F7E4' },
  { path: '/teacher/models', label: 'AI 模型管理', icon: '🤖', bg: '#EAF4DA' },
  { path: '/teacher/prompts', label: '指令库管理', icon: '🔧', bg: '#E8F5FD' },
]

// ─── 待处理事项 ───
const pendingItems = ref([
  { key: 'project', icon: '📋', title: '待发布教学项目', count: 2, path: '/teacher/projects' },
  { key: 'practice', icon: '✏️', title: '待批改练习', count: 0, path: '/teacher/projects' },
])

// ─── AI 教学建议 ───
const suggestions = ref([
  {
    icon: '📖',
    title: '创建专项练习',
    reason: '五年级数学"分数除法"错误率较高，建议创建专项练习帮助学生巩固。',
  },
  {
    icon: '👥',
    title: '查看班级学情',
    reason: '五年级1班本周学习时长下降 20%，建议查看班级详情了解具体情况。',
  },
  {
    icon: '📚',
    title: '补充知识库资料',
    reason: '"方程与不等式"知识库文档较少，建议上传补充资料提升 AI 回答质量。',
  },
])

function goTo(path: string) {
  navigateTo(path)
}

function handlePendingClick(item: any) {
  if (item.path) goTo(item.path)
}

async function loadUserInfo() {
  try {
    const res = await request.get('/auth/me')
    const data = res.data || res
    if (data.name) userName.value = data.name
    if (data.roles) {
      const roles = data.roles as string[]
      if (roles.includes('admin_super')) roleLabel.value = '超级管理员'
      else if (roles.includes('admin_authorized')) roleLabel.value = '授权管理员'
      else if (roles.includes('admin_regular')) roleLabel.value = '普通管理员'
      else roleLabel.value = '教师'
    }
  } catch {}
}

async function loadStats() {
  try {
    const res: any = await request.get('/projects/dashboard/stats')
    const d = res.data || res
    if (d.students !== undefined) {
      stats.value = { students: d.students, classes: d.classes, courses: d.courses, knowledgeBases: d.knowledgeBases }
    }
  } catch {
    // 保持默认值 0
  }
}

function formatDate(): string {
  const d = new Date()
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  const y = d.getFullYear()
  const m = d.getMonth() + 1
  const day = d.getDate()
  const w = weekdays[d.getDay()]
  return y + '年' + m + '月' + day + '日 周' + w
}

onMounted(() => {
  todayStr.value = formatDate()
  loadUserInfo()
  loadStats()
})
</script>

<style scoped>
.teacher-dashboard {
  max-width: 1200px;
}

/* ─── 问候区（meadow 简洁式） ─── */
.t-hi { margin-bottom: var(--space-xl); }
.t-hi h1 { font-size: 30px; font-weight: 900; color: var(--color-brand-ink); margin: 0; }
.t-hi h1 em { font-style: normal; color: var(--color-secondary-dark); }
.t-hi p { font-size: var(--font-size-sm); color: var(--color-text-regular); margin: var(--space-sm) 0 0; }
.t-hi p b { color: var(--color-primary-dark); }

/* ─── 数据概览 ─── */
.stats-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--space-md);
  margin-bottom: var(--space-xl);
}
.stat-card {
  display: flex;
  align-items: center;
  gap: var(--space-md);
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  padding: var(--space-md) var(--space-lg);
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-normal);
  cursor: pointer;
}
.stat-card:hover {
  box-shadow: var(--shadow-md);
  transform: translateY(-2px);
}
.stat-icon {
  width: 48px;
  height: 48px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.stat-icon-students { background: var(--color-brand-blue-bg); color: var(--color-brand-blue); }
.stat-icon-classes { background: var(--color-primary-bg); color: var(--color-primary-dark); }
.stat-icon-courses { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.stat-icon-kb { background: #E8F5FD; color: var(--color-brand-blue-dark); }

.stat-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.stat-value {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
  line-height: 1.2;
}
.stat-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

/* ─── 主网格 ─── */
.main-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-xl);
}
.main-col {
  display: flex;
  flex-direction: column;
  gap: var(--space-lg);
}

/* ─── 区块卡片 ─── */
.section-card {
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  padding: var(--space-lg);
  box-shadow: var(--shadow-sm);
}
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-md);
}
.section-title {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-semibold);
  color: var(--color-brand-ink);
  margin: 0;
}
.section-count {
  font-size: var(--font-size-xs);
  color: var(--color-text-regular);
  background: var(--color-bg-secondary);
  padding: 2px 10px;
  border-radius: 10px;
}

/* ─── 待处理事项 ─── */
.pending-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}
.pending-item {
  display: flex;
  align-items: center;
  gap: var(--space-md);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-fast);
}
.pending-item:hover {
  background: var(--color-bg);
}
.pending-icon {
  font-size: 20px;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  flex-shrink: 0;
}
.pending-body {
  flex: 1;
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}
.pending-title {
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}
.pending-count {
  font-size: var(--font-size-xs);
  color: #fff;
  background: linear-gradient(120deg, var(--color-primary-light), var(--color-primary-dark));
  padding: 1px 8px;
  border-radius: 10px;
  font-weight: 600;
}
.pending-none {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}
.pending-arrow {
  font-size: 12px;
  color: var(--color-text-placeholder);
}
.pending-empty {
  text-align: center;
  padding: var(--space-lg);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

/* ─── AI 建议（advice 风格） ─── */
.suggestion-list {
  display: flex;
  flex-direction: column;
}
.suggestion-item {
  display: flex;
  gap: var(--space-md);
  padding: var(--space-md) var(--space-sm);
  border-bottom: 1px solid var(--color-border-light);
  align-items: flex-start;
  transition: all var(--transition-fast);
}
.suggestion-item:last-child { border-bottom: 0; }
.suggestion-item:hover {
  background: var(--color-bg);
  border-radius: var(--radius-md);
}
.sugg-icon {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--color-secondary-bg);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex-shrink: 0;
}
.sugg-body {
  flex: 1;
}
.sugg-title {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-brand-ink);
  margin-bottom: 2px;
}
.sugg-reason {
  font-size: var(--font-size-xs);
  color: var(--color-text-regular);
  line-height: 1.6;
}

/* ─── 快捷入口 ─── */
.quick-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-md);
}
.quick-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-lg) var(--space-md);
  border-radius: var(--radius-lg);
  cursor: pointer;
  transition: all var(--transition-normal);
  text-decoration: none;
  text-align: center;
}
.quick-card:hover {
  box-shadow: var(--shadow-card-hover);
  transform: translateY(-3px);
  background: var(--color-bg);
}
.quick-icon {
  width: 48px;
  height: 48px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
}
.quick-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
  white-space: nowrap;
}

/* ─── 响应式 ─── */
@media (max-width: 1024px) {
  .main-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 768px) {
  .stats-row {
    grid-template-columns: repeat(2, 1fr);
  }
  .quick-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .t-hi h1 {
    font-size: 24px;
  }
}
</style>
