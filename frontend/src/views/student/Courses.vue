<template>
  <div class="courses-page">
    <PageHeader title="我的课程" description="查看已发布给你的课程" />

    <div class="courses-toolbar">
      <!-- 搜索框 -->
      <el-input v-model="searchKeyword" placeholder="搜索课程名称" clearable prefix-icon="Search" style="width:220px" size="small" @input="onSearchInput" />
      <!-- 学科筛选 -->
      <el-select v-model="filterSubject" clearable placeholder="全部学科" size="small" style="width:120px" @change="onFilterChange">
        <el-option v-for="s in subjectOptions" :key="s" :label="s" :value="s" />
      </el-select>
      <!-- 排序 -->
      <el-select v-model="sortBy" size="small" style="width:150px" @change="onSortChange">
        <el-option label="默认排序" value="default" />
        <el-option label="完成度高→低" value="progress_desc" />
        <el-option label="完成度低→高" value="progress_asc" />
        <el-option label="课程名称" value="name" />
      </el-select>
    </div>

    <div class="section-tabs">
      <span class="tab" :class="{ active: tab === 'in_progress' }" @click="tab = 'in_progress'">学习中（{{ inProgressCount }}）</span>
      <span class="tab" :class="{ active: tab === 'not_started' }" @click="tab = 'not_started'">未开始（{{ notStartedCount }}）</span>
      <span class="tab" :class="{ active: tab === 'done' }" @click="tab = 'done'">已完成（{{ doneCount }}）</span>
      <span class="tab" :class="{ active: tab === 'all' }" @click="tab = 'all'">全部（{{ allCount }}）</span>
    </div>

    <div v-if="loading" class="loading-state"><p>加载中...</p></div>

    <template v-else>
      <div v-if="displayCourses.length === 0 && !searchKeyword && !filterSubject" class="empty-state">
        <svg viewBox="0 0 80 80" width="60" height="60"><rect x="10" y="20" width="60" height="45" rx="4" fill="#EAF4DA"/><rect x="10" y="20" width="60" height="8" rx="2" fill="#E6E0D8"/><rect x="16" y="34" width="30" height="3" rx="1.5" fill="#C0C4CC"/><rect x="16" y="40" width="22" height="3" rx="1.5" fill="#C0C4CC"/><rect x="16" y="46" width="26" height="3" rx="1.5" fill="#C0C4CC"/></svg>
        <p class="empty-text">暂无课程，请等待老师发布课程</p>
      </div>
      <div v-else-if="displayCourses.length === 0 && (searchKeyword || filterSubject)" class="empty-state">
        <p class="empty-text">没有找到匹配的课程</p>
      </div>
      <div v-else-if="displayCourses.length === 0 && tab !== 'all'" class="empty-state">
        <p class="empty-text">暂无{{ tabLabel }}课程</p>
      </div>

      <div v-else class="course-list">
        <div class="course-card" v-for="course in displayCourses" :key="course.projectId ? course.id + '_' + course.projectId : course.id">
          <div class="course-left" @click="goToDetail(course)">
            <div class="course-cover" :style="{ background: sc(course.subject) + '20' }">
              <div class="course-subject-icon" :style="{ background: sc(course.subject) }">{{ course.subject[0] }}</div>
            </div>
          </div>
          <div class="course-info" @click="goToDetail(course)">
            <div class="ci-top">
              <h3 class="course-name">{{ course.name }}</h3>
              <span class="course-status-tag" :class="statusClass(course)">{{ statusLabel(course) }}</span>
            </div>
            <p class="course-meta">{{ course.grade }} · {{ course.subject }}</p>
            <p class="course-received" v-if="course.receivedAt">接收：{{ formatTime(course.receivedAt) }}</p>

            <div class="course-progress">
              <div class="progress-bar"><div class="progress-fill" :style="{ width: course.progress+'%', background: sc(course.subject) }"></div></div>
              <span class="progress-text">{{ course.progress }}%</span>
            </div>

            <div class="course-stats">
              <span class="cs-item">已完成 {{ course.completedLessons }}/{{ course.totalLessons }} 课</span>
              <span class="cs-item" v-if="course.totalLessons > 0">共 {{ course.totalLessons }} 课</span>
              <span class="cs-item" v-if="course.practicedQuestions > 0">练习 {{ course.practicedQuestions }} 题</span>
              <span class="cs-item" v-if="course.courseAccuracy > 0">正确率 {{ course.courseAccuracy }}%</span>
              <span class="cs-item" v-if="course.wrongCount > 0">错题 {{ course.wrongCount }} 道</span>
            </div>

            <div class="course-next">
              <template v-if="course.completedLessons === 0">
                <span class="next-label">从第一课开始学习</span>
              </template>
              <template v-else-if="course.progress >= 100">
                <span class="next-label done-label">课程已完成</span>
              </template>
              <template v-else-if="course.nextLessonTitle">
                <span class="next-label">下一课：{{ removePrefix(course.nextLessonTitle) }}</span>
                <span class="next-remaining">预计剩余 {{ formatRemaining(course) }}</span>
              </template>
            </div>
          </div>
          <div class="course-action">
            <button class="course-btn" :style="{ background: sc(course.subject), color: '#fff' }" @click.stop="goToLearning(course)">
              {{ course.completedLessons === 0 ? '开始学习' : (course.progress >= 100 ? '查看课程' : '继续学习') }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getStudentCourses } from '@/api/student'
