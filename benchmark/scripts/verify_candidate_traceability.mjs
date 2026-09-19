#!/usr/bin/env node

import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const [candidatePath, outputPath] = process.argv.slice(2)
if (!candidatePath || !outputPath) throw new Error('用法: node verify_candidate_traceability.mjs <candidates.json> <result.json>')

const payload = JSON.parse(await readFile(resolve(candidatePath), 'utf8'))
const normalize = value => String(value).replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase()
const parsePages = markdown => {
  const markers = [...markdown.matchAll(/^## 第 (\d+) 页\s*$/gm)]
  return new Map(markers.map((marker, index) => [
    Number(marker[1]),
    markdown.slice(marker.index + marker[0].length, markers[index + 1]?.index ?? markdown.length),
  ]))
}
const failures = []
const checks = []
const check = (id, pass, evidence) => {
  checks.push({ id, pass, evidence })
  if (!pass) failures.push({ id, evidence })
}

for (const book of payload.books) {
  const pageText = parsePages(await readFile(resolve(payload.sourceRoot, book.fileName), 'utf8'))
  const sectionNodes = book.outline.flatMap(chapter => chapter.children.map(child => ({
    path: [`${chapter.label} ${chapter.title}`, `${child.label} ${child.title}`],
    start: child.physicalStart,
    end: child.physicalEnd,
  })))
  const sectionScopes = book.candidates.filter(candidate => candidate.candidateType === 'section_scope')
  check('P0-07-ONE-SCOPE-PER-DIRECTORY-ITEM', sectionScopes.length === sectionNodes.length, {
    book: book.fileName,
    expected: sectionNodes.length,
    actual: sectionScopes.length,
  })
  for (const candidate of book.candidates) {
    const source = candidate.source || {}
    const node = sectionNodes.find(section => section.path.join('/') === candidate.sectionPath?.join('/'))
    check('P0-07-SECTION-PATH', Boolean(node), { book: book.fileName, candidate: candidate.name, sectionPath: candidate.sectionPath })
    check('P0-07-SOURCE-RANGE', Boolean(node) && source.pageStart === node.start && source.pageEnd === node.end && source.pageStart <= source.pageEnd, {
      book: book.fileName,
      candidate: candidate.name,
      expected: node ? `${node.start}-${node.end}` : null,
      actual: `${source.pageStart}-${source.pageEnd}`,
    })
    const sourceText = [...pageText.entries()]
      .filter(([page]) => page >= source.pageStart && page <= source.pageEnd)
      .map(([, text]) => text)
      .join('\n')
    check('P0-07-ORIGINAL-EVIDENCE', Boolean(sourceText) && normalize(sourceText).includes(normalize(candidate.name)), {
      book: book.fileName,
      candidate: candidate.name,
      pages: `${source.pageStart}-${source.pageEnd}`,
    })
    check('P0-07-EXCERPT', Boolean(candidate.evidence?.excerpt?.trim()), { book: book.fileName, candidate: candidate.name })
  }
}

const result = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  status: failures.length ? 'FAIL' : 'PASS',
  scope: '本地候选分块的章节路径、页码范围、原文命中和证据摘录；不等同于已写入知识库后的向量分块验收。',
  summary: { checks: checks.length, passed: checks.filter(item => item.pass).length, failed: failures.length },
  checks,
  failures,
  nextGate: failures.length ? '修复候选生成规则或原始 Markdown 页标记后重跑。' : '候选可进入知识点复核；写入知识库后仍必须跑 RAG 问答和来源链接。',
}
await writeFile(resolve(outputPath), `${JSON.stringify(result, null, 2)}\n`, 'utf8')
console.log(JSON.stringify(result.summary, null, 2))
if (failures.length) process.exitCode = 1
