import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { stat } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { CurriculumSourceBundleService } from '../src/knowledge-admin/curriculum-source-bundle.service'

function argument(name: string): string | undefined {
  const values = process.argv.slice(2)
  const prefix = `--${name}=`
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = values.indexOf(`--${name}`)
  const separated = index === -1 ? undefined : values[index + 1]
  return separated && !separated.startsWith('--') ? separated : undefined
}

async function main() {
  const knowledgeBaseId = Number(argument('knowledge-base-id'))
  const archivePath = resolve(argument('archive') || '')
  if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !argument('archive')) {
    throw new Error('必须传入 --knowledge-base-id=<正整数> 与 --archive=<ZIP 文件>')
  }

  const archive = await stat(archivePath)
  if (!archive.isFile()) throw new Error('archive 必须是普通文件')

  const prisma = new PrismaClient()
  try {
    const knowledgeBase = await prisma.knowledgeBase.findUnique({
      where: { id: knowledgeBaseId },
      select: { id: true, createdById: true },
    })
    if (!knowledgeBase) throw new Error('知识库不存在')

    const service = new CurriculumSourceBundleService(prisma as any)
    const result = await service.retain({
      knowledgeBaseId,
      actorId: knowledgeBase.createdById,
      archive: { path: archivePath, originalname: basename(archivePath), size: archive.size },
    })
    process.stdout.write(`${JSON.stringify(result)}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '资料归档失败'}\n`)
    process.exitCode = 1
  })
}
