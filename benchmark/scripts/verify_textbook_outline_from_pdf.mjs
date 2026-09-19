#!/usr/bin/env node

import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'

const [goldenPath, candidatePath, outputPath] = process.argv.slice(2)
if (!goldenPath || !candidatePath || !outputPath) {
  throw new Error('用法: node verify_textbook_outline_from_pdf.mjs <golden-outline.json> <candidates.json> <result.json>')
}

const normalize = value => String(value)
  .replace(/[\s\p{P}\p{S}]/gu, '')
  .replace(/[“”‘’]/g, '')
  .toLowerCase()

const hashFile = async path => createHash('sha256').update(await readFile(path)).digest('hex')
const readPdfPage = (pdfPath, page) => execFileSync('pdftotext', ['-f', String(page), '-l', String(page), '-layout', pdfPath, '-'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
})
const pageCount = pdfPath => Number((execFileSync('pdfinfo', [pdfPath], { encoding: 'utf8' }).match(/^Pages:\s+(\d+)$/m) || [])[1] || 0)

const golden = JSON.parse(await readFile(resolve(goldenPath), 'utf8'))
const candidates = JSON.parse(await readFile(resolve(candidatePath), 'utf8'))
const failures = []
const checks = []
const add = (id, pass, evidence) => {
  checks.push({ id, pass, evidence })
  if (!pass) failures.push({ id, evidence })
}

for (const expectedBook of golden.books) {
  const actualBook = candidates.books.find(book => basename(book.sourceRelativePath) === expectedBook.fileName)
  if (!actualBook) {
    add('P0-01-SOURCE', false, `${expectedBook.fileName} 不在候选输出中`)
    continue
  }

  const pdfPath = resolve(candidates.sourceRoot, actualBook.sourceRelativePath)
  const actualHash = await hashFile(pdfPath)
  add('P0-01-SOURCE', actualHash === expectedBook.sha256 && actualBook.sourceHash === expectedBook.sha256, {
    book: expectedBook.fileName,
    pdfPath,
    expectedHash: expectedBook.sha256,
    actualHash,
  })
  add('P0-01-PAGE-COUNT', pageCount(pdfPath) === expectedBook.pageCount, {
    book: expectedBook.fileName,
    expected: expectedBook.pageCount,
    actual: pageCount(pdfPath),
  })

  const expectedOutline = expectedBook.outline
  const actualOutline = actualBook.outline.map(chapter => [
    chapter.label,
    chapter.title,
    chapter.printedPage,
    chapter.children.map(child => [child.label, child.title.replace(/^(?:学习与探究|跨学科主题学习)\s+/, ''), child.printedPage]),
  ])
  add('P0-03-P0-04-EXACT-OUTLINE', JSON.stringify(actualOutline) === JSON.stringify(expectedOutline), {
    book: expectedBook.fileName,
    expectedNodes: expectedOutline.reduce((count, entry) => count + 1 + entry[3].length, 0),
    actualNodes: actualOutline.reduce((count, entry) => count + 1 + entry[3].length, 0),
  })

  const nodes = actualBook.outline.flatMap(chapter => [chapter, ...chapter.children])
  for (const node of nodes) {
    const expectedPhysicalStart = node.printedPage + expectedBook.physicalPageOffset
    add('P0-06-PAGE-MAPPING', node.physicalStart === expectedPhysicalStart, {
      book: expectedBook.fileName,
      node: `${node.label} ${node.title}`,
      expectedPhysicalStart,
      actualPhysicalStart: node.physicalStart,
    })
    const originalPageText = readPdfPage(pdfPath, node.physicalStart)
    add('P0-05-BODY-ANCHOR', normalize(originalPageText).includes(normalize(node.title)), {
      book: expectedBook.fileName,
      node: `${node.label} ${node.title}`,
      physicalPage: node.physicalStart,
    })
  }
}

const result = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  status: failures.length ? 'FAIL' : 'PASS',
  scope: '原 PDF 文件、目录逐节点、页码映射、正文起始页锚点；不包含向量、RAG 问答、来源链接和图文块。',
  summary: {
    checks: checks.length,
    passed: checks.filter(check => check.pass).length,
    failed: failures.length,
  },
  checks,
  failures,
  nextGate: failures.length ? '修复目录/页码/正文锚点后重跑本脚本。' : '进入 P0-07 分块、P0-08 实际问答和 P0-09 来源链接验收。',
}
await writeFile(resolve(outputPath), `${JSON.stringify(result, null, 2)}\n`, 'utf8')
console.log(JSON.stringify(result.summary, null, 2))
if (failures.length) process.exitCode = 1
