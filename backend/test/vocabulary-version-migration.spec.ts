import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

const migrationName = '20260926190000_vocabulary_content_version_protection'
const migration = readFileSync(resolve('prisma/migrations', migrationName, 'migration.sql'), 'utf8')
const prismaCli = resolve('node_modules/prisma/build/index.js')
const fixture = `
CREATE TABLE users(id integer PRIMARY KEY);
CREATE TABLE vocabulary_entries(id uuid PRIMARY KEY, grade text, edition text, volume text, unit_code text, word text, version integer, status text, created_at timestamp DEFAULT now());
CREATE TABLE vocabulary_learning_states(learner_id integer, entry_id uuid);
CREATE TABLE vocabulary_learning_rounds(id uuid PRIMARY KEY, grade text, edition text, volume text, status text);
CREATE TABLE vocabulary_learning_round_tasks(round_id uuid, entry_id uuid, direction text);
INSERT INTO vocabulary_entries VALUES ('00000000-0000-0000-0000-000000000001','G','E','V','U','word',1,'archived',now()), ('00000000-0000-0000-0000-000000000002','G','E','V','U','word',2,'published',now());
INSERT INTO vocabulary_learning_rounds VALUES ('00000000-0000-0000-0000-000000000003','G','E','V','active');
INSERT INTO vocabulary_learning_round_tasks VALUES ('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','english_to_chinese'),('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','chinese_to_english');
`

