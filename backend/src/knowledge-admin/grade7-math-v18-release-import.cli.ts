import { NestFactory } from '@nestjs/core'
import { createHash, randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { lstat, readFile, realpath, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { VerifiedTextbookImportCliModule } from './verified-textbook-import.cli'
import { VerifiedTextbookImportService } from './verified-textbook-import.service'
import { DOCUMENT_VERSION_SOURCE_STORAGE, type DocumentVersionSourceStorage } from './document-versioning.ports'
import { readStructuredTextbookPackageV3 } from './structured-textbook-package-v3'

// One approved content revision, not a general privileged command runner.
export const GRADE7_V18_REQUEST = {
  ref: 'grade7-math-v18-01571307b989', knowledgeBaseId: 63,
  sourceSha256: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea', sourceBytes: 156873941,
  files: {
    'import-manifest.json': { sha256: 'bed43a123cc5c9740a155f888d5200b4cf7ad48decede5f000e709243388c39a', bytes: 394880 },
    'book-package.v3.json': { sha256: '01571307b989fd31420cb4b5975e3eb3b5381434d562dfd98fc2271ec6592696', bytes: 11840425 },
    'question-cards.v3.json': { sha256: '631b0ef7f0a5957fc409a10852452c2b5e0e6262ab4486fd17b632e30f76a810', bytes: 1729127 },
  },
} as const
function fail(code: string): never { throw new Error(`GRADE7_V18_${code}`) }
export function checkPinnedBytes(bytes: Buffer, expected: { sha256: string; bytes: number }) {
  if (bytes.length !== expected.bytes || createHash('sha256').update(bytes).digest('hex') !== expected.sha256) fail('INPUT_HASH_MISMATCH')
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical((value as any)[key])}`).join(',')}}`
  return JSON.stringify(value) ?? 'null'
}
export function checkV18Readback(expected: Awaited<ReturnType<typeof readStructuredTextbookPackageV3>>, rows: any[], manifest: any) {
  const types = new Set(expected.contents.map(content => content.type))
  const entities = rows.filter(row => types.has(row.contentType))
  const actual = new Map(entities.map(row => [row.metadata?.textbookBlockKey, row]))
  if (entities.length !== expected.contents.length || actual.size !== expected.contents.length) fail('CONTENT_SET_MISMATCH')
  for (const content of expected.contents) {
    const row = actual.get(content.metadata!.textbookBlockKey)
    if (!row || row.contentType !== content.type || row.content !== content.content || (row.pageNumber ?? null) !== (content.pageNumber ?? null)
      || canonical(row.metadata) !== canonical(JSON.parse(JSON.stringify(content.metadata)))) fail('CONTENT_READBACK_MISMATCH')
  }
  const expectedManifest = expected.artifactMetadata.structuredTextbook
  const persistedManifest = { ...expectedManifest, figures: expectedManifest.figures.map((figure, index) => {
    const box = figure.normalizedLTRB
    const actualBox = manifest?.structuredTextbook?.figures?.[index]?.normalizedLTRB
    // Prisma's JSON parameter serialization can remove a floating-point tail.
    // Only page-normalized crop coordinates allow this subpixel machine error.
    if (!Array.isArray(box) || box.length !== 4 || !Array.isArray(actualBox) || actualBox.length !== 4) return figure
    const sameCrop = box.every((value, coordinate) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
      && typeof actualBox[coordinate] === 'number' && Number.isFinite(actualBox[coordinate]) && actualBox[coordinate] >= 0 && actualBox[coordinate] <= 1
      && Math.abs(value - actualBox[coordinate]) <= Number.EPSILON)
    return sameCrop ? { ...figure, normalizedLTRB: actualBox } : figure
  }) }
  if (canonical(manifest?.structuredTextbook) !== canonical(persistedManifest)) fail('MANIFEST_READBACK_MISMATCH')
}

async function main() {
  const [backupPath, parent] = process.argv.slice(2)
  if (process.argv.length !== 4 || !backupPath || !parent) fail('ARGUMENTS')
  const root = join(resolve(parent), GRADE7_V18_REQUEST.ref)
  const rootInfo = await lstat(root).catch(() => undefined)
  if (!rootInfo) { process.stdout.write('{"status":"not_staged"}\n'); return }
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || await realpath(root) !== root) fail('INGRESS_ROOT')
  const backup = await lstat(backupPath)
  const backupRoot = await realpath('/data/xiangyang-backups')
  const backupRelative = relative(backupRoot, await realpath(backupPath))
  if (!backup.isFile() || backup.isSymbolicLink() || backup.size < 1 || basename(backupPath) !== 'database.dump'
    || backupRelative.startsWith('..') || resolve(backupPath) === backupRoot) fail('BACKUP_REQUIRED')

  const buffers = new Map<string, Buffer>()
  for (const [name, descriptor] of Object.entries(GRADE7_V18_REQUEST.files)) {
    const file = join(root, name); const info = await lstat(file)
    if (!info.isFile() || info.isSymbolicLink() || info.size !== descriptor.bytes) fail('INPUT_FILE')
    const bytes = await readFile(file); checkPinnedBytes(bytes, descriptor); buffers.set(name, bytes)
  }
  process.chdir(resolve(__dirname, '../..'))
  const app = await NestFactory.createApplicationContext(VerifiedTextbookImportCliModule, { logger: false, abortOnError: false })
  const cleanup: string[] = []
  try {
    const prisma: any = app.get('PRISMA')
    const [identity] = await prisma.$queryRawUnsafe('SELECT current_database() AS database, current_user AS username')
    if (identity.database !== 'xiangyang_db' || identity.username !== 'xiangyang_db') fail('DATABASE_IDENTITY')
    const kb = await prisma.knowledgeBase.findUnique({ where: { id: GRADE7_V18_REQUEST.knowledgeBaseId }, include: { grade: true, subject: true, documents: true } })
    if (!kb || !/七年级/.test(kb.grade?.name || '') || !/数学/.test(kb.subject?.name || '')) fail('TEXTBOOK_IDENTITY')
    const previousIds = kb.documents.map((doc: any) => doc.currentReadyVersionId).filter((id: number | null) => id !== null)
    const previousVersions = await prisma.knowledgeDocumentVersion.findMany({ where: { id: { in: previousIds } }, orderBy: { id: 'asc' },
      select: { id: true, versionRef: true, status: true, sourceFileHash: true, structureContentHash: true } })
    await writeFile(join(dirname(backupPath), 'grade7-math-v18-before.json'), JSON.stringify({ knowledgeBaseId: kb.id,
      documents: kb.documents.map((doc: any) => ({ id: doc.id, fileHash: doc.fileHash, currentReadyVersionId: doc.currentReadyVersionId })), previousVersions }, null, 2), { mode: 0o600 })
    const incoming = await realpath(process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT || '')
    const stageRef = randomUUID()
    const staged = new Map<string, { path: string; originalname: string; size: number }>()
    for (const [name, bytes] of buffers) {
      const path = join(incoming, `${stageRef}-${name}`); cleanup.push(path)
      await writeFile(path, bytes, { flag: 'wx', mode: 0o600 }); staged.set(name, { path, originalname: name, size: bytes.length })
    }
    const manifest = JSON.parse(buffers.get('import-manifest.json')!.toString('utf8'))
    const expected = await readStructuredTextbookPackageV3({ bookPackagePath: staged.get('book-package.v3.json')!.path,
      questionCardsPath: staged.get('question-cards.v3.json')!.path, source: manifest.source, pageTexts: manifest.pages.map((page: any) => page.text), reviewedOutline: manifest.outline })
    // Filter before loading the image-bearing manifest. A historical replay
    // must still resolve after many later generations, without reading them.
    let version = await prisma.knowledgeDocumentVersion.findFirst({ where: {
      document: { knowledgeBaseId: kb.id }, sourceFileHash: GRADE7_V18_REQUEST.sourceSha256, status: 'ready',
      AND: [
        { artifactManifest: { path: ['structuredTextbook', 'packageSha256'], equals: GRADE7_V18_REQUEST.files['book-package.v3.json'].sha256 } },
        { artifactManifest: { path: ['structuredTextbook', 'questionCardsSha256'], equals: GRADE7_V18_REQUEST.files['question-cards.v3.json'].sha256 } },
      ],
    }, orderBy: { id: 'desc' } })
    const replayed = Boolean(version)
    if (!version) {
      const matches = kb.documents.filter((doc: any) => doc.fileHash === GRADE7_V18_REQUEST.sourceSha256)
      if (matches.length > 1) fail('AMBIGUOUS_TARGET')
      const sourcePath = join(incoming, `${stageRef}-source.pdf`); cleanup.push(sourcePath)
      const storage = app.get<DocumentVersionSourceStorage>(DOCUMENT_VERSION_SOURCE_STORAGE)
      const source = await storage.openImmutableRead(`sha256/6e/${GRADE7_V18_REQUEST.sourceSha256}`)
      if (source.sizeBytes !== GRADE7_V18_REQUEST.sourceBytes) fail('SOURCE_SIZE')
      const digest = createHash('sha256'); let size = 0
      const check = new Transform({ transform(chunk, _encoding, callback) { size += chunk.length; digest.update(chunk); callback(null, chunk) } })
      await pipeline(source.stream, check, createWriteStream(sourcePath, { flags: 'wx', mode: 0o600 }))
      if (size !== GRADE7_V18_REQUEST.sourceBytes || digest.digest('hex') !== GRADE7_V18_REQUEST.sourceSha256) fail('SOURCE_HASH')
      const result = await app.get(VerifiedTextbookImportService).import({ knowledgeBaseId: kb.id, actorId: kb.createdById,
        source: { path: sourcePath, originalname: '七年级上册数学鲁教版五四学制.pdf', size } as Express.Multer.File,
        manifest: staged.get('import-manifest.json') as Express.Multer.File,
        bookPackage: staged.get('book-package.v3.json') as Express.Multer.File, questionCards: staged.get('question-cards.v3.json') as Express.Multer.File,
        ...(matches[0] ? { targetDocumentId: matches[0].id } : {}) })
      if (result.status !== 'ready' || !result.versionRef) fail('IMPORT_NOT_READY')
      version = await prisma.knowledgeDocumentVersion.findUnique({ where: { versionRef: result.versionRef } })
    }
    if (!version) fail('VERSION_MISSING')
    const rows = await prisma.documentVersionContent.findMany({ where: { documentVersionId: version.id }, orderBy: { sortOrder: 'asc' } })
    checkV18Readback(expected, rows, version.artifactManifest)
    const pages = new Map<number, string>()
    for (const row of rows.filter((row: any) => row.contentType === 'PAGE' && row.metadata?.sourceOnly === true)) {
      pages.set(row.pageNumber, (pages.get(row.pageNumber) || '') + row.content)
    }
    if (pages.size !== manifest.pages.length || manifest.pages.some((page: any) => pages.get(page.pageNumber) !== page.text)) fail('PAGE_READBACK_MISMATCH')
    const current = await prisma.knowledgeDocument.findUnique({ where: { id: version.documentId }, select: { currentReadyVersionId: true } })
    if (!replayed && current.currentReadyVersionId !== version.id) fail('READY_POINTER_MISMATCH')
    const retained = await prisma.knowledgeDocumentVersion.findMany({ where: { id: { in: previousIds } }, orderBy: { id: 'asc' },
      select: { id: true, versionRef: true, status: true, sourceFileHash: true, structureContentHash: true } })
    if (canonical(retained) !== canonical(previousVersions)) fail('PREVIOUS_VERSIONS_CHANGED')
    const receipt = { status: 'verified', replayed, current: current.currentReadyVersionId === version.id, knowledgeBaseId: kb.id,
      documentId: version.documentId, versionRef: version.versionRef, counts: expected.artifactMetadata.structuredTextbook.counts,
      previousVersionsPreserved: true, humanApproved: false, studentAiCoachValidated: false, checkedAt: new Date().toISOString() }
    const receiptPath = join(incoming, `${GRADE7_V18_REQUEST.ref}-receipt.json`)
    await writeFile(receiptPath, JSON.stringify(receipt, null, 2), { mode: 0o600 })
    process.stdout.write(`${JSON.stringify(receipt)}\n`)
  } finally {
    try { await app.close() } finally { await Promise.all(cleanup.map(path => unlink(path).catch(() => undefined))) }
  }
}
if (require.main === module) main().catch(error => {
  const code = /^GRADE7_V18_[A-Z_]+$/.test(error?.message || '') ? error.message : 'GRADE7_V18_IMPORT_FAILED'
  process.stderr.write(`${JSON.stringify({ status: 'failed', code })}\n`); process.exitCode = 1
})
