import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { execFile } from 'node:child_process'
import { openAsBlob } from 'node:fs'
import { promisify } from 'node:util'
import { isBlankPdfPage, renderPdfPagePng } from '../common/render-pdf-page'
import type { CoachPdf } from './coach-pdf'

const run = promisify(execFile)
export type IndexedPage = { page: number; text: string; visual: boolean; scanned: boolean }
type Entry = { layer: Promise<IndexedPage[]>; result?: Promise<IndexedPage[]>; ready?: IndexedPage[]; progress?: IndexedPage[]; expires: number }
// Derived, short-lived search data only. Requests still resolve the immutable file and authorize its owner/version first.
const active = new Map<string, Entry>()
const maxCharacters = 4 * 1024 * 1024
const noIndex = () => new BadRequestException('暂时无法检索这份 PDF。请打开原页，选择“问这一页”或框选题目。')

async function ocr(file: Blob, count: number, signal: AbortSignal) {
  const form = new FormData()
  form.append('file', file, file.type === 'application/pdf' ? 'document.pdf' : 'page.png')
  const response = await fetch(process.env.OCR_SERVICE_URL!, { method: 'POST', body: form, signal, redirect: 'error' })
  if (!response.ok) throw noIndex()
  const data = await response.json()
  if (data.success !== true || data.pages !== count || typeof data.text !== 'string' || data.text.length > maxCharacters
    || ['partial-text', 'text-extraction'].includes(data.source)) throw noIndex()
  // Retain blank physical pages. A printed page marker must never shift later citations.
  const text: string = data.text
  const markers = [...text.matchAll(/^---[ \t]*第[ \t]*(\d+)[ \t]*页[ \t]*---[ \t]*\r?$/gm)]
  if (count === 1 && !markers.length) return [text.trim()]
  if (markers.length !== count || markers.some((match, i) => Number(match[1]) !== i + 1)) throw noIndex()
  return markers.map((match, i) => text.slice(match.index! + match[0].length, markers[i + 1]?.index).trim())
}

function mergePicture(row: IndexedPage, text: string) {
  if (!text) return
  if (!row.text) row.text = text
  else if (!row.text.includes(text)) row.text += '\n图文识别：' + text
  row.scanned = true
}

async function extract(pdf: CoachPdf) {
  const opts = { timeout: 20000, maxBuffer: 12 * 1024 * 1024, killSignal: 'SIGKILL' as const }
  const [text, images] = await Promise.all([
    run('pdftotext', ['-layout', '-enc', 'UTF-8', pdf.filePath, '-'], opts).catch(() => undefined),
    run('pdfimages', ['-list', pdf.filePath], opts).catch(() => undefined),
  ])
  const parts = text?.stdout.split('\f') || []
  if (parts.at(-1) === '') parts.pop()
  if (parts.length !== pdf.pages) throw noIndex()
  const pictures = new Set(Array.from(images?.stdout.matchAll(/^\s*(\d+)\s+\d+\s+image\s+/gm) || [], m => Number(m[1])))
  const rows: IndexedPage[] = parts.map((part, i) => {
    const text = part.trim().replace(/[ \t]+/g, ' ')
    return { page: i + 1, text, visual: pictures.has(i + 1) || !images || !text, scanned: false }
  })
  if (rows.reduce((sum, row) => sum + row.text.length, 0) > maxCharacters) throw noIndex()
  return rows
}

async function supplement(pdf: CoachPdf, rows: IndexedPage[]) {
  const visual = rows.filter(row => row.visual).sort((a, b) => Number(!!a.text) - Number(!!b.text))
  if (visual.length && process.env.OCR_SERVICE_URL) {
    const signal = AbortSignal.timeout(180_000)
    // Scans use the OCR service's physical-page batch path. Text-heavy mixed files
    // need OCR on their embedded pictures too, even when their text layer is long.
    if (visual.length > 3 && rows.filter(row => row.text.length < 50).length > pdf.pages * .05) {
      const batch = await ocr(await openAsBlob(pdf.filePath, { type: 'application/pdf' }), pdf.pages, signal).catch(() => null)
      if (batch) for (const row of visual) mergePicture(row, batch[row.page - 1])
    }
    let failures = 0
    for (const row of visual) {
      if (row.scanned) continue
      if (signal.aborted || failures >= 3) break
      try {
        const image = await renderPdfPagePng(pdf.filePath, row.page)
        if (!row.text && await isBlankPdfPage(image)) { row.scanned = true; continue }
        const [seen] = await ocr(new Blob([new Uint8Array(image)], { type: 'image/png' }), 1, signal)
        mergePicture(row, seen)
        failures = 0
      } catch { failures++ }
    }
  }
  if (rows.reduce((sum, row) => sum + row.text.length, 0) > maxCharacters) throw noIndex()
  return rows
}