import { subjectColor as sc } from '@/config/subjectColors'
import { ElMessage } from 'element-plus'

const router = useRouter()

const loading = ref(true)
const allCourses = ref<any[]>([])
const tab = ref<'all' | 'not_started' | 'in_progress' | 'done'>('in_progress')
const searchKeyword = ref('')
const filterSubject = ref('')
const sortBy = ref('default')

// ─── 学科列表（从课程数据提取） ───
const subjectOptions = computed(() => {
  const set = new Set(allCourses.value.map((c: any) => c.subject))
  return [...set].filter(Boolean) as string[]
})

// ─── 分类统计 ───
const notStartedCourses = computed(() => allCourses.value.filter((c: any) => c.progress <= 0))
const inProgressCourses = computed(() => allCourses.value.filter((c: any) => c.progress > 0 && c.progress < 100))
const doneCourses = computed(() => allCourses.value.filter((c: any) => c.progress >= 100))

const allCount = computed(() => allCourses.value.length)
const notStartedCount = computed(() => notStartedCourses.value.length)
const inProgressCount = computed(() => inProgressCourses.value.length)
const doneCount = computed(() => doneCourses.value.length)

const tabLabel = computed(() => {
  const map: Record<string, string> = { all: '', not_started: '未开始', in_progress: '学习中', done: '已完成' }
  return map[tab.value]
})

