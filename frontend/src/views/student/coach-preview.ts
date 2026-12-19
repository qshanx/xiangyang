import { readonly, ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '../../modules/auth-session.ts'
import type { Attachment } from '../../types/index.ts'
import type { LearningMaterialsHttpAdapter, LearningSourceCitation } from '../../modules/learning-materials.ts'

export function isPrivateCoachImage(url: string) { return url.startsWith('/student/chat-images/') }

type Target = { kind: 'attachment'; attachment: Attachment } | { kind: 'source'; source: LearningSourceCitation }
type PreviewWindow = { navigate(url: string): void; close(): void }
type State = {
  kind: 'closed' | 'text' | 'image' | 'file' | 'source-file' | 'source-page'
  status: 'loading' | 'ready' | 'opened' | 'failed'
  title: string
  content: string
  url: string
  page?: number
  canOpenFullPdf?: boolean
}
const empty = (): State => ({ kind: 'closed', status: 'ready', title: '', content: '', url: '' })

/** Owns preview identity and resources across attachment and citation readers. */
export function createCoachPreview(input: {
  attachment(url: string, signal: AbortSignal): Promise<unknown>
  privatePdf?(attachment: Attachment, signal: AbortSignal): Promise<Blob>
  privateImage?(url: string, signal: AbortSignal): Promise<Blob>
  materials: Pick<LearningMaterialsHttpAdapter, 'preview' | 'file' | 'fileUrl' | 'page'>
  browser: { isDesktop(): boolean; open(): PreviewWindow | null; createURL(blob: Blob): string; revokeURL(url: string): void }
}) {
  const state = ref<State>(empty())
  let run = 0, disposed = false, controller: AbortController | undefined
  let pendingWindow: PreviewWindow | undefined
  let imageObjectUrl: string | undefined
  let sourceToRetry: Extract<Target, { kind: 'source' }> | undefined
  const urls = new Map<string, ReturnType<typeof setTimeout>>()
  function revoke(url: string) {
    const timer = urls.get(url)
    if (timer === undefined) return
    clearTimeout(timer); urls.delete(url); input.browser.revokeURL(url)
  }
  function objectUrl(blob: Blob) {
    const url = input.browser.createURL(blob)
    urls.set(url, setTimeout(() => revoke(url), 10 * 60 * 1000))
    return url
  }
  function revokePage() {
    if (state.value.kind === 'source-page' && state.value.url) input.browser.revokeURL(state.value.url)
  }
  function close() {
    ++run; controller?.abort(); controller = undefined
    pendingWindow?.close(); pendingWindow = undefined
    if (imageObjectUrl) { input.browser.revokeURL(imageObjectUrl); imageObjectUrl = undefined }
    sourceToRetry = undefined
    revokePage()
    state.value = empty()
  }
  function invalidate() { close(); for (const url of urls.keys()) revoke(url) }
  const unsubscribe = subscribeSessionEpoch(invalidate)
  async function open(target: Target, fullPdf = false) {
    if (disposed) return
    close()
    const currentRun = run, epoch = captureSessionEpoch(), next = new AbortController()
    controller = next
    const current = () => !disposed && currentRun === run && !next.signal.aborted && isSessionEpochCurrent(epoch)
    const attachment = target.kind === 'attachment' ? target.attachment : undefined
    const source = target.kind === 'source' ? { ...target.source } : undefined
    const title = attachment ? attachment.fileName : `${source!.documentName}${source!.chapter ? ` · ${source!.chapter}` : ''}`
    const pdf = attachment ? attachment.type === 'pdf' : source!.fileType.toLowerCase().includes('pdf')
    const desktopPdf = source && pdf && input.browser.isDesktop()
    if (source && desktopPdf) sourceToRetry = { kind: 'source', source }
    const page = source?.pageStart, version = source?.documentVersionId, readPage = input.materials.page
    const loadPage = desktopPdf && !fullPdf && source && readPage
      && page !== undefined && Number.isSafeInteger(page) && page > 0
      && version !== undefined && Number.isSafeInteger(version) && version > 0
      ? () => readPage(source.documentRef, source.revisionRef, page, version, next.signal)
      : undefined
    const kind = loadPage ? 'source-page' : pdf ? (desktopPdf ? 'source-file' : 'file') : attachment?.type === 'image' ? 'image' : 'text'
    state.value = { ...empty(), kind, title, status: 'loading', ...(loadPage ? { page, canOpenFullPdf: true } : {}) }
    try {
      if (loadPage) {
        const image = await loadPage()
        if (!current()) return
        if (image.type !== 'image/png' || !image.size) throw new Error('原页图片无法显示')
        state.value = { ...state.value, url: input.browser.createURL(image) }
        return
      }
      if (attachment?.type === 'image') {
        if (isPrivateCoachImage(attachment.url)) {
          if (!input.privateImage) throw new Error('暂时无法预览图片')
          const blob = await input.privateImage(attachment.url, next.signal)
          if (!current()) return
          imageObjectUrl = input.browser.createURL(blob)
        }
        state.value = { ...state.value, status: 'ready', url: imageObjectUrl || attachment.url }
        return
      }
      if (pdf) {
        // Reserve the window during the click, before asynchronous file loading.
        const viewer = input.browser.open()
        if (!viewer) throw new Error('浏览器阻止了新窗口，请允许弹出窗口后重试。')
        pendingWindow = viewer
        let url = attachment?.url
        if (attachment && url?.startsWith('/student/coach-pdfs/')) {
          if (!input.privatePdf) throw new Error('暂时无法打开 PDF')
          const blob = await input.privatePdf(attachment, next.signal)
          if (!current()) return
          url = objectUrl(blob) + (url.match(/#page=\d+/)?.[0] || '')
        } else if (source) {
          if (input.materials.fileUrl) {
            url = await input.materials.fileUrl(source.documentRef, source.revisionRef, next.signal, source.documentVersionId)
          } else {
            const blob = await input.materials.file(source.documentRef, source.revisionRef, next.signal, source.documentVersionId)
            if (!current()) return
            url = objectUrl(blob)
          }
          if (source.pageStart) url += `#page=${source.pageStart}`
        }
        if (!current()) return
        viewer.navigate(url!); pendingWindow = undefined
        // The opener can confirm the handoff, but cannot observe native PDF rendering.
        state.value = { ...state.value, status: desktopPdf ? 'opened' : 'ready' }; return
      }
      const result: any = source
        ? await input.materials.preview(source.documentRef, source.chunkRef, source.revisionRef, next.signal, source.documentVersionId)
        : await input.attachment(attachment!.url, next.signal)
      if (!current()) return
      if (!result || typeof result.content !== 'string') throw new Error('预览响应格式无效')
      state.value = { ...state.value, status: 'ready', content: result.content || '（暂无可预览内容）' }
    } catch (error: any) {
      if (!current()) return
      pendingWindow?.close(); pendingWindow = undefined
      const status = error?.response?.status
      if (loadPage) {
        const pageError: Record<number, string> = {
          400: '这条教材引用暂不支持单页预览。',
          403: '没有权限预览这一版教材的原页。',
          404: '找不到这一版教材的原页，或你没有权限查看。',
          409: '教材文件校验失败，暂时无法显示这版原页。',
          503: '暂时无法生成原页预览，请重试。',
        }
        state.value = {
          ...state.value, status: 'failed', content: pageError[status] ?? '原页加载失败，请重试。',
          canOpenFullPdf: status !== 403 && status !== 404 && status !== 409,
        }
      } else {
        state.value = { ...state.value, status: 'failed', content: status === 403 ? '没有权限预览此文件。' : status ? `文件加载失败（HTTP ${status}），请重试。` : `文件加载失败：${error?.message || '未知错误'}` }
      }
    } finally { if (current()) controller = undefined }
  }
  function settlePage(url: string, loaded: boolean) {
    if (state.value.kind !== 'source-page' || state.value.status !== 'loading' || state.value.url !== url) return
    if (loaded) {
      state.value = { ...state.value, status: 'ready' }
    } else {
      revokePage()
      state.value = { ...state.value, url: '', status: 'failed', content: '原页图片无法显示，请重试。' }
    }
  }
  function retry() {
    if (sourceToRetry && state.value.status !== 'loading') return open(sourceToRetry, state.value.kind === 'source-file')
  }
  function openFullPdf() {
    if (sourceToRetry && state.value.kind === 'source-page' && state.value.canOpenFullPdf) return open(sourceToRetry, true)
  }
  return { state: readonly(state), open, retry, currentSource: () => sourceToRetry?.source, openFullPdf, settlePage, close, dispose() { disposed = true; invalidate(); unsubscribe() } }
}
