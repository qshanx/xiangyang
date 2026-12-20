import { computed, nextTick, onMounted, onUnmounted, ref, shallowReactive, watch, type Ref } from 'vue'
import { readPdfImage } from './coach-pdf'

type Sheet = { controller: AbortController; url?: string; ready?: boolean; error?: string }

// Keep page dimensions when dropping pixels. This makes the scroll range
// stable without leaving a full textbook of canvases or images in the DOM.
export function usePdfPages(base: Ref<string>, visible: Ref<boolean>, zoom: Ref<number>, page: Ref<number>,
  onPageChange: () => void, publish: () => void) {
  const viewport = ref<HTMLElement>()
  const pages = ref(0)
  const images = shallowReactive(new Map<number, Sheet>())
  const ratios = shallowReactive(new Map<number, number>())
  const area = ref({ width: 0, height: 0 })
  const width = computed(() => Math.max(1, (area.value.width - 28) * zoom.value / 100))
  const offsets = computed(() => {
    const values = [0, 14]
    for (let i = 1; i <= (pages.value || page.value); i++) values.push(values[i] + Math.round(width.value * (ratios.get(i) || Math.SQRT2)) + 16)
    return values
  })
  const scroll = ref(0)
  let top = 0, left = 0, expected: number | undefined
  const ready = computed(() => !!images.get(page.value)?.ready)
  const failed = computed(() => !!images.get(page.value)?.error)
  const stackStyle = computed(() => ({
    width: Math.max(area.value.width, width.value + 28) + 'px',
    height: (offsets.value.at(-1)! + Math.max(72, area.value.height * .24)) + 'px',
  }))
  const windowPages = computed(() => {
    const rows = [], y = offsets.value
    let start = page.value, end = start
    if (pages.value) {
      while (start > 1 && y[start] > scroll.value) start--
      while (end < pages.value && y[end + 1] < scroll.value + area.value.height) end++
      start = Math.max(start - 1, 1)
      end = Math.min(end + 1, pages.value)
    }
    for (let n = start; n <= end; n++) {
      rows.push({ n, image: images.get(n), style: {
        top: y[n] + 'px', height: (y[n + 1] - y[n] - 16) + 'px', width: width.value + 'px',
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
  function updateWindow() {
    window.clearTimeout(neighbours)
    const keep = new Set(windowPages.value.map(row => row.n))
    for (const [n, image] of images) if (!keep.has(n) || (!visible.value && !image.ready)) discard(n)
    if (!visible.value || !base.value) return
    void load(page.value)
    // Fast scrolling cancels stale requests and skips prefetching passed pages.
    if (pages.value) neighbours = window.setTimeout(() => {
      if (visible.value) for (const { n } of windowPages.value) void load(n)
    }, 120)
  }
  async function load(n: number) {
    if (images.has(n)) return
    const controller = new AbortController()
    images.set(n, { controller })
    try {
      const data = await readPdfImage(base.value, n, controller.signal, pages.value)
      if (controller.signal.aborted || images.get(n)?.controller !== controller) return
      if (!pages.value) pages.value = data.pages
      images.set(n, { controller, url: URL.createObjectURL(data.blob) })
      updateWindow()
    } catch {
      if (controller.signal.aborted || images.get(n)?.controller !== controller) return
      images.set(n, { controller, error: '这一页暂时无法显示' })
      if (page.value === n) publish()
    }
  }
  function retry(n: number) {
    discard(n)
    void load(n)
    if (page.value === n) publish()
  }
  function settle(n: number, event: Event) {
    const el = event.target as HTMLImageElement, image = images.get(n)
    if (!image?.url || el.src !== image.url) return
    if (event.type === 'error' || !el.naturalWidth || !el.naturalHeight) {
      URL.revokeObjectURL(image.url)
      images.set(n, { controller: image.controller, error: '原页图像不可用' })
    } else {
      ratios.set(n, el.naturalHeight / el.naturalWidth)
      images.set(n, { ...image, ready: true })
    }
    // A neighbour's true aspect ratio can move our anchor. Compensate before paint.
    restore()
    publish()
  }
  function restore() {
    scroll.value = Math.max(0, offsets.value[page.value] - 14 + top)
    void nextTick(() => {
      const el = viewport.value
      if (!visible.value || !el?.clientHeight) return
      el.scrollTo(left, scroll.value)
      expected = scroll.value = el.scrollTop
      left = el.scrollLeft
      updateWindow()
    })
  }
  function go(n: number, anchor = true) {
    if (!Number.isInteger(n) || n < 1 || n > pages.value) return
    if (n !== page.value) {
      page.value = n
      onPageChange()
    }
    if (anchor) {
      top = left = 0
      restore()
    } else top = scroll.value - offsets.value[n] + 14
    updateWindow()
    publish()
  }
  function onScroll() {
    const el = viewport.value
    if (!visible.value || !el?.clientHeight || !pages.value) return
    const y = scroll.value = el.scrollTop, offset = offsets.value
    left = el.scrollLeft
    if (y !== expected) {
      const centre = y + el.clientHeight / 2
      let low = 1, high = pages.value
      while (low < high) {
        const mid = (low + high + 1) >> 1
        if (offset[mid] - 8 <= centre) low = mid
        else high = mid - 1
      }
      if (page.value !== low) {
        page.value = low
        onPageChange()
      }
    }
    expected = undefined
    top = y - offset[page.value] + 14
    updateWindow()
    publish()
  }
  function reset(n: number, x = 0, y = 0) {
    window.clearTimeout(neighbours)
    for (const key of images.keys()) discard(key)
    ratios.clear()
    pages.value = 0
    page.value = n
    top = y
    left = x
    expected = undefined
    restore()
    publish()
  }
  function position() {
    return { left, top, pageState: ready.value ? 'ready' as const : failed.value ? 'failed' as const : 'loading' as const }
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
    restore()
    publish()
  }, { flush: 'sync' })
  watch(visible, open => { if (open) restore(); else updateWindow() })
  onUnmounted(() => {
    observer.disconnect()
    window.clearTimeout(neighbours)
    for (const n of images.keys()) discard(n)
  })
  return { viewport, pages, ready, windowPages, stackStyle, reset, go, onScroll, retry, settle, position }
}
