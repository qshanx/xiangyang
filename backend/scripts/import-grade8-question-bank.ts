import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { basename, extname, join, relative, resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { canonicalReviewedQuestionContentHash } from '../src/learning-core/content/implementation/reviewed-question-content'

type Option = { label: string; content: string; isCorrect: number; sortOrder: number }
type Candidate = {
  sourcePath: string
  sourceHash: string
  number: number
  type: 'single_choice' | 'multiple_choice' | 'fill_blank'
  title: string
  importedHtml: string
  analysis: string
  answer: string
  options: Option[]
  topic: string | null
  assets: string[]
}

type Paragraph = { html: string; text: string }

function argument(name: string) {
  const values = process.argv.slice(2)
  const prefix = `--${name}=`
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = values.indexOf(`--${name}`)
  const value = index === -1 ? undefined : values[index + 1]
  return value && !value.startsWith('--') ? value : undefined
}

function requiredPositive(name: string) {
  const value = argument(name)
  if (!value || !/^[1-9]\d*$/.test(value)) throw new Error(`${name.toUpperCase().replaceAll('-', '_')}_REQUIRED`)
  return Number(value)
}

function sha256(value: string | Buffer) { return createHash('sha256').update(value).digest('hex') }

function toText(html: string) {
  return html
    .replace(/<img\b[^>]*>/gi, ' [公式图片] ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function paragraphs(html: string): Paragraph[] {
  return [...html.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/gi)]
    .map(match => ({ html: match[0], text: toText(match[0]) }))
    .filter(item => item.text)
}

function safeHtml(source: string, publicAsset: (original: string) => string) {
  return source
    .replace(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/gi, (_match, raw: string) => `<img src="${publicAsset(decodeURIComponent(raw))}" alt="题目数学表达式" loading="lazy">`)
    .replace(/<br\s*\/?>/gi, '<br>')
    .replace(/<(?!\/?(?:p|img|br)\b)[^>]+>/gi, '')
}

function imageSources(html: string) {
  return [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)].map(match => decodeURIComponent(match[1]))
}

function sourceTopic(path: string) {
  if (path.includes('因式分解')) return '因式分解'
  if (path.includes('分式方程')) return '分式方程'
  if (path.includes('分式')) return '分式'
  if (path.includes('方差')) return '方差'
  if (path.includes('平均数') || path.includes('众数') || path.includes('中位数') || path.includes('数据的分析')) return '平均数'
  if (path.includes('旋转')) return '旋转'
  if (path.includes('平移')) return '平移'
  if (path.includes('三角形中位线')) return '中位线'
  if (path.includes('多边形')) return '多边形'
  if (path.includes('平行四边形')) return '平行四边形'
  return null
}

function parseOptions(text: string, answer: string): Option[] {
  const matches = [...text.matchAll(/(?:^|\s)([A-D])\s*[．.、:：]\s*([\s\S]*?)(?=(?:\s+[A-D]\s*[．.、:：])|$)/g)]
  const labels = new Set<string>()
  const answers = new Set(answer.match(/[A-D]/g) || [])
  return matches.flatMap(match => {
    const label = match[1]
    const content = match[2].trim()
    if (!content || labels.has(label)) return []
    labels.add(label)
    return [{ label, content, isCorrect: answers.has(label) ? 1 : 0, sortOrder: labels.size - 1 }]
  })
}

function answerType(answer: string, options: Option[]): Candidate['type'] {
  const labels = [...new Set(answer.match(/[A-D]/g) || [])]
  if (options.length >= 2 && labels.length === 1) return 'single_choice'
  if (options.length >= 2 && labels.length > 1) return 'multiple_choice'
  return 'fill_blank'
}

function readCandidates(html: string, sourcePath: string, sourceHash: string): { candidates: Candidate[]; rejected: number } {
  const items: Paragraph[][] = []
  let current: Paragraph[] | undefined
  for (const paragraph of paragraphs(html)) {
    if (/^\d+\s*[．.、]/.test(paragraph.text)) {
      if (current) items.push(current)
      current = [paragraph]
    } else if (current) current.push(paragraph)
  }
  if (current) items.push(current)

  let rejected = 0
  const candidates = items.flatMap(blocks => {
    const answerIndex = blocks.findIndex(block => /【答案】/.test(block.text))
    if (answerIndex < 0) { rejected++; return [] }
    const answer = blocks[answerIndex].text.replace(/^.*?【答案】\s*/u, '').trim()
    const questionBlocks = blocks.slice(0, answerIndex)
    const analysis = blocks.slice(answerIndex + 1).map(block => block.text).join('\n').trim()
    const questionHtml = questionBlocks.map(block => block.html).join('')
    const title = toText(questionHtml).slice(0, 20_000)
    const number = Number(questionBlocks[0]?.text.match(/^(\d+)\s*[．.、]/)?.[1])
    const options = parseOptions(questionBlocks.map(block => block.text).join(' '), answer)
    const type = answerType(answer, options)
    const ready = Boolean(number && answer && title && analysis && (type === 'fill_blank' || (options.length >= 2 && options.some(option => option.isCorrect === 1))))
    if (!ready) { rejected++; return [] }
    return [{ sourcePath, sourceHash, number, type, title, importedHtml: questionHtml, analysis, answer, options, topic: sourceTopic(sourcePath), assets: [...new Set(imageSources(questionHtml))] }]
  })
  return { candidates, rejected }
}

