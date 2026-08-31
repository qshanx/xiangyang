import { existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { ChatTextbookKnowledgePointCandidateGenerator } from '../src/courses-admin/chat-textbook-knowledge-point-candidate-generator'
import { PrismaVersionedLessonKnowledgePointCandidateEvidenceReader } from '../src/courses-admin/prisma-versioned-lesson-knowledge-point-candidate-evidence-reader'
import { TextbookKnowledgePointCandidateSupply } from '../src/courses-admin/textbook-knowledge-point-candidate-supply'

type CandidateArguments = { lessonId?: string; modelAlias?: string; outputFile?: string }

function argument(name: string): string | undefined {
  const values = process.argv.slice(2)
  const prefix = `--${name}=`
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = values.indexOf(`--${name}`)
  const separated = index === -1 ? undefined : values[index + 1]
  return separated && !separated.startsWith('--') ? separated : undefined
}

export function assertTextbookKnowledgePointCandidateGenerationGate(input: CandidateArguments, environment: Record<string, string | undefined> = process.env) {
  if (environment.TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_ENABLED !== 'true') throw new Error('TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_DISABLED')
  if (!/^[1-9]\d*$/.test(String(input.lessonId || ''))
    || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(String(input.modelAlias || ''))
    || typeof input.outputFile !== 'string' || !input.outputFile.trim()) {
    throw new Error('TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_ARGUMENT_INVALID')
  }
}

export async function generateTextbookKnowledgePointCandidates(input: Required<CandidateArguments>) {
  assertTextbookKnowledgePointCandidateGenerationGate(input)
  const outputFile = resolve(input.outputFile)
  if (existsSync(outputFile)) throw new Error('TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_OUTPUT_EXISTS')
  const prisma = new PrismaClient()
  try {
    const service = new TextbookKnowledgePointCandidateSupply(
      new PrismaVersionedLessonKnowledgePointCandidateEvidenceReader(prisma as any),
      new ChatTextbookKnowledgePointCandidateGenerator(new HttpChatCompletionAdapter({
        baseUrl: process.env.FOREIGN_AI_GATEWAY_URL,
        accessSecret: process.env.AI_GATEWAY_SECRET,
        timeoutMs: Number(process.env.AI_GATEWAY_REQUEST_TIMEOUT_MS) || 45000,
      }), input.modelAlias),
    )
    const result = await service.generate({ lessonRef: `lesson:${input.lessonId}` })
    if (result.status !== 'ready') throw new Error(result.code)
    writeFileSync(outputFile, `${JSON.stringify(result.manifest, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' })
    process.stdout.write(`${JSON.stringify({ outputFile, lessonRef: result.manifest.lessonRef, entryCount: result.manifest.entries.length, reviewStatus: result.manifest.reviewStatus })}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  generateTextbookKnowledgePointCandidates({
    lessonId: argument('lesson-id')!,
    modelAlias: argument('model-alias')!,
    outputFile: argument('output-file')!,
  }).catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_FAILED'}\n`)
    process.exitCode = 1
  })
}
