#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

function arg(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

const pdfPath = arg('--pdf')
const phrase = arg('--phrase')
const output = arg('--out')
if (!pdfPath || !phrase) {
  console.error('用法: node verify_pdf_reading_order.mjs --pdf <教材.pdf> --phrase <必须连续出现的原文> [--out <report.json>]')
  process.exit(2)
}
if (!fs.existsSync(pdfPath)) {
  console.error(`PDF 不存在: ${pdfPath}`)
  process.exit(2)
}

const require = createRequire(path.resolve('backend/package.json'))
const pdfjs = require('pdfjs-dist')
pdfjs.GlobalWorkerOptions.workerSrc = undefined

function orderItems(items) {
  const positioned = items
    .filter(item => item.str?.trim())
    .map((item, index) => ({ item, index, x: Number(item.transform?.[4] || 0), y: Number(item.transform?.[5] || 0), height: Math.max(1, Math.abs(Number(item.height || item.transform?.[0] || 0))) }))
    .sort((a, b) => b.y - a.y || a.x - b.x || a.index - b.index)
  const lines = []
  for (const entry of positioned) {
    const line = lines.find(candidate => Math.abs(candidate.y - entry.y) <= Math.max(2, Math.min(candidate.height, entry.height) * 0.45))
    if (line) line.entries.push(entry)
    else lines.push({ y: entry.y, height: entry.height, entries: [entry] })
  }
  return lines.sort((a, b) => b.y - a.y).flatMap(line => line.entries.sort((a, b) => a.x - b.x || a.index - b.index).map(entry => entry.item.str))
}

const compact = value => value.replace(/\s+/g, '')
const bytes = fs.readFileSync(pdfPath)
const document = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise
const pages = []
for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
  const page = await document.getPage(pageNumber)
  const content = await page.getTextContent()
  const pageHeight = page.getViewport({ scale: 1 }).height
  const text = orderItems(content.items.filter(item => Number(item.transform?.[5] || 0) > Math.min(72, pageHeight * 0.1))).join(' ')
  pages.push({ pageNumber, text: compact(text) })
}
await document.destroy()

const combined = pages.map(page => page.text).join('')
const offset = combined.indexOf(compact(phrase))
let startPage = null
let endPage = null
if (offset >= 0) {
  let cursor = 0
  for (const page of pages) {
    const next = cursor + page.text.length
    if (startPage === null && offset < next) startPage = page.pageNumber
    if (offset + compact(phrase).length <= next) {
      endPage = page.pageNumber
      break
    }
    cursor = next
  }
}
const report = {
  schemaVersion: 1,
  check: 'pdf-reading-order',
  sourceFile: path.basename(pdfPath),
  pageCount: pages.length,
  phrase,
  passed: offset >= 0,
  ...(offset >= 0 ? { recoveredOnPhysicalPages: [startPage, endPage] } : {}),
}
if (output) {
  fs.mkdirSync(path.dirname(output), { recursive: true })
  fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`)
}
console.log(JSON.stringify(report, null, 2))
process.exitCode = report.passed ? 0 : 1
