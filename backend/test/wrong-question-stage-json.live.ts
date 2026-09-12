// Opt-in: synthetic prompts only, local database read, no learning-record writes.
import 'reflect-metadata'
import { PrismaClient } from '@prisma/client'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { LlmService } from '../src/rag/llm.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

async function main() {
  const database = new URL(process.env.DATABASE_URL || '')
  if (!['localhost', '127.0.0.1'].includes(database.hostname)) throw new Error('Local test database required')
  const prisma = new PrismaClient()
  try {
    const model = await prisma.aiModel.findFirst({ where: { provider: 'deepseek', modelCode: 'deepseek-flash', isActive: 1 }, orderBy: { isDefault: 'desc' } })
    if (!model) throw new Error('Local DeepSeek model missing')
    if (model.apiEndpoint && new URL(model.apiEndpoint).hostname !== 'api.deepseek.com') throw new Error('Official DeepSeek test endpoint required')
    const readOnly: any = { aiModel: { findMany: async () => [model], findUnique: async () => model } }
    const registry = new AdapterRegistry()
    const llm = new LlmService(readOnly, registry, {} as any)
    const service = new StudentWrongQuestionAiAnalysisService(readOnly, registry, {} as any, ChatGatewayRouting.disabled(), undefined, llm)
    for (const mode of ['explain', 'review']) {
      const started = Date.now()
      const result = await service.discussLearning({ mode, messages: [
        { role: 'user', content: '合成测试题：分解 x²-6x+9。解析：(x-3)²。学生回答：中间项是两个数乘积的负二倍。' },
        { role: 'user', content: '请进入当前阶段，主动问一个简短问题。' },
      ] })
      if (!result.reply.trim()) throw new Error('Empty stage reply')
      console.log(JSON.stringify({ mode, ok: true, replyLength: result.reply.length, elapsedMs: Date.now() - started }))
    }
  } catch (error: any) {
    const safeMessages = ['Local DeepSeek model missing', 'Official DeepSeek test endpoint required']
    console.error(JSON.stringify({ ok: false, failure: error.failure || error.code || 'test_failed', message: error.getResponse ? error.getResponse().message : safeMessages.includes(error.message) ? error.message : 'Local database probe could not complete' }))
    process.exitCode = 1
  } finally { await prisma.$disconnect() }
}
void main()
