import { readonly, ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '../../modules/auth-session.ts'
import type { Attachment } from '../../types/index.ts'
import type { LearningMaterialsHttpAdapter, LearningSourceCitation } from '../../modules/learning-materials.ts'

export function isPrivateCoachImage(url: string) { return url.startsWith('/student/chat-images/') }

type Target = { kind: 'attachment'; attachment: Attachment } | { kind: 'source'; source: LearningSourceCitation }
type PreviewWindow = { navigate(url: string): void; close(): void }
type State = { kind: 'closed' | 'text' | 'image' | 'file'; status: 'loading' | 'ready' | 'failed'; title: string; content: string; url: string }
const empty = (): State => ({ kind: 'closed', status: 'ready', title: '', content: '', url: '' })

/** Owns preview identity and resources across attachment and citation readers. */
export function createCoachPreview(input: {
  attachment(url: string, signal: AbortSignal): Promise<unknown>
  privateImage?(url: string, signal: AbortSignal): Promise<Blob>
  materials: Pick<LearningMaterialsHttpAdapter, 'preview' | 'file' | 'fileUrl'>
  browser: { open(): PreviewWindow | null; createURL(blob: Blob): string; revokeURL(url: string): void }
}) {
  const state = ref<State>(empty())
  let run = 0, disposed = false, controller: AbortController | undefined
  let pendingWindow: PreviewWindow | undefined
  let imageObjectUrl: string | undefined
  const urls = new Map<string, ReturnType<typeof setTimeout>>()
  function revoke(url: string) {
    const timer = urls.get(url)
    if (timer === undefined) return
    clearTimeout(timer); urls.delete(url); input.browser.revokeURL(url)
  }
  function close() {
    ++run; controller?.abort(); controller = undefined
    pendingWindow?.close(); pendingWindow = undefined
    if (imageObjectUrl) { input.browser.revokeURL(imageObjectUrl); imageObjectUrl = undefined }
    state.value = empty()
  }
  function invalidate() { close(); for (const url of urls.keys()) revoke(url) }
  const unsubscribe = subscribeSessionEpoch(invalidate)
  async function open(target: Target) {
    if (disposed) return
    close()
    const currentRun = run, epoch = captureSessionEpoch(), next = new AbortController()
    controller = next
    const current = () => !disposed && currentRun === run && !next.signal.aborted && isSessionEpochCurrent(epoch)
    const attachment = target.kind === 'attachment' ? target.attachment : undefined
    const source = target.kind === 'source' ? target.source : undefined
    const title = attachment ? attachment.fileName : `${source!.documentName}${source!.chapter ? ` · ${source!.chapter}` : ''}`
    const pdf = attachment ? attachment.type === 'pdf' : source!.fileType.toLowerCase().includes('pdf')
    state.value = { ...empty(), kind: pdf ? 'file' : attachment?.type === 'image' ? 'image' : 'text', title, status: 'loading' }
    try {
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
        if (source) {
          if (input.materials.fileUrl) {
            url = await input.materials.fileUrl(source.documentRef, source.revisionRef, next.signal, source.documentVersionId)
          } else {
            const blob = await input.materials.file(source.documentRef, source.revisionRef, next.signal, source.documentVersionId)
            if (!current()) return
            url = input.browser.createURL(blob)
            const objectURL = url
            urls.set(objectURL, setTimeout(() => revoke(objectURL), 10 * 60 * 1000))
          }
          if (source.pageStart) url += `#page=${source.pageStart}`
        }
        if (!current()) return
        viewer.navigate(url!); pendingWindow = undefined
        state.value = { ...state.value, status: 'ready' }; return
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
      state.value = { ...state.value, status: 'failed', content: status === 403 ? '没有权限预览此文件。' : status ? `文件加载失败（HTTP ${status}），请重试。` : `文件加载失败：${error?.message || '未知错误'}` }
    } finally { if (current()) controller = undefined }
  }
  return { state: readonly(state), open, close, dispose() { disposed = true; invalidate(); unsubscribe() } }
}
