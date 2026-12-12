// One-time, fail-closed cleanup authorized in issue #779. No schema changes.
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const { PrismaClient } = require('@prisma/client')
const ownedTables = new Set([
  'public.users', 'public.student_profiles', 'public.user_roles', 'public.login_logs',
  'public.token_usages', 'public.chat_sessions', 'public.chat_messages',
  'public.chat_sessions_v2', 'public.chat_messages_v2', 'public.tutor_answer_identities',
  'public.read_aloud_audio',
  'public.learner_activity_inbox', 'public.learner_activity_identities',
  'public.learner_activity_index_states', 'public.learning_evidence_records',
  'public.learning_evidence_streams',
])
const quote = value => '"' + value.replaceAll('"', '""') + '"'
const tableName = key => key.split('.').map(quote).join('.')
const targetSql = `((name = '教练发布验收' AND username ~ '^coachsmoke[0-9]{13}[0-9a-f]{8}$')
 OR (name = '朗读发布验收' AND username ~ '^audiocheck[0-9]{13}[0-9a-f]{6}$'))
 AND created_at < '2026-09-21T00:00:00+08:00'`

async function cleanup(tx) {
  const users = await tx.$queryRawUnsafe(`SELECT id, ctid::text AS rowid FROM public.users WHERE ${targetSql} ORDER BY id FOR UPDATE`)
  const ids = users.map(row => row.id)
  const before = await tx.$queryRawUnsafe('SELECT count(*)::int AS count FROM public.users')
  if (!ids.length) return { deletedAccounts: 0, rows: {}, remainingUsers: before[0].count }
  if (ids.length > 1000) throw Error('Unexpected test-account count; aborting')
  const elevated = await tx.$queryRawUnsafe(`SELECT count(*)::int AS count FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id = ANY($1::int[]) AND r.name NOT IN ('student','parent')`, ids)
  if (elevated[0].count) throw Error('Matched accounts have non-student/parent roles; aborting')
  const fks = await tx.$queryRawUnsafe(`SELECT
    ns.nspname || '.' || cl.relname AS child, pn.nspname || '.' || pl.relname AS parent,
    array_agg(ca.attname ORDER BY k.ord) AS child_columns,
    array_agg(pa.attname ORDER BY k.ord) AS parent_columns
    FROM pg_constraint fk JOIN pg_class cl ON cl.oid=fk.conrelid
    JOIN pg_namespace ns ON ns.oid=cl.relnamespace
    JOIN pg_class pl ON pl.oid=fk.confrelid JOIN pg_namespace pn ON pn.oid=pl.relnamespace
    CROSS JOIN LATERAL unnest(fk.conkey,fk.confkey) WITH ORDINALITY k(child_num,parent_num,ord)
    JOIN pg_attribute ca ON ca.attrelid=cl.oid AND ca.attnum=k.child_num
    JOIN pg_attribute pa ON pa.attrelid=pl.oid AND pa.attnum=k.parent_num
    WHERE fk.contype='f' GROUP BY fk.oid, ns.nspname,cl.relname,pn.nspname,pl.relname`)
  const rows = new Map([['public.users', new Set(users.map(row => row.rowid))]])
  const edges = new Map()
  let changed = true
  while (changed) {
    changed = false
    for (const fk of fks) {
      if (!rows.has(fk.parent)) continue
      const join = fk.child_columns.map((column, i) => `c.${quote(column)}=p.${quote(fk.parent_columns[i])}`).join(' AND ')
      const found = await tx.$queryRawUnsafe(`SELECT c.ctid::text AS rowid FROM ${tableName(fk.child)} c WHERE EXISTS (SELECT 1 FROM ${tableName(fk.parent)} p WHERE p.ctid::text=ANY($1::text[]) AND ${join}) FOR UPDATE`, [...rows.get(fk.parent)])
      if (!found.length) continue
      if (!ownedTables.has(fk.child)) throw Error(`Unapproved related table ${fk.child}: ${found.length} rows; no changes committed`)
      if (!edges.has(fk.parent)) edges.set(fk.parent, new Set())
      edges.get(fk.parent).add(fk.child)
      if (!rows.has(fk.child)) rows.set(fk.child, new Set())
      for (const row of found) if (!rows.get(fk.child).has(row.rowid)) { rows.get(fk.child).add(row.rowid); changed = true }
    }
  }
  // A dependent record must not also belong to a real user.
  for (const fk of fks.filter(fk => fk.parent === 'public.users' && rows.has(fk.child))) {
    if (fk.parent_columns.length !== 1 || fk.parent_columns[0] !== 'id') throw Error('Unexpected user reference')
    const count = await tx.$queryRawUnsafe(`SELECT count(*)::int AS count FROM ${tableName(fk.child)} WHERE ctid::text=ANY($1::text[]) AND ${quote(fk.child_columns[0])} IS NOT NULL AND NOT (${quote(fk.child_columns[0])}=ANY($2::int[]))`, [...rows.get(fk.child)], ids)
    if (count[0].count) throw Error(`Related real-user data in ${fk.child}; aborting`)
  }
  const order = [], visited = new Set(), active = new Set()
  function visit(key) {
    if (active.has(key)) throw Error('Cyclic references; aborting')
    if (visited.has(key)) return
    active.add(key)
    for (const child of edges.get(key) || []) visit(child)
    active.delete(key); visited.add(key); order.push(key)
  }
  visit('public.users')
  const counts = {}
  for (const key of order) {
    const removed = await tx.$executeRawUnsafe(`DELETE FROM ${tableName(key)} WHERE ctid::text=ANY($1::text[])`, [...rows.get(key)])
    if (removed !== rows.get(key).size) throw Error(`Concurrent change in ${key}; aborting`)
    counts[key] = removed
  }
  const after = await tx.$queryRawUnsafe('SELECT count(*)::int AS count FROM public.users')
  const remaining = await tx.$queryRawUnsafe(`SELECT count(*)::int AS count FROM public.users WHERE ${targetSql}`)
  if (remaining[0].count || before[0].count - after[0].count !== ids.length) throw Error('Account reconciliation failed')
  return { deletedAccounts: ids.length, rows: counts, remainingUsers: after[0].count }
}