test('real Prisma vocabulary migration and guarded failed-release recovery', async t => {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-vocab-migration-'))
  const pg = join(root, 'pg')
  const port = await new Promise<number>((resolvePort, reject) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const port = (server.address() as any).port
      server.close(() => resolvePort(port))
    }); server.on('error', reject)
  })
  let started = false
  try {
    execFileSync('initdb', ['-D', pg, '-U', 'migration_test', '-A', 'trust'], { stdio: 'pipe' })
    execFileSync('pg_ctl', ['-D', pg, '-l', join(root, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${port} -k ${pg}`, '-w', 'start'], { stdio: 'pipe' })
    started = true
    const scenario = (name: string, source = migration, baseline = fixture) => {
      execFileSync('createdb', ['-h', '127.0.0.1', '-p', String(port), '-U', 'migration_test', name])
      const url = `postgresql://migration_test@127.0.0.1:${port}/${name}`
      const directory = join(root, name)
      const target = join(directory, 'migrations', migrationName, 'migration.sql')
      mkdirSync(join(directory, 'migrations', migrationName), { recursive: true })
      mkdirSync(join(directory, 'migrations', '20200101000000_baseline'), { recursive: true })
      const schema = join(directory, 'schema.prisma')
      writeFileSync(schema, 'datasource db {\n provider = "postgresql"\n url = env("MIGRATION_TEST_DATABASE_URL")\n}\n')
      writeFileSync(join(directory, 'migrations', 'migration_lock.toml'), 'provider = "postgresql"\n')
      writeFileSync(join(directory, 'migrations', '20200101000000_baseline', 'migration.sql'), baseline)
      writeFileSync(target, source)
      const env = { ...process.env, DATABASE_URL: url, MIGRATION_TEST_DATABASE_URL: url }
      return {
        target,
        sql: (query: string) => execFileSync('psql', [url, '-XAt', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(),
        migrate: () => spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy', '--schema', schema], { env, encoding: 'utf8' }),
        recover: () => spawnSync(process.execPath, [resolve('../deploy/scripts/recover-vocabulary-version-migration.cjs'), schema], { env, encoding: 'utf8' }),
      }
    }
    const assertSuccess = (result: any) => assert.equal(result.status, 0, result.stdout + result.stderr)
    const assertOriginalVersion = (db: ReturnType<typeof scenario>) => {
      assert.equal(db.sql('SELECT identity_key FROM vocabulary_words'), createHash('sha256').update(JSON.stringify(['G', 'E', 'V', 'U', 'word'])).digest('hex'))
      assert.equal(db.sql('SELECT count(*) FROM vocabulary_learning_round_tasks'), '2')
      assert.equal(db.sql('SELECT entry_id FROM vocabulary_learning_round_contents'), '00000000-0000-0000-0000-000000000001')
      assert.equal(db.sql('SELECT current_entry_id FROM vocabulary_words'), '00000000-0000-0000-0000-000000000002')
    }
    await t.test('same-entry directions migrate once and preserve the historical version', () => {
      const db = scenario('same_version')
      assertSuccess(db.migrate())
      assertOriginalVersion(db)
      assertSuccess(db.recover())
      assertSuccess(db.migrate())
      assertOriginalVersion(db)
    })
    await t.test('migration identities match service JSON escaping and seed upserts reuse the word', () => {
      const specialWord = '中文 "引号" \\路径\n下一行'
      const db = scenario('escaped_identity', migration, fixture + `UPDATE vocabulary_entries SET word=$word$${specialWord}$word$;`)
      assertSuccess(db.migrate())
      const key = createHash('sha256').update(JSON.stringify(['G', 'E', 'V', 'U', specialWord])).digest('hex')
      assert.equal(db.sql('SELECT identity_key FROM vocabulary_words'), key)
      const original = db.sql('SELECT id FROM vocabulary_words')
      assert.equal(db.sql(`INSERT INTO vocabulary_words(identity_key,grade,edition,volume,unit_code,word) VALUES ('${key}','G','E','V','U',$word$${specialWord}$word$) ON CONFLICT(identity_key) DO UPDATE SET identity_key=EXCLUDED.identity_key RETURNING id`), original + '\nINSERT 0 1')
      assert.equal(db.sql('SELECT count(*) FROM vocabulary_words'), '1')
    })
    await t.test('a mixed-version active round fails before schema changes and cannot auto-recover', () => {
      const db = scenario('mixed_versions', migration, fixture + `UPDATE vocabulary_learning_round_tasks SET entry_id='00000000-0000-0000-0000-000000000002' WHERE direction='chinese_to_english';`)
      const result = db.migrate()
      assert.notEqual(result.status, 0)
      assert.match(result.stderr, /one active round uses multiple versions/)
      assert.equal(db.sql("SELECT to_regclass('public.vocabulary_words') IS NULL"), 't')
      assert.notEqual(db.recover().status, 0)
      assert.equal(db.sql('SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NOT NULL'), '0')
    })
    await t.test('known 21000 failure rolls back atomically and retries without losing task data', () => {
      // Replay the released faulty SELECT through the same Prisma migration engine.
      const broken = migration.replace('SELECT DISTINCT task."round_id", entry."word_id", task."entry_id"', 'SELECT task."round_id", entry."word_id", task."entry_id"')
      assert.notEqual(broken, migration)
      const db = scenario('recover_known', broken)
      const result = db.migrate()
      assert.notEqual(result.status, 0)
      assert.match(result.stderr, /Database error code: 21000/)
      assert.equal(db.sql("SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('vocabulary_words','vocabulary_learning_round_contents','vocabulary_content_invalidations')"), '0')
      // Partial schema must never be marked safe to retry.
      db.sql('CREATE TABLE vocabulary_words(id uuid)')
      assert.notEqual(db.recover().status, 0)
      assert.equal(db.sql('SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NOT NULL'), '0')
      db.sql('DROP TABLE vocabulary_words') // Disposable fixture only.
      writeFileSync(db.target, migration)
      assertSuccess(db.recover())
      assert.equal(db.sql('SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NOT NULL'), '1')
      assertSuccess(db.migrate())
      assertOriginalVersion(db)
      assertSuccess(db.recover())
      assertSuccess(db.migrate())
      assertOriginalVersion(db)
    })
  } finally {
    if (started) execFileSync('pg_ctl', ['-D', pg, '-m', 'fast', '-w', 'stop'], { stdio: 'pipe' })
    rmSync(root, { recursive: true, force: true })
  }
})

test('release phase backs up, recovers known failure, then runs the global migration guard', () => {
  const release = readFileSync(resolve('../deploy/scripts/deploy-domestic.sh'), 'utf8')
  const phase = release.slice(release.indexOf('  npx ts-node scripts/backup-postgres.ts'), release.indexOf('  cleanup_marker='))
  assert.ok(phase.includes('recover-vocabulary-version-migration.cjs'))
  // Execute the real release phase against stateful command boundaries. The RAG
  // hook rejects any unresolved failed migration, even when RAG is already applied.
  const result = spawnSync('bash', ['-c', `set -euo pipefail
    backed_up=false; failed=true; guarded=false
    npx() {
      if [[ "$1" == ts-node ]]; then backed_up=true
      elif [[ "$1 $2 $3" == 'prisma migrate deploy' ]]; then [[ "$guarded" == true ]]
      else return 2; fi
    }
    node() {
      case "$*" in
        *recover-vocabulary-version-migration.cjs*) [[ "$backed_up" == true ]] || return 40; failed=false ;;
        *apply-rag-cutover.cjs*) [[ "$failed" == false ]] || return 41; guarded=true ;;
        *) return 2 ;;
      esac
    }
    ${phase}
    [[ "$guarded" == true ]]
  `], { encoding: 'utf8', env: { ...process.env, PROJECT_DIR: '/test-source', release_dir: '/test-release', backup_dir: '/test-backup', rag_maintenance_marker: '/test-marker', BACKEND_PM2_NAME: 'xiangyang-backend' } })
  assert.equal(result.status, 0, result.stdout + result.stderr + 'failed migration reached the global RAG guard before recovery')
})