// ─── 展示列表（过滤 + 搜索 + 排序 + 分类） ───
const displayCourses = computed(() => {
  let list = allCourses.value

  // 分类
  if (tab.value === 'not_started') list = notStartedCourses.value
  else if (tab.value === 'in_progress') list = inProgressCourses.value
  else if (tab.value === 'done') list = doneCourses.value

  // 搜索
  if (searchKeyword.value) {
    const kw = searchKeyword.value.toLowerCase()
    list = list.filter((c: any) => c.name.toLowerCase().includes(kw) || (c.subject || '').toLowerCase().includes(kw))
  }

  // 学科筛选
  if (filterSubject.value) {
    list = list.filter((c: any) => c.subject === filterSubject.value)
  }

  // 排序
  const sorted = [...list]
  if (sortBy.value === 'progress_desc') sorted.sort((a, b) => b.progress - a.progress)
  else if (sortBy.value === 'progress_asc') sorted.sort((a, b) => a.progress - b.progress)
  else if (sortBy.value === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  // default: 保持 API 返回顺序

  return sorted
})

// ─── 状态标签 ───
function statusLabel(c: any): string {
  if (c.progress <= 0) return '未开始'
  if (c.progress < 100) return '学习中'
  return '已完成'
}
function statusClass(c: any): string {
  if (c.progress <= 0) return 'status-not-started'
  if (c.progress < 100) return 'status-in-progress'
  return 'status-done'
}

// ─── 格式 ───
function formatTime(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return month + '-' + day + ' ' + hh + ':' + mm
}

function removePrefix(title: string): string {
  return title.replace(/^第[一二三四五六七八九十\d]+[课节]\s*/, '')
}

function formatRemaining(c: any): string {
  const unfinished = c.totalLessons - c.completedLessons
  const mins = unfinished * 15
  if (mins <= 0) return ''
  if (mins < 60) return mins + ' 分钟'
  return (mins / 60).toFixed(1) + ' 小时'
}

// ─── 跳转 ───
function goToDetail(course: any) {
  const path = '/student/courses/' + course.id + (course.projectId ? '?projectId=' + course.projectId : '')
  router.push(path)
}

function goToLearning(course: any) {
  if (course.completedLessons === 0 || course.progress >= 100) {
    // 未开始或已完成 → 进详情页
    goToDetail(course)
    return
  }
  // 有下一课 → 直接进课时
  if (course.nextLessonId) {
    router.push('/student/lesson/' + course.nextLessonId)
    return
  }
  // 回退到详情页
  goToDetail(course)
}

function onSearchInput() { /* computed 自动响应 */ }
function onFilterChange() { /* computed 自动响应 */ }
function onSortChange() { /* computed 自动响应 */ }

async function loadCourses() {
  loading.value = true
  try {
    const res = await getStudentCourses()
    allCourses.value = res.data || []
  } catch {
    ElMessage.error('加载课程失败')
    allCourses.value = []
  }
  loading.value = false
}

onMounted(() => { loadCourses() })
</script>

<style scoped>
.courses-page { max-width: 1200px; }

/* ─── 工具栏 ─── */
.courses-toolbar { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; align-items: center; }

/* ─── Tabs ─── */
.section-tabs { display: flex; gap: 0; margin-bottom: var(--space-xl); background: var(--color-bg-card); border-radius: var(--radius-lg); padding: 4px; box-shadow: var(--shadow-sm); }
.tab { flex: 1; text-align: center; padding: 10px 20px; border-radius: var(--radius-md); cursor: pointer; font-size: var(--font-size-sm); color: var(--color-text-secondary); transition: all var(--transition-fast); white-space: nowrap; }
.tab.active { background: var(--color-primary); color: #fff; font-weight: var(--font-weight-medium); }

/* ─── 课程卡片 ─── */
.course-card { display: flex; gap: var(--space-lg); align-items: flex-start; background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-lg); margin-bottom: var(--space-md); box-shadow: var(--shadow-sm); transition: all var(--transition-normal); }
.course-card:hover { box-shadow: var(--shadow-card-hover); }

.course-left { flex-shrink: 0; cursor: pointer; }
.course-cover { width: 80px; height: 80px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.course-subject-icon { width: 48px; height: 48px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 20px; font-weight: bold; }

.course-info { flex: 1; min-width: 0; cursor: pointer; }
.ci-top { display: flex; align-items: center; gap: 8px; margin-bottom: 2px; flex-wrap: wrap; }
.course-name { font-size: var(--font-size-md); font-weight: var(--font-weight-semibold); color: var(--color-text-primary); margin: 0; }
.course-status-tag { font-size: 11px; padding: 2px 10px; border-radius: 10px; white-space: nowrap; flex-shrink: 0; }
.status-not-started { background: #EAF4DA; color: var(--color-text-secondary); }
.status-in-progress { background: #FFF3E0; color: #FF7A00; }
.status-done { background: #F0F7E4; color: #5E9A0E; }

.course-meta { font-size: var(--font-size-xs); color: var(--color-text-secondary); margin: 4px 0 2px; }
.course-received { font-size: 11px; color: var(--color-text-placeholder); margin: 0 0 var(--space-sm); }

.course-progress { display: flex; align-items: center; gap: var(--space-sm); margin-bottom: 6px; }
.progress-bar { flex: 1; height: 5px; background: #F0F0F0; border-radius: 3px; overflow: hidden; }
.progress-fill { height: 100%; border-radius: 3px; transition: width 0.5s; }
.progress-text { font-size: var(--font-size-xs); color: var(--color-text-secondary); min-width: 30px; }

.course-stats { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-bottom: 4px; }
.cs-item { font-size: 11px; color: var(--color-text-secondary); background: #F9FAFB; padding: 1px 8px; border-radius: 4px; }

.course-next { font-size: 12px; color: var(--color-text-regular); margin-bottom: 0; }
.next-label { color: var(--color-text-regular); }
.done-label { color: #5E9A0E; font-weight: 500; }
.next-remaining { margin-left: 12px; font-size: 11px; color: var(--color-text-placeholder); }

.course-action { flex-shrink: 0; display: flex; align-items: center; padding-top: 4px; }
.course-btn { padding: 8px 20px; border: none; border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; transition: all var(--transition-fast); white-space: nowrap; }
.course-btn:hover { opacity: 0.85; transform: scale(1.05); }

/* ─── 空状态 ─── */
.empty-state { text-align: center; padding: var(--space-3xl); color: var(--color-text-secondary); }
.empty-text { margin: var(--space-md) 0; }

.loading-state { text-align: center; padding: var(--space-3xl); color: var(--color-text-secondary); }

@media (max-width: 768px) {
  .course-card { flex-direction: column; align-items: stretch; }
  .course-action { align-self: flex-end; }
  .courses-toolbar { flex-direction: column; align-items: stretch; }
  .courses-toolbar > * { width: 100% !important; }
}
</style>
