import { isAxiosError } from 'axios'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowReactive, watch, type Ref } from 'vue'
import { fetchPdfInfo, readPdfImage } from './coach-pdf'

type Sheet = { controller: AbortController; url?: string; ready?: boolean; error?: string; limit?: number }

// Keep dimensions after evicting images, so measured pages do not change the scroll range.
export function usePdfPages(base: Ref<string>, visible: Ref<boolean>, zoom: Ref<number>, page: Ref<number>,
  onPageChange: () => void, publish: () => void, readPage: typeof readPdfImage) {
  const viewport = ref<HTMLElement>()
  const pages = ref(0)
  const images = shallowReactive(new Map<number, Sheet>())
  const ratios = shallowReactive(new Map<number, number>())
  const area = ref({ width: 0, height: 0 })
  const width = computed(() => Math.max(1, (area.value.width - 28) * zoom.value / 100))
  const offsets = computed(() => {
    const values = [0, 14]
    // Until the first authorized image returns, only the requested page occupies space.
    for (let i = 1; i <= (pages.value || 1); i++) values.push(values[i] + Math.round(width.value * (ratios.get(i) || Math.SQRT2)) + 16)
    return values
  })
  const scroll = ref(0)
  const displayed = ref<number>()
  let top = 0, left = 0, layout = 0, aligning = false
  const ready = computed(() => visible.value && displayed.value === page.value && !!images.get(page.value)?.ready)
  const failed = computed(() => !!images.get(page.value)?.error)
  const stackStyle = computed(() => {
    const y = offsets.value
    return {
      width: Math.max(area.value.width, width.value + 28) + 'px',
      height: Math.max(y[y.length - 1] + 72, y[y.length - 2] - 14 + area.value.height) + 'px',
    }
  })
  const windowPages = computed(() => {
    const rows = [], y = offsets.value
    let start = page.value, end = start
    if (pages.value) {
      while (start > 1 && y[start] - 16 > scroll.value) start--
      while (end < pages.value && y[end + 1] < scroll.value + area.value.height) end++
      start = Math.max(start - 1, 1)
      end = Math.min(end + 1, pages.value)
    }
    for (let n = start; n <= end; n++) {
      const i = pages.value ? n : 1
      rows.push({ n, image: images.get(n), style: {
        top: y[i] + 'px', height: (y[i + 1] - y[i] - 16) + 'px', width: width.value + 'px',
      } })
    }
    return rows
  })
  function discard(n: number) {
    const image = images.get(n)
    if (!image) return
    images.delete(n)
    image.controller.abort()
    if (image.url) URL.revokeObjectURL(image.url)
  }
  let neighbours: number | undefined
  function clearImages() {
    window.clearTimeout(neighbours)
    for (const n of images.keys()) discard(n)
  }
  function updateWindow() {
    window.clearTimeout(neighbours)
    const keep = new Set(windowPages.value.map(row => row.n))
    for (const [n, image] of images) {
      // Keep a small ring of authorized object URLs, never across files or reader instances.
      if (image.url && Math.abs(n - page.value) <= (visible.value ? 3 : 1)) {
        if (!keep.has(n) && image.ready) images.set(n, { ...image, ready: false })
      } else if (!visible.value || !keep.has(n) || (!ready.value && n !== page.value)) discard(n)
    }
    if (!visible.value || !base.value) return
    void load(page.value)
    if (!ready.value || !pages.value) return
    // A jump always gets the first request. Only prefetch after its target is visible.
    const missing = [...keep].filter(n => !images.has(n))
    if (!missing.length) return
    neighbours = window.setTimeout(() => {
      if (!ready.value) return
      const busy = [...images.values()].filter(image => !image.url && !image.error).length
      const distance = (n: number) => Math.abs(n - page.value)
      for (const n of missing.sort((a, b) => distance(a) - distance(b)).slice(0, Math.max(0, 2 - busy))) void load(n)
    }, 120)
  }
  async function load(n: number) {
    if (images.has(n)) return
    const controller = new AbortController(), source = base.value
    const current = () => source === base.value && !controller.signal.aborted && images.get(n)?.controller === controller
    images.set(n, { controller })
    try {
      const data = await readPage(source, n, controller.signal, pages.value)
      if (!current()) return
      images.set(n, { controller, url: URL.createObjectURL(data.blob) })
      if (!pages.value) {
        pages.value = data.pages
        restore()
      }
    } catch (error) {
      if (!current()) return
      // An early jump can precede the first page-count header. Check only
      // rejected jumps, and never let a late metadata reply change navigation.
      if (!pages.value && n > 1 && isAxiosError(error) && error.response?.status === 400) {
        const info = await fetchPdfInfo(source, controller.signal).catch(() => undefined)
        if (!current()) return
        if (info && n > info.pages) {
          images.set(n, { controller, limit: info.pages, error: '这份 PDF 共 ' + info.pages + ' 页。' })
          publish()
          return
        }
      }
      if (isAxiosError(error) && [401, 403, 404, 409].includes(error.response?.status ?? 0)) {
        clearImages()
        images.set(page.value, { controller, error: '暂时无法读取这份 PDF' })
      } else images.set(n, { controller, error: '这一页暂时无法显示' })
      updateWindow()
      publish()
    }
  }
  function retry(n: number) {
    discard(n)
    void load(n)
    if (page.value === n) publish()
  }
  function settle(n: number, event: Event) {
    const el = event.target as HTMLImageElement, image = images.get(n)
    if (!image?.url || el.src !== image.url || !viewport.value?.contains(el)) return
    if (event.type === 'error' || !el.naturalWidth || !el.naturalHeight) {
      URL.revokeObjectURL(image.url)
      images.set(n, { controller: image.controller, error: '原页图像不可用' })
    } else {
      const ratio = el.naturalHeight / el.naturalWidth
      const moved = n <= page.value && ratios.get(n) !== ratio
      ratios.set(n, ratio)
      images.set(n, { ...image, ready: true })
      // Compensate for measured heights above the anchor without choosing another page.
      if (moved) return restore()
    }
    updateWindow()
    if (page.value === n) publish()
  }
  function restore() {
    const ticket = ++layout
    aligning = true
    const row = pages.value ? page.value : 1
    const start = offsets.value[row], end = offsets.value[row + 1] - 16
    // A saved offset or a zoom change can put the whole page outside a smaller viewport.
    // Keep the original offset until the real height is known, not the placeholder's.
    let y = start - 14 + top
    if (y + area.value.height <= start) y = start - 14
    if (y >= end) y = Math.max(start - 14, end - area.value.height)
    scroll.value = Math.max(0, y)
    void nextTick(() => {
      if (ticket !== layout) return
      aligning = false
      const el = viewport.value
      if (!visible.value || !el?.clientHeight) return
      el.scrollTo(left, scroll.value)
      scroll.value = el.scrollTop
      left = el.scrollLeft
      if (ratios.has(page.value)) top = scroll.value - start + 14
      displayed.value = scroll.value < end && scroll.value + el.clientHeight > start ? page.value : undefined
      updateWindow()
      publish()
    })
  }
  function go(n: number, anchor = true) {
    if (!Number.isSafeInteger(n) || n < 1 || n > (pages.value || 9999999)) return
    if (n !== page.value) {
      page.value = n
      onPageChange()
    }
    if (anchor) {
      displayed.value = undefined
      top = left = 0
      restore()
    } else {
      displayed.value = n
      top = scroll.value - offsets.value[n] + 14
    }
    updateWindow()
    publish()
  }
  function reveal([l, t, r, b]: number[]) {
    if (!ready.value) return
    const y = offsets.value[page.value]
    const height = offsets.value[page.value + 1] - y - 16
    const x = Math.max(14, (area.value.width - width.value) / 2)
    function fit(start: number, end: number, current: number, size: number) {
      if (start >= current && end <= current + size) return current
      return Math.max(0, Math.min(start - 14, (start + end - size) / 2))
    }
    const nextX = fit(x + width.value * l / 10000, x + width.value * r / 10000, left, area.value.width)
    const nextY = fit(y + height * t / 10000, y + height * b / 10000, scroll.value, area.value.height)
    if (nextX === left && nextY === scroll.value) return
    left = nextX
    top = nextY - y + 14
    restore()
  }
  function onScroll() {
    const el = viewport.value
    if (aligning || !visible.value || !el?.clientHeight || !pages.value) return
    const y = el.scrollTop, offset = offsets.value
    // Delayed scroll events from scrollTo or a horizontal pan cannot change the target.
    if (y === scroll.value && left === el.scrollLeft) return
    left = el.scrollLeft
    if (y !== scroll.value) {
      scroll.value = y
      const centre = y + el.clientHeight / 2
      let low = 1, high = pages.value
      while (low < high) {
        const mid = (low + high + 1) >> 1
        if (offset[mid] - 8 <= centre) low = mid
        else high = mid - 1
      }
      if (page.value !== low) {
        page.value = low
        displayed.value = low
        onPageChange()
      }
    }
    top = y - offset[page.value] + 14
    updateWindow()
    publish()
  }
  function reset(n: number, x = 0, y = 0) {
    clearImages()
    ratios.clear()
    pages.value = 0
    displayed.value = undefined
    page.value = n
    top = y
    left = x
    restore()
    publish()
  }
  function position() {
    return { left, top, pageCount: pages.value, pageState: ready.value ? 'ready' as const : failed.value ? 'failed' as const : 'loading' as const }
  }
  const observer = new ResizeObserver(() => {
    const el = viewport.value
    if (!visible.value || !el?.clientWidth || !el.clientHeight) return
    area.value = { width: el.clientWidth, height: el.clientHeight }
    restore()
  })
  onMounted(() => {
    const el = viewport.value!
    area.value = { width: el.clientWidth, height: el.clientHeight }
    observer.observe(el)
    restore()
  })
  watch(width, (w, old) => {
    if (old > 1) { top *= w / old; left *= w / old }
    if (zoom.value <= 100) left = 0
    restore()
  }, { flush: 'sync' })
  watch(visible, open => {
    if (open) restore()
    else {
      ++layout
      displayed.value = undefined
      updateWindow()
    }
  })
  onUnmounted(() => {
    ++layout
    observer.disconnect()
    clearImages()
  })
  const pageCount = computed(() => pages.value || images.get(page.value)?.limit || 0)
  return { viewport, pages: pageCount, ready, windowPages, stackStyle, reset, go, onScroll, retry, settle, position, reveal }
}
