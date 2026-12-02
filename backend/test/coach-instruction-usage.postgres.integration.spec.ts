import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { Module, ValidationPipe, type INestApplication } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import type { NextFunction, Request, Response } from 'express'
import { CONFIGURED_COACH_CHAT } from '../src/ai-models/ai-call-metrics'
import { AiCallStatisticsService } from '../src/ai-models/ai-call-statistics.service'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { PermissionGuard } from '../src/auth/guards/permission.guard'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { PromptAdminController } from '../src/prompt-admin/prompt-admin.controller'
import { PromptAdminService } from '../src/prompt-admin/prompt-admin.service'
import { LlmService } from '../src/rag/llm.service'

const databaseUrl = process.env.ISSUE107_DATABASE_URL

test('指令审计从真实回答回读采用版本，发布和失败不会冒充实际采用', { skip: !databaseUrl }, async () => {
  const url = new URL(databaseUrl!)
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.pathname, '/xiangyang_regression')
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  let app: INestApplication | undefined
  let adminId: number | undefined
  let instructionId: number | undefined
  const name = `audit-${randomUUID()}`
  try {
    const admin = await prisma.user.create({ data: { name, username: name, password: 'isolated-fixture' } })
    adminId = admin.id
    const adapter = new InMemoryChatCompletionAdapter({ 'audit-model': '受控回答', 'audit-empty': '   ' })
    const promptAdmin = new PromptAdminService(prisma, adapter)
    const llm = new LlmService(prisma, {} as any, adapter)
    @Module({
      controllers: [PromptAdminController],
      providers: [
        { provide: PromptAdminService, useValue: promptAdmin },
        { provide: APP_GUARD, useClass: ActiveRoleGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
      ],
    })
    class InstructionUsageTestModule {}

    app = await NestFactory.create(InstructionUsageTestModule, { logger: false })
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    app.use((request: Request, _response: Response, next: NextFunction) => {
      const activeRole = request.headers['x-test-role'] ?? 'admin_super'
      Object.assign(request, { user: { id: admin.id, activeRole, roles: [activeRole], permissions: ['prompt:view'] } })
      next()
    })
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const directory = '/prompt-admin'

    async function ask(path: string, status: number, method = 'GET', body?: object, role = 'admin_super') {
      const response = await fetch(base + directory + path, {
        method, headers: { 'content-type': 'application/json', 'x-test-role': role },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const data = await response.json()
      assert.equal(response.status, status, JSON.stringify(data))
      return { data, headers: response.headers }
    }

    const first = (await ask('', 201, 'POST', {
      name, description: '合成审计场景', status: 1,
      coachEnabled: true, requiresKnowledgeBase: false, systemPrompt: '只用于审计的指令 v1',
    })).data
    const promptId = first.id as number
    instructionId = promptId
    const usagePath = `/${promptId}/usage`
    const loadVersion = () => prisma.knowledgePromptVersion.findFirstOrThrow({
      where: { currentForPrompt: { id: promptId } },
    })
    const firstVersion = await loadVersion()
    async function consume(version: Awaited<ReturnType<typeof loadVersion>>, modelAlias: string) {
      const answer = await llm.answerWithGatewayModelStream('仅模型可见的合成问题', [], modelAlias, 100, {
        promptProfile: 'ai_learning_coach',
        coachInstruction: {
          instructionId: promptId, versionId: version.id, name,
          requiresKnowledgeBase: false, systemPrompt: version.systemPrompt,
        },
      })
      for await (const _content of answer.stream) {}
    }

    const unused = await ask(usagePath, 200)
    assert.equal(unused.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(unused.data, { currentVersion: firstVersion.version, currentUse: null, latestUse: null })
    await ask(usagePath, 403, 'GET', undefined, 'teacher')
    await ask(usagePath, 403, 'GET', undefined, 'student')
    await ask(usagePath, 403, 'GET', undefined, 'parent')
    await consume(firstVersion, 'audit-model')
    assert.ok(String(adapter.requests.at(-1)?.messages[0]?.content).includes(firstVersion.systemPrompt))
    const firstAudit = (await ask(usagePath, 200)).data
    assert.equal(firstAudit.latestUse.version, firstVersion.version)
    assert.equal(firstAudit.currentUse.modelAlias, 'audit-model')
    assert.equal(firstAudit.latestUse.usedAt, firstAudit.currentUse.usedAt)

    await ask(`/${promptId}`, 200, 'PUT', { systemPrompt: '只用于审计的指令 v2' })
    const secondVersion = await loadVersion()
    assert.notEqual(secondVersion.id, firstVersion.id)
    await consume(secondVersion, 'audit-empty')
    const publishedOnly = (await ask(usagePath, 200)).data
    assert.equal(publishedOnly.currentVersion, secondVersion.version)
    assert.equal(publishedOnly.currentUse, null)
    assert.deepEqual(publishedOnly.latestUse, firstAudit.latestUse)

    await consume(secondVersion, 'audit-model')
    await consume(firstVersion, 'audit-model')
    const afterBoth = (await ask(usagePath, 200)).data
    assert.equal(afterBoth.currentVersion, secondVersion.version)
    assert.equal(afterBoth.latestUse.version, firstVersion.version)
    assert.equal(afterBoth.currentUse.modelAlias, 'audit-model')
    assert.equal(afterBoth.currentUse.usedAt.length, 24)
    assert.doesNotMatch(JSON.stringify(afterBoth), /合成问题|用于审计的指令|studentId|apiKey/)

    const observations = await prisma.aiCallMetric.findMany({
      where: { operation: CONFIGURED_COACH_CHAT, details: { path: ['instructionId'], equals: promptId } },
      orderBy: { id: 'asc' }, select: { details: true, outcome: true },
    })
    const statistics = await new AiCallStatisticsService(prisma).read({ operation: CONFIGURED_COACH_CHAT })
    const recent = statistics.recent as Array<{ details: unknown; modelCode: string }>
    assert.ok(recent.some(event => event.modelCode === 'audit-model'))
    assert.ok(recent.every(event => event.details === null))
    assert.deepEqual(observations, [
      { details: { instructionId: promptId, instructionVersionId: firstVersion.id }, outcome: 'success' },
      { details: { instructionId: promptId, instructionVersionId: secondVersion.id }, outcome: 'failed' },
      { details: { instructionId: promptId, instructionVersionId: secondVersion.id }, outcome: 'success' },
      { details: { instructionId: promptId, instructionVersionId: firstVersion.id }, outcome: 'success' },
    ])
  } finally {
    try {
      await app?.close()
      if (instructionId !== undefined) {
        await prisma.aiCallMetric.deleteMany({
          where: { operation: CONFIGURED_COACH_CHAT, details: { path: ['instructionId'], equals: instructionId } },
        })
        await prisma.knowledgePrompt.update({ where: { id: instructionId }, data: { currentVersionId: null } })
        await prisma.knowledgePrompt.delete({ where: { id: instructionId } })
      }
      if (adminId !== undefined) await prisma.user.delete({ where: { id: adminId } })
    } finally {
      await prisma.$disconnect()
    }
  }
})
