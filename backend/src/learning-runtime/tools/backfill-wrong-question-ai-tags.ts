import 'reflect-metadata'
import { PrismaClient } from '@prisma/client'
import { AdapterRegistry } from '../../ai-models/adapters/adapter-registry'
import { ChatGatewayRouting } from '../../learning-core/adapters/ai-gateway/chat-gateway-routing'
import { StudentWrongQuestionAiAnalysisService } from '../../student/student-wrong-question-ai-analysis.service'
import { StudentUploadedWrongQuestionService } from '../../student/student-uploaded-wrong-question.service'
import { privateKnowledgeTags } from '../../student/uploaded-wrong-question-knowledge-matcher'

/** Bounded local operator command. The explicit connection and actual database name are checked. */
export async function backfillWrongQuestionAiTags(prisma: PrismaClient, uploads: StudentUploadedWrongQuestionService, userId: number, ids: number[], apply = false) {
  if (!Number.isSafeInteger(userId) || userId < 1 || !ids.length || ids.length > 10 || ids.some(id => !Number.isSafeInteger(id) || id < 1 || id > 2147483647)) throw new Error('Specify one student and 1–10 question IDs')
  const database = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`
  if (!['wrongbook_tags_test', 'xiangyang_regression', 'xiangyang_staging'].includes(database[0]?.name)) throw new Error('Refusing a non-test database')
  const results: Array<{ id: number; status: string }> = []
  for (const id of [...new Set(ids)]) {
    const owned = await prisma.wrongQuestion.findFirst({ where: { id, userId }, select: { id: true, uploadCoachCard: true } })
    if (!owned) throw new Error(`Question ${id} does not belong to the selected student`)
    const tags = (owned.uploadCoachCard as any)?.knowledgeTags
    if (tags?.revision > 0 && !tags.source && Array.isArray(tags.labels) && tags.labels.length && !(await privateKnowledgeTags(prisma, null, tags.labels)).labels.length) {
      // Older revisions do not distinguish manual edits from AI. Never guess ownership.
      results.push({ id, status: 'needs-confirmation' })
      continue
    }
    const status = apply ? await uploads.recognizeKnowledgeTags(userId, id) : 'dry-run'
    results.push({ id, status })
  }
  return results
}

async function main() {
  // Never load backend/.env or infer a database. Example (dry run):
  // BACKFILL_DATABASE_URL=... node -r ts-node/register src/learning-runtime/tools/backfill-wrong-question-ai-tags.ts --user-id 1 --ids 2,3
  const url = new URL(process.env.BACKFILL_DATABASE_URL || '')
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== '127.0.0.1' || !['/wrongbook_tags_test', '/xiangyang_regression', '/xiangyang_staging'].includes(url.pathname) || url.search) throw new Error('Explicit loopback test database required; connection overrides are forbidden')
  if ([process.env.STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED, process.env.STUDENT_V1_SSE_AI_GATEWAY_ENABLED].includes('true')) throw new Error('This local tool supports official direct recognition only; gateway configurations are not overridden')
  const args = process.argv.slice(2)
  let userId = 0, ids: number[] = [], apply = false
  while (args.length) {
    const flag = args.shift()
    if (flag === '--user-id') userId = Number(args.shift())
    else if (flag === '--ids') ids = String(args.shift()).split(',').map(Number)
    else if (flag === '--apply') apply = true
    else throw new Error('Usage: --user-id ID --ids ID[,ID] [--apply]')
  }
  const prisma = new PrismaClient({ datasources: { db: { url: url.href } } })
  try {
    const unavailableGateway = { async complete() { throw new Error('Gateway unavailable in local backfill') }, async *stream() { throw new Error('Gateway unavailable in local backfill') } }
    const ai = new StudentWrongQuestionAiAnalysisService(prisma, new AdapterRegistry(), unavailableGateway, ChatGatewayRouting.disabled())
    const uploads = new StudentUploadedWrongQuestionService(prisma, ai)
    console.log(JSON.stringify(await backfillWrongQuestionAiTags(prisma, uploads, userId, ids, apply)))
  } finally { await prisma.$disconnect() }
}

if (require.main === module) void main().catch(() => {
  console.error('Backfill stopped: verify the explicit test database, IDs and model configuration. Saved results are retained; retry is safe.')
  process.exitCode = 1
})
