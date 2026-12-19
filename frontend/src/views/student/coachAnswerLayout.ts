import { computed, type ComputedRef, type ObjectDirective } from 'vue'

// Per page and per message object, never by a saved ID or by the text alone.
// Vue tracks the text, stream state and component grant inside render. Prepending
// older history can also change which question belongs to the first answer.
export function desktopMessageHtml<T extends object>(
  desktop: () => boolean, render: (message: T, previous?: T) => string,
) {
  const entries = new WeakMap<T, { previous?: T; html: ComputedRef<string> }>()
  return (message: T, previous?: T) => {
    if (!desktop()) return render(message, previous)
    let entry = entries.get(message)
    if (!entry || entry.previous !== previous) {
      entry = { previous, html: computed(() => render(message, previous)) }
      entries.set(message, entry)
    }
    return entry.html.value
  }
}

const answer = '.assistant .coach-prose, .practice-map-history .coach-prose'
const numericCell = /^[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?[%％]?$/
const optionalSection = /^(?:(?:查看|展开)(?:计算过程|推导过程|示例)|换成具体数字看看|再看一步提示)$/

// Browser selection can flatten exponents or include both KaTeX layers.
// Only substitute the source when copying one entire comparison formula.
function copyComparisonMath(event: ClipboardEvent) {
  const selection = window.getSelection()
  if (event.defaultPrevented || !event.clipboardData || !selection || selection.isCollapsed || selection.rangeCount !== 1) return
  const range = selection.getRangeAt(0)
  const node = range.commonAncestorContainer
  const element = node instanceof Element ? node : node.parentElement
  const display = element?.closest('.assistant .coach-prose .xy-compare .katex-display')
  if (!display || !(event.currentTarget instanceof Element) || !event.currentTarget.contains(display)) return
  if (display.closest('[data-status]:not([data-status="complete"])')) return
  const selected = range.toString()
  if (selected !== display.textContent && selected !== display.querySelector('.katex-html')?.textContent) return
  const source = display.querySelector('annotation[encoding="application/x-tex"]')?.textContent
  if (!source) return
  event.clipboardData.setData('text/plain', source)
  event.preventDefault()
}

function copyCell(cell: HTMLTableCellElement) {
  const copy = cell.cloneNode(true) as HTMLElement
  copy.querySelectorAll('button').forEach(button => button.remove())
  copy.querySelectorAll('br').forEach(br => br.replaceWith(' '))
  copy.querySelectorAll('.katex').forEach(math => {
    const source = math.querySelector('annotation')?.textContent
    if (source) math.replaceWith(source)
  })
  const value = (copy.textContent || '').replace(/[\t\r\n]+/g, ' ').trim()
  // A spreadsheet must treat untrusted expressions as text. Preserve signed numbers.
  return /^[=+\-@＝＋－＠]/.test(value) && !numericCell.test(value) ? "'" + value : value
}

function action(label: string) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.setAttribute('aria-label', label)
  return button
}

function copyAction(table: HTMLTableElement) {
  const button = action('复制表格')
  const status = document.createElement('span')
  status.setAttribute('role', 'status')
  let manual: HTMLTextAreaElement | undefined
  let reset: number | undefined
  button.onclick = async () => {
    window.clearTimeout(reset)
    if (manual?.isConnected) {
      manual.remove()
      button.textContent = '复制表格'
      button.setAttribute('aria-label', button.textContent)
      status.textContent = ''
      return
    }
    const value = Array.from(table.rows, row => Array.from(row.cells, copyCell).join('\t')).join('\n')
    try {
      await navigator.clipboard.writeText(value)
      if (!button.isConnected) return
      status.textContent = '已复制'
      reset = window.setTimeout(() => { status.textContent = '' }, 2200)
    } catch {
      if (!button.isConnected || !table.isConnected) return
      status.textContent = '请手动复制'
      manual ??= document.createElement('textarea')
      manual.readOnly = true
      manual.setAttribute('aria-label', '表格文本')
      manual.value = value
      table.after(manual)
      button.textContent = '收起文本'
      button.setAttribute('aria-label', button.textContent)
      manual.focus()
      manual.select()
    }
  }
  return { status, button, dispose() { window.clearTimeout(reset); manual?.remove() } }
}

// Undo only the enhancements in the current Markdown. Replaced v-html blocks
// can be collected without replaying stale content when the window narrows.
const restores = new WeakMap<Element, () => void>()
const measurements = new WeakMap<Element, () => () => void>()

