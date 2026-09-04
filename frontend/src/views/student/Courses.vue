<template>
  <div class="courses-page">
    <PageHeader title="我的课程" description="查看已发布给你的课程" />

    <div class="courses-toolbar" aria-label="课程筛选">
      <el-input v-model="searchKeyword" aria-label="搜索课程" maxlength="50" placeholder="搜索课程名称或学科" clearable prefix-icon="Search" style="width:220px" size="small" @input="onSearchInput" />
      <el-select v-model="filterSubject" aria-label="筛选学科" clearable placeholder="全部学科" size="small" style="width:140px" @change="onFilterChange">
        <el-option v-for="subject in subjectOptions" :key="subject.ref" :label="subject.name" :value="subject.ref" />
      </el-select>
    </div>

    <div class="section-tabs">
      <button class="tab" :class="{ active: tab === 'all' }" type="button" @click="selectTab('all')">全部</button>
      <button class="tab" :class="{ active: tab === 'in_progress' }" type="button" @click="selectTab('in_progress')">学习中</button>
      <button class="tab" :class="{ active: tab === 'not_started' }" type="button" @click="selectTab('not_started')">未开始</button>
      <button class="tab" :class="{ active: tab === 'completed' }" type="button" @click="selectTab('completed')">已完成</button>
    </div>

    <div v-if="loading" class="loading-state"><p>加载中...</p></div>
    <div v-else-if="failed" class="empty-state"><p class="empty-text">课程暂时无法加载</p><button class="more-button" type="button" @click="reload">重新加载</button></div>

    <template v-else>
      <div v-if="displayCourses.length === 0 && !searchKeyword && !filterSubject && tab === 'all'" class="empty-state">
        <svg viewBox="0 0 80 80" width="60" height="60"><rect x="10" y="20" width="60" height="45" rx="4" fill="#EAF4DA"/><rect x="10" y="20" width="60" height="8" rx="2" fill="#E6E0D8"/><rect x="16" y="34" width="30" height="3" rx="1.5" fill="#A3B894"/><rect x="16" y="40" width="22" height="3" rx="1.5" fill="#A3B894"/><rect x="16" y="46" width="26" height="3" rx="1.5" fill="#A3B894"/></svg>
        <p class="empty-text">暂无课程，请等待老师发布课程</p>
      </div>
      <div v-else-if="displayCourses.length === 0 && (searchKeyword || filterSubject)" class="empty-state">
        <p class="empty-text">没有找到匹配的课程</p>
      </div>
      <div v-else-if="displayCourses.length === 0 && tab !== 'all'" class="empty-state">
        <p class="empty-text">暂无{{ tabLabel }}课程</p>
      </div>

      <div v-else class="course-list">
        <div class="course-card" v-for="course in displayCourses" :key="course.courseRef">
          <div class="course-left" @click="goToDetail(course)">
            <div class="course-cover" :style="{ background: sc(course.safeSubjectName) + '20' }">
              <div class="course-subject-icon" :style="{ background: sc(course.safeSubjectName) }">{{ course.safeSubjectName[0] }}</div>
            </div>
          </div>
          <div class="course-info" @click="goToDetail(course)">
            <div class="ci-top">
              <h3 class="course-name">{{ course.safeTitle }}</h3>
              <span class="course-status-tag" :class="statusClass(course)">{{ statusLabel(course) }}</span>
            </div>
            <p class="course-meta">{{ course.safeGradeName || '未设置年级' }} · {{ course.safeSubjectName }}</p>
            <p class="course-received" v-if="course.lastCompletedAt">最近完成：{{ formatTime(course.lastCompletedAt) }}</p>

            <div class="course-progress">
              <div class="progress-bar"><div class="progress-fill" :style="{ width: course.progressPercent+'%', background: sc(course.safeSubjectName) }"></div></div>
              <span class="progress-text">{{ course.progressPercent }}%</span>
            </div>

            <div class="course-stats">
              <span class="cs-item">已完成 {{ course.completedLessons }}/{{ course.totalLessons }} 课</span>
            </div>

            <div class="course-next">
              <template v-if="course.completedLessons === 0">
                <span class="next-label">从第一课开始学习</span>
              </template>
              <template v-else-if="course.progressPercent >= 100">
                <span class="next-label done-label">课程已完成</span>
              </template>
              <template v-else-if="course.nextLessonTitle">
                <span class="next-label">下一课：{{ course.nextLessonTitle }}</span>
              </template>
            </div>
          </div>
          <div class="course-action">
            <button class="course-btn" @click.stop="goToLearning(course)">
              {{ course.completedLessons === 0 ? '开始学习' : (course.progressPercent >= 100 ? '查看课程' : '继续学习') }}
            </button>
          </div>
        </div>
        <button v-if="nextCursor" class="more-button" type="button" :disabled="loadingMore" @click="loadNextPage">{{ loadingMore ? '加载中...' : '加载更多课程' }}</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { subjectColor as sc } from '@/config/subjectColors'
