import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const require = createRequire(path.join(root, 'backend/package.json'))
const C = require(path.join(root, 'scripts/textbook-upload-contract.cjs'))
const S = require(path.join(root, 'scripts/textbook-upload-server.cjs'))
const run = (command, args, options = {}) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options })

test('real PostgreSQL: failed promotion rolls back, same generation resumes, revision preserves old version and teacher edits', { timeout: 120000 }, async () => {
  const temporary = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'textbook-upload-pg-')))
  const data = path.join(temporary, 'pgdata')
  let started = false, prisma
  try {
    const port = await new Promise(resolve => { const server = net.createServer(); server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => resolve(port)) }) })
    const url = `postgresql://upload_test@127.0.0.1:${port}/textbook_upload_test`
    run('initdb', ['-D', data, '-U', 'upload_test', '--auth-local=trust', '--auth-host=trust'])
    run('pg_ctl', ['-D', data, '-l', path.join(temporary, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${port} -k ${temporary}`, '-w', 'start']); started = true
    run('createdb', ['-h', '127.0.0.1', '-p', String(port), '-U', 'upload_test', 'textbook_upload_test'])
    // Copy the schema to the private test directory so Prisma never loads project .env.
    fs.symlinkSync(path.join(root, 'backend/node_modules'), path.join(temporary, 'node_modules'), 'dir')
    const schema = path.join(temporary, 'schema.prisma')
    const clientOutput = path.join(root, 'backend/node_modules/.prisma/client')
    const schemaText = fs.readFileSync(path.join(root, 'backend/prisma/schema.prisma'), 'utf8').replace('generator client {', 'generator client {\n  output = ' + JSON.stringify(clientOutput))
    fs.writeFileSync(schema, schemaText)
    run(process.execPath, [path.join(root, 'backend/node_modules/prisma/build/index.js'), 'db', 'push', '--schema', schema, '--skip-generate'], { cwd: temporary, env: { ...process.env, DATABASE_URL: url } })
    run(process.execPath, [path.join(root, 'backend/node_modules/prisma/build/index.js'), 'generate', '--schema', schema], { cwd: temporary, env: { ...process.env, DATABASE_URL: url, PRISMA_GENERATE_SKIP_AUTOINSTALL: '1' } })
    require('ts-node').register({ project: path.join(root, 'backend/tsconfig.json'), transpileOnly: true })
    const { PrismaClient } = require('@prisma/client')
    const { DocumentVersioningService } = require(path.join(root, 'backend/src/knowledge-admin/document-versioning.service.ts'))
    const { LocalDocumentVersionSourceStorage } = require(path.join(root, 'backend/src/knowledge-admin/local-document-version-source-storage.ts'))
    prisma = new PrismaClient({ datasources: { db: { url } }, log: [] })
    await prisma.user.create({ data: { id: 1, username: 'upload-test', password: 'synthetic', name: 'Upload test' } })
    await prisma.grade.create({ data: { id: 6, code: 'grade_7', name: 'Test grade' } })
    await prisma.subject.create({ data: { id: 1, code: 'chinese', name: 'Test subject' } })
    const roots = Object.fromEntries(['sourceRoot', 'stagingRoot', 'incomingRoot'].map(name => { const dir = path.join(temporary, name); fs.mkdirSync(dir); return [name, dir] }))
    const storage = new LocalDocumentVersionSourceStorage(roots)
    const service = new DocumentVersioningService(prisma, storage)
    const ctx = { p: prisma, service, storage, cfg: { DOCUMENT_VERSION_SOURCE_INCOMING_ROOT: roots.incomingRoot }, fingerprint: 'test-runtime' }
    const source = Buffer.from('%PDF-1.7 synthetic uploader fixture'); const sourceSHA = C.hash(source)
    const batchRoot = path.join(temporary, 'batch'); fs.mkdirSync(batchRoot); fs.writeFileSync(path.join(batchRoot, 'original.pdf'), source)
    const pkg = { schema: 'textbook-maintenance-v1', sourceSHA, sourcePages: 1, sourceFileName: 'fixture.pdf', sourceSizeBytes: source.length, localBundleSHA: 'a'.repeat(64), assetInventory: [], blocks: [{ key: 'body-1', role: 'body', text: 'original body', sourceRefs: [{ sourceSHA, physicalPage: 1 }] }], entities: [], relations: [], figures: [], issues: [], chunks: [{ key: 'chunk-1', text: 'original body', blockKeys: ['body-1'], physicalPages: [1] }], directory: { book: 'Synthetic book', units: [{ unit: 1, physicalStart: 1, physicalEnd: 1 }], sections: [{ key: 'u1-s1', unit: 1, title: 'Synthetic section', physicalPageStart: 1, order: 1 }] } }
    const r = { serverBatchRoot: batchRoot, sourceSHA, packageSHA: C.hash(JSON.stringify(pkg)), sourcePages: 1, batchId: 'Synthetic-Book', candidateBatchId: 'Synthetic-Book', actorId: 1, candidateName: 'Synthetic pending book', grade: { id: 6, code: 'grade_7' }, subject: { id: 1, code: 'chinese' }, idempotencyPrefix: 'upload-test', expectedCurrentVersionRef: null }
    const promote = service.promoteDocument.bind(service); let injectFailure = true
    service.promoteDocument = (input, callback) => promote(input, async (tx, ref) => { await callback(tx, ref); if (injectFailure) { injectFailure = false; throw Error('EXPECTED_PROMOTION_ROLLBACK') } })
    await assert.rejects(S.write(ctx, r, pkg, { missingFiles: [] }), /EXPECTED_PROMOTION_ROLLBACK/)
    const building = await prisma.knowledgeDocumentVersion.findFirst()
    assert.equal(building.status, 'building'); assert.equal(await prisma.documentContent.count(), 0)
    assert.equal((await prisma.knowledgeDocument.findFirst()).currentReadyVersionId, null)
    const result = await S.write(ctx, r, pkg, { missingFiles: [] })
    assert.equal(result.versionRef, building.versionRef); assert.equal(await prisma.knowledgeDocumentVersion.count(), 1)
    assert.equal(await prisma.documentContent.count(), 1)
    const replay = await S.write(ctx, r, pkg, { missingFiles: [] }); assert.equal(replay.replayed, true)
    assert.equal(await prisma.knowledgeBase.count(), 1); assert.equal(await prisma.knowledgeDocument.count(), 1)
    const firstBody = await prisma.documentVersionBlock.findFirst({ where: { documentVersionId: building.id } })
    const revised = structuredClone(pkg); revised.blocks[0].text = revised.chunks[0].text = 'revised body'
    const second = await S.write(ctx, { ...r, packageSHA: C.hash(JSON.stringify(revised)), targetDocumentId: result.documentId, expectedCurrentVersionRef: result.versionRef }, revised, { missingFiles: [] })
    assert.notEqual(second.versionRef, result.versionRef); assert.equal(await prisma.knowledgeDocumentVersion.count(), 2)
    assert.equal((await prisma.documentVersionBlock.findUnique({ where: { id: firstBody.id } })).content, 'original body')
    const page = await prisma.documentContent.findFirst(); await prisma.documentContent.update({ where: { id: page.id }, data: { content: 'teacher edited body' } })
    await assert.rejects(S.write(ctx, { ...r, packageSHA: C.hash('third'), targetDocumentId: result.documentId, expectedCurrentVersionRef: second.versionRef }, revised, { missingFiles: [] }), /PAGE_PROJECTION_WAS_EDITED/)
    assert.equal(await prisma.knowledgeDocumentVersion.count(), 2)
    assert.equal((await prisma.documentContent.findFirst()).content, 'teacher edited body')
  } finally {
    await prisma?.$disconnect()
    if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop'])
    fs.rmSync(temporary, { recursive: true, force: true })
  }
})
