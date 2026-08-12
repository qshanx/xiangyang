import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { mockCourses, mockQuestions, mockLessonContent, subjects as subjectList } from '@/mock/data'

export interface StudyRecord {
  id: number; courseId: number; lessonId: number; subject: string
  studyDuration: number; completed: boolean; lastStudyTime: string
}

export interface PracticeRecord {
  id: number; questionId: number; subject: string; answer: string
  correct: boolean; submitTime: string
}

export interface WrongQItem {
  id: number; questionId: number; subject: string; title: string
  userAnswer: string; correctAnswer: string; errorReason: string
  wrongCount: number; isMastered: number; createdAt: string
}

export const useStudentStore = defineStore('student', () => {
  // ─── Source Data ───
  const courses = ref(JSON.parse(JSON.stringify(mockCourses)))

  // Seed initial study records from mock course progress
  function seedInitialRecords() {
    const records: StudyRecord[] = []
    let sid = 1000
    const days = ['2026-06-21','2026-06-20','2026-06-19','2026-06-18','2026-06-17']
    for (const c of mockCourses) {
      const lessons: any[] = []
      for (const ch of c.chapters) { if (ch.children) lessons.push(...ch.children) }
      const completedCount = c.completedChapters || 0
      for (let i = 0; i < Math.min(completedCount, lessons.length); i++) {
        const l = lessons[i]
        records.push({ id: sid++, courseId: c.id, lessonId: l.id, subject: c.subject,
          studyDuration: 20, completed: true, lastStudyTime: days[i % days.length] + 'T10:00:00.000Z' })
      }
    }
    return records
  }

  const studyRecords = ref<StudyRecord[]>(seedInitialRecords())
  const practiceRecords = ref<PracticeRecord[]>([])
  const wrongQuestions = ref<WrongQItem[]>([])
  let wqNextId = 100
  let srNextId = studyRecords.value.length > 0 ? Math.max(...studyRecords.value.map(r => r.id)) + 1 : 1000
  let prNextId = 500
  const today = () => new Date().toISOString().slice(0, 10)
  const streakStart = ref<string>(today())

  function getAllLessons(course: any): any[] {
    const result: any[] = []
    for (const ch of course.chapters) {
      if (ch.children) result.push(...ch.children)
    }
    return result
  }

  // ─── Course Progress (computed) ───
  const courseProgress = computed(() => {
    return courses.value.map((c: any) => {
      const lessons = getAllLessons(c)
      const total = lessons.length
      const completed = lessons.filter((l: any) => {
        const key = `${c.id}_${l.id}`
        return studyRecords.value.some(r => r.lessonId === l.id && r.courseId === c.id && r.completed)
      }).length
      const lastRec = studyRecords.value
        .filter(r => r.courseId === c.id)
        .sort((a, b) => b.lastStudyTime.localeCompare(a.lastStudyTime))[0]
      return {
        ...c,
        totalLessons: total,
        completedLessons: completed,
        progress: total > 0 ? Math.round(completed / total * 100) : 0,
        lastStudy: lastRec?.lastStudyTime?.slice(0, 10) || c.lastStudy,
        chapters: c.chapters,
      }
    })
  })

  // ─── Active Courses ───
  const activeCourses = computed(() => courseProgress.value.filter((c: any) => c.progress > 0 && c.progress < 100))

  // ─── Stats ───
  const weeklyMinutes = computed(() => {
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString()
    return studyRecords.value.filter(r => r.lastStudyTime >= weekAgo).reduce((s, r) => s + r.studyDuration, 0)
  })
  const totalTodayPractices = computed(() => practiceRecords.value.filter(r => r.submitTime.startsWith(today())).length)
  const totalPractices = computed(() => practiceRecords.value.length)
  const correctCount = computed(() => practiceRecords.value.filter(r => r.correct).length)
  const accuracy = computed(() => totalPractices.value > 0 ? Math.round(correctCount.value / totalPractices.value * 100) : 0)
  const streakDays = computed(() => {
    let days = 0; const d = new Date()
    while (true) {
      const ds = d.toISOString().slice(0, 10)
      const has = studyRecords.value.some(r => r.lastStudyTime.startsWith(ds)) || practiceRecords.value.some(r => r.submitTime.startsWith(ds))
      if (!has) break
      days++; d.setDate(d.getDate() - 1)
    }
    return days
  })
  const waitingReviewCount = computed(() => wrongQuestions.value.filter(w => !w.isMastered).length)

  // ─── Wrong Questions by Subject ───
  function getWrongBySubject(subject: string) {
    return wrongQuestions.value.filter(w => w.subject === subject && !w.isMastered)
  }

  // ─── Actions ───
  function completeLesson(courseId: number, lessonId: number, durationMinutes: number) {
    const exists = studyRecords.value.find(r => r.lessonId === lessonId && r.courseId === courseId)
    if (!exists) {
      studyRecords.value.push({
        id: srNextId++, courseId, lessonId,
        subject: courses.value.find((c: any) => c.id === courseId)?.subject || '',
        studyDuration: durationMinutes, completed: true, lastStudyTime: new Date().toISOString(),
      })
    } else {
      exists.studyDuration += durationMinutes
      exists.lastStudyTime = new Date().toISOString()
    }
  }

  function getLessonCompletion(courseId: number, lessonId: number): boolean {
    return studyRecords.value.some(r => r.lessonId === lessonId && r.courseId === courseId && r.completed)
  }

  function addPracticeRecord(questionId: number, subject: string, answer: string, correct: boolean) {
    practiceRecords.value.push({
      id: prNextId++, questionId, subject, answer, correct, submitTime: new Date().toISOString(),
    })
    if (!correct) {
      const q = [...(mockQuestions.math || []), ...(mockQuestions.english || []), ...(mockQuestions.math_adv || [])].find(x => x.id === questionId)
      if (q) {
        const existing = wrongQuestions.value.find(w => w.questionId === questionId)
        if (existing) {
          existing.wrongCount++
          existing.isMastered = 0
        } else {
          wrongQuestions.value.push({
            id: wqNextId++, questionId, subject, title: q.title,
            userAnswer: answer, correctAnswer: q.correctAnswer,
            errorReason: '练习错误', wrongCount: 1, isMastered: 0, createdAt: today(),
          })
        }
      }
    }
  }

  function redoWrongQuestion(questionId: number, correct: boolean) {
    const wq = wrongQuestions.value.find(w => w.questionId === questionId)
    if (!wq) return false
    if (correct) {
      wq.wrongCount--
      if (wq.wrongCount <= 0) { wq.isMastered = 1; return true }
    } else {
      wq.wrongCount++
    }
    return wq.isMastered === 1
  }

  function markMastered(id: number) {
    const wq = wrongQuestions.value.find(w => w.id === id)
    if (wq) wq.isMastered = 1
  }

  function getCourseById(id: number) {
    return courseProgress.value.find((c: any) => c.id === id)
  }

  return {
    courses, studyRecords, practiceRecords, wrongQuestions, subjectList,
    courseProgress, activeCourses,
    weeklyMinutes, totalTodayPractices, totalPractices,
    correctCount, accuracy, streakDays, waitingReviewCount,
    getWrongBySubject, completeLesson, getLessonCompletion,
    addPracticeRecord, redoWrongQuestion, markMastered, getCourseById,
  }
})