function verifyBackup(backup) {
  const container = process.env.PG_BACKUP_DOCKER_CONTAINER
  if (container && !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(container)) throw Error('Invalid PG_BACKUP_DOCKER_CONTAINER')
  let manifest
  try {
    manifest = JSON.parse(fs.readFileSync(`${backup}.manifest.json`, 'utf8'))
  } catch {
    throw Error('Missing or invalid database backup manifest')
  }
  const fd = fs.openSync(backup, 'r')
  try {
    const stat = fs.fstatSync(fd)
    if (!stat.isFile() || stat.size < 1024 || manifest?.sizeBytes !== stat.size) throw Error('Invalid database backup size')
    // Positional reads leave this same descriptor at byte zero for pg_restore.
    const hash = createHash('sha256'), chunk = Buffer.alloc(64 * 1024)
    let offset = 0
    while (offset < stat.size) {
      const count = fs.readSync(fd, chunk, 0, chunk.length, offset)
      if (!count) throw Error('Truncated database backup')
      if (!offset && chunk.toString('latin1', 0, 5) !== 'PGDMP') throw Error('Expected PostgreSQL custom-format backup')
      hash.update(chunk.subarray(0, count))
      offset += count
    }
    if (offset !== stat.size || hash.digest('hex') !== manifest.sha256) throw Error('Database backup checksum mismatch')

    // Decode the archive offline. Never connect to a database or log the SQL.
    const args = ['--format=custom', '--file=-']
    const result = spawnSync(container ? 'docker' : 'pg_restore',
      container ? ['exec', '-i', container, 'pg_restore', ...args] : args,
      { stdio: [fd, 'ignore', 'ignore'] })
    if (result.error || result.status !== 0) throw Error('Database backup failed pg_restore verification')
  } finally { fs.closeSync(fd) }
}

async function main() {
  const backup = process.argv[2], report = process.argv[3]
  if (!backup || !report) throw Error('Verified database backup required')
  verifyBackup(backup)
  const prisma = new PrismaClient()
  try {
    const result = await prisma.$transaction(cleanup, { isolationLevel: 'Serializable', timeout: 120000 })
    fs.writeFileSync(report, JSON.stringify(result, null, 2) + '\n', { mode: 0o600 })
    console.log(JSON.stringify(result))
  } finally { await prisma.$disconnect() }
}
module.exports = { cleanup }
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1 })
