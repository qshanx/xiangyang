/** Child process for hard-exit acceptance; only the dedicated synthetic database is allowed. */
import 'reflect-metadata'
import { PrismaClient } from '@prisma/client'
import { StudentService } from '../../src/student/student.service'
import { LlmService } from '../../src/rag/llm.service'
import { AdapterRegistry } from '../../src/ai-models/adapters/adapter-registry'
const url = process.env.CHAT_PROCESS_DATABASE_URL
if (!url || !/^postgresql:\/\/codex@127\.0\.0\.1:\d+\/chat_process_test$/.test(url)) throw new Error('isolated database required')
const db = new PrismaClient({ datasources: { db: { url } } })
const service = new StudentService(db, {} as any, new LlmService(db, new AdapterRegistry(), {} as any), {} as any, {} as any, { selectForAnswer: () => [] } as any)
void (async () => {
  for await (const event of service.streamMessage(Number(process.argv[2]), Number(process.argv[3]), '合成学生', { content: '硬退出验收' })) {
    if (event.type === 'text_delta') process.send?.('persisted')
  }
})().catch(() => { process.send?.('failed'); process.exitCode = 1 })
