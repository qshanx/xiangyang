import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildUsageReview, renderUsageReview, aggregateSnapshotCopy, readSnapshotAggregate } from '../product-usage-review.mjs'

const exported = () => ({
  schemaVersion: 1,
  source: {
    kind: 'dashboard-export', reference: 'administrator aggregate export',
    capturedAt: '2026-10-02T12:00:00Z', environment: 'production',
    codeCommit: 'a'.repeat(40), deployedVersion: 'unknown',
    trafficExclusion: { status: 'partial', policy: 'configured user exclusions; other test accounts unknown', excludedUsers: 2 },
  },
  dashboard: {
    startDate: '2026-09-26', endDate: '2026-10-02',
    collectedAt: '2026-09-21T00:00:00Z', asOf: '2026-10-02T11:00:00Z', observedThrough: '2026-10-02T11:00:00Z',
    newUsers: 4, activation: { users: 1, eligible: 2, pending: 2, uncovered: 0 },
    modules: [
      { module: 'ai_coach', users: 3, visitors: 8, visits: 12, actions: 9, questions: 9,
        reliability: { success: 12, failed: 2, cancelled: 1 } },
      { module: 'wrong_book', users: 2, visitors: 7, visits: 9, actions: 6, uploads: 2, details: 3, coaching: 1,
        reliability: { success: 4, failed: 1, cancelled: 0 } },
    ],
    testCenter: { sample: { attempts: 6, students: 3 }, inProgress: 4,
      stages: [{ action: 'started', attempts: 6 }, { action: 'submitted', attempts: 2 }, { action: 'published', attempts: 1 }],
      blocked: [{ action: 'deadline_blocked', attempts: 1, students: 1 }, { action: 'save_conflict', attempts: 1, students: 1 }] },
  },
})

test('in-progress attempts and unpublished submissions never become failed or lost students', () => {
  const review = buildUsageReview(exported())
  assert.equal(review.testCenter.inProgressAttempts, 4)
  assert.equal(review.testCenter.awaitingPublicationAttempts, 1)
  assert.equal(review.testCenter.failedAttempts, null)
  assert.equal(review.testCenter.stages[1].students, null)
  assert.deepEqual(review.ranking.items, [])
  assert.match(renderUsageReview(review), /仍在进行/)
})

test('module visitors, actions and AI calls retain separate units and do not form an invented funnel', () => {
  const review = buildUsageReview(exported())
  assert.equal(review.modules[0].activeStudents, 3)
  assert.equal(review.modules[0].aiCalls.failed, 2)
  assert.equal(review.modules[0].failedStudents, null)
  assert.equal(review.modules[0].inProgressStudents, null)
  assert.match(review.modules[0].aiCalls.scope, /学生.*排除|排除.*学生/)
  assert.match(review.ranking.reason, /cohort|同一/)
  assert.equal('conversionRate' in review.modules[0], false)
})

test('identity and content fields from aggregate exports are never copied into a report', () => {
  const data = exported()
  data.dashboard.learner = { name: 'private-person', phone: 'private-phone', id: 76 }
  data.dashboard.modules[0].token = 'private-token'
  data.source.password = 'private-password'
  const text = JSON.stringify(buildUsageReview(data)) + renderUsageReview(buildUsageReview(data))
  assert.doesNotMatch(text, /private-|learnerId|phone|token|password/)
})

test('empty cohorts stay unavailable rather than yielding zero percent or top exits', () => {
  const data = exported()
  data.dashboard.testCenter = { sample: { attempts: 0, students: 0 }, inProgress: 0,
    stages: ['started', 'submitted', 'published'].map(action => ({ action, attempts: 0 })), blocked: [] }
  const review = buildUsageReview(data)
  assert.equal(review.testCenter.stages[1].rate, null)
  assert.deepEqual(review.ranking.items, [])
})

test('missing source or incompatible cohorts reject an apparently valid success report', () => {
  const data = exported()
  delete data.source.trafficExclusion
  assert.throws(() => buildUsageReview(data), /trafficExclusion/)
  const invalid = exported()
  invalid.dashboard.testCenter.stages[2].attempts = 4
  assert.throws(() => buildUsageReview(invalid), /cohort|阶段/)
  const inconsistent = exported()
  inconsistent.dashboard.testCenter.inProgress = 3
  assert.throws(() => buildUsageReview(inconsistent), /inProgress/)
  const negative = exported()
  negative.dashboard.modules[0].users = -1
  assert.throws(() => buildUsageReview(negative), /非负整数/)
})

