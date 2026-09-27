<template>
  <div class="lesson-page">
    <button class="back-btn mobile-back-icon" aria-label="返回课程" @click="goBack">← 返回课程</button>

    <div class="lesson-header">
      <h2>{{ lesson.title }}</h2>
      <p v-if="lessonContext" class="lesson-meta">{{ lessonContext }}</p>
      <p class="lesson-timer" v-if="elapsedSeconds > 0">⏱ 已学习 {{ formatTime(elapsedSeconds) }}</p>
    </div>

    <div class="lesson-layout">
      <!-- 主内容区 -->
      <div class="lesson-main">
        <!-- 按模块切分的课时内容 -->
        <div v-if="contentSections.length > 0" class="lesson-section-list">
          <div v-for="(sec, i) in contentSections" :key="i" :class="['lesson-section-card', `is-${sec.kind}`]" :id="'sec-' + i">
            <div class="ls-header">
              <span class="ls-icon">{{ sec.icon }}</span>
              <span class="ls-title">{{ sec.title }}</span>
            </div>
            <ol v-if="sec.kind === 'goals'" class="lesson-point-list lesson-goal-list"><li v-for="point in sectionPoints(sec.body)" :key="point">{{ point }}</li></ol>
            <ol v-else-if="sec.kind === 'summary'" class="lesson-point-list lesson-summary-list"><li v-for="point in sectionPoints(sec.body)" :key="point">{{ point }}</li></ol>
            <div v-else class="lesson-content-text" v-html="renderMarkdown(sec.body)"></div>
          </div>
        </div>
        <div v-else class="lesson-card lesson-content-card">
          <div class="lesson-content-text" v-html="renderMarkdown(lesson.content)"></div>
        </div>

        <div class="lesson-card lesson-practice-card">
          <h3>✏️ 课后练习</h3>
          <p>完成学习后，通过练习巩固本课时知识点。</p>
          <button class="practice-btn" @click="goToPractice">开始练习 →</button>
          <button class="paper-btn" @click="goToPaperAssessment">上传试卷识别</button>
        </div>

        <div class="lesson-nav">
          <button v-if="lesson.prevLesson" class="nav-btn" @click="goToLesson(lesson.prevLesson.id)">
            ← 第{{ lesson.prevLesson.index }}课 {{ removePrefix(lesson.prevLesson.title) }}</button>
          <span v-else></span>
          <button v-if="lesson.nextLesson" class="nav-btn next-btn" @click="goToLesson(lesson.nextLesson.id)">
            第{{ lesson.nextLesson.index }}课 {{ removePrefix(lesson.nextLesson.title) }} →</button>
        </div>

        <div class="lesson-actions">
          <button v-if="!lesson.completed && !justCompleted" class="action-btn primary" @click="markComplete" :disabled="submitting">
            {{ submitting ? '提交中...' : '✅ 完成学习' }}
          </button>
          <div v-else class="result-bar">
            <span>✅ 已完成 · 学习 {{ lesson.durationMinutes }} 分钟</span>
            <button class="action-btn outline" @click="goBack">返回课程</button>
            <button v-if="lesson.nextLesson" class="action-btn primary" @click="goToLesson(lesson.nextLesson.id)">继续下一课 →</button>
          </div>
        </div>
      </div>

      <!-- 右侧辅助区 -->
      <div class="lesson-sidebar">
        <div class="sidebar-sticky">
          <!-- 课时信息卡 -->
          <div class="sidebar-card">
            <div class="sc-header">
              <span class="sc-icon">📖</span>
              <span class="sc-title">课时信息</span>
            </div>
            <div class="sc-body">
              <div class="sc-row"><span class="sc-l">课程</span><span class="sc-v">{{ lesson.courseName }}</span></div>
              <div class="sc-row"><span class="sc-l">章节</span><span class="sc-v">{{ lesson.chapterTitle || '—' }}</span></div>
              <div class="sc-row"><span class="sc-l">学习时长</span><span class="sc-v">{{ elapsedSeconds > 0 ? formatTime(elapsedSeconds) : '学习中...' }}</span></div>
            </div>
          </div>

          <!-- 目录导航 -->
          <div class="sidebar-card" v-if="contentSections.length > 0">
            <div class="sc-header">
              <span class="sc-icon">📋</span>
              <span class="sc-title">本课目录</span>
            </div>
            <div class="sc-body sc-toc">
              <a v-for="(sec, i) in contentSections" :key="i" class="toc-item" @click="scrollToSection(i)">
                <span class="toc-icon">{{ sec.icon }}</span>
                <span class="toc-label">{{ sec.title || '引言' }}</span>
              </a>
            </div>
          </div>

          <!-- 课程进度 -->
          <div class="sidebar-card">
            <div class="sc-header">
              <span class="sc-icon">📊</span>
              <span class="sc-title">课程进度</span>
            </div>
            <div class="sc-body">
              <div class="sc-progress">
                <div class="sc-progress-bar">
                  <div class="sc-progress-fill" :style="{ width: lesson.progress.percent+'%' }"></div>
                </div>
                <span class="sc-progress-text">{{ lesson.progress.percent }}%</span>
              </div>
              <p class="sc-progress-detail">已完成 {{ lesson.progress.completedLessons }}/{{ lesson.progress.totalLessons }} 课</p>
            </div>
          </div>

          <!-- 快速跳转 -->
          <div class="sidebar-card">
            <div class="sc-header">
              <span class="sc-icon">🔗</span>
              <span class="sc-title">快速跳转</span>
            </div>
            <div class="sc-body sc-links">
              <button class="sc-link" @click="scrollToPractice">✏️ 课后练习</button>
              <button v-if="isLearningRoundReleased" class="sc-link" @click="enterAiTeacherRound">🤖 AI 教练学习</button>
              <button class="sc-link" @click="scrollToSummary">📌 本课总结</button>
              <button v-if="lesson.nextLesson" class="sc-link" @click="goToLesson(lesson.nextLesson.id)">➡️ 下一课</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <GrowthFeedback
      :visible="showFeedback"
      subject="课时学习"
      :task="lesson.title || '本课时'"
      task-type="lesson"
      :source-id="lesson.id"
      @close="showFeedback = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getStudentLessonDetail, createStudyRecord, completeDailyTask } from '@/api/student'