function teacherDocuments(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const path = join(root, entry.name)
    if (entry.isDirectory()) return teacherDocuments(path)
    return (entry.isFile() || entry.isSymbolicLink()) && /教师版.*\.docx$/u.test(entry.name) ? [path] : []
  }).sort((left, right) => left.localeCompare(right, 'zh-CN'))
}

function convert(source: string, destination: string, office: string) {
  const result = spawnSync(office, ['--headless', '--convert-to', 'html', '--outdir', destination, source], { encoding: 'utf8', timeout: 120_000, killSignal: 'SIGTERM' })
  if ((result.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT') throw new Error(`OFFICE_CONVERSION_TIMEOUT:${basename(source)}`)
  if (result.status !== 0) throw new Error(`OFFICE_CONVERSION_FAILED:${basename(source)}`)
  const html = join(destination, `${basename(source, extname(source))}.html`)
  if (!existsSync(html)) throw new Error(`OFFICE_HTML_MISSING:${basename(source)}`)
  return html
}

function assetName(file: string) { return `${sha256(readFileSync(file)).slice(0, 24)}${extname(file).toLowerCase()}` }

async function main() {
  const sourceRoot = argument('source-root')
  const office = argument('soffice-bin')
  const publicUploadRoot = argument('public-upload-root')
  const execute = process.argv.includes('--execute')
  const publish = process.argv.includes('--publish-validated')
  const courseId = requiredPositive('course-id')
  const actorId = requiredPositive('actor-id')
  if (!sourceRoot || !existsSync(sourceRoot)) throw new Error('SOURCE_ROOT_REQUIRED')
  if (!office || !existsSync(office)) throw new Error('SOFFICE_BIN_REQUIRED')
  if (execute && (!publicUploadRoot || !resolve(publicUploadRoot).startsWith('/'))) throw new Error('PUBLIC_UPLOAD_ROOT_REQUIRED')
  if (execute && process.env.GRADE8_QUESTION_IMPORT_ENABLED !== 'true') throw new Error('GRADE8_QUESTION_IMPORT_DISABLED')
  if (publish && !execute) throw new Error('PUBLISH_REQUIRES_EXECUTE')
  if (publish && process.env.GRADE8_QUESTION_IMPORT_PUBLISH_ENABLED !== 'true') throw new Error('GRADE8_QUESTION_IMPORT_PUBLISH_DISABLED')

  const root = resolve(sourceRoot)
  const staging = mkdtempSync(join(tmpdir(), 'grade8-question-import-'))
  try {
    const candidates: Candidate[] = []
    const failures: string[] = []
    let rejected = 0
    for (const source of teacherDocuments(root)) {
      try {
        const sourceHash = sha256(readFileSync(source))
        const output = join(staging, sourceHash)
        mkdirSync(output, { recursive: true })
        const parsed = readCandidates(readFileSync(convert(source, output, office), 'utf8'), source, sourceHash)
        candidates.push(...parsed.candidates)
        rejected += parsed.rejected
      } catch (error) {
        failures.push(`${relative(root, source)}:${error instanceof Error ? error.message : 'PARSE_FAILED'}`)
      }
    }
    const baseReport = {
      mode: execute ? 'execute' : 'dry_run', courseId, selectedDocuments: teacherDocuments(root).length,
      candidates: candidates.length, rejected, failures, typeCounts: Object.fromEntries(['single_choice', 'multiple_choice', 'fill_blank'].map(type => [type, candidates.filter(item => item.type === type).length])),
      topicCounts: Object.fromEntries([...new Set(candidates.map(item => item.topic || 'unmapped'))].sort().map(topic => [topic, candidates.filter(item => (item.topic || 'unmapped') === topic).length])),
    }
    if (!execute) { process.stdout.write(`${JSON.stringify(baseReport, null, 2)}\n`); return }

    const prisma = new PrismaClient()
    try {
      const result = await prisma.$transaction(async tx => {
        const course = await tx.course.findUnique({ where: { id: courseId }, select: { id: true, gradeId: true, subjectId: true } })
        const actor = await tx.user.findUnique({ where: { id: actorId }, select: { id: true, status: true } })
        if (!course) throw new Error('COURSE_NOT_FOUND')
        if (!actor || actor.status !== 1) throw new Error('ACTIVE_ACTOR_REQUIRED')
        const bank = await tx.questionBank.upsert({ where: { courseId }, update: {}, create: { courseId, gradeId: course.gradeId, subjectId: course.subjectId, name: '八年级数学·鲁教版五四制 课程题库', status: 1, createdById: actorId } })
        const points = await tx.knowledgePoint.findMany({ where: { chapter: { courseId } }, select: { id: true, name: true, chapterId: true } })
        const placementFor = (topic: string | null) => topic ? points.find(point => point.name.includes(topic) || topic.includes(point.name)) : undefined
        let created = 0; let existing = 0; let published = 0; let unplaced = 0
        for (const candidate of candidates) {
          const sourceRef = `grade8-import:${candidate.sourceHash}:question:${candidate.number}`
          if (await tx.question.findFirst({ where: { sourceRef }, select: { id: true } })) { existing++; continue }
          const placement = placementFor(candidate.topic)
          if (!placement) { unplaced++; continue }
          const assetDirectory = join(resolve(publicUploadRoot as string), 'question-import', candidate.sourceHash)
          mkdirSync(assetDirectory, { recursive: true })
          const assetUrls = new Map<string, string>()
          for (const asset of candidate.assets) {
            const file = join(staging, candidate.sourceHash, asset)
            if (!existsSync(file)) throw new Error(`QUESTION_ASSET_MISSING:${sourceRef}`)
            const url = `/uploads/question-import/${candidate.sourceHash}/${assetName(file)}`
            copyFileSync(file, join(resolve(publicUploadRoot as string), url.replace(/^\/uploads\//, '')))
            assetUrls.set(asset, url)
          }
          const state = publish ? 'approved' : 'pending_review'
          const authoringState = publish ? 'published_ready' : 'draft'
          const content = { format: 'source_html_v1', importedHtml: safeHtml(candidate.importedHtml, asset => assetUrls.get(asset) || asset), sourceFile: basename(candidate.sourcePath), sourcePath: relative(root, candidate.sourcePath), sourceHash: candidate.sourceHash, questionNumber: candidate.number }
          const hash = canonicalReviewedQuestionContentHash({ type: candidate.type, title: candidate.title, correctAnswer: candidate.answer, analysis: candidate.analysis, difficulty: 1, chapterId: placement.chapterId, knowledgePointId: placement.id, origin: 'source_import', sourceLabel: relative(root, candidate.sourcePath), options: candidate.options })
          const question = await tx.question.create({ data: { questionBankId: bank.id, type: candidate.type, title: candidate.title, content, analysis: candidate.analysis, correctAnswer: candidate.answer, difficulty: 1, status: publish ? 1 : 0, origin: 'source_import', sourceRef, sourceLabel: relative(root, candidate.sourcePath).slice(0, 200), reviewStatus: state, reviewedById: publish ? actorId : null, reviewedAt: publish ? new Date() : null, reviewVersion: publish ? 1 : 0, contentHash: hash, authoringState, contentVersion: 1, placementVersion: 1, chapterId: placement.chapterId, knowledgePointId: placement.id, gradeId: course.gradeId, subjectId: course.subjectId, createdById: actorId } })
          if (candidate.options.length) await tx.questionOption.createMany({ data: candidate.options.map(option => ({ ...option, questionId: question.id })) })
          await tx.questionKnowledgePoint.create({ data: { questionId: question.id, knowledgePointId: placement.id } })
          if (publish) await tx.questionReviewEvent.create({ data: { questionId: question.id, fromStatus: 'pending_review', toStatus: 'approved', contentHash: hash, reviewVersion: 1, adminRef: `import:${candidate.sourceHash.slice(0, 32)}`, adminId: actorId, reason: '结构校验通过的 Word 批量导入', idempotencyKey: sourceRef, commandHash: sha256(`publish:${sourceRef}:${hash}`) } })
          created++; if (publish) published++
        }
        await tx.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: await tx.question.count({ where: { questionBankId: bank.id } }) } })
        return { questionBankId: bank.id, created, existing, published, unplaced }
      }, { timeout: 120_000 })
      process.stdout.write(`${JSON.stringify({ ...baseReport, result }, null, 2)}\n`)
    } finally { await prisma.$disconnect() }
  } finally { rmSync(staging, { recursive: true, force: true }) }
}

void main().catch(error => { process.stderr.write(`${error instanceof Error ? error.message : 'GRADE8_QUESTION_IMPORT_FAILED'}\n`); process.exitCode = 1 })