test('collection gaps and unknown deployed version remain visible', () => {
  const data = exported()
  data.dashboard.collectedAt = '2026-09-29T00:00:00Z'
  const review = buildUsageReview(data)
  assert.ok(review.limitations.some(text => text.includes('采集起始')))
  assert.ok(review.limitations.some(text => text.includes('部署版本')))
  assert.equal(review.source.trafficExclusion.status, 'partial')
})

test('the command accepts a real dashboard envelope and writes only sanitized reports', () => {
  const dir = mkdtempSync(join(tmpdir(), 'usage-review-'))
  try {
    const input = join(dir, 'aggregate.json'), output = join(dir, 'review.md'), json = join(dir, 'review.json')
    writeFileSync(input, JSON.stringify(exported()))
    const run = spawnSync(process.execPath, [fileURLToPath(new URL('../product-usage-review.mjs', import.meta.url)),
      '--input', input, '--output', output, '--json-output', json], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.match(readFileSync(output, 'utf8'), /主要受阻.*不能|不能.*排名/)
    assert.equal(JSON.parse(readFileSync(json, 'utf8')).schemaVersion, 1)
    writeFileSync(input, '{broken input private-token')
    const rejected = spawnSync(process.execPath, [fileURLToPath(new URL('../product-usage-review.mjs', import.meta.url)),
      '--input', input], { encoding: 'utf8' })
    assert.notEqual(rejected.status, 0)
    assert.doesNotMatch(rejected.stderr, /private-token/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

const snapshotCopy = () => {
  const tables = {
    users: { columns: ['id', 'status', 'created_at', 'username', 'password'], rows: [
      ['1', '1', '2026-09-26 00:00:00', 'private-student', 'private-password'],
      ['2', '1', '2026-09-26 00:00:00', 'private-excluded', 'private-password'],
      ['3', '-1', '2026-09-26 00:00:00', 'private-disabled', 'private-password']] },
    roles: { columns: ['id', 'name'], rows: [['1', 'student']] },
    user_roles: { columns: ['user_id', 'role_id'], rows: [['1', '1'], ['2', '1'], ['3', '1']] },
    product_analytics_collection: { columns: ['id', 'started_at'], rows: [['1', '2026-09-21 00:00:00']] },
    product_analytics_events: { columns: ['user_id', 'event_id', 'module', 'action', 'received_at'], rows: [
      ['1', 'viewed', 'ai_coach', 'module_viewed', '2026-09-26 01:00:00'],
      ['1', 'test-center:attempt1:save_conflict', 'test_center', 'test_save_conflict', '2026-09-27 00:00:00']] },
    chat_sessions: { columns: ['id', 'user_id'], rows: [['s1', '1'], ['s2', '2']] },
    chat_sessions_v2: { columns: ['id', 'user_id'], rows: [] },
    chat_messages: { columns: ['session_id', 'role', 'created_at', 'content'], rows: [
      ['s1', 'user', '2026-09-26 01:00:00', 'private-question'], ['s2', 'user', '2026-09-26 01:00:00', 'private-excluded-question']] },
    chat_messages_v2: { columns: ['session_id', 'role', 'created_at'], rows: [] },
    wrong_questions: { columns: ['user_id', 'source_type', 'created_at'], rows: [['1', 'student_upload', '2026-09-27 00:00:00']] },
    ai_call_metrics: { columns: ['operation', 'outcome', 'created_at'], rows: [['coach_chat', 'failed', '2026-09-26 01:00:00.123+00']] },
    test_center_attempts: { columns: ['id', 'student_id', 'started_at', 'submitted_at', 'reviewed_at'], rows: [
      ['attempt1', '1', '2026-09-26 01:00:00', '2026-09-28 00:00:00', '\\N'],
      ['attempt2', '1', '2026-09-29 01:00:00', '\\N', '\\N'],
      ['excluded-attempt', '2', '2026-09-26 01:00:00', '\\N', '\\N']] },
  }
  return Object.entries(tables).map(([table, { columns, rows }]) => `COPY public.${table} (${columns.join(', ')}) FROM stdin;\n${rows.map(row => row.join('\t')).join('\n')}${rows.length ? '\n' : ''}\\.\n`).join('\n')
}

test('offline COPY keeps attempt cohort through later submissions, exclusions and PII private', () => {
  const data = exported()
  data.source.kind = 'domestic-snapshot'
  data.source.trafficExclusion.userIds = [2]
  const aggregate = aggregateSnapshotCopy(snapshotCopy(), data)
  assert.equal(aggregate.dashboard.sample.eligibleStudentAccounts, 1)
  assert.equal(aggregate.dashboard.modules[0].questions, 1)
  assert.equal(aggregate.dashboard.testCenter.sample.attempts, 2)
  assert.equal(aggregate.dashboard.testCenter.stages[1].attempts, 1)
  assert.equal(aggregate.dashboard.testCenter.inProgress, 1)
  assert.equal(aggregate.dashboard.testCenter.blocked[1].attempts, 1)
  const result = buildUsageReview(aggregate)
  assert.equal(result.testCenter.awaitingPublicationAttempts, 1)
  assert.equal(result.modules[0].failedStudents, null)
  assert.doesNotMatch(JSON.stringify(result) + renderUsageReview(result), /private-|attempt1|excluded-attempt|userIds|password/)
})

test('snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data', () => {
  const data = exported()
  data.source.kind = 'domestic-snapshot'
  assert.throws(() => aggregateSnapshotCopy(snapshotCopy().replace('COPY public.users (id,', 'COPY public.users (private_id,'), data), /必需列/)
  assert.throws(() => aggregateSnapshotCopy(snapshotCopy().replace('COPY public.roles', 'COPY public.unapproved'), data), /未知/)
  const dir = mkdtempSync(join(tmpdir(), 'usage-snapshot-'))
  try {
    const dump = join(dir, 'snapshot.dump')
    writeFileSync(dump, 'private-database-content')
    data.source.snapshotSha256 = 'a'.repeat(64)
    assert.throws(() => readSnapshotAggregate(dump, data), /SHA-256.*不一致/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})


test('snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials', () => {
  const dir = mkdtempSync(join(tmpdir(), 'usage-snapshot-cli-'))
  try {
    const dump = join(dir, 'database.dump'), sql = join(dir, 'copy.sql'), args = join(dir, 'restore-args.json')
    const input = join(dir, 'source.json'), output = join(dir, 'report.json')
    writeFileSync(dump, 'verified bytes'); writeFileSync(sql, snapshotCopy())
    writeFileSync(join(dir, 'pg_restore'), `#!/usr/bin/env node\nconst fs=require('fs'); fs.writeFileSync(process.env.USAGE_TEST_ARGS, JSON.stringify(process.argv.slice(2))); process.stdout.write(fs.readFileSync(process.env.USAGE_TEST_COPY, 'utf8'));\n`, { mode: 0o755 })
    const data = exported()
    data.source.kind = 'domestic-snapshot'
    data.source.snapshotSha256 = createHash('sha256').update(readFileSync(dump)).digest('hex')
    data.source.trafficExclusion.userIds = [2]
    writeFileSync(input, JSON.stringify(data))
    const run = spawnSync(process.execPath, [fileURLToPath(new URL('../product-usage-review.mjs', import.meta.url)),
      '--input', input, '--snapshot', dump, '--json-output', output], { encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, USAGE_TEST_ARGS: args, USAGE_TEST_COPY: sql } })
    assert.equal(run.status, 0, run.stderr)
    const called = JSON.parse(readFileSync(args, 'utf8'))
    assert.ok(called.includes('--file=-'))
    assert.ok(called.includes('--data-only'))
    assert.ok(called.includes('--table=product_analytics_events'))
    assert.equal(called.some(arg => /^--(dbname|host|port|username)|^-d$/.test(arg)), false)
    const report = JSON.parse(readFileSync(output, 'utf8'))
    assert.equal(report.source.trafficExclusion.excludedUsers, 1)
    assert.equal(report.testCenter.sample.attempts, 2)
    assert.doesNotMatch(run.stdout + readFileSync(output, 'utf8'), /private-|attempt1|userIds|password/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
