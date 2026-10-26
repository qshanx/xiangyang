import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { copyFile, mkdir, realpath, stat, unlink } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DatabaseModule } from '../database/database.module'
import { KnowledgeAdminModule } from './knowledge-admin.module'
import { VerifiedTextbookImportService } from './verified-textbook-import.service'

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: resolve(__dirname, '../../.env') }), DatabaseModule, KnowledgeAdminModule],
})
export class VerifiedTextbookImportCliModule {}

export function parseVerifiedTextbookImportArguments(values: string[]) {
  const argument = (name: string): string | undefined => {
    const prefix = `--${name}=`
    const inline = values.find(value => value.startsWith(prefix))
    if (inline) return inline.slice(prefix.length)
    const index = values.indexOf(`--${name}`)
    const separated = index === -1 ? undefined : values[index + 1]
    return separated && !separated.startsWith('--') ? separated : undefined
  }
  const knowledgeBaseId = Number(argument('knowledge-base-id'))
  const source = argument('source')
  const manifest = argument('manifest')
  const bookPackage = argument('book-package')
  const questionCards = argument('question-cards')
  if (Boolean(bookPackage) !== Boolean(questionCards)) throw new Error('--book-package 与 --question-cards 必须成对传入')
  const rawTargetDocumentId = argument('target-document-id')
  const targetDocumentId = rawTargetDocumentId === undefined ? undefined : Number(rawTargetDocumentId)
  if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !source || !manifest) {
    throw new Error('必须传入 --knowledge-base-id=<正整数>、--source=<PDF> 与 --manifest=<JSON>')
  }
  if (rawTargetDocumentId !== undefined && (!Number.isSafeInteger(targetDocumentId) || targetDocumentId! < 1)) {
    throw new Error('--target-document-id 必须是正整数')
  }
  return { knowledgeBaseId, source, manifest, ...(bookPackage ? { bookPackage, questionCards } : {}), ...(targetDocumentId === undefined ? {} : { targetDocumentId }) }
}

async function main() {
  process.chdir(resolve(__dirname, '../..'))
  const args = parseVerifiedTextbookImportArguments(process.argv.slice(2))
  const sourcePath = resolve(args.source)
  const manifestPath = resolve(args.manifest)
  const [sourceStats, manifestStats] = await Promise.all([stat(sourcePath), stat(manifestPath)])
  if (!sourceStats.isFile() || !manifestStats.isFile()) throw new Error('教材原件和清单必须都是普通文件')
  const incomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  const stagingRoot = process.env.DOCUMENT_VERSION_SOURCE_STAGING_ROOT
  const sourceRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  if (!incomingRoot || !stagingRoot || !sourceRoot) throw new Error('DOCUMENT_VERSION_SOURCE_ROOTS_REQUIRED')
  await Promise.all([mkdir(incomingRoot, { recursive: true }), mkdir(stagingRoot, { recursive: true }), mkdir(sourceRoot, { recursive: true })])
  const trustedIncomingRoot = await realpath(incomingRoot)
  const stagingRef = randomUUID()
  const stagedSourcePath = join(trustedIncomingRoot, `${stagingRef}.pdf`)
  const stagedManifestPath = join(trustedIncomingRoot, `${stagingRef}.json`)
  const copies = [{ from: sourcePath, to: stagedSourcePath }, { from: manifestPath, to: stagedManifestPath }]
  const structured: { bookPackage?: Express.Multer.File; questionCards?: Express.Multer.File } = {}
  for (const key of ['bookPackage', 'questionCards'] as const) {
    if (!args[key]) continue
    const path = resolve(args[key]!)
    const info = await stat(path)
    const limitMiB = key === 'bookPackage' ? 64 : 16
    if (!info.isFile() || info.size > limitMiB * 1024 * 1024) throw new Error(`结构化教材${key}必须为不超过 ${limitMiB}MiB 的普通文件`)
    const staged = join(trustedIncomingRoot, `${stagingRef}-${key}.json`)
    copies.push({ from: path, to: staged })
    structured[key] = { path: staged, originalname: basename(path), size: info.size } as Express.Multer.File
  }

  let app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>> | undefined
  try {
    await Promise.all(copies.map(file => copyFile(file.from, file.to)))
    app = await NestFactory.createApplicationContext(VerifiedTextbookImportCliModule, { logger: ['error', 'warn'] })
    const prisma: any = app.get('PRISMA')
    const knowledgeBase = await prisma.knowledgeBase.findUnique({
      where: { id: args.knowledgeBaseId },
      select: { id: true, createdById: true },
    })
    if (!knowledgeBase) throw new Error('知识库不存在')
    const service = app.get(VerifiedTextbookImportService)
    const result = await service.import({
      knowledgeBaseId: args.knowledgeBaseId,
      actorId: knowledgeBase.createdById,
      source: { path: stagedSourcePath, originalname: basename(sourcePath), size: sourceStats.size } as Express.Multer.File,
      manifest: { path: stagedManifestPath, originalname: basename(manifestPath), size: manifestStats.size } as Express.Multer.File,
      ...structured,
      ...(args.targetDocumentId === undefined ? {} : { targetDocumentId: args.targetDocumentId }),
    })
    process.stdout.write(`${JSON.stringify(result)}\n`)
  } finally {
    await app?.close()
    await Promise.all(copies.map(file => unlink(file.to).catch(() => undefined)))
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '教材导入失败'}\n`)
    process.exitCode = 1
  })
}
