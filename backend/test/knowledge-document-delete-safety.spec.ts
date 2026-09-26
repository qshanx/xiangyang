import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'

for (const batch of [false, true]) for (const fails of [false, true]) {
  test(`document delete preserves files if DB fails (batch=${batch}, fails=${fails})`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'knowledge-delete-'))
    const path = join(dir, 'source.txt'); writeFileSync(path, 'synthetic source')
    const doc = { id: 9, knowledgeBaseId: 3, filePath: path }
    const remove = async () => { assert.equal(existsSync(path), true); if (fails) throw new Error('DB rejected'); return { count: 1 } }
    const prisma = { knowledgeDocument: { findUnique: async () => doc, findMany: async () => [doc], delete: remove, deleteMany: remove } }
    const service = new KnowledgeAdminService(prisma as any, {} as any, {} as any, {} as any, {} as any, {} as any)
    ;(service as any).assertVersionedRootsAreNotDeleted = async () => {}
    ;(service as any).syncKbAfterDelete = async () => {}
    try {
      const action = () => batch ? service.batchDeleteDocuments(3, [9]) : service.deleteDocument(9)
      if (fails) await assert.rejects(action, /DB rejected/); else await action()
      assert.equal(existsSync(path), fails)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
}
