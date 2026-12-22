import { computed, ref, watch } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

import type { Attachment } from '../types/index.ts'
type Book = { id: number; [key: string]: any }
type Draft = { text: string; attachments: Attachment[]; books: Book[]; booksChosen: boolean; version?: number; instruction?: string | null }

/** Owns in-memory drafts and the lifetime/ownership of uploaded attachments. */
export function createCoachComposer(input: { scope(): string; upload(file: File): Promise<Attachment | undefined> }) {
  const text = ref(''), attachments = ref<Attachment[]>([]), books = ref<Book[]>([]), version = ref<number>()
  const booksChosen = ref(false)
  // undefined inherits the project default; null explicitly clears it.
  const instruction = ref<string | null | undefined>(undefined)
  const drafts = new Map<string, Draft>()
  const uploading = ref(0)
  let generation = 0, disposed = false
  const stopScope = watch(input.scope, () => { ++generation; uploading.value = 0; instruction.value = undefined; booksChosen.value = false }, { flush: 'sync' })
  function clearAll() {
    ++generation; uploading.value = 0; drafts.clear()
    text.value = ''; attachments.value = []; books.value = []; version.value = undefined; instruction.value = undefined
    booksChosen.value = false
  }
  const unsubscribe = subscribeSessionEpoch(clearAll)
  function save() {
    drafts.set(input.scope(), { text: text.value, attachments: [...attachments.value], books: [...books.value], booksChosen: booksChosen.value, version: version.value, instruction: instruction.value })
  }
  function restore(project?: { books: Book[]; version: number }) {
    const draft = drafts.get(input.scope())
    booksChosen.value = draft?.booksChosen ?? false
    text.value = draft?.text || ''; attachments.value = [...(draft?.attachments || [])]; instruction.value = draft?.instruction
    if (input.scope().startsWith('project:') && draft) {
      if (project && draft.version !== project.version) {
        books.value = [...project.books]; version.value = project.version
        return true
      }
      books.value = [...draft.books]; version.value = draft.version
    }
    return false
  }
  function updateProject(id: number, next: { books: Book[]; version: number }) {
    const draft = drafts.get(`project:${id}`)
    if (draft) { draft.books = [...next.books]; draft.version = next.version }
  }
  function clearCurrent() { text.value = ''; attachments.value = []; instruction.value = undefined; drafts.delete(input.scope()) }
  async function upload(files: File[]) {
    if (disposed) return []
    const scope = input.scope(), run = generation, epoch = captureSessionEpoch()
    const current = () => !disposed && run === generation && scope === input.scope() && isSessionEpochCurrent(epoch)
    const failures: Array<{ fileName: string; message: string }> = []
    uploading.value++
    try {
      for (const file of files) {
        if (!current()) break
        try {
          const result = await input.upload(file)
          if (current() && result) attachments.value.push(result)
        } catch (error: any) {
          if (current()) failures.push({ fileName: file.name, message: error?.response?.data?.message || error?.message || '未知错误' })
        }
      }
      return current() ? failures : []
    } finally { if (run === generation) uploading.value-- }
  }
  function hasUnsent() {
    return !!(text.value.trim() || attachments.value.length || instruction.value !== undefined || uploading.value || [...drafts].some(([key, draft]) => key !== input.scope() && (draft.text.trim() || draft.attachments.length || draft.instruction !== undefined)))
  }
  return { text, attachments, books, booksChosen, version, instruction, isUploading: computed(() => uploading.value > 0), save, restore, updateProject,
    forget: (scope: string) => drafts.delete(scope), forgetSessions: () => { for (const key of drafts.keys()) if (key.startsWith('session:')) drafts.delete(key) }, clearCurrent, clearAll, upload, hasUnsent,
    dispose() { disposed = true; clearAll(); unsubscribe(); stopScope() } }
}