function prepare(pdf: CoachPdf): Entry {
  if (pdf.pages > 1000) throw noIndex()
  const key = pdf.pageCacheKey ?? pdf.filePath
  const previous = active.get(key)
  if (previous && previous.expires > Date.now()) return previous
  for (const [id, item] of active) if (item.expires < Date.now()) active.delete(id)
  if (active.size >= 12) {
    const evict = [...active].find(([, item]) => item.ready || item.progress && !item.result)
    if (!evict) throw new ServiceUnavailableException('扫描件正在排队。可以先打开原页框选，或稍后再问整份。')
    active.delete(evict[0])
  }
  const entry: Entry = { layer: extract(pdf), expires: Date.now() + 15 * 60_000 }
  active.set(key, entry)
  const expire = () => { if (active.get(key) === entry) active.delete(key) }
  void entry.layer.then(rows => { entry.progress = rows }, expire)
  setTimeout(expire, 15 * 60_000).unref()
  return entry
}

// Stopping one reply must release its turn immediately, without cancelling indexing for later questions.
async function waitForIndex(work: Promise<IndexedPage[]>, signal?: AbortSignal) {
  if (!signal) return work
  signal.throwIfAborted()
  let cancel: () => void
  const stopped = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
  })
  try { return await Promise.race([work, stopped]) }
  finally { signal.removeEventListener('abort', cancel!) }
}

export async function indexPdf(pdf: CoachPdf, canUseText?: (rows: IndexedPage[]) => boolean, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const entry = prepare(pdf)
  if (entry.ready) return entry.ready
  if (canUseText) {
    const rows = await waitForIndex(entry.layer, signal)
    // Never block a chapter lookup on an entire book's illustrations if its text already locates the chapter.
    if (rows.length > 12 && rows.filter(p => p.visual).length > 4
      && rows.filter(p => p.text.length >= 50).length >= rows.length * .9 && canUseText(rows)) {
      return (entry.progress ?? rows).map(row => ({ ...row }))
    }
  }
  // Only an actual request for evidence starts OCR. Upload, the table of
  // contents and a conversation about something else can use the text layer.
  if (!entry.result) {
    entry.result = entry.layer.then(rows => {
      entry.progress = rows.map(row => ({ ...row }))
      return supplement(pdf, entry.progress)
    })
    void entry.result.then(rows => { entry.ready = rows }, () => { entry.result = undefined })
  }
  return waitForIndex(entry.result, signal)
}

export function indexedPdfPreview(pdf: CoachPdf) {
  const entry = active.get(pdf.pageCacheKey ?? pdf.filePath)
  return entry && entry.expires > Date.now() ? entry.ready ?? entry.progress : undefined
}

// Opening the contents must not wait behind OCR of unrelated pages.
export async function availablePdfPages(pdf: CoachPdf) {
  const entry = prepare(pdf)
  const layer = await entry.layer
  return entry.ready ?? entry.progress ?? layer
}

export function pageRanges(numbers: number[]) {
  const ranges: string[] = []
  for (let i = 0; i < numbers.length; i++) {
    const first = numbers[i]
    while (numbers[i + 1] === numbers[i] + 1) i++
    ranges.push(first === numbers[i] ? String(first) : first + '–' + numbers[i])
  }
  return ranges.length > 8 ? ranges.slice(0, 8).join('、') + ' 等 ' + numbers.length : ranges.join('、')
}

export function pdfScanStatus(pdf: CoachPdf) {
  const entry = active.get(pdf.pageCacheKey ?? pdf.filePath)
  if (!entry || entry.expires <= Date.now() || entry.progress && !entry.result) return {}
  if (!entry.ready) {
    const visual = entry.progress?.filter(row => row.visual)
    return { indexing: true, processed: visual?.filter(row => row.scanned).length, total: visual?.length,
      textReady: entry.progress && entry.progress.filter(row => row.text.length >= 50).length >= pdf.pages * .9 }
  }
  const missed = entry.ready.filter(row => row.visual && !row.scanned).map(row => row.page)
  return missed.length ? { incompletePages: pageRanges(missed) } : {}
}
