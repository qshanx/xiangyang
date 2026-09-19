#!/usr/bin/env node

import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, relative, resolve } from 'node:path'

const CHINESE_NUMBERS = '[一二三四五六七八九十]+'
const SOURCE_ROOT = resolve(process.argv[2] || '')
const OUTPUT_DIR = resolve(process.argv[3] || '')

if (!SOURCE_ROOT || SOURCE_ROOT === resolve('.') || !OUTPUT_DIR || OUTPUT_DIR === resolve('.')) {
  throw new Error('用法: node md_to_textbook_knowledge_candidates.mjs <地理Markdown目录> <输出目录>')
}

const hash = value => createHash('sha256').update(value).digest('hex')
const normalize = value => value
  .replace(/[.…·\s]/g, '')
  .replace(/[“”"'‘’]/g, '')
  .replace(/[—–-]/g, '')
  .trim()

function parsePages(markdown) {
  const pageMarks = [...markdown.matchAll(/^## 第 (\d+) 页\s*$/gm)]
  if (!pageMarks.length) throw new Error('未找到“## 第 N 页”页标记')
  return pageMarks.map((match, index) => {
    const start = match.index + match[0].length
    const end = pageMarks[index + 1]?.index ?? markdown.length
    return { number: Number(match[1]), text: markdown.slice(start, end).trim() }
  })
}

function parseFrontmatter(markdown) {
  const frontmatter = markdown.match(/^---\n([\s\S]*?)\n---/)
  const field = name => frontmatter?.[1].match(new RegExp(`^${name}:\\s*'?(.+?)'?$`, 'm'))?.[1]?.trim() || null
  return { title: field('title'), source: field('source'), pages: Number(field('pages')) || null }
}

function parseToc(pages) {
  const text = pages.filter(page => page.number === 4 || page.number === 5).map(page => page.text).join('\n')
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean)
  const chapters = []
  let current = null
  const chapterPattern = new RegExp(`^(第${CHINESE_NUMBERS}章)\\s*(.+?)\\s*[…·\\s]+(\\d+)\\s*$`)
  const sectionPattern = new RegExp(`^(第${CHINESE_NUMBERS}节)\\s*(.+?)\\s*[…·\\s]+(\\d+)\\s*$`)
  const auxiliaryPattern = /^(【([^】]+)】)\s*(.+?)\s*[…·\s]+(\d+)\s*$/
  const appendixPattern = /^(附录)\s*(.+?)\s*[…·\s]+(\d+)\s*$/

  for (const line of lines) {
    const chapter = line.match(chapterPattern)
    if (chapter) {
      current = { label: chapter[1], title: chapter[2].trim(), printedPage: Number(chapter[3]), children: [] }
      chapters.push(current)
      continue
    }
    const section = line.match(sectionPattern)
    if (section && current) {
      current.children.push({ kind: 'section', label: section[1], title: section[2].trim(), printedPage: Number(section[3]) })
      continue
    }
    const auxiliary = line.match(auxiliaryPattern)
    if (auxiliary && current) {
      current.children.push({ kind: 'auxiliary', label: auxiliary[1], title: auxiliary[3].trim(), printedPage: Number(auxiliary[4]) })
      continue
    }
    const appendix = line.match(appendixPattern)
    if (appendix) {
      if (!current) {
        current = { label: '附录', title: appendix[2].trim(), printedPage: Number(appendix[3]), children: [] }
        chapters.push(current)
      } else {
        current.children.push({ kind: 'appendix', label: appendix[1], title: appendix[2].trim(), printedPage: Number(appendix[3]) })
      }
    }
  }
  if (!chapters.length) throw new Error('目录页没有识别到章节')
  return chapters
}

function nearestAnchor(pages, expectedPage, label, title) {
  const wants = [normalize(label), normalize(title)].filter(Boolean)
  const matches = pages
    .filter(page => page.number >= Math.max(1, expectedPage - 1) && page.number <= Math.min(pages.at(-1).number, expectedPage + 5))
    .filter(page => wants.every(want => normalize(page.text).includes(want)))
  return matches[0]?.number ?? expectedPage
}

function withPhysicalPages(chapters, pages) {
  const pageCount = pages.at(-1).number
  return chapters.map((chapter, chapterIndex) => {
    const expectedStart = chapter.printedPage + 5
    const physicalStart = nearestAnchor(pages, expectedStart, chapter.label, chapter.title)
    const next = chapters[chapterIndex + 1]
    const expectedEnd = next ? Math.max(physicalStart, next.printedPage + 4) : pageCount
    const children = chapter.children.map((child, childIndex) => {
      const expectedChildStart = child.printedPage + 5
      const physicalStart = nearestAnchor(pages, expectedChildStart, child.label, child.title)
      const nextChild = chapter.children[childIndex + 1]
      const physicalEnd = nextChild ? Math.max(physicalStart, nextChild.printedPage + 4) : expectedEnd
      return { ...child, physicalStart, physicalEnd }
    })
    return { ...chapter, physicalStart, physicalEnd: expectedEnd, children }
  })
}

function bodyText(pages, start, end) {
  return pages.filter(page => page.number >= start && page.number <= end).map(page => page.text).join('\n')
}

function meaningfulLines(text) {
  const lines = text.split('\n')
  return lines.flatMap((raw, index) => {
    const line = raw.trim()
    const isolated = raw === line && !lines[index - 1]?.trim() && !lines[index + 1]?.trim()
    if (!isolated || line.length < 2 || line.length > 28) return []
    if (/\s{2,}/.test(line) || /^\d/.test(line) || /^第\s*\d+\s*页$/.test(line)) return []
    if (/[^\u3400-\u4dbf\u4e00-\u9fffA-Za-z0-9（）()“”‘’—–\-、，,\s]/.test(line)) return []
    if (/^第[一二三四五六七八九十]+章/.test(line) || /^第[一二三四五六七八九十]+节/.test(line)) return []
    if (/^(图|表)\s*\d/.test(line) || /^注[：:]/.test(line) || /学习\s*与\s*探\s*究/.test(line) || /跨\s*学\s*科\s*主\s*题\s*学\s*习/.test(line)) return []
    if (/^[\d①②③④⑤（）()、.，,。:：;；？?！!]+$/.test(line) || /[。；;：:？?！!]$/.test(line)) return []
    return [line]
  })
}

function excerpt(text) {
  const value = text.replace(/\s+/g, ' ').trim()
  return value.length > 260 ? `${value.slice(0, 260)}…` : value
}

function candidatesForBook(book) {
  const candidates = []
  for (const chapter of book.outline) {
    for (const child of chapter.children) {
      const sourceText = bodyText(book.pages, child.physicalStart, child.physicalEnd)
      const sectionPath = [`${chapter.label} ${chapter.title}`.trim(), `${child.label} ${child.title}`.trim()]
      const local = new Set()
      const add = (name, type, sourceSnippet) => {
        const key = normalize(name)
        if (!key || local.has(key)) return
        local.add(key)
        candidates.push({
          id: `${book.sourceHash.slice(0, 12)}:${child.physicalStart}:${candidates.length + 1}`,
          reviewStatus: 'pending_human_review',
          candidateType: type,
          name,
          sectionPath,
          source: {
            relativePath: book.relativePath,
            sha256: book.sourceHash,
            pageStart: child.physicalStart,
            pageEnd: child.physicalEnd,
            sourceFile: book.metadata.source,
          },
          evidence: { excerpt: sourceSnippet },
        })
      }
      add(child.title, 'section_scope', excerpt(sourceText))
      meaningfulLines(sourceText).slice(0, 12).forEach(line => {
        if (normalize(line) !== normalize(child.title)) add(line, 'subheading_candidate', excerpt(sourceText.slice(sourceText.indexOf(line), sourceText.indexOf(line) + 520)))
      })
    }
  }
  return candidates
}

async function readBook(filePath) {
  const markdown = await readFile(filePath, 'utf8')
  const pages = parsePages(markdown)
  const metadata = parseFrontmatter(markdown)
  if (metadata.pages !== pages.length) throw new Error(`${basename(filePath)} 页数不一致：frontmatter=${metadata.pages}，页标记=${pages.length}`)
  const sourcePath = metadata.source ? resolve(dirname(filePath), metadata.source) : null
  let sourceHash = hash(markdown)
  let sourceKind = 'markdown'
  let sourceRelativePath = relative(SOURCE_ROOT, filePath)
  if (sourcePath) {
    try {
      sourceHash = hash(await readFile(sourcePath))
      sourceKind = 'pdf'
      sourceRelativePath = relative(SOURCE_ROOT, sourcePath)
    } catch {
      // Markdown remains a usable staging source, but the missing original is visible in the output.
    }
  }
  const toc = withPhysicalPages(parseToc(pages), pages)
  return {
    fileName: basename(filePath),
    relativePath: relative(SOURCE_ROOT, filePath),
    markdownHash: hash(markdown),
    sourceHash,
    sourceKind,
    sourceRelativePath,
    contentHash: hash(markdown.replace(/^title:.*$/m, '').replace(/^source:.*$/m, '').replace(/^# .*$/m, '').replace(/^> 来源文件：.*$/m, '')),
    metadata,
    pages,
    outline: toc,
  }
}

const files = (await (async () => {
  const { readdir } = await import('node:fs/promises')
  return (await readdir(SOURCE_ROOT)).filter(name => name.endsWith('.md')).sort().map(name => resolve(SOURCE_ROOT, name))
})())
if (!files.length) throw new Error('目录中没有 Markdown 教材')

const allBooks = (await Promise.all(files.map(readBook))).sort((left, right) => {
  const leftPreferred = left.fileName.includes('(1)') ? 1 : 0
  const rightPreferred = right.fileName.includes('(1)') ? 1 : 0
  return leftPreferred - rightPreferred || left.fileName.localeCompare(right.fileName, 'zh-Hans-CN')
})
const canonicalByContent = new Map()
const duplicates = []
for (const book of allBooks) {
  const existing = canonicalByContent.get(book.contentHash)
  if (existing) duplicates.push({ duplicate: book.fileName, canonical: existing.fileName, contentHash: book.contentHash })
  else canonicalByContent.set(book.contentHash, book)
}
const books = [...canonicalByContent.values()]
const payload = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  sourceRoot: SOURCE_ROOT,
  status: 'pending_human_review',
  parser: { name: 'native-markdown-structure-candidate', version: '1.0.0' },
  books: books.map(book => ({
    fileName: book.fileName,
            relativePath: book.sourceRelativePath,
    sourceHash: book.sourceHash,
    sourceKind: book.sourceKind,
    sourceRelativePath: book.sourceRelativePath,
    markdownHash: book.markdownHash,
    metadata: book.metadata,
    outline: book.outline,
    candidates: candidatesForBook(book),
  })),
  duplicates,
}
await mkdir(OUTPUT_DIR, { recursive: true })
await writeFile(resolve(OUTPUT_DIR, 'geography-knowledge-point-candidates.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
await writeFile(resolve(OUTPUT_DIR, 'summary.json'), `${JSON.stringify({
  canonicalBooks: books.length,
  skippedDuplicateFiles: duplicates.length,
  books: payload.books.map(book => ({ fileName: book.fileName, chapters: book.outline.length, directoryItems: book.outline.reduce((total, chapter) => total + chapter.children.length, 0), knowledgePointCandidates: book.candidates.length })),
  reviewStatus: payload.status,
}, null, 2)}\n`, 'utf8')
const mapLines = ['# 七年级地理知识点候选地图', '', '> 状态：待人工复核；本文件不代表已经入库或验收通过。', '']
for (const book of payload.books) {
  mapLines.push(`## ${book.fileName}`, '')
  for (const chapter of book.outline) {
    mapLines.push(`### ${chapter.label} ${chapter.title}（PDF 物理第 ${chapter.physicalStart}-${chapter.physicalEnd} 页）`, '')
    for (const child of chapter.children) {
      const sectionPath = [`${chapter.label} ${chapter.title}`.trim(), `${child.label} ${child.title}`.trim()]
      const names = book.candidates.filter(candidate => candidate.sectionPath.join(' / ') === sectionPath.join(' / '))
        .map(candidate => candidate.name)
      mapLines.push(`- ${child.label} ${child.title}（PDF 物理第 ${child.physicalStart}-${child.physicalEnd} 页）`)
      mapLines.push(...names.slice(1).map(name => `  - ${name}`))
    }
    mapLines.push('')
  }
}
await writeFile(resolve(OUTPUT_DIR, 'knowledge-point-map.md'), `${mapLines.join('\n')}\n`, 'utf8')
const bookRows = payload.books.map(book => `| ${book.fileName} | ${book.outline.length} | ${book.outline.reduce((total, chapter) => total + chapter.children.length, 0)} | ${book.candidates.length} |`).join('\n')
await writeFile(resolve(OUTPUT_DIR, 'README.md'), `# 七年级地理知识点候选\n\n- 生成时间：${payload.generatedAt}\n- 处理方式：Markdown 目录和正文短标题的确定性提取\n- 状态：待人工复核；尚未写入知识库、未生成向量、未激活\n- 主版本：不带“(1)”的上、下册 Markdown；同正文的“(1)”文件跳过\n\n| 教材 | 章节 | 目录项 | 候选知识点 |\n| --- | ---: | ---: | ---: |\n${bookRows}\n\n每条候选都保存了章节路径、原文件 SHA-256、PDF 物理页范围和原文摘录。候选名称来自教材目录项或正文短标题；它们不是经过模型归纳或人工验收后的正式知识点。\n`, 'utf8')
console.log(JSON.stringify({ output: OUTPUT_DIR, canonicalBooks: books.length, skippedDuplicateFiles: duplicates.length, candidates: payload.books.reduce((total, book) => total + book.candidates.length, 0) }, null, 2))
