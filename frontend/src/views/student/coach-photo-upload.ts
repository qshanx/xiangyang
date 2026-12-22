import { onScopeDispose, reactive, ref, watch } from 'vue'
import { uploadFile } from '@/api/student'
import { subscribeSessionEpoch } from '@/modules/auth-session'
import { preparePhotoUpload } from '@/modules/photo-upload-image'
import type { Attachment } from '@/types'

type Transfer = {
  id: number
  name: string
  controller: AbortController
  status: string
  failed: boolean
  preview?: string
  prepared?: File
}

export function isCoachPhoto(file: File) {
  return /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)
}

// Only transient previews live here. Confirmed attachments belong to the composer.
export function useCoachPhotoUpload(scope: () => string) {
  const transfers = ref<Transfer[]>([])
  const previews = new Map<string, string>()
  let id = 0
  function release(item: Transfer) {
    if (item.preview) URL.revokeObjectURL(item.preview)
    transfers.value = transfers.value.filter(t => t.id !== item.id)
  }
  function remove(item: Transfer) {
    item.controller.abort()
    release(item)
  }
  function retain(urls: string[]) {
    for (const [url, preview] of previews) {
      if (!urls.includes(url)) {
        URL.revokeObjectURL(preview)
        previews.delete(url)
      }
    }
  }
  function clear() { transfers.value.forEach(remove); retain([]) }
  watch(scope, clear, { flush: 'sync' })
  const unsubscribe = subscribeSessionEpoch(clear)
  onScopeDispose(() => { unsubscribe(); clear() })

  async function send(file: File): Promise<Attachment | undefined> {
    const controller = new AbortController()
    const item = reactive<Transfer>({ id: ++id, name: file.name, controller, status: '正在读取图片…', failed: false })
    transfers.value.push(item)
    try {
      const prepared = await preparePhotoUpload(file, stage => {
        item.status = stage === 'optimize' ? '正在优化大图…' : '正在转换图片…'
      }, { normalizeFormat: true })
      if (controller.signal.aborted) return
      item.prepared = prepared
      item.preview = URL.createObjectURL(prepared)
      item.status = '正在上传图片…'
      const { data } = await uploadFile(prepared, controller.signal)
      if (controller.signal.aborted) return
      if (!data?.url || data.type !== 'image') throw new Error('图片上传未确认')
      // Reuse the prepared bytes until send/removal. History still reads the authorized file.
      if (!previews.has(data.url)) {
        previews.set(data.url, item.preview)
        item.preview = undefined
      }
      release(item)
      return data
    } catch (error: any) {
      if (controller.signal.aborted) return
      item.failed = true
      item.status = item.prepared
        ? error?.response?.data?.message || '上传失败，请重试或移除图片。'
        : error?.message || '无法读取图片，请重新选择。'
    }
  }
  return { transfers, send, remove, retain, preview: (url: string) => previews.get(url) }
}
