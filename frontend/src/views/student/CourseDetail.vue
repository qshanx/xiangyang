<template>
  <div class="detail-page" v-if="course">
    <button class="back-btn mobile-back-icon" aria-label="返回课程列表" @click="$router.push('/student/courses')">← 返回课程列表</button>

    <div class="course-header" :style="{ background: subjectColor(course.subject) + '12' }">
      <div class="header-icon" :style="{ background: subjectColor(course.subject) }">{{ course.subject[0] }}</div>
      <div class="header-info">
        <h2>{{ course.name }}</h2>
        <p>{{ course.grade }} · {{ course.subject }}</p>
        <div class="header-progress">
          <div class="progress-bar"><div class="progress-fill" :style="{ width: course.progress+'%', background: subjectColor(course.subject) }"></div></div>
          <span>学习进度 {{ course.completedLessons }}/{{ course.totalLessons }} 课 ({{ course.progress }}%)</span>
        </div>
      </div>
    </div>

    <h3 class="chapter-title">📖 章节目录</h3>
    <div class="chapter-list">
      <div class="chapter-item" v-for="ch in course.chapters" :key="ch.id">
        <div class="chapter-head" @click="toggleChapter(ch.id)">
          <span class="ch-icon">{{ ch.isFree ? '📂' : '🔒' }}</span>
          <span class="ch-name">{{ ch.title }}</span>
          <span class="ch-meta">{{ ch.duration }}</span>
          <span class="ch-arrow">{{ expandedChapters.includes(ch.id) ? '▼' : '▶' }}</span>
        </div>
        <div class="lesson-list" v-if="expandedChapters.includes(ch.id)">
          <div class="lesson-item" v-for="lesson in ch.children" :key="lesson.id" :class="{ 'ls-disabled': !lesson?.hasContent }" @click="lesson?.hasContent && enterLesson(lesson)">
            <span class="ls-icon">{{ lesson?.completed ? '✅' : (lesson?.isFree ? '📖' : '🔒') }}</span>
            <span class="ls-name" :class="{ 'ls-done': lesson?.completed }">{{ lesson?.title }}</span>
            <span class="ls-duration">{{ lesson?.duration }}</span>
            <button v-if="lesson?.hasContent" class="ls-btn" style="background:#7CB518">{{ lesson?.completed ? '复习' : '开始学习' }}</button>
            <button v-else class="ls-btn ls-btn-disabled" disabled>暂无内容</button>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div v-else class="empty-state">
    <p v-if="loading">加载中...</p>
    <p v-else>课程不存在</p>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onActivated } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getStudentCourseDetail } from '@/api/student'
import { subjectColor } from '@/config/subjectColors'
import { ElMessage } from 'element-plus'

const route = useRoute()
const router = useRouter()
const course = ref<any>(null)
const loading = ref(true)
const expandedChapters = ref<number[]>([])


function toggleChapter(id: number) {
  const idx = expandedChapters.value.indexOf(id)
  idx >= 0 ? expandedChapters.value.splice(idx, 1) : expandedChapters.value.push(id)
}

function enterLesson(lesson: any) {
  router.push({ path: '/student/lesson/' + lesson.id, query: { courseId: course.value.id } })
}

async function loadCourse() {
  loading.value = true
  try {
    const id = Number(route.params.id)
    const res = await getStudentCourseDetail(id)
    course.value = res.data || res
    // 默认展开第一个章节
    if (course.value?.chapters?.length > 0) {
      expandedChapters.value = [course.value.chapters[0].id]
    }
  } catch {
    ElMessage.error('加载课程详情失败')
    course.value = null
  }
  loading.value = false
}

onMounted(() => { loadCourse() })
</script>

<style scoped>
.detail-page { max-width: 900px; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; color: var(--color-text-secondary); margin-bottom: var(--space-lg); transition: all var(--transition-fast); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }

.course-header { display: flex; gap: var(--space-xl); align-items: center; padding: var(--space-xl); border-radius: var(--radius-lg); margin-bottom: var(--space-xl); }
.header-icon { width: 60px; height: 60px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 26px; font-weight: bold; flex-shrink: 0; }
.header-info h2 { font-size: var(--font-size-xl); color: var(--color-text-primary); margin: 0 0 4px; }
.header-info p { font-size: var(--font-size-sm); color: var(--color-text-secondary); margin-bottom: var(--space-md); }
.header-progress { display: flex; align-items: center; gap: var(--space-md); }
.header-progress .progress-bar { width: 200px; }
.header-progress span { font-size: var(--font-size-xs); color: var(--color-text-secondary); }

.chapter-title { font-size: var(--font-size-md); font-weight: var(--font-weight-semibold); margin-bottom: var(--space-md); }

.chapter-item { background: var(--color-bg-card); border-radius: var(--radius-lg); margin-bottom: var(--space-sm); box-shadow: var(--shadow-sm); overflow: hidden; }
.chapter-head { display: flex; align-items: center; gap: var(--space-md); padding: var(--space-md); cursor: pointer; transition: background var(--transition-fast); }
.chapter-head:hover { background: var(--color-bg); }
.ch-icon { font-size: 18px; }
.ch-name { flex: 1; font-size: var(--font-size-sm); font-weight: var(--font-weight-medium); }
.ch-meta { font-size: var(--font-size-xs); color: var(--color-text-secondary); }
.ch-arrow { font-size: 10px; color: var(--color-text-placeholder); }

.lesson-list { border-top: 1px solid var(--color-border-light); }
.lesson-item { display: flex; align-items: center; gap: var(--space-md); padding: var(--space-sm) var(--space-md); cursor: pointer; transition: background var(--transition-fast); }
.lesson-item:hover { background: var(--color-primary-bg); }
.ls-icon { font-size: 16px; }
.ls-name { flex: 1; font-size: var(--font-size-sm); color: var(--color-text-regular); }
.ls-done { color: var(--color-text-secondary); text-decoration: line-through; }
.ls-duration { font-size: var(--font-size-xs); color: var(--color-text-placeholder); }
.ls-btn { padding: 4px 12px; border: none; border-radius: var(--radius-sm); color: #fff; font-size: var(--font-size-xs); cursor: pointer; }
.ls-btn-disabled { background: #DFEECB; color: #A3B894; cursor: not-allowed; }
.ls-disabled { opacity: 0.6; cursor: default; }
.ls-disabled:hover { background: transparent !important; }

.empty-state { text-align: center; padding: var(--space-3xl); color: var(--color-text-secondary); }
</style>