import { learnerCourseJourneyApi, type LearningCourseBrowseQuery } from '@/api/learner-course-journey'
import { decodeLearningCourseBrowsePage, shouldRefreshLearningCourseBrowseContinuation, type LearningCourseBrowseItem, type LearningCourseBrowseStatus } from '@/modules/learner-course-journey'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'

const router = useRouter()

const PAGE_SIZE = 20
const loading = ref(true)
const loadingMore = ref(false)
const failed = ref(false)
const allCourses = ref<readonly LearningCourseBrowseItem[]>([])
const nextCursor = ref<string | null>(null)
const tab = ref<LearningCourseBrowseStatus | 'all'>('all')
const searchKeyword = ref('')
const filterSubject = ref('')
const subjectOptions = ref<readonly { ref: string, name: string }[]>([])
let controller: AbortController | undefined
let run = 0
let searchTimer: ReturnType<typeof setTimeout> | undefined

// ─── 学科列表（从课程数据提取） ───
const tabLabel = computed(() => {
  const map: Record<string, string> = { all: '', not_started: '未开始', in_progress: '学习中', completed: '已完成' }
  return map[tab.value]
})

const displayCourses = computed(() => allCourses.value)

// ─── 状态标签 ───
function statusLabel(c: LearningCourseBrowseItem): string {
  if (c.completedLessons === 0) return '未开始'
  if (c.completedLessons < c.totalLessons) return '学习中'
  return '已完成'
}
function statusClass(c: LearningCourseBrowseItem): string {
  if (c.completedLessons === 0) return 'status-not-started'
  if (c.completedLessons < c.totalLessons) return 'status-in-progress'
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

// ─── 跳转 ───
function goToDetail(course: LearningCourseBrowseItem) {
  void router.push({ name: 'StudentLearningCourseDetail', params: { courseRef: course.courseRef } })
}

function goToLearning(course: LearningCourseBrowseItem) {
  goToDetail(course)
}

function query(cursor?: string): LearningCourseBrowseQuery {
  const keyword = searchKeyword.value.trim()
  return {
    limit: PAGE_SIZE,
    ...(cursor ? { cursor } : {}),
    ...(tab.value === 'all' ? {} : { status: tab.value }),
    ...(filterSubject.value ? { subjectRef: filterSubject.value } : {}),
    ...(keyword ? { keyword } : {}),
  }
}

async function loadCourses(cursor?: string) {
  controller?.abort()
  controller = new AbortController()
  const current = ++run
  const epoch = captureSessionEpoch()
  const continuation = cursor !== undefined
  if (continuation) loadingMore.value = true
  else { loading.value = true; failed.value = false; allCourses.value = []; nextCursor.value = null }
  try {
    const page = decodeLearningCourseBrowsePage(await learnerCourseJourneyApi.courses(query(cursor), controller.signal))
    if (current !== run || !isSessionEpochCurrent(epoch)) return
    allCourses.value = continuation ? Object.freeze([...allCourses.value, ...page.items]) : page.items
    nextCursor.value = page.nextCursor
    updateSubjects(page.items)
  } catch (error) {
    if (current !== run || !isSessionEpochCurrent(epoch) || isAbort(error)) return
    if (continuation && shouldRefreshLearningCourseBrowseContinuation(error)) {
      allCourses.value = []
      nextCursor.value = null
      loadingMore.value = false
      await loadCourses()
      return
    }
    if (!continuation) { allCourses.value = []; failed.value = true }
  } finally {
    if (current === run && isSessionEpochCurrent(epoch)) { loading.value = false; loadingMore.value = false }
  }
}

function updateSubjects(items: readonly LearningCourseBrowseItem[]) {
  const known = new Map(subjectOptions.value.map(subject => [subject.ref, subject.name]))
  for (const item of items) known.set(item.subjectRef, item.safeSubjectName)
  subjectOptions.value = [...known].map(([ref, name]) => ({ ref, name }))
}

function reload() { void loadCourses() }
function loadNextPage() { if (nextCursor.value && !loadingMore.value) void loadCourses(nextCursor.value) }
function selectTab(value: LearningCourseBrowseStatus | 'all') { if (tab.value !== value) { tab.value = value; reload() } }
function onSearchInput() { if (searchTimer) clearTimeout(searchTimer); searchTimer = setTimeout(reload, 250) }
function onFilterChange() { reload() }
function isAbort(error: unknown) { return typeof error === 'object' && error !== null && ((error as { code?: unknown }).code === 'ERR_CANCELED' || (error as { name?: unknown }).name === 'AbortError') }
const unsubscribe = subscribeSessionEpoch(() => { ++run; controller?.abort(); allCourses.value = []; nextCursor.value = null; subjectOptions.value = []; loadingMore.value = false; failed.value = false; loading.value = true })
onMounted(reload)
onUnmounted(() => { ++run; controller?.abort(); if (searchTimer) clearTimeout(searchTimer); unsubscribe() })
</script>

<style scoped>
.courses-page { max-width: 1200px; }

/* ─── 工具栏 ─── */
.courses-toolbar { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; align-items: center; }

/* ─── Tabs ─── */
.section-tabs { display: flex; gap: 0; margin-bottom: var(--space-xl); background: var(--color-bg-card); border-radius: var(--radius-lg); padding: 4px; box-shadow: var(--shadow-sm); }
.tab { flex: 1; border: 0; text-align: center; padding: 10px 20px; border-radius: var(--radius-md); background: transparent; cursor: pointer; font-size: var(--font-size-sm); color: var(--color-text-secondary); transition: background-color var(--transition-fast), color var(--transition-fast), transform var(--transition-fast); white-space: nowrap; }
.tab:hover:not(.active) { background: var(--color-secondary-bg); color: var(--color-text-primary); }
.tab.active { background: var(--color-primary); color: var(--color-text-on-bright); font-weight: var(--font-weight-bold); }

/* ─── 课程卡片 ─── */
.course-card { display: flex; gap: var(--space-lg); align-items: flex-start; background: var(--color-bg-card); border-radius: var(--radius-lg); padding: var(--space-lg); margin-bottom: var(--space-md); box-shadow: var(--shadow-sm); transition: all var(--transition-normal); }
.course-card:hover { box-shadow: var(--shadow-card-hover); }

.course-left { flex-shrink: 0; cursor: pointer; }
.course-cover { width: 80px; height: 80px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.course-subject-icon { width: 48px; height: 48px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; color: var(--color-text-on-bright); font-size: 20px; font-weight: bold; }

.course-info { flex: 1; min-width: 0; cursor: pointer; }
.ci-top { display: flex; align-items: center; gap: 8px; margin-bottom: 2px; flex-wrap: wrap; }
.course-name { font-size: var(--font-size-md); font-weight: var(--font-weight-semibold); color: var(--color-text-primary); margin: 0; }
.course-status-tag { font-size: 11px; padding: 2px 10px; border-radius: 10px; white-space: nowrap; flex-shrink: 0; }
.status-not-started { background: var(--color-bg-secondary) !important; color: var(--color-text-regular) !important; }
.status-in-progress { background: var(--color-primary-bg); color: var(--color-focus-ring); }
.status-done { background: var(--color-secondary-bg) !important; color: var(--color-brand-ink) !important; }

.course-meta { font-size: var(--font-size-xs); color: var(--color-text-secondary); margin: 4px 0 2px; }
.course-received { font-size: 11px; color: var(--color-text-placeholder); margin: 0 0 var(--space-sm); }

.course-progress { display: flex; align-items: center; gap: var(--space-sm); margin-bottom: 6px; }
.progress-bar { flex: 1; height: 5px; background: #EAF4DA; border-radius: 3px; overflow: hidden; }
.progress-fill { height: 100%; border-radius: 3px; transition: width 0.5s; }
.progress-text { font-size: var(--font-size-xs); color: var(--color-text-secondary); min-width: 30px; }

.course-stats { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-bottom: 4px; }
.cs-item { font-size: 11px; color: var(--color-text-secondary); background: #F3FAE9; padding: 1px 8px; border-radius: 4px; }

.course-next { font-size: 12px; color: var(--color-text-regular); margin-bottom: 0; }
.next-label { color: var(--color-text-regular); }
.done-label { color: var(--color-brand-ink); font-weight: 500; }
.next-remaining { margin-left: 12px; font-size: 11px; color: var(--color-text-placeholder); }

.course-action { flex-shrink: 0; display: flex; align-items: center; padding-top: 4px; }
.course-btn { padding: 8px 20px; border: none; border-radius: var(--radius-button); background: var(--gradient-sun); color: var(--color-text-on-bright); box-shadow: var(--shadow-primary); font-size: var(--font-size-sm); font-weight: var(--font-weight-semibold); cursor: pointer; transition: filter var(--transition-fast), transform var(--transition-fast); white-space: nowrap; }
.course-btn:hover { filter: brightness(.94); transform: translateY(-1px); }
.course-btn:active { transform: translateY(0); }
.more-button { justify-self: center; min-height: 38px; border: 1px solid var(--color-control-border); border-radius: var(--radius-button); padding: 8px 14px; background: var(--color-bg-card); color: var(--color-focus-ring); font: inherit; font-weight: var(--font-weight-semibold); cursor: pointer; }
.more-button:disabled { cursor: wait; opacity: .65; }

.tab:focus-visible,
.course-btn:focus-visible,
.more-button:focus-visible {
  outline: 3px solid var(--color-focus-ring);
  outline-offset: 2px;
}

/* ─── 空状态 ─── */
.empty-state { text-align: center; padding: var(--space-3xl); color: var(--color-text-secondary); }
.empty-text { margin: var(--space-md) 0; }

.loading-state { text-align: center; padding: var(--space-3xl); color: var(--color-text-secondary); }

@media (max-width: 768px) {
  .course-card { flex-direction: column; align-items: stretch; }
  .course-action { align-self: flex-end; }
  .courses-toolbar { flex-direction: column; align-items: stretch; }
  .courses-toolbar > * { width: 100% !important; }
  .more-button { width: 100%; }
}
</style>
