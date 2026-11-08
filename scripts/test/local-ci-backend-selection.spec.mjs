import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { remainingTests, requiresIssue1074 } from '../local-ci-backend-selection.mjs'
import { moduleTests } from '../local-ci-modules.mjs'

test('only unchanged fixtures actually in photo stage are omitted from subsequent student run', t => {
  const root = mkdtempSync(join(tmpdir(), 'backend-ci-selection-'))
  t.after(() => rmSync(root, { recursive:true, force:true }))
  mkdirSync(join(root, 'backend/test'), { recursive:true })
  mkdirSync(join(root, 'backend/scripts'), { recursive:true })
  const file = 'test/photo-study-batch.postgres.integration.spec.ts'
  const ordinary = 'test/wrong-question-conversation.spec.ts'
  const source = join(root, 'backend', file)
  copyFileSync(new URL('../../backend/' + file, import.meta.url), source)
  const scriptPath = join(root, 'backend/scripts/test-photo-study-postgres.sh')
  const script = readFileSync(new URL('../../backend/scripts/test-photo-study-postgres.sh', import.meta.url), 'utf8')
  writeFileSync(scriptPath, script)
  assert.deepEqual(remainingTests([file, ordinary], root), [ordinary])
  writeFileSync(source, readFileSync(source, 'utf8') + '\n// changed fixture\n')
  assert.deepEqual(remainingTests([file, ordinary], root), [file, ordinary])
  copyFileSync(new URL('../../backend/' + file, import.meta.url), source)
  writeFileSync(scriptPath, script.replace('node --test --require ts-node/register ' + file, '# removed'))
  assert.deepEqual(remainingTests([file, ordinary], root), [file, ordinary])
  assert.throws(() => remainingTests([], root), /invalid/)
})

test('remaining selection preserves non-photo cases and existing photo stage coverage', () => {
  const files = moduleTests('backend-student-learning')
  const rest = remainingTests(files)
  assert.ok(files.length - rest.length > 0 && files.length - rest.length <= 11)
  for (const file of ['test/wrongbook-knowledge-tags.postgres.integration.spec.ts', 'test/wrong-question-conversation.spec.ts']) assert.ok(rest.includes(file), file)
  assert.ok(!rest.includes('test/photo-study-batch.postgres.integration.spec.ts'))
})

test('textbook-only database is created only for consumers or broad runs', () => {
  assert.equal(requiresIssue1074(null), true)
  assert.equal(requiresIssue1074(['test/learning-evidence-ask.spec.ts']), true)
  assert.equal(requiresIssue1074(['test/grade7-math-structured-rag-http.postgres.integration.spec.ts']), true)
  assert.equal(requiresIssue1074(moduleTests('backend-student-learning')), false)
  assert.throws(() => requiresIssue1074({}), /invalid/)
  assert.equal(requiresIssue1074(['test/missing-future.spec.ts']), true)
})

test('real runner prepares the isolated textbook database only for selected consumers', t => {
  const root = mkdtempSync(join(tmpdir(), 'backend-issue1074-'))
  t.after(() => rmSync(root, { recursive:true, force:true }))
  for (const folder of ['backend/node_modules/.bin', 'scripts', 'pg']) mkdirSync(join(root, folder), { recursive:true })
  copyFileSync(new URL('../local-ci-backend-selection.mjs', import.meta.url), join(root, 'scripts/local-ci-backend-selection.mjs'))
  mkdirSync(join(root, 'backend/test'), { recursive:true })
  writeFileSync(join(root, 'backend/test/wrong-question-conversation.spec.ts'), '// no textbook database')
  writeFileSync(join(root, 'backend/test/learning-evidence-ask.spec.ts'), 'process.env.ISSUE1074_DATABASE_URL')
  for (const executable of ['backend/node_modules/.bin/prisma', 'pg/createdb']) {
    const path = join(root, executable)
    writeFileSync(path, '#!/bin/sh\nprintf "%s\\n" "called" >> "$TRACE"\n')
    chmodSync(path, 0o755)
  }
  const script = readFileSync(new URL('../../backend/scripts/test-with-isolated-postgres.sh', import.meta.url), 'utf8')
  const start = script.indexOf('unset ISSUE1074_DATABASE_URL')
  const end = script.indexOf('\nfi', start) + 3
  assert.ok(start >= 0 && end > start)
  for (const [selection, expected] of [[['test/wrong-question-conversation.spec.ts'], 0], [['test/learning-evidence-ask.spec.ts'], 2], [null, 2]]) {
    const trace = join(root, 'trace')
    writeFileSync(trace, '')
    const env = { ...process.env, TRACE:trace, pg_bin:join(root, 'pg'), regression_port:'10000', ISSUE1074_DATABASE_URL:'external-must-not-leak' }
    if (selection) env.LOCAL_CI_TEST_FILES = JSON.stringify(selection); else delete env.LOCAL_CI_TEST_FILES
    const run = spawnSync('bash', ['-euc', script.slice(start, end) + '\nprintf "%s\\n" "${ISSUE1074_DATABASE_URL:-absent}" >> "$TRACE"'], { cwd:join(root, 'backend'), env, encoding:'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const lines = readFileSync(trace, 'utf8').trim().split('\n')
    assert.equal(lines.filter(line => line === 'called').length, expected)
    assert.equal(lines.at(-1).includes('issue1074_structured_rag'), expected === 2)
  }
})
