/** Explicit opt-in: sends only the supplied synthetic fixture to configured AI providers. */
import 'reflect-metadata'
import { config } from 'dotenv'
config({ quiet: true } as any)
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { DatabaseModule } from '../src/database/database.module'
import { RagModule } from '../src/rag/rag.module'
import { TestCenterAi } from '../src/test-center/test-center.ai'
import { readFile, writeFile } from 'node:fs/promises'
@Module({ imports: [DatabaseModule, RagModule], providers: [TestCenterAi] }) class SmokeModule {}
async function main() {
  if (process.env.TEST_CENTER_REAL_AI_ACCEPTANCE !== '1' || !process.argv[2]) throw new Error('explicit opt-in and a synthetic image path required')
  const app = await NestFactory.createApplicationContext(SmokeModule, { logger: ['error'] })
  try {
    const ai = app.get(TestCenterAi)
    const text = await ai.image(await readFile(process.argv[2]), 'image/png')
    const structured = await ai.json('将转写内容整理为 {questions:[{number,stem,options,answer}]}，原文没有的答案不猜测，填空字符串。保留所有题目。', { text })
    await writeFile('/tmp/xiangyang-test-center-real-ai-result.json', JSON.stringify({ text, structured }, null, 2))
    console.log(JSON.stringify({ success: true, recognizedCharacters: text.length, questionCount: structured.questions?.length, evidence: '/tmp/xiangyang-test-center-real-ai-result.json' }))
  } catch (error: any) {
    // Upstream errors may include endpoint details; only emit the safe classification.
    const response = typeof error.getResponse === 'function' ? error.getResponse() : null
    const message = typeof response === 'string' ? response : response?.message || error.message || null
    console.log(JSON.stringify({ success: false, kind: error.constructor?.name || 'Error', code: error.failure || error.code || null, status: error.upstreamStatus || error.status || null, message }))
    process.exitCode = 1
  } finally { await app.close() }
}
void main()
