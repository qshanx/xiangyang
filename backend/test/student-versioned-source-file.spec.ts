import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { JwtService } from '@nestjs/jwt'
import { HttpException } from '@nestjs/common'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { StudentController } from '../src/student/student.controller'
import { SourceFileTicketService } from '../src/student/source-file-ticket.service'
import { StudentService } from '../src/student/student.service'

test('V1 direct and ticket source downloads resolve, verify, and read the immutable version object', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'student-version-source-'))
  try {
    const objects = join(root, 'objects')
    await fs.mkdir(objects)
    const bytes = Buffer.from('version 19 textbook bytes')
    const fileHash = createHash('sha256').update(bytes).digest('hex')
    const storageObjectRef = `sha256/${fileHash.slice(0, 2)}/${fileHash}`
    const objectPath = join(objects, storageObjectRef)
    await fs.mkdir(join(objects, 'sha256', fileHash.slice(0, 2)), { recursive: true })
    await fs.writeFile(objectPath, bytes)

    let permitted = true
    let ref = storageObjectRef
    let recordedFileHash = fileHash
    const prisma: any = {
      knowledgeBase: { findMany: async () => permitted ? [{ id: 2 }] : [] },
      knowledgeDocument: {
        findUnique: async () => ({
          id: 3, knowledgeBaseId: 2, fileName: 'current.pdf', filePath: '/legacy/current.pdf', fileType: 'pdf', fileSizeBytes: 1, fileHash: 'current-hash',
          knowledgeBase: { id: 2, name: '数学', isActive: 1 },
        }),
      },
      knowledgeDocumentVersion: {
        findFirst: async ({ where }: any) => where.sourceFileHash === recordedFileHash ? {
          sourceFileNameSnapshot: 'grade-7-v19.pdf', sourceFileType: 'pdf', sourceFileSizeBytes: bytes.length, sourceFileHash: recordedFileHash,
          source: { storageObjectRef: ref },
        } : null,
      },
    }
    const storage = new LocalDocumentVersionSourceStorage({ sourceRoot: objects, maxBytes: 1024 })
    const service = new StudentService(
      prisma, {} as any, {} as any, {} as any, {} as any, {} as any,
      undefined, undefined, undefined, undefined, undefined, storage,
    )
    const tickets = new SourceFileTicketService(new JwtService({ secret: 'versioned-source-test' }))
    const controller = new StudentController(service, {} as any, {} as any, tickets, {} as any, {} as any)
    const response = () => {
      const headers: Record<string, string> = {}
      let sentPath = ''
      let body: Buffer | undefined
      return {
        headers,
        get sentPath() { return sentPath },
        get body() { return body },
        setHeader(name: string, value: string) { headers[name] = value },
        type() {},
        async sendFile(path: string) { sentPath = path; body = await fs.readFile(path) },
      }
    }

    const direct = response()
    await controller.getSourceFile(3, fileHash, '19', { user: { id: 8 } }, direct as any)
    assert.equal(direct.sentPath, await fs.realpath(objectPath))
    assert.deepEqual(direct.body, bytes)

    const issued = await controller.getSourceFileAccessUrl(3, fileHash, '19', { user: { id: 8 } })
    const ticket = new URLSearchParams(issued.url.split('?')[1]).get('ticket')
    const byTicket = response()
    await controller.getSourceFileByTicket(3, ticket || undefined, byTicket as any)
    assert.equal(byTicket.sentPath, await fs.realpath(objectPath))
    assert.deepEqual(byTicket.body, bytes)

    permitted = false
    await assert.rejects(
      () => controller.getSourceFile(3, fileHash, '19', { user: { id: 8 } }, response() as any),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 404,
    )
    permitted = true
    await assert.rejects(
      () => controller.getSourceFile(3, '0'.repeat(64), '19', { user: { id: 8 } }, response() as any),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 404,
    )
    recordedFileHash = '0'.repeat(64)
    await assert.rejects(
      () => controller.getSourceFile(3, recordedFileHash, '19', { user: { id: 8 } }, response() as any),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 409,
    )
    recordedFileHash = fileHash
    ref = '../../outside.pdf'
    await assert.rejects(
      () => controller.getSourceFile(3, fileHash, '19', { user: { id: 8 } }, response() as any),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 404,
    )
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})
