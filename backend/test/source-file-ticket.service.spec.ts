import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { JwtService } from '@nestjs/jwt'
import { SourceFileTicketService } from '../src/student/source-file-ticket.service'

test('source file ticket is short-lived and scoped to one user, document and file version', async () => {
  const jwt = new JwtService({ secret: 'source-ticket-test-secret' })
  const service = new SourceFileTicketService(jwt)

  const ticket = await service.issue({ userId: 8, documentId: 42, fileHash: 'book-v1', documentVersionId: 19 })
  const payload = await service.verify(ticket, 42)

  assert.equal(payload.userId, 8)
  assert.equal(payload.documentId, 42)
  assert.equal(payload.fileHash, 'book-v1')
  assert.equal(payload.documentVersionId, 19)
  assert.ok(payload.expiresAt > Date.now())
  await assert.rejects(() => service.verify(ticket, 43), /原文链接无效/)
})

test('source file ticket rejects a normal login token', async () => {
  const jwt = new JwtService({ secret: 'source-ticket-test-secret' })
  const service = new SourceFileTicketService(jwt)
  const loginToken = await jwt.signAsync({ sub: 8, username: 'student' }, { expiresIn: '7d' })

  await assert.rejects(() => service.verify(loginToken, 42), /原文链接无效/)
})