function enhanceTable(table: HTMLTableElement, resize: ResizeObserver) {
  const header = table.tHead?.rows[0]
  const rows = Array.from(table.tBodies[0]?.rows || [])
  if (!header || !rows.length || table.classList.contains('answer-table')) return
  table.classList.add('answer-table')
  const scopes = Array.from(header.cells).filter(th => !th.hasAttribute('scope'))
  scopes.forEach(th => { th.scope = 'col' })
  Array.from(header.cells).forEach((th, index) => {
    if (table.matches('.xy-table:not(.xy-auto-table)') || th.style.textAlign) return
    if (rows.every(row => numericCell.test(row.cells[index]?.textContent?.trim() || ''))) {
      th.classList.add('answer-number')
      rows.forEach(row => row.cells[index].classList.add('answer-number'))
    }
  })

  const title = table.previousElementSibling
  const tools = document.createElement('div')
  tools.className = 'answer-table-tools'
  table.before(tools)
  if (title?.matches('h2,h3,h4,h5,h6')) tools.append(title)
  const copy = copyAction(table)
  tools.append(copy.status, copy.button)

  const nav = document.createElement('div')
  nav.className = 'answer-table-nav'
  nav.hidden = true
  const last = header.lastElementChild?.textContent?.trim() || ''
  const destination = last && last.length <= 8 ? '查看' + last : '查看末列'
  const jump = action(destination)
  nav.append('左右滑动查看更多', jump)
  table.after(nav)
  // Only an automatic, short two-column table has a matching, verified
  // bar series. The source and the copy control stay in reading order.
  const plot = nav.nextElementSibling
  let pair: HTMLElement | undefined
  if (table.classList.contains('xy-auto-table') && header.cells.length === 2 && rows.length <= 6
      && plot?.matches('figure.xy-bar')) {
    pair = document.createElement('div')
    pair.className = 'answer-data'
    const cells = document.createElement('div')
    table.before(pair)
    cells.append(table, nav)
    pair.append(cells, plot)
  }
  const atEnd = () => table.scrollWidth - table.clientWidth - table.scrollLeft < 1
  const setJump = (end: boolean) => {
    const label = end ? '回到开头' : destination
    if (jump.textContent !== label) {
      jump.textContent = label
      jump.setAttribute('aria-label', label)
    }
  }
  jump.onclick = () => { table.scrollLeft = atEnd() ? 0 : table.scrollWidth }
  const onScroll = () => setJump(atEnd())
  measurements.set(table, () => {
    const width = table.offsetWidth
    const overflow = table.scrollWidth > table.clientWidth + 1
    const pin = overflow && header.cells[0].offsetWidth < table.clientWidth * .45
    const end = atEnd()
    return () => {
      tools.style.maxWidth = width + 'px'
      nav.hidden = !overflow
      table.classList.toggle('answer-pinned', pin)
      setJump(end)
    }
  })
  table.addEventListener('scroll', onScroll)
  resize.observe(table)
  restores.set(table, () => {
    table.removeEventListener('scroll', onScroll)
    measurements.delete(table)
    copy.dispose()
    if (pair && plot) pair.replaceWith(table, nav, plot)
    if (title?.parentElement === tools) tools.before(title)
    tools.remove()
    nav.remove()
    table.classList.remove('answer-table', 'answer-pinned')
    table.querySelectorAll('.answer-number').forEach(cell => cell.classList.remove('answer-number'))
    scopes.forEach(th => th.removeAttribute('scope'))
  })
}

// Only the existing, validated monthly chart exposes both a legend and plotted points.
// Keep the original axis and observations. A missing interval is not a zero value.
function markMonthGaps(chart: Element) {
  const line = chart.querySelector<SVGPolylineElement>('.xy-trend polyline')
  if (!line || chart.querySelector('.answer-gap')) return
  const labels = Array.from(chart.querySelectorAll('.xy-legend .xy-label'), node => node.textContent || '')
  if (labels.length !== line.points.length || !labels.every(label => /^\d{4}-(0[1-9]|1[0-2])$/.test(label))) return
  const months = labels.map(label => Number(label.slice(0, 4)) * 12 + Number(label.slice(5)) - 1)
  const format = (month: number) => Math.floor(month / 12) + ' 年 ' + (month % 12 + 1) + ' 月'
  const gaps: string[] = []
  const strokes = [0]
  for (let i = 1; i < months.length; i++) {
    const a = line.points[i - 1], b = line.points[i]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const start = months[i - 1] + 1, end = months[i] - 1
    if (start <= end) {
      gaps.push(start === end ? format(start) : format(start) + '至' + format(end))
      strokes.push(length, 0)
    } else strokes[strokes.length - 1] += length
  }
  if (!gaps.length) return
  const original = line.style.strokeDasharray
  line.style.strokeDasharray = [...strokes, 0].join(' ')
  const note = document.createElement('small')
  note.className = 'answer-gap'
  note.textContent = gaps.join('、') + '无记录，折线在此断开。'
  chart.querySelector('.xy-trend')?.after(note)
  restores.set(note, () => { line.style.strokeDasharray = original; note.remove() })
}

