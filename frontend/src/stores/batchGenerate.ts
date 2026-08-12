import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export interface BatchProgressItem {
  lessonId: number
  title: string
  status: string        // waiting / generating / completed / failed
  error?: string
}

export interface BatchProgressState {
  total: number
  completed: number
  failed: number
  current: string
  results: BatchProgressItem[]
}

export const useBatchGenerateStore = defineStore('batchGenerate', () => {
  // ─── State ───────────
  const isRunning = ref(false)
  const minimized = ref(false)
  const courseId = ref<number | null>(null)
  const progress = ref<BatchProgressState>({
    total: 0,
    completed: 0,
    failed: 0,
    current: '',
    results: [],
  })

  // ─── Getters ─────────
  const percentage = computed(() => {
    if (progress.value.total === 0) return 0
    return Math.round((progress.value.completed + progress.value.failed) / progress.value.total * 100)
  })

  const isDone = computed(() => !isRunning.value && progress.value.total > 0)

  // ─── Actions ─────────
  function init(total: number, courseIdVal: number) {
    progress.value = {
      total,
      completed: 0,
      failed: 0,
      current: '',
      results: Array.from({ length: total }, (_, i) => ({
        lessonId: 0,
        title: '课时 ' + (i + 1),
        status: 'waiting',
      })),
    }
    isRunning.value = true
    minimized.value = false
    courseId.value = courseIdVal
  }

  function updateResult(index: number, data: { status: string; title?: string; lessonId?: number; error?: string }) {
    if (index >= 0 && index < progress.value.results.length) {
      const r = progress.value.results[index]
      if (data.status === 'completed') { r.status = 'completed'; progress.value.completed++ }
      else if (data.status === 'failed') { r.status = 'failed'; progress.value.failed++; r.error = data.error }
      else if (data.status === 'generating') { r.status = 'generating' }
      if (data.title) r.title = data.title
      if (data.lessonId) r.lessonId = data.lessonId
      if (data.error) r.error = data.error
    }
  }

  function setCurrent(title: string) {
    progress.value.current = title
  }

  function complete() {
    isRunning.value = false
    progress.value.current = ''
  }

  function minimize() {
    minimized.value = true
  }

  function restore() {
    minimized.value = false
  }

  function reset() {
    isRunning.value = false
    minimized.value = false
    courseId.value = null
    progress.value = { total: 0, completed: 0, failed: 0, current: '', results: [] }
  }

  return {
    isRunning, minimized, courseId, progress,
    percentage, isDone,
    init, updateResult, setCurrent, complete,
    minimize, restore, reset,
  }
})