import { ElMessage } from 'element-plus'
import MarkdownIt from 'markdown-it'
import GrowthFeedback from '@/components/GrowthFeedback.vue'
import { isLearningRoundReleased } from '@/config/learning-round-release'

const md = new MarkdownIt({ html: false, linkify: false, breaks: true })

function renderMarkdown(text: string): string {
  if (!text || !text.trim()) return '<span style="color:var(--color-text-secondary)">暂无课时内容</span>'
  return md.render(text)
}

// 去除标题中的 "第N课" 前缀（后端已提供 index，前端避免重复显示）
function removePrefix(title: string): string {
  return title.replace(/^第[一-鿿\d]+[课节]\s*/, '')
}

// 将 markdown 内容按标题切分为模块卡片
type LessonSectionKind = 'intro' | 'goals' | 'knowledge' | 'example' | 'interaction' | 'summary' | 'next' | 'default'
type LessonSection = { icon: string; title: string; body: string; kind: LessonSectionKind }

function sectionKind(title: string): LessonSectionKind {
  if (title.includes('导入') || title.includes('想一想')) return 'intro'
  if (title.includes('目标')) return 'goals'
  if (title.includes('知识讲解')) return 'knowledge'
  if (title.includes('示例') || title.includes('案例')) return 'example'
  if (title.includes('互动')) return 'interaction'
  if (title.includes('总结') || title.includes('结论')) return 'summary'
  if (title.includes('预告') || title.includes('下一步')) return 'next'
  return 'default'
}

function displaySectionTitle(kind: LessonSectionKind, title: string): string {
  const labels: Partial<Record<LessonSectionKind, string>> = {
    intro: '课前想一想',
    goals: '本课目标',
    knowledge: '知识讲解',
    example: '示例',
    interaction: '想一想',
    summary: '关键结论',
    next: '下一步',
  }
  return labels[kind] || title || '学习内容'
}

