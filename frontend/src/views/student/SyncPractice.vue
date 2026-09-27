<template>
  <PageHeader title="同步练习" description="跟随课程进度进行课时练习" />
  <button class="back-btn mobile-back-icon" aria-label="返回练习中心" @click="goBack">← 返回练习中心</button>
  <div class="sync-practice-page">
    <div v-if="loading" class="loading">加载中...</div>

    <template v-else>
      <div v-if="courses.length === 0" class="empty">
        <p>暂无可用课程，请先加入课程后再进行同步练习</p>
      </div>

      <div v-for="course in courses" :key="course.courseId" class="course-card">
        <!-- 课程头部 — 点击展开/收起 -->
        <div class="course-header" @click="toggleCourse(course.courseId)">
          <div class="course-header-top">
            <span class="subject-badge" :style="subjectTagStyle(course.subjectName)">
              {{ course.subjectName || '学科' }}
            </span>
            <span class="course-name">{{ course.courseName }}</span>
            <span class="course-grade">{{ course.gradeName }}</span>
            <span class="toggle-icon">{{ expanded.has(course.courseId) ? '▲' : '▼' }}</span>
          </div>

          <!-- 课时进度条 -->
          <div class="progress-row">
            <span class="progress-label">课时进度</span>
            <div class="progress-bar-bg">
              <div
                class="progress-bar-fill"
                :style="{ width: lessonProgressPercent(course) + '%' }"
              ></div>
            </div>
            <span class="progress-text">
              {{ course.completedLessons ?? 0 }} / {{ course.totalLessons ?? 0 }}
            </span>
          </div>

          <!-- 统计信息网格 -->
          <div class="stats-row">
            <div class="stat-item">
              <span class="stat-label">总题数</span>
              <span class="stat-value">{{ course.totalQuestions ?? '暂无数据' }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">已练题数</span>
              <span class="stat-value">{{ course.totalAnswered ?? '暂无数据' }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">正确率</span>
              <span
                class="stat-value"
                :class="rateClass(course.courseAccuracy)"
              >{{ course.courseAccuracy != null ? course.courseAccuracy + '%' : '暂无数据' }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">最近练习</span>
              <span class="stat-value date-value">{{ formatDate(course.lastPractice) || '暂无数据' }}</span>
            </div>
          </div>
        </div>

        <!-- 展开的章节/课时列表 -->
        <div v-if="expanded.has(course.courseId)" class="lesson-list">
          <template v-for="unit in getUnits(course)" :key="unit.unitId">
            <div class="unit-header">{{ unit.unitTitle }}</div>
            <div
              v-for="lesson in unit.lessons"
              :key="lesson.lessonId"
              class="lesson-item"
              @click="startPractice(lesson)"
            >
              <div class="lesson-main">
                <div class="lesson-info">
                  <span class="lesson-title">{{ lesson.title }}</span>
                </div>
                <div class="lesson-stats">
                  <span class="lesson-stat">题目：{{ lesson.questionCount ?? '?' }}</span>
                  <span class="lesson-stat-divider">|</span>
                  <span class="lesson-stat">已练：{{ lesson.totalAnswered ?? 0 }}</span>
                  <span class="lesson-stat-divider">|</span>
                  <span
                    class="lesson-stat"
                    :class="rateClass(lesson.accuracy)"
                  >{{ lesson.accuracy != null ? lesson.accuracy + '%' : '--' }}</span>
                </div>
                <span class="lesson-date">{{ formatDate(lesson.lastPractice) || '--' }}</span>
              </div>
              <button
                :class="['lesson-btn', lesson.practiceStatus === 'no_questions' ? 'btn-disabled' : 'btn-active']"
                :disabled="lesson.practiceStatus === 'no_questions'"
                @click.stop="startPractice(lesson)"
              >{{ getButtonText(lesson) }}</button>
            </div>
          </template>

          <!-- 课程无任何课时 -->
          <div v-if="!course.lessons || course.lessons.length === 0" class="no-lessons">
            该课程暂无课时安排
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import request from '@/api/request'
import { ElMessage } from 'element-plus'
import { subjectTagStyle } from '@/config/subjectColors'

const router = useRouter()
const loading = ref(true)
const courses = ref<any[]>([])
const expanded = ref<Set<number>>(new Set())

function goBack() {
  router.push('/student/practice')
}

function toggleCourse(id: number) {
  const s = new Set(expanded.value)
  s.has(id) ? s.delete(id) : s.add(id)
  expanded.value = s
}

/** 课程课时进度百分比 */
function lessonProgressPercent(course: any): number {
  const total = course.totalLessons ?? 0
  const completed = course.completedLessons ?? 0
  if (total === 0) return 0
  return Math.round((completed / total) * 100)
}

/** 按单元分组课时 */
function getUnits(course: any): { unitId: number; unitTitle: string; lessons: any[] }[] {
  const unitMap = new Map<number, { unitId: number; unitTitle: string; lessons: any[] }>()
  for (const lesson of course.lessons || []) {
    const key = lesson.unitId
    if (!unitMap.has(key)) {
      unitMap.set(key, { unitId: key, unitTitle: lesson.unitTitle || '默认单元', lessons: [] })
    }
    unitMap.get(key)!.lessons.push(lesson)
  }
  return Array.from(unitMap.values())
}

/** 根据正确率返回样式类 */
function rateClass(rate: number | null | undefined): string {
  if (rate == null) return ''
  if (rate >= 80) return 'rate-good'
  if (rate >= 60) return 'rate-mid'
  return 'rate-low'
}

/** 格式化日期为 MM-DD */
function formatDate(d: any): string {
  if (!d) return ''
  const dt = new Date(d)
  if (isNaN(dt.getTime())) return ''
  return String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0')
}

/** 根据练习状态获取按钮文案 */
function getButtonText(lesson: any): string {
  switch (lesson.practiceStatus) {
    case 'not_started':
      return '开始练习'
    case 'in_progress':
      return '继续练习'
    case 'completed':
      return '重新练习'
    case 'no_questions':
      return '暂无练习'
    default:
      // 兼容旧数据（无 practiceStatus 字段时）
      return lesson.hasQuestions ? '开始练习' : '暂无练习'
  }
}

function startPractice(lesson: any) {
  if (lesson.practiceStatus === 'no_questions' || (!lesson.hasQuestions && lesson.questionCount === 0)) {
    ElMessage.info('该课时暂无同步练习，请等待老师生成')
    return
  }
  router.push('/student/lesson/' + lesson.lessonId + '/practice?source=sync')
}

onMounted(async () => {
  loading.value = true
  try {
    const res: any = await request.get('/student/sync-practice')
    courses.value = res.data || res || []
    // 默认展开第一个课程
    if (courses.value.length > 0) expanded.value = new Set([courses.value[0].courseId])
  } catch {
    courses.value = []
  }
  loading.value = false
})
</script>

<style scoped>
.sync-practice-page {
  max-width: 920px;
}
.back-btn {
  background: none;
  border: 1px solid var(--color-border);
  padding: 6px 16px;
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  cursor: pointer;
  color: var(--color-text-secondary);
  margin-bottom: var(--space-lg);
}
.back-btn:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.loading {
  text-align: center;
  padding: 60px;
  color: var(--color-text-secondary);
}
.empty {
  text-align: center;
  padding: 60px;
  color: var(--color-text-secondary);
  font-size: 14px;
}

/* ─── 课程卡片 ─── */
.course-card {
  margin-bottom: var(--space-md);
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
  overflow: hidden;
  transition: box-shadow 0.2s;
}
.course-card:hover {
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}
.course-header {
  padding: 16px 20px 12px;
  cursor: pointer;
}
.course-header:hover {
  background: #F3FAE9;
}

.course-header-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.subject-badge {
  font-size: 11px;
  padding: 2px 10px;
  border-radius: 4px;
  font-weight: 500;
  white-space: nowrap;
}
.course-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--color-text-primary);
  flex: 1;
}
.course-grade {
  font-size: 12px;
  color: var(--color-text-secondary);
  white-space: nowrap;
}
.toggle-icon {
  font-size: 10px;
  color: var(--color-text-secondary);
  margin-left: 4px;
}

/* 课时进度条 */
.progress-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.progress-label {
  font-size: 12px;
  color: var(--color-text-regular);
  white-space: nowrap;
  min-width: 56px;
}
.progress-bar-bg {
  flex: 1;
  height: 6px;
  background: #EAF4DA;
  border-radius: 3px;
  overflow: hidden;
}
.progress-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, #7CB518, #7CB518);
  border-radius: 3px;
  transition: width 0.3s ease;
}
.progress-text {
  font-size: 12px;
  color: var(--color-text-regular);
  white-space: nowrap;
  min-width: 80px;
  text-align: right;
}