function arrangeSections(root: HTMLElement) {
  root.querySelectorAll('.xy-line').forEach(markMonthGaps)
  // Only explicitly optional, self-contained prose. Never hide arbitrary following content.
  for (const heading of root.querySelectorAll(':scope > :is(h3,h4)')) {
    if (!heading.previousElementSibling || !optionalSection.test(heading.textContent?.trim() || '')) continue
    const paragraphs: Element[] = []
    let next = heading.nextElementSibling
    while (next?.matches('p')) {
      paragraphs.push(next)
      next = next.nextElementSibling
    }
    if (!paragraphs.length || (next && !next.matches('h1,h2,h3,h4'))) continue
    const details = document.createElement('details')
    details.className = 'answer-step'
    const summary = document.createElement('summary')
    heading.before(details)
    summary.append(heading)
    details.append(summary, ...paragraphs)
    restores.set(details, () => details.replaceWith(heading, ...paragraphs))
  }
  for (const first of root.querySelectorAll(':scope > blockquote')) {
    const second = first.nextElementSibling
    if (first.parentElement !== root || first.previousElementSibling?.matches('blockquote') ||
      !second?.matches('blockquote') || second.nextElementSibling?.matches('blockquote')) continue
    if (![first, second].every(node => node.firstElementChild?.matches('h3,h4') && node.querySelector('p'))) continue
    const pair = document.createElement('div')
    pair.className = 'answer-pair'
    first.before(pair)
    pair.append(first, second)
    restores.set(pair, () => pair.replaceWith(first, second))
  }
  for (const formula of root.querySelectorAll('.katex-display')) {
    const operators = formula.querySelectorAll('.katex-html > .katex-base > .mbin')
    if (operators.length >= 3 && Array.from(operators).every(op => op.textContent === '+')) {
      formula.classList.add('answer-sum')
      restores.set(formula, () => formula.classList.remove('answer-sum'))
    }
  }
}

const cleanups = new WeakMap<HTMLElement, () => void>()

// The two conversations replace v-html blocks in place, including Agent text slots.
// Observe completed Markdown only. Vue retains ownership of the messages and question cards.
function enableDesktop(container: HTMLElement) {
  container.dataset.answerDesktop = ''
  container.addEventListener('copy', copyComparisonMath)
  const updateJump = () => {
    const gap = container.scrollHeight - container.scrollTop - container.clientHeight
    container.toggleAttribute('data-reading-history', gap > Math.max(180, container.clientHeight / 2))
  }
  container.addEventListener('scroll', updateJump, { passive: true })
  let jumpFrame = 0
  const resize = new ResizeObserver(entries => {
    // The first observation also covers initial load. Measure the whole batch
    // before changing widths, otherwise every history table forces a layout.
    const updates = entries.map(({ target }) => measurements.get(target)?.())
    if (entries.some(({ target }) => target === container)) updateJump()
    for (const update of updates) update?.()
  })
  resize.observe(container)
  function enhance(root: HTMLElement) {
    if (root.closest('[data-status]:not([data-status="complete"])')) return
    // Keep literal controls in untrusted or fallback examples completely inert.
    if (/<(?:button|form|input|select|textarea|iframe|script)\b/i.test(root.textContent || '')) return
    arrangeSections(root)
    root.querySelectorAll<HTMLTableElement>(':scope > table').forEach(table => enhanceTable(table, resize))
  }
  function scan(element: Element) {
    if (element instanceof HTMLElement && element.matches(answer)) enhance(element)
    else element.querySelectorAll<HTMLElement>(answer).forEach(enhance)
  }
  scan(container)
  const observer = new MutationObserver(records => {
    const changed = new Set<Element>()
    for (const record of records) {
      if (record.target instanceof Element && (record.type === 'attributes' || record.target.matches(answer))) {
        changed.add(record.target)
      } else {
        record.addedNodes.forEach(node => { if (node instanceof Element) changed.add(node) })
      }
      record.removedNodes.forEach(node => {
        if (!(node instanceof Element) || container.contains(node)) return
        if (node.matches('table')) resize.unobserve(node)
        node.querySelectorAll('table').forEach(table => resize.unobserve(table))
      })
    }
    changed.forEach(node => { if (container.contains(node)) scan(node) })
    // The scroll box can stay the same size while the answer grows below it.
    if (!jumpFrame) jumpFrame = requestAnimationFrame(() => {
      jumpFrame = 0
      updateJump()
    })
  })
  observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-status'] })
  cleanups.set(container, () => {
    container.removeEventListener('copy', copyComparisonMath)
    container.removeEventListener('scroll', updateJump)
    cancelAnimationFrame(jumpFrame)
    delete container.dataset.readingHistory
    observer.disconnect()
    resize.disconnect()
    delete container.dataset.answerDesktop
    container.querySelectorAll('.answer-table, .answer-gap, .answer-step, .answer-pair, .answer-sum').forEach(node => {
      restores.get(node)?.()
      restores.delete(node)
    })
  })
}

function disableDesktop(container: HTMLElement) {
  cleanups.get(container)?.()
  cleanups.delete(container)
}

// Both pages already track their own compact viewport, including V1's short landscape layout.
export const vCoachAnswers: ObjectDirective<HTMLElement, boolean> = {
  mounted(container, { value }) {
    if (value) enableDesktop(container)
  },
  updated(container, { value, oldValue }) {
    if (value === oldValue) return
    if (value) enableDesktop(container)
    else disableDesktop(container)
  },
  unmounted: disableDesktop,
}
