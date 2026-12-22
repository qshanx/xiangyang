import { computed, onUnmounted, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import request from '@/api/request'
import { parseAiCoachAnswer } from '@/utils/aiCoachQuestion'
import { coachAgentDraftActor } from '@/modules/coach-agent-ui'
import { subscribeSessionEpoch } from '@/modules/auth-session'
import type { ApiResponse, Attachment } from '@/types'
import type { LearningSourceCitation } from '@/modules/learning-materials'

const pdfUrl = /^\/student\/coach-pdfs\/(?:[a-f0-9]{32}|book-[1-9]\d*-\d+-[a-f0-9]{64})$/
export function pdfLocation(attachment: Pick<Attachment, 'type' | 'url'>) {
  if (attachment?.type !== 'pdf' || typeof attachment.url !== 'string') return
  const [base, location, extra] = attachment.url.split('#')
  if (!pdfUrl.test(base) || extra !== undefined) return
  if (location === '') return
  const match = /^page=([1-9]\d{0,6})(?:&box=(\d{1,5},\d{1,5},\d{1,5},\d{1,5}))?$/.exec(location)
  const view = /^view=([1-9]\d{0,6})$/.exec(location)
  if (location && !match && !view) return
  const page = Number(match?.[1] || view?.[1] || 1)
  const box = match?.[2]?.split(',').map(Number)
  if (box && (box.some(x => x > 10000) || box[0] >= box[2] || box[1] >= box[3])) return
  const label = match ? `第 ${page} 页${box ? ' · 框选内容' : ''}` : '整份 PDF'
  return { base, page, box, label: view ? '阅读第 ' + page + ' 页' : label, whole: !match && !view, following: !!view }
}

type UploadedPdf = Attachment & { pages: number }
type PdfReuseResponse = ApiResponse<{ attachment: UploadedPdf | null }>

async function reuseCoachPdf(file: File, signal: AbortSignal): Promise<UploadedPdf | undefined> {
  const subtle = globalThis.crypto?.subtle
  if (file.size < 1024 * 1024 || typeof subtle?.digest !== 'function' || typeof file.arrayBuffer !== 'function') return
  const retryMessage = '暂时无法确认是否已有同版 PDF，未上传原文件。请重新选择文件重试。'
  let sha256: string
  try {
    const bytes = await file.arrayBuffer()
    if (signal.aborted) return
    const digest = await subtle.digest('SHA-256', bytes)
    sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  } catch {
    signal.throwIfAborted()
    throw Error(retryMessage)
  }
  signal.throwIfAborted()

  let response: PdfReuseResponse
  try {
    response = await request.post<unknown, PdfReuseResponse>('/student/coach-pdfs/reuse',
      { sha256, size: file.size }, { signal })
  } catch (error) {
    signal.throwIfAborted()
    if (isAxiosError(error)) {
      const status = error.response?.status
      if (error.code === 'ERR_CANCELED' || status === 401 || status === 403) throw error
      if (status === 404 || status === 405) return // Older servers have no lookup endpoint.
    }
    throw Error(retryMessage)
  }
  signal.throwIfAborted()
  // Only an explicit miss permits sending the original after a successful lookup.
  if (response?.code !== 200 && response?.code !== 201) throw Error(retryMessage)
  const attachment = response.data?.attachment
  if (attachment === null) return
  if (attachment?.type !== 'pdf' || attachment.mimeType !== 'application/pdf' || attachment.size !== file.size
    || typeof attachment.url !== 'string' || !/^\/student\/coach-pdfs\/[a-f0-9]{32}$/.test(attachment.url)
    || !Number.isSafeInteger(attachment.pages) || attachment.pages < 1) throw Error(retryMessage)
  return { type: 'pdf', mimeType: 'application/pdf', url: attachment.url, size: file.size, pages: attachment.pages, fileName: file.name }
}

async function uploadCoachPdf(file: File, signal: AbortSignal, progress: (value: number) => void): Promise<Attachment> {
  if (file.size > 200 * 1024 * 1024) throw Error('PDF 超过 200 MB，可拆分章节后上传。')
  const existing = await reuseCoachPdf(file, signal)
  signal.throwIfAborted()
  if (existing) return existing
  progress(0)
  const data = new FormData()
  data.append('file', file.type === 'application/pdf' ? file : file.slice(0, file.size, 'application/pdf'), file.name)
  const response = await request.post('/student/coach-pdfs', data, {
    headers: { 'Content-Type': 'multipart/form-data' }, timeout: 300000, signal,
    onUploadProgress: event => { if (event.total && !signal.aborted) progress(Math.floor(100 * event.loaded / event.total)) },
  })
  signal.throwIfAborted()
  if (!pdfLocation(response.data)) throw Error('上传失败，请检查 PDF 后重试。')
  return response.data
}

export async function bookPdfs(kbId: number, signal: AbortSignal, selected = false): Promise<Attachment[]> {
  const response = await request.get(`/student/knowledge-bases/${kbId}/coach-pdfs`, { signal, params: selected ? { selected: 1 } : undefined })
  return (response.data as Attachment[]).filter(item => pdfLocation(item))
}

export function citationPdf(source: LearningSourceCitation): Attachment {
  const doc = source.documentRef.split(':')[1], hash = source.revisionRef.split(':')[1]
  return { type: 'pdf', fileName: source.documentName, mimeType: 'application/pdf', size: 0,
    url: `/student/coach-pdfs/book-${doc}-${source.documentVersionId}-${hash}#page=${source.pageStart}` }
}

export async function fetchPdfInfo(base: string, signal: AbortSignal) {
  if (!pdfUrl.test(base)) throw Error('PDF 不可用')
  const response = await request.get(base + '/info', { signal })
  if (!Number.isSafeInteger(response.data?.pages) || response.data.pages < 1) throw Error('页码不可用')
  return response.data as { pages: number; indexing?: boolean; incompletePages?: string; processed?: number; total?: number; textReady?: boolean }
}

export type PdfHeading = { page: number; title: string }
export async function readPdfOutline(base: string, signal: AbortSignal): Promise<PdfHeading[]> {
  if (!pdfUrl.test(base)) throw Error('PDF 不可用')
  const { data } = await request.get(base + '/info', { params: { outline: 1 }, signal })
  return Array.isArray(data?.outline) ? data.outline.filter((it: PdfHeading) =>
    Number.isSafeInteger(it?.page) && it.page > 0 && it.page <= data.pages && typeof it.title === 'string') : []
}

export async function readPdfImage(base: string, page: number, signal: AbortSignal, knownPages: number) {
  if (!pdfUrl.test(base)) throw Error('PDF 不可用')
  let total = 0
  // The image and its page count share one authorization, digest and PDF inspection.
  const blob = await request.get(`${base}/pages/${page}`, {
    responseType: 'blob', signal, headers: { Accept: 'image/jpeg, image/webp, image/png' },
    transformResponse: (value, headers) => {
      total = Number(headers?.['x-coach-pdf-pages'])
      return value
    },
  }) as unknown as Blob
  if (!blob.size || !['image/png', 'image/webp', 'image/jpeg'].includes(blob.type)) throw Error('原页不可用')
  const pages = Number.isSafeInteger(total) && total >= page ? total : knownPages || (await fetchPdfInfo(base, signal)).pages
  if (page > pages) throw Error('这份文件中没有这一页。')
  return { blob, pages }
}

export async function readPdfFile(attachment: Attachment, signal: AbortSignal) {
  const location = pdfLocation(attachment)
  if (!location) throw Error('PDF 不可用')
  const blob = await request.get(location.base, { responseType: 'blob', signal }) as unknown as Blob
  if (!blob.size || blob.type !== 'application/pdf') throw Error('PDF 不可用')
  return blob
}

export type ReadingPosition = {
  page: number; zoom: number; top: number; left: number; width?: number
  follow?: boolean; pageCount?: number; pageState?: 'loading' | 'ready' | 'failed'
}
export type PdfHighlight = { base: string; page: number; box?: number[]; quote?: string }
export async function locatePdfQuote({ base, page, quote }: PdfHighlight, signal: AbortSignal) {
  if (!pdfUrl.test(base) || !quote || quote.length > 1200 || !Number.isSafeInteger(page) || page < 1) return
  const { data } = await request.post(`${base}/pages/${page}/locate`, { quote }, { signal }) as ApiResponse<{ box?: number[] }>
  return data?.box
}

type Reading = {
  id: number; files: Attachment[]; file: Attachment; opened: boolean; visited: boolean; position: ReadingPosition
  highlight?: PdfHighlight
}
const prefix = 'coach-pdf-view:'
let bookmarkOwner = coachAgentDraftActor()
subscribeSessionEpoch(() => {
  try {
    if (bookmarkOwner) {
      const ownBooks = prefix + bookmarkOwner + ':book:'
      for (const key of Object.keys(localStorage)) if (key.startsWith(ownBooks)) localStorage.removeItem(key)
    }
  } catch { /* Storage may be unavailable. */ }
  bookmarkOwner = coachAgentDraftActor()
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(prefix)) sessionStorage.removeItem(key)
  } catch { /* Private browsing may disable storage. */ }
})