function sectionPoints(body: string): string[] {
  const plain = body
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/[`*_#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const points = plain.split(/(?<=[。；！？])\s*/).map(item => item.trim()).filter(Boolean)
  const result = points.length ? points : [plain]
  return result
}

function compactLegacyIntroduction(value: string): string {
  const withoutGreeting = value.replace(/^同学们[，,]?\s*/, '').replace(/^今天是几月几日？\s*/, '').trim()
  const sentences = withoutGreeting.split(/(?<=[。！？])\s*/).map(item => item.trim()).filter(Boolean)
  return sentences.slice(0, 2).join('') || withoutGreeting
}

function parseSections(content: string): LessonSection[] {
  if (!content) return []
  const sections: LessonSection[] = []
  const parts = content.split(/\n---+\n/)
  for (const part of parts) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const lines = trimmed.split('\n')
    const firstLine = lines[0].trim()
    // 识别以 emoji 开头的标题行
    const emojiMatch = firstLine.match(/^([\u{1F000}-\u{1FFFF}]|[✀-➿]|[☀-⛿]|[\u{2B50}])\s*(.*)$/u)
    if (emojiMatch) {
      const rest = lines.slice(1).join('\n').trim()
      const isLegacyIntroduction = sections.length === 0 && emojiMatch[1] === '📌' && !rest
      const rawTitle = isLegacyIntroduction ? '课前想一想' : (rest ? emojiMatch[2] : '')
      const body = isLegacyIntroduction ? compactLegacyIntroduction(emojiMatch[2]) : (rest || emojiMatch[2] || '')
      const kind = sectionKind(rawTitle)
      sections.push({
        icon: emojiMatch[1],
        title: displaySectionTitle(kind, rawTitle),
        body,
        kind,
      })
    } else {
      // 没有 emoji 标题，追加到上一节或作为独立节
      if (sections.length > 0 && !firstLine.startsWith('#')) {
        sections[sections.length - 1].body += '\n\n' + trimmed
      } else {
        sections.push({ icon: '📄', title: '学习内容', body: trimmed, kind: 'default' })
      }
    }
  }
  return sections
}

const contentSections = computed(() => parseSections(lesson.content))

const route = useRoute()
const router = useRouter()
const lessonId = computed(() => Number(route.params.id))
const planTaskRef = typeof route.query.planTaskRef === 'string'
  && /^daily-task:[1-9]\d*$/.test(route.query.planTaskRef)
  ? route.query.planTaskRef
  : null

const lesson = reactive({
  id: 0, lessonRef: '', title: '', content: '', courseId: 0, courseName: '', chapterTitle: '',
  completed: false, durationMinutes: 15,
  progress: { totalLessons: 0, completedLessons: 0, percent: 0 },
  prevLesson: null as { id: number; title: string; index?: number } | null,
  nextLesson: null as { id: number; title: string; index?: number } | null,
})
const lessonContext = computed(() => {
  const normalize = (value: string) => value.replace(/[\s·]/g, '')
  const title = normalize(lesson.title)
  const chapter = lesson.title && lesson.chapterTitle.endsWith(lesson.title)
    ? lesson.chapterTitle.slice(0, -lesson.title.length).trim()
    : lesson.chapterTitle
  const values = [lesson.courseName, chapter]
    .filter(value => value && normalize(value) !== title)
  return [...new Set(values)].join(' · ')
})
const submitting = ref(false)
const justCompleted = ref(false)
const showFeedback = ref(false)

// Phase26: 真实计时
const startTime = Date.now()
const elapsedSeconds = ref(0)
let timerInterval: ReturnType<typeof setInterval> | null = null

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  if (m > 0) return m + '分' + s + '秒'
  return s + '秒'
}

function getElapsedMinutes(): number {
  const ms = Date.now() - startTime
  const minutes = Math.floor(ms / 60000)
  if (minutes < 1) return 1
  if (minutes > 120) return 120
  return minutes
}

function enterAiTeacherRound() {
  if (!/^lesson:[1-9]\d*$/.test(lesson.lessonRef)) {
    ElMessage.error('课时学习信息暂不可用，请重新加载')
    return
  }
  router.push({ name: 'StudentAiTeacher', query: { lessonRef: lesson.lessonRef } })
}

async function markComplete() {
  if (!lesson.courseId || !lesson.id) { ElMessage.error('参数错误'); return }
  submitting.value = true
  const realMinutes = getElapsedMinutes()
  try {
    const res = await createStudyRecord({ courseId: lesson.courseId, lessonId: lesson.id, durationMinutes: realMinutes })
    const data = res.data || res
    if (planTaskRef) {
      await completeDailyTask(Number(planTaskRef.replace(/^daily-task:/, '')))
    }
    lesson.completed = true
    lesson.durationMinutes = realMinutes
    justCompleted.value = true
    showFeedback.value = true
    try { sessionStorage.setItem('gf_done_lesson_' + lesson.id, String(Date.now())) } catch {}
    if (data.progress) lesson.progress = data.progress
    if (data.nextLessonId && !lesson.nextLesson) {
      // Fetch next lesson title if not already loaded
    }
    ElMessage.success('学习记录已保存（学习' + realMinutes + '分钟）')
  } catch {
    ElMessage.error('保存失败，请重试')
  }
  submitting.value = false
}

function goBack() {
  stopTimer()
  const source = route.query.returnTo
  if (typeof source === 'string' && /^\/student\/learning-courses\/[^/?#]+(?:[?#].*)?$/.test(source)) {
    router.push(source)
    return
  }
  router.push(lesson.courseId ? '/student/courses/' + lesson.courseId : '/student/courses')
}

function goToLesson(id: number) {
  stopTimer()
  justCompleted.value = false
  const returnTo = typeof route.query.returnTo === 'string' ? route.query.returnTo : undefined
  router.push({ path: '/student/lesson/' + id, query: {
    ...(returnTo ? { returnTo } : {}),
    ...(route.query.view === 'content' ? { view: 'content' } : {}),
  } })
}

function goToPractice() {
  if (!/^lesson:[1-9]\d*$/.test(lesson.lessonRef)) {
    ElMessage.error('课时学习信息暂不可用，请重新加载')
    return
  }
  router.push({ name: 'StudentAiTeacher', query: { lessonRef: lesson.lessonRef } })
}

function goToPaperAssessment() {
  router.push('/student/lesson/' + lesson.id + '/paper-assessment')
}

function scrollToSection(index: number) {
  const el = document.getElementById('sec-' + index)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function scrollToPractice() {
  const el = document.querySelector('.lesson-practice-card')
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function scrollToSummary() {
  // 找到最后一个 section（通常是总结/下一课预告）
  for (let i = contentSections.value.length - 1; i >= 0; i--) {
    const sec = contentSections.value[i]
    if (sec.title.includes('总结') || sec.title.includes('预告') || sec.title.includes('引导')) {
      scrollToSection(i); return
    }
  }
  // 回退：滚动到底部
  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })
}

function stopTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null }
}

async function loadLesson() {
  try {
    const res = await getStudentLessonDetail(lessonId.value)
    const data = res.data || res
    Object.assign(lesson, data)
  } catch {
    lesson.title = '课时学习'
  }
  // 计时开始（如果未完成）
  if (!lesson.completed) {
    timerInterval = setInterval(() => {
      elapsedSeconds.value = Math.floor((Date.now() - startTime) / 1000)
    }, 1000)
  }
}

// 监听路由参数变化，同一组件内切换课时时重新加载
watch(() => route.params.id, () => {
  stopTimer()
  // 重置学习状态（保留 progress 等已加载信息）
  lesson.id = 0
  lesson.lessonRef = ''
  lesson.title = ''
  lesson.content = ''
  lesson.courseName = ''
  lesson.chapterTitle = ''
  lesson.prevLesson = null
  lesson.nextLesson = null
  lesson.completed = false
  elapsedSeconds.value = 0
  loadLesson()
  // 滚动到顶部
  window.scrollTo({ top: 0, behavior: 'smooth' })
})

onMounted(() => { loadLesson() })
onUnmounted(() => { stopTimer() })
</script>

<style scoped>
.lesson-page { max-width: 1200px; margin: 0 auto; padding: 8px 0 32px; }

/* ─── 顶部 ─── */
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: var(--font-size-sm); cursor: pointer; color: var(--color-text-secondary); margin-bottom: var(--space-lg); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.lesson-header { margin-bottom: var(--space-lg); }
.lesson-header h2 { font-size: 24px; line-height: 1.35; color: var(--color-text-primary); margin: 0 0 6px; font-weight: 700; overflow-wrap: anywhere; }
.lesson-meta { font-size: 13px; line-height: 1.55; color: var(--color-text-secondary); margin: 0 0 4px; }
.lesson-timer { font-size: var(--font-size-xs); color: var(--color-primary); font-weight: 500; margin: 0; }

/* ─── 双栏布局 ─── */
.lesson-layout { display: flex; gap: 24px; align-items: flex-start; }
.lesson-main { flex: 1; min-width: 0; max-width: 780px; }
.lesson-sidebar { width: 260px; flex-shrink: 0; }
.sidebar-sticky { position: sticky; top: 16px; display: flex; flex-direction: column; gap: 12px; }

/* ─── 侧边栏卡片 ─── */
.sidebar-card { background: #fff; border-radius: 10px; padding: 14px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); border: 1px solid #EAF4DA; }
.sc-header { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; }
.sc-icon { font-size: 15px; }
.sc-title { font-size: 13px; font-weight: 600; color: var(--color-text-primary); }
.sc-body { font-size: 13px; }
.sc-row { display: flex; padding: 3px 0; }
.sc-l { color: var(--color-text-secondary); width: 52px; flex-shrink: 0; }
.sc-v { color: var(--color-text-primary); flex: 1; word-break: break-all; }

/* ─── 目录导航 ─── */
.sc-toc { display: flex; flex-direction: column; gap: 2px; }
.toc-item { display: flex; align-items: center; gap: 6px; padding: 5px 8px; border-radius: 6px; cursor: pointer; font-size: 12px; color: var(--color-text-regular); text-decoration: none; transition: all 0.15s; }
.toc-item:hover { background: var(--color-secondary-bg); color: var(--color-brand-blue-dark); }
.toc-icon { font-size: 12px; width: 18px; text-align: center; }
.toc-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ─── 课程进度 ─── */
.sc-progress { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.sc-progress-bar { flex: 1; height: 6px; background: #EAF4DA; border-radius: 3px; overflow: hidden; }
.sc-progress-fill { height: 100%; border-radius: 3px; background: var(--gradient-green); transition: width 0.5s; }
.sc-progress-text { font-size: 13px; font-weight: 600; color: var(--color-secondary-dark); }
.sc-progress-detail { font-size: 11px; color: var(--color-text-secondary); margin: 0; }

/* ─── 快速跳转 ─── */
.sc-links { display: flex; flex-direction: column; gap: 4px; }
.sc-link { width: 100%; text-align: left; padding: 6px 10px; border: none; border-radius: 6px; cursor: pointer; font-size: 12px; color: var(--color-text-regular); background: #F3FAE9; transition: all 0.15s; }
.sc-link:hover { background: var(--color-secondary-bg); color: var(--color-brand-blue-dark); }

/* ─── 主内容卡片 ─── */
.lesson-card { background: #fff; border-radius: 12px; padding: 20px; margin-bottom: 16px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.lesson-card h3 { font-size: 15px; margin-bottom: 12px; color: var(--color-text-primary); }
.lesson-content-text { line-height: 1.85; color: var(--color-text-regular); font-size: 15px; }
.lesson-section-list { display: flex; flex-direction: column; gap: 12px; margin-bottom: 16px; }
.lesson-section-card { background: #fff; border: 1px solid #e5eee1; border-radius: 14px; padding: 20px; box-shadow: 0 5px 16px rgba(41, 72, 35, 0.045); }
.ls-header { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid #e7eee4; }
.ls-icon { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 7px; background: #edf6e9; font-size: 13px; line-height: 1; }
.ls-title { font-size: 15px; font-weight: 700; color: var(--color-text-primary); }
.is-intro { border-left: 3px solid #94bc88; background: #fbfdf9; }
.is-intro .lesson-content-text { max-width: 680px; }
.is-goals { background: #fff; }
.is-summary { border-color: #d8e9d1; background: #f8fcf6; }
.is-next { background: #fffaf0; border-color: #f2dfb5; }
.lesson-point-list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; counter-reset: lesson-point; }
.lesson-point-list li { position: relative; min-height: 24px; padding: 8px 10px 8px 40px; border-radius: 9px; color: var(--color-text-regular); font-size: 15px; line-height: 1.7; background: #f7faf5; }
.lesson-point-list li::before { counter-increment: lesson-point; content: counter(lesson-point); position: absolute; left: 10px; top: 9px; display: grid; place-items: center; width: 21px; height: 21px; border-radius: 50%; color: #4d7542; background: #e1f0db; font-size: 12px; font-weight: 700; }
.lesson-summary-list li { background: #fff; }

/* ─── 练习 ─── */
.lesson-practice-card { border: 1px dashed #FF9500; background: #FFF6E0; }
.lesson-practice-card p { font-size: 13px; color: var(--color-text-secondary); margin-bottom: 12px; }
.practice-btn { padding: 8px 24px; background: #FF9500; color: #fff; border: none; border-radius: 8px; font-size: 13px; cursor: pointer; transition: all 0.15s; }
.paper-btn { margin-left: 10px; padding: 8px 16px; background: #fff; color: #9A6200; border: 1px solid #FFB400; border-radius: 8px; font-size: 13px; cursor: pointer; }
.practice-btn:hover { background: #FF7A00; transform: translateY(-1px); }

/* ─── 导航 ─── */
.lesson-nav { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.nav-btn { flex: 1; padding: 10px 16px; border: 1px solid #DFEECB; border-radius: 8px; background: #fff; cursor: pointer; font-size: 13px; color: var(--color-text-regular); text-align: left; transition: all 0.15s; }
.nav-btn:hover { border-color: #FF9500; color: #FF9500; }
.next-btn { text-align: right; }

/* ─── 完成学习 ─── */
.lesson-actions { margin-bottom: 24px; }
.action-btn { padding: 10px 28px; border: none; border-radius: 8px; font-size: 14px; cursor: pointer; transition: all 0.15s; }
.action-btn.primary { background: linear-gradient(135deg, #FF9500, #FFB400); color: #fff; }
.action-btn.primary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(255,184,77,0.4); }
.action-btn.primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; box-shadow: none; }
.action-btn.outline { border: 1px solid #FF9500; color: #FF9500; background: transparent; margin-left: 12px; }
.result-bar { display: flex; align-items: center; gap: 12px; padding: 14px; background: #FFF6E0; border-radius: 8px; font-size: 13px; font-weight: 500; flex-wrap: wrap; border: 1px solid #FFE1A8; }

/* ─── 响应式 ─── */
@media (max-width: 900px) {
  .lesson-layout { flex-direction: column; }
  .lesson-sidebar { width: 100%; }
  .sidebar-sticky { position: static; }
  .lesson-main { max-width: 100%; }
  .lesson-page { max-width: 100%; }
}
@media (max-width: 600px) {
  .lesson-page { padding: 2px 0 24px; }
  .back-btn { margin-bottom: 18px; }
  .lesson-header h2 { font-size: 21px; }
  .lesson-header { margin-bottom: 18px; }
  .lesson-section-list { gap: 10px; }
  .lesson-section-card, .lesson-card { padding: 16px; border-radius: 12px; }
  .lesson-content-text, .lesson-point-list li { font-size: 15px; line-height: 1.8; }
  .lesson-point-list { gap: 8px; }
}
</style>

<!-- markdown render styles (non-scoped, for v-html content) -->
<style>
.lesson-content-text h1, .lesson-content-text h2, .lesson-content-text h3, .lesson-content-text h4 { font-size: 15px; font-weight: 600; margin: 16px 0 8px; color: var(--color-text-primary); }
.lesson-content-text h1 { font-size: 17px; }
.lesson-content-text h2 { font-size: 16px; }
.lesson-content-text p { margin: 6px 0; line-height: 1.8; color: var(--color-text-regular); }
.lesson-content-text strong { font-weight: 600; color: var(--color-text-primary); }
.lesson-content-text ul, .lesson-content-text ol { padding-left: 20px; margin: 6px 0; }
.lesson-content-text ul { list-style-type: disc; }
.lesson-content-text ol { list-style-type: decimal; }
.lesson-content-text li { margin: 3px 0; line-height: 1.7; }
.lesson-content-text hr { border: none; border-top: 1px solid #EAF4DA; margin: 12px 0; }
.lesson-content-text blockquote { border-left: 3px solid #FF9500; padding: 4px 12px; margin: 8px 0; color: var(--color-text-secondary); background: #F3FAE9; border-radius: 0 4px 4px 0; }
.lesson-content-text code { background: #F3FAE9; padding: 1px 5px; border-radius: 3px; font-size: 13px; color: #FF7A00; }
.lesson-content-text pre { background: #F3FAE9; padding: 10px 14px; border-radius: 6px; overflow-x: auto; margin: 8px 0; }
.lesson-content-text pre code { background: none; padding: 0; }
.lesson-practice-card { border: 1px dashed var(--color-primary); }
.lesson-practice-card p { font-size: var(--font-size-sm); color: var(--color-text-secondary); margin-bottom: var(--space-md); }
.practice-btn { padding: 8px 24px; background: var(--color-primary); color: #fff; border: none; border-radius: var(--radius-button); font-size: var(--font-size-sm); cursor: pointer; transition: all var(--transition-fast); }
.paper-btn { margin-left: var(--space-sm); padding: 8px 16px; background: var(--color-bg-card); color: var(--color-primary-dark); border: 1px solid var(--color-primary); border-radius: var(--radius-button); font-size: var(--font-size-sm); cursor: pointer; }
.practice-btn:hover { background: var(--color-primary-dark); transform: translateY(-1px); }

.lesson-progress-bar { background: var(--color-bg-card); border-radius: var(--radius-md); padding: 12px 16px; margin-bottom: var(--space-md); box-shadow: var(--shadow-sm); }
.lp-label { font-size: var(--font-size-xs); color: var(--color-text-secondary); display: block; margin-bottom: 6px; }
.lp-bar { height: 6px; background: #EAF4DA; border-radius: 3px; overflow: hidden; }
.lp-fill { height: 100%; border-radius: 3px; background: var(--color-primary); transition: width 0.5s; }

.lesson-nav { display: flex; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-md); }
.nav-btn { flex: 1; padding: 10px 16px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: #fff; cursor: pointer; font-size: var(--font-size-sm); color: var(--color-text-regular); text-align: left; transition: all var(--transition-fast); }
.nav-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.next-btn { text-align: right; }

.lesson-actions { margin: var(--space-lg) 0; }
.action-btn { padding: 10px 28px; border: none; border-radius: var(--radius-button); font-size: var(--font-size-sm); cursor: pointer; transition: all var(--transition-fast); }
.action-btn.primary { background: var(--color-primary); color: #fff; }
.action-btn.primary:hover { background: var(--color-primary-dark); transform: translateY(-1px); }
.action-btn.primary:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
.action-btn.outline { border: 1px solid var(--color-primary); color: var(--color-primary); background: transparent; margin-left: var(--space-md); }
.result-bar { display: flex; align-items: center; gap: var(--space-md); padding: var(--space-md); background: var(--color-primary-bg); border-radius: var(--radius-md); font-size: var(--font-size-sm); font-weight: var(--font-weight-medium); flex-wrap: wrap; }
</style>
