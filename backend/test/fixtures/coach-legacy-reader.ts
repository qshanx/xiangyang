import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { StudentController } from '../../src/student/student.controller'
import { TutorConversationHandler } from '../../src/learning-core/implementation/tutor-conversation-handler'

// Run inside an archived, unmodified old backend against the same isolated
// database where the new owner saved the synthetic message.
async function main() {
  const db = new PrismaClient({ datasources: { db: { url: process.env.COACH_AGENT_TEST_DATABASE_URL } } })
  try {
    const userId = Number(process.env.COACH_LEGACY_USER), sessionId = Number(process.env.COACH_LEGACY_SESSION)
    const history = new TutorConversationHandler(db as any, undefined, 'synthetic-agent-history-cursor-secret-with-enough-length')
    const controller = new StudentController({} as any, {} as any, {} as any, {} as any,
      { read: (query: any) => history.listMessages({ ...query, direction: query.direction || 'older' }) } as any, {} as any)
    const request = { user: { id: userId, name: '合成学生', roles: ['student'] }, headers: {} }
    const legacy = await controller.getMessages(sessionId, request, undefined) as any[]
    assert.match(legacy[1].content, /图形请使用新版页面查看/)
    const modern = await controller.getMessages(sessionId, request, { agentUiVersion: '1', limit: '30' }) as any
    const source = modern.items[1].agentUi.presentations[0].blocks[0].source
    assert.deepEqual(JSON.parse(source).groups[0].values, [50, 65, 75, 85, 100])
    console.log('OLD_SERVICE_READ ' + JSON.stringify({ version: '1fc043c0', legacy: legacy[1].content, source: JSON.parse(source) }))
  } finally { await db.$disconnect() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