/** Only keep view preferences here. A restored attachment must come from the current student's conversation. */
export function useCoachPdf(sessionId: () => number | null) {
  const reading = ref<Reading>()
  const fetching = ref(false)
  const drafts = new Map<number, Reading>()
  let run = 0, request: AbortController | undefined
  const scope = computed(() => {
    const view = reading.value
    const loc = view && pdfLocation(view.file)
    if (!view || !loc) return
    // Reading moves independently of a sent message. Only a visible page
    // contributes a hint. A deliberate whole-book choice survives navigation.
    const following = view.opened && loc.whole && view.position.follow !== false
    const page = following ? view.position.page : loc.page
    const pending = view.opened && (following || !loc.whole) && view.position.pageState !== 'ready'
    const status = view.position.pageState === 'failed' ? '未加载' : '加载中'
    const label = following ? '优先第 ' + page + ' 页' : loc.label
    return { ...loc, following, page, whole: loc.whole && !following, pending,
      label: pending ? label + ' · ' + status : label }
  })
  const questionFile = computed(() => {
    const view = reading.value, loc = scope.value
    if (!view || !loc || loc.pending) return
    return loc.following ? { ...view.file, url: loc.base + '#view=' + loc.page } : view.file
  })
  const scanNotice = ref('')
  const transfer = ref<number>()
  const uploadName = ref('')
  let uploading: AbortController | undefined
  async function upload(file: File) {
    if (uploading && !uploading.signal.aborted) throw Error('请等待当前 PDF 上传完成。')
    const controller = uploading = new AbortController()
    uploadName.value = file.name
    transfer.value = -1
    try {
      return await uploadCoachPdf(file, controller.signal, value => { if (controller === uploading) transfer.value = value })
    } finally {
      if (controller === uploading) { uploading = undefined; transfer.value = undefined; uploadName.value = '' }
    }
  }
  watch(() => scope.value?.base, (base, _, cleanup) => {
    scanNotice.value = ''
    if (!base || base.includes('/book-')) return
    const controller = new AbortController()
    let timer: number | undefined
    cleanup(() => { controller.abort(); window.clearTimeout(timer) })
    const check = async () => {
      try {
        const info = await fetchPdfInfo(base, controller.signal)
        if (controller.signal.aborted) return
        if (info.indexing) {
          const progress = info.total ? '（' + (info.processed || 0) + '/' + info.total + ' 页）' : ''
          scanNotice.value = info.textReady
            ? '正文可以提问，正在补充识别图片' + progress + '。'
            : '正在识别 PDF' + progress + '，可先指定页码或框选。'
          timer = window.setTimeout(check, 3000)
        } else {
          scanNotice.value = info.incompletePages
            ? '第 ' + info.incompletePages + ' 页图文识别不完整。可指定页码或框选原题。' : '共 ' + info.pages + ' 页 · 可以直接提问，无需打开原页。'
        }
      } catch {
        if (!controller.signal.aborted) scanNotice.value = '暂时无法核实 PDF，请重新打开原页检查。'
      }
    }
    timer = window.setTimeout(check, 600)
  })
  function key(id: number) { return prefix + coachAgentDraftActor() + ':' + id }
  // Across conversations keep coordinates only for the exact same platform
  // edition. Never carry a personal attachment, box or question scope forward.
  const owner = coachAgentDraftActor()
  bookmarkOwner = owner
  const bookmark = (base: string) => prefix + owner + ':book:' + base
  // Only authorized platform editions can share coordinates across tabs.
  // Keep personal files, drafts, selection boxes and chat state tab-local.
  function sharedBookmarks() {
    return owner?.endsWith(':student') && owner === coachAgentDraftActor()
  }
  function lastPosition(file: Attachment): ReadingPosition | undefined {
    const loc = pdfLocation(file)
    if (!loc?.base.includes('/book-')) return
    try {
      const key = bookmark(loc.base)
      let raw = sessionStorage.getItem(key)
      if (sharedBookmarks()) {
        try { raw = localStorage.getItem(key) ?? raw } catch { /* Keep this tab's last position. */ }
      }
      const saved = JSON.parse(raw || 'null')
      if (saved && validPosition(saved)) {
        const { page, zoom, top, left, width } = saved
        return { page, zoom, top, left, width }
      }
    } catch { /* Invalid or unavailable tab preferences. */ }
  }
  function remember() {
    const id = sessionId(), view = reading.value
    if (!view) return
    const loc = pdfLocation(view.file)
    if (view.opened && view.position.pageState === 'ready' && loc?.base.includes('/book-')) {
      const { page, zoom, top, left, width } = view.position
      const key = bookmark(loc.base)
      const position = JSON.stringify({ page, zoom, top, left, width })
      try {
        if (sharedBookmarks()) localStorage.setItem(key, position)
        else sessionStorage.setItem(key, position)
      } catch {
        try { localStorage.removeItem(key) } catch { /* Storage may be unavailable. */ }
        try { sessionStorage.setItem(key, position) } catch { /* memory only */ }
      }
    }
    if (!id) return
    let position = view.position
    if (position.pageState && position.pageState !== 'ready') {
      const prior = drafts.get(id)
      if (!prior || !loc?.whole || pdfLocation(prior.file)?.base !== loc.base) return
      if (prior.file.url === view.file.url && prior.position.follow === position.follow) return
      // Turning the page clears an old selection even if the new page fails.
      // Keep the last readable coordinates and apply only the new question scope.
      position = { ...prior.position, follow: position.follow }
    }
    // update() replaces the live file and position before the next page is ready.
    drafts.set(id, { ...view, position })
    try { sessionStorage.setItem(key(id), JSON.stringify({ url: view.file.url, ...position })) } catch { /* keep in tab */ }
  }
  // Only a confirmed selection may start checking the pinned file in parallel.
  // The page endpoint and every message independently authorize the edition.
  let inventory: { id: number; controller: AbortController; until: number; files: Promise<Attachment[] | undefined> } | undefined
  function discardInventory() {
    inventory?.controller.abort()
    inventory = undefined
  }
  function prepareInventory(id: number) {
    if (inventory?.id === id && inventory.until > Date.now()) return
    discardInventory()
    const controller = new AbortController()
    const files = bookPdfs(id, controller.signal, true).catch(() => undefined)
    inventory = { id, controller, files, until: Date.now() + 30000 }
  }
  // Resume only the page actually read in this tab. A reload still goes
  // through the normal authorized page endpoint. Never keep a prepared image
  // on a conversation draft or start a reader just to prefetch neighbours.
  let prepared: { base: string; page: number; controller: AbortController; timer: number; image: ReturnType<typeof readPdfImage> } | undefined
  function discardPrepared() {
    if (!prepared) return
    window.clearTimeout(prepared.timer)
    prepared.controller.abort()
    prepared = undefined
  }
  function preparePage(base: string, page: number) {
    discardPrepared()
    const controller = new AbortController()
    const image = readPdfImage(base, page, controller.signal, 0)
    prepared = { base, page, controller, image, timer: window.setTimeout(discardPrepared, 15000) }
    void image.catch(() => { if (prepared?.controller === controller) discardPrepared() })
  }
  function readPage(base: string, page: number, signal: AbortSignal, count: number) {
    const pending = prepared
    if (pending?.base === base && pending.page === page && !signal.aborted) {
      prepared = undefined
      window.clearTimeout(pending.timer)
      signal.addEventListener('abort', () => pending.controller.abort(), { once: true })
      return pending.image
    }
    discardPrepared()
    return readPdfImage(base, page, signal, count)
  }
  let restoring: { base: string; position: ReadingPosition } | undefined
  function reset() {
    restoring = undefined
    discardPrepared()
    discardInventory()
    uploading?.abort()
    transfer.value = undefined
    uploadName.value = ''
    request?.abort()
    fetching.value = false
    reading.value = undefined
    ++run
  }
  function forget(id: number) {
    drafts.delete(id)
    try { sessionStorage.removeItem(key(id)) } catch { /* memory only */ }
  }
  function remove() {
    reset()
    const id = sessionId()
    if (!id) return
    drafts.delete(id)
    try { sessionStorage.setItem(key(id), 'removed') } catch { /* memory only */ }
  }
  function pin(file: Attachment, opened = false, files = [file], position?: ReadingPosition) {
    const loc = pdfLocation(file)
    if (!loc) return
    reset()
    reading.value = { id: run, files, file: loc.following ? { ...file, url: loc.base } : file, opened, visited: opened,
      position: position ?? { page: loc.page, zoom: 100, top: 0, left: 0 } }
    // A closed restore has no new reading observation. Keep the saved
    // readable-page marker even if the student reloads again without opening.
    if (opened || !position) remember()
  }
  function restore(id: number, messages: any[], books: number[]) {
    if (id !== sessionId()) return
    const draft = drafts.get(id)
    if (draft) {
      reading.value = { ...draft, id: ++run, opened: false, visited: false, highlight: undefined }
      return
    }
    let saved
    try {
      const value = sessionStorage.getItem(key(id))
      if (value === 'removed') return
      saved = value && JSON.parse(value)
    } catch { /* ignore invalid local preferences */ }
    // An ordinary message without a PDF ends the previous personal reference. Native grading
    // is the exception, since it submits the card alone and must not detach its source.
    const newest = [...messages].reverse().find(m => m.role === 'user' && !parseAiCoachAnswer(m.content || ''))
    const file = Array.isArray(newest?.attachments) ? newest.attachments.find(pdfLocation) : undefined
    const savedLocation = saved && pdfLocation({ type: 'pdf', url: saved.url })
    if (books.length && savedLocation?.base.includes('/book-') && validPosition(saved)
      && (!file || pdfLocation(file)?.base.includes('/book-'))) {
      // A historical page is not a file inventory. Refresh the authorized
      // editions and match the stored revision before restoring any area.
      restoring = { base: savedLocation.base, position: saved }
      void openBooks(books, saved).catch(() => { /* The book may no longer be available. */ })
      return
    }
    if (!file) return
    if (savedLocation && savedLocation.base === pdfLocation(file)?.base
      && validPosition(saved)) {
      pin({ ...file, url: saved.url }, false, [file], { page: savedLocation.whole ? saved.page : savedLocation.page,
        zoom: saved.zoom, top: saved.top, left: saved.left, width: saved.width, follow: saved.follow !== false })
    } else {
      const original = pdfLocation(file)!
      pin(file, false, [{ ...file, url: original.base }])
    }
  }
  function jump(file: Attachment, quote?: string) {
    const view = reading.value
    const loc = pdfLocation(file)
    if (!loc) return
    const sameFile = view && scope.value?.base === loc.base
    const highlight = loc.box || quote ? { base: loc.base, page: loc.page, box: loc.box, quote: loc.box ? undefined : quote } : undefined
    if (sameFile && view.position.page === loc.page && view.position.pageState !== 'failed') {
      view.highlight = highlight
      return show(true)
    }
    // Visiting a citation is navigation, not a request to lock future questions.
    const target = { ...file, url: loc.base }
    const files = view?.files.some(item => pdfLocation(item)?.base === loc.base) ? view.files : [target]
    // Keep the last readable position until the reader confirms the cited page.
    // A citation can win the race against the book inventory. Reuse only
    // the same edition's display preferences, never its selection or target.
    const previous = sameFile ? view.position : restoring?.base === loc.base ? restoring.position : undefined
    const position: ReadingPosition = {
      page: loc.page, pageState: 'loading', zoom: previous?.zoom ?? 100, width: previous?.width ?? view?.position.width,
      follow: sameFile ? view.position.follow : true, top: 0, left: 0,
    }
    if (sameFile && view.visited && view.position.page !== loc.page && loc.page <= (view.position.pageCount ?? 0)) {
      view.opened = true
      update(target, position)
      view.highlight = highlight
      return
    }
    pin(target, true, files, position)
    if (reading.value) reading.value.highlight = highlight
  }
  function show(open: boolean) {
    if (!reading.value) return
    reading.value.opened = open
    if (open) reading.value.visited = true
    else reading.value.highlight = undefined
  }
  function validPosition(p: ReadingPosition) {
    return Number.isSafeInteger(p.page) && p.page > 0 && Number.isInteger(p.zoom) && p.zoom >= 75 && p.zoom <= 225
      && Number.isFinite(p.top) && Number.isFinite(p.left) && (p.width === undefined || (Number.isFinite(p.width) && p.width >= 30 && p.width <= 70))
  }
  async function openBooks(ids: number[], saved?: ReadingPosition & { url: string }) {
    if (fetching.value) return
    const controller = request = new AbortController()
    fetching.value = true
    try {
      const warm = !saved && ids.length === 1 && inventory?.id === ids[0] && inventory.until > Date.now()
        ? await inventory.files : undefined
      if (controller.signal.aborted) return
      const files = warm?.length ? warm : (await Promise.all(ids.map(id => bookPdfs(id, controller.signal)))).flat()
      if (controller.signal.aborted) return
      if (!files.length) throw Error('这本教材还没有可读的 PDF 原页，仍可继续对话。')
      if (saved) {
        const loc = pdfLocation({ type: 'pdf', url: saved.url })
        const restored = files.find(item => item.url === loc?.base)
        if (restored && loc) {
          const page = loc.whole ? saved.page : loc.page
          pin({ ...restored, url: saved.url }, false, files,
            { page, zoom: saved.zoom, top: saved.top, left: saved.left, width: saved.width, follow: saved.follow !== false })
          if (saved.pageState === 'ready' && page === saved.page && loc.base.includes('/book-')) preparePage(loc.base, page)
        }
      } else pin(files[0], true, files, lastPosition(files[0]))
    } catch (error) {
      if (!controller.signal.aborted) throw error
    } finally {
      if (controller === request) {
        restoring = undefined
        fetching.value = false
      }
    }
  }
  function update(file: Attachment, position: ReadingPosition) {
    if (!reading.value) return
    const mark = reading.value.highlight
    const loc = pdfLocation(file)
    // Revisiting a citation may scroll. Keep the student's pending box until
    // the selection itself changes, independently of the navigation highlight.
    if (mark && (loc?.base !== mark.base || mark.page !== position.page || reading.value.file.url !== file.url)) {
      reading.value.highlight = undefined
    }
    reading.value.file = file
    reading.value.position = position
    remember()
  }
  function clearScope() {
    const view = reading.value
    if (view && scope.value) update({ ...view.file, url: scope.value.base }, { ...view.position, follow: false })
  }
  const unsubscribe = subscribeSessionEpoch(() => { reset(); drafts.clear() })
  onUnmounted(() => { reset(); unsubscribe() })
  return { reading, readPage, scope, questionFile, fetching, scanNotice, transfer, uploadName, upload, pin, jump, openBooks, prepareInventory, discardInventory, show, update, clearScope, reset, remember, restore, remove, forget }
}