/* 统计网格 */
.stats-row {
  display: flex;
  gap: 0;
  background: #F3FAE9;
  border-radius: 6px;
  padding: 8px 0;
}
.stat-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  border-right: 1px solid #EAF4DA;
}
.stat-item:last-child {
  border-right: none;
}
.stat-label {
  font-size: 11px;
  color: var(--color-text-secondary);
}
.stat-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
}
.date-value {
  font-size: 12px;
  font-weight: 400;
  color: var(--color-text-regular);
}

/* ─── 章节/课时列表 ─── */
.lesson-list {
  border-top: 1px solid #EAF4DA;
}
.unit-header {
  padding: 10px 20px 6px 28px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-regular);
  background: #F3FAE9;
  border-bottom: 1px solid #EAF4DA;
}
.lesson-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 20px 10px 32px;
  border-bottom: 1px solid #F3FAE9;
  cursor: pointer;
  transition: background 0.12s;
}
.lesson-item:hover {
  background: #EAF4DA;
}
.lesson-item:last-child {
  border-bottom: none;
}
.no-lessons {
  padding: 20px;
  text-align: center;
  color: #A3B894;
  font-size: 13px;
}

.lesson-main {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.lesson-info {
  min-width: 120px;
}
.lesson-title {
  display: block;
  font-size: 13px;
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lesson-stats {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--color-text-secondary);
  flex-shrink: 0;
}
.lesson-stat {
  white-space: nowrap;
}
.lesson-stat-divider {
  color: #DFEECB;
}
.lesson-date {
  font-size: 11px;
  color: var(--color-text-secondary);
  white-space: nowrap;
  min-width: 36px;
  text-align: center;
}

/* 按钮 */
.lesson-btn {
  padding: 5px 14px;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s;
  flex-shrink: 0;
}
.btn-active {
  background: #FF9500;
  color: #fff;
}
.btn-active:hover {
  background: #FF7A00;
}
.btn-disabled {
  background: #EAF4DA;
  color: #A3B894;
  cursor: not-allowed;
}

/* 正确率颜色 */
.rate-good {
  color: #7CB518 !important;
}
.rate-mid {
  color: #FFB400 !important;
}
.rate-low {
  color: #f56c6c !important;
}
</style>
