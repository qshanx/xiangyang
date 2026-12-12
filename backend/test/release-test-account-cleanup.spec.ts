import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { PrismaClient } from '@prisma/client'
const { cleanup }: { cleanup: (tx: any) => Promise<{ deletedAccounts: number; remainingUsers: number }> } = require('../scripts/cleanup-release-test-accounts.cjs')

test('数据库清理严格匹配测试账号；未知关联及真实用户关联回滚；重复运行安全', { timeout: 60000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'release-account-cleanup-'))
  const port = await new Promise<number>(resolve => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as any).port; s.close(() => resolve(p)) }) })
  const data = join(root, 'data')
  let started = false
  const db = new PrismaClient({ datasources: { db: { url: `postgresql://cleanup@127.0.0.1:${port}/cleanup` } } })
  try {
    execFileSync('initdb', ['-D', data, '-U', 'cleanup', '--auth=trust'], { stdio: 'ignore' })
    execFileSync('pg_ctl', ['-D', data, '-l', join(root, 'pg.log'), '-o', `-h 127.0.0.1 -p ${port} -k ${root}`, '-w', 'start'], { stdio: 'ignore' }); started = true
    execFileSync('createdb', ['-h', '127.0.0.1', '-p', String(port), '-U', 'cleanup', 'cleanup'], { stdio: 'ignore' })
    for (const sql of [
      `CREATE TABLE users(id int PRIMARY KEY,username text,name text,created_at timestamptz DEFAULT '2026-09-20T12:00:00Z')`,
      `CREATE TABLE roles(id int PRIMARY KEY,name text)`,
      `CREATE TABLE user_roles(user_id int REFERENCES users,role_id int REFERENCES roles)`,
      `CREATE TABLE chat_sessions(id int PRIMARY KEY,user_id int REFERENCES users,UNIQUE(id,user_id))`,
      `CREATE TABLE chat_messages(id int PRIMARY KEY,session_id int REFERENCES chat_sessions ON DELETE CASCADE,user_id int REFERENCES users)`,
      `CREATE TABLE tutor_answer_identities(id int PRIMARY KEY,learner_id int REFERENCES users,session_id int,message_id int REFERENCES chat_messages,FOREIGN KEY(session_id,learner_id) REFERENCES chat_sessions(id,user_id))`,
      `CREATE TABLE learner_activity_inbox(id int PRIMARY KEY,learner_id int REFERENCES users)`,
      `CREATE TABLE shared_records(id int PRIMARY KEY,user_id int REFERENCES users)`,
      `INSERT INTO roles VALUES(1,'student')`,
      `INSERT INTO users(id,username,name) VALUES(1,'coachsmoke1789905809461b5a305ff','教练发布验收'),(2,'audiocheck1789904258325b8daca','朗读发布验收'),(3,'real-user','真实用户'),(4,'real-name','教练发布验收'),(5,'coachsmoke1789905809461b5a305fa','真实用户')`,
      `INSERT INTO learner_activity_inbox VALUES(1,1),(2,3)`,
      `INSERT INTO user_roles VALUES(1,1),(2,1),(3,1)`,
      `INSERT INTO chat_sessions VALUES(1,1),(2,2),(3,3)`,
      `INSERT INTO chat_messages VALUES(1,1,1),(2,2,2),(3,3,3)`,
      `INSERT INTO tutor_answer_identities VALUES(1,1,1,1)`,
      `INSERT INTO shared_records VALUES(1,1)`,
    ]) await db.$executeRawUnsafe(sql)
    await t.test('清理入口只允许核验通过的恢复点到达事务，损坏归档不得写报告', () => {
      const cli = join(root, 'cleanup.cjs'), backup = join(root, 'database.dump'), report = join(root, 'result.json')
      copyFileSync(require.resolve('../scripts/cleanup-release-test-accounts.cjs'), cli)
      const stub = join(root, 'node_modules/@prisma/client')
      mkdirSync(stub, { recursive: true })
      writeFileSync(join(stub, 'index.js'), 'exports.PrismaClient = class { $transaction() { process.exit(42) } }')
      const verify = (expected: number) => {
        const result = spawnSync(process.execPath, [cli, backup, report], { env: { PATH: process.env.PATH }, encoding: 'utf8' })
        assert.equal(result.status, expected, result.stderr)
        assert.equal(existsSync(report), false)
      }
      const writeManifest = (data: Buffer) => writeFileSync(backup + '.manifest.json', JSON.stringify({
        sizeBytes: data.length, sha256: createHash('sha256').update(data).digest('hex'),
      }))
      verify(1) // missing file
      execFileSync('pg_dump', ['-h', '127.0.0.1', '-p', String(port), '-U', 'cleanup', '-Fc', '-f', backup, 'cleanup'])
      const valid = readFileSync(backup)
      writeManifest(valid)
      verify(42) // valid archive reaches the transaction interceptor
      const malformed = Buffer.concat([Buffer.from('PGDMP'), Buffer.alloc(2048)])
      writeFileSync(backup, malformed)
      writeManifest(malformed)
      verify(1)
      writeFileSync(backup, valid)
      writeManifest(Buffer.alloc(valid.length))
      verify(1)
    })
    const run = () => db.$transaction(cleanup, { isolationLevel: 'Serializable', timeout: 15000 })
    await assert.rejects(run(), /Unapproved related table public.shared_records/)
    assert.equal(await db.$queryRawUnsafe<any[]>('SELECT id FROM users').then(rows => rows.length), 5)
    await db.$executeRawUnsafe('DELETE FROM shared_records')
    await db.$executeRawUnsafe('UPDATE chat_messages SET user_id=3 WHERE id=1')
    await assert.rejects(run(), /Related real-user data/)
    assert.equal(await db.$queryRawUnsafe<any[]>('SELECT id FROM chat_messages').then(rows => rows.length), 3)
    await db.$executeRawUnsafe('UPDATE chat_messages SET user_id=1 WHERE id=1')
    const result = await run()
    assert.equal(result.deletedAccounts, 2)
    assert.equal(result.remainingUsers, 3)
    assert.deepEqual(await db.$queryRawUnsafe('SELECT id FROM learner_activity_inbox ORDER BY id'), [{ id: 2 }])
    assert.deepEqual(await db.$queryRawUnsafe('SELECT id FROM users ORDER BY id'), [{ id: 3 }, { id: 4 }, { id: 5 }])
    assert.deepEqual(await db.$queryRawUnsafe('SELECT id FROM chat_messages ORDER BY id'), [{ id: 3 }])
    assert.equal((await run()).deletedAccounts, 0)
  } finally {
    await db.$disconnect()
    if (started) execFileSync('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' })
    rmSync(root, { recursive: true, force: true })
  }
})
