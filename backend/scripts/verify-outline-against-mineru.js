const { createHash } = require('node:crypto')
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { dirname, extname, resolve } = require('node:path')

function argument(name) {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

function normalize(value) {
  return String(value || '')
    .replace(/<[^>]+>/g, '')
    .replace(/\\\*/g, '*')
    .replace(/[\s　#`_[\]{}()（）【】《》，,。.·•—–_:：/\\]/g, '')
    .toLocaleLowerCase('zh-CN')
}

function cleanMarkdown(markdown) {
  return markdown
    .replace(/^!\[[^\]]*\]\([^\n]+\)\s*$/gm, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\\\*/g, '*')
    .replace(/^[#>]+\s*/gm, '')
}

function parentNeedles(outline) {
  const full = normalize(`${outline.chapterLabel}${outline.chapterTitle}`)
  const label = normalize(outline.chapterLabel)
  return [...new Set([full, label].filter(Boolean))]
}

function sectionNeedles(section) {
  const number = normalize(section.sectionNo)
  const title = normalize(section.sectionTitle)
  const shortTitle = normalize(String(section.sectionTitle || '').split('/')[0])
  return [...new Set([
    `${number}${title}`,
    `${number.replace('*', '')}${title}`,
    title,
    shortTitle,
  ].filter(value => value.length >= 2))]
}

function findNeedle(text, needles, start, end = text.length) {
  let best
  for (const needle of needles) {
    const index = text.indexOf(needle, start)
    if (index < 0 || index >= end) continue
    if (!best || index < best.index || (index === best.index && needle.length > best.needle.length)) {
      best = { index, needle }
    }
  }
  return best
}

function extractPrintedPage(compactToc, match) {
  const tail = compactToc.slice(match.index + match.needle.length, match.index + match.needle.length + 6)
  const pageMatch = tail.match(/^(\d{1,3})/)
  return pageMatch ? Number(pageMatch[1]) : undefined
}

function tocCompact(markdown, firstOutline) {
  const cleaned = cleanMarkdown(markdown)
  const tocMarker = cleaned.search(/目\s*录|contents/i)
  if (tocMarker < 0) return { compact: '', issue: 'MINERU_TOC_MARKER_MISSING' }
  const afterMarker = cleaned.slice(tocMarker)
  const compact = normalize(afterMarker)
  const firstNeedle = parentNeedles(firstOutline)[0]
  const first = compact.indexOf(firstNeedle)
  if (first < 0) return { compact, issue: 'MINERU_FIRST_PARENT_MISSING' }
  const second = compact.indexOf(firstNeedle, first + firstNeedle.length)
  return { compact: second > first ? compact.slice(0, second) : compact }
}

function main() {
  const candidateReportPath = resolve(argument('candidate-report') || '')
  const mineruManifestPath = resolve(argument('mineru-manifest') || '')
  const mineruOutputDir = resolve(argument('mineru-output') || '')
  const outputPath = resolve(argument('output') || 'reports/mineru-staging/outline-mineru-verification.json')
  if (![candidateReportPath, mineruManifestPath, mineruOutputDir].every(existsSync)) {
    throw new Error('必须传入存在的 --candidate-report、--mineru-manifest 和 --mineru-output')
  }

  const candidateReport = JSON.parse(readFileSync(candidateReportPath, 'utf8'))
  const mineruManifest = JSON.parse(readFileSync(mineruManifestPath, 'utf8'))
  const requestedIds = argument('document-ids')
    ? new Set(argument('document-ids').split(',').map(value => Number(value.trim())))
    : null
  const results = []

  for (const candidate of candidateReport.results) {
    if (requestedIds && !requestedIds.has(candidate.documentId)) continue
    const source = mineruManifest.sources.find(item => item.documentIds.includes(candidate.documentId))
    if (!source || source.status !== 'READY') {
      results.push({ documentId: candidate.documentId, status: 'REJECTED', issues: ['MINERU_SOURCE_MISSING'] })
      continue
    }
    const stagedBase = source.stagedFileName.slice(0, -extname(source.stagedFileName).length)
    const markdownPath = ['auto', 'txt'].map(method =>
      resolve(mineruOutputDir, stagedBase, method, `${stagedBase}.md`),
    ).find(existsSync)
    if (!markdownPath) {
      results.push({ documentId: candidate.documentId, status: 'PENDING', issues: ['MINERU_OUTPUT_PENDING'] })
      continue
    }

    const markdown = readFileSync(markdownPath, 'utf8')
    const toc = tocCompact(markdown, candidate.outlineSummary[0])
    const issues = toc.issue ? [toc.issue] : []
    const parentMatches = []
    let cursor = 0
    for (const outline of candidate.outlineSummary) {
      const match = findNeedle(toc.compact, parentNeedles(outline), cursor)
      if (!match) {
        issues.push(`MINERU_PARENT_MISSING:${outline.chapterLabel} ${outline.chapterTitle}`.trim())
        parentMatches.push(undefined)
        continue
      }
      parentMatches.push(match)
      cursor = match.index + match.needle.length
    }

    const nodeChecks = []
    const pageOffsets = []
    for (let outlineIndex = 0; outlineIndex < candidate.outlineSummary.length; outlineIndex++) {
      const outline = candidate.outlineSummary[outlineIndex]
      const parentMatch = parentMatches[outlineIndex]
      const nextParent = parentMatches[outlineIndex + 1]
      if (!parentMatch) continue
      let sectionCursor = parentMatch.index + parentMatch.needle.length
      const segmentEnd = nextParent?.index ?? toc.compact.length
      for (const section of outline.sections) {
        const match = findNeedle(toc.compact, sectionNeedles(section), sectionCursor, segmentEnd)
        if (!match) {
          issues.push(`MINERU_SECTION_MISSING:${outline.chapterLabel}/${section.sectionNo} ${section.sectionTitle}`)
          nodeChecks.push({
            chapterLabel: outline.chapterLabel,
            sectionNo: section.sectionNo,
            sectionTitle: section.sectionTitle,
            status: 'MISSING',
          })
          continue
        }
        const printedPage = extractPrintedPage(toc.compact, match)
        if (printedPage !== undefined && Number.isInteger(section.pageNumber)) {
          pageOffsets.push(section.pageNumber - printedPage)
        }
        nodeChecks.push({
          chapterLabel: outline.chapterLabel,
          sectionNo: section.sectionNo,
          sectionTitle: section.sectionTitle,
          status: 'MATCHED',
          printedPage,
          physicalPage: section.pageNumber,
        })
        sectionCursor = match.index + match.needle.length
      }
    }

    const offsetCounts = new Map()
    for (const offset of pageOffsets) offsetCounts.set(offset, (offsetCounts.get(offset) || 0) + 1)
    const offsetEntries = [...offsetCounts.entries()].sort((left, right) => right[1] - left[1])
    if (offsetEntries.length > 1) {
      issues.push(`MINERU_PHYSICAL_PAGE_OFFSET_MIXED:${offsetEntries.map(item => item.join('x')).join(',')}`)
    }
    if (pageOffsets.length < 2) issues.push('MINERU_PHYSICAL_PAGE_EVIDENCE_INSUFFICIENT')

    results.push({
      documentId: candidate.documentId,
      fileName: candidate.fileName,
      fileHash: candidate.fileHash,
      candidateHash: candidate.candidateHash,
      status: issues.length === 0 ? 'ACCEPTED' : 'REJECTED',
      parser: { name: 'MinerU', version: '3.4.4', backend: 'pipeline', pages: '1-12' },
      markdownPath,
      markdownSha256: createHash('sha256').update(markdown).digest('hex'),
      outlineCount: candidate.outlineCount,
      sectionCount: candidate.sectionCount,
      matchedSectionCount: nodeChecks.filter(item => item.status === 'MATCHED').length,
      pageOffset: offsetEntries[0]?.[0],
      pageOffsetEvidenceCount: offsetEntries[0]?.[1] || 0,
      issues,
      nodeChecks,
    })
  }

  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    candidateReport: candidateReportPath,
    mineruManifest: mineruManifestPath,
    mineruOutputDir,
    summary: {
      total: results.length,
      accepted: results.filter(result => result.status === 'ACCEPTED').length,
      pending: results.filter(result => result.status === 'PENDING').length,
      rejected: results.filter(result => result.status === 'REJECTED').length,
    },
    results,
  }
  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ outputPath, summary: report.summary }, null, 2))
}

try {
  main()
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
