import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { StudentCoachImageService } from '../src/student/student-coach-image.service'

const dbUrl = process.env.DATABASE_URL
const isRegressionDatabase = /^postgresql:\/\/codex@127\.0\.0\.1:\d+\/xiangyang_regression$/.test(dbUrl || '')

test('generated coach images are private and persisted once per request', { skip: !isRegressionDatabase }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl! } } })
  const directory = await mkdtemp(join(tmpdir(), 'coach-image-regression-'))
  const key = 'synthetic-coach-gateway-access'
  const prompt = '一片绿色的叶子'
  const fixture = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#579449' } }).png().toBuffer()
  const users: number[] = []
  const env = { COACH_IMAGE_GATEWAY_URL: process.env.COACH_IMAGE_GATEWAY_URL,
    COACH_IMAGE_GATEWAY_SECRET: process.env.COACH_IMAGE_GATEWAY_SECRET, COACH_IMAGE_STORAGE_DIR: process.env.COACH_IMAGE_STORAGE_DIR }
  let calls = 0
  let authorized = true

  const gateway = createServer(async (request, response) => {
    calls++
    let body = ''
    for await (const chunk of request) body += chunk
    if (request.url !== '/v1/images/generations' || request.headers.authorization !== `Bearer ${key}` ||
      body !== JSON.stringify({ prompt })) {
      response.writeHead(400).end()
      return
    }
    if (!authorized) {
      response.writeHead(503).end()
      return
    }
    response.writeHead(200, { 'Content-Type': 'image/png' }).end(fixture)
  })

  try {
    gateway.listen(0, '127.0.0.1')
    await once(gateway, 'listening')
    process.env.COACH_IMAGE_GATEWAY_URL = `http://127.0.0.1:${(gateway.address() as AddressInfo).port}`
    process.env.COACH_IMAGE_GATEWAY_SECRET = key
    process.env.COACH_IMAGE_STORAGE_DIR = directory
    for (const role of ['owner', 'other']) {
      const username = `image-${role}-${randomUUID()}`
      const user = await prisma.user.create({ data: { username, name: role, password: 'synthetic' } })
      users.push(user.id)
    }
    const [owner, other] = users
    const session = await prisma.chatSession.create({ data: { userId: owner } })
    const images = new StudentCoachImageService(prisma)
    const gatewayUrl = process.env.COACH_IMAGE_GATEWAY_URL
    process.env.COACH_IMAGE_GATEWAY_URL = 'https://public.example.test'
    assert.deepEqual(images.availability(), { enabled: false })
    await assert.rejects(images.generate(owner, session.id, prompt, randomUUID()), { status: 503 })
    assert.equal(calls, 0)
    process.env.COACH_IMAGE_GATEWAY_URL = gatewayUrl
    assert.deepEqual(images.availability(), { enabled: true })
    const requestId = randomUUID()
    await assert.rejects(images.generate(other, session.id, prompt, requestId), { status: 404 })
    assert.equal(calls, 0)
    const result = await images.generate(owner, session.id, prompt, requestId)
    await assert.rejects(images.read(other, session.id, result.imageId), { status: 404 })
    assert.deepEqual(await images.read(owner, session.id, result.imageId), fixture)
    assert.deepEqual(await images.generate(owner, session.id, prompt, requestId), result)
    await assert.rejects(images.generate(owner, session.id, '不同的描述', requestId), { status: 409 })
    assert.equal(calls, 1)

    authorized = false
    await assert.rejects(images.generate(owner, session.id, prompt, randomUUID()), /生图模型未配置或未获授权/)
    const messages = await prisma.chatMessage.findMany({ where: { sessionId: session.id }, orderBy: { sequence: 'asc' } })
    assert.deepEqual(messages.map(message => [message.sequence, message.role]), [[1, 'user'], [2, 'assistant']])
    assert.deepEqual(await readdir(directory), [result.imageId])
    assert.equal((await prisma.chatSession.findUniqueOrThrow({ where: { id: session.id } })).totalMessages, 2)
  } finally {
    for (const [name, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    if (gateway.listening) await new Promise<void>(resolve => gateway.close(() => resolve()))
    await prisma.chatSession.deleteMany({ where: { userId: { in: users } } })
    await prisma.user.deleteMany({ where: { id: { in: users } } })
    await prisma.$disconnect()
    await rm(directory, { recursive: true, force: true })
  }
})
