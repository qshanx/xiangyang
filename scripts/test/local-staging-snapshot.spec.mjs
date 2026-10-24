import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, statSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const source = readFileSync(new URL('../local-staging.sh', import.meta.url), 'utf8')
const copy = source.match(/^copy_local_snapshot\(\) \{[\s\S]*?^\}/m)?.[0]
assert.ok(copy)

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'staging-snapshot-'))
  const input = join(directory, 'existing local.dump'), output = join(directory, 'independent.dump'), calls = join(directory, 'calls')
  const content = Buffer.from('synthetic local staging archive')
  writeFileSync(input, content)
  const hash = createHash('sha256').update(content).digest('hex')
  return {
    input, output, content, calls, hash,
    run(file = input, expected = hash, invalidArchive = false) {
      return spawnSync('bash', ['-c', `set -euo pipefail
fail() { printf '%s\\n' "$*" >&2; exit 1; }
psql() { exit 99; }; dropdb() { exit 99; }; createdb() { exit 99; }
${copy}
# The archive inspector records only its arguments; database commands fail closed.
pg_restore() { printf '%s\\n' "$*" >> "$SNAPSHOT_CALLS"; [[ "$INVALID_ARCHIVE" != invalid ]]; }
copy_local_snapshot "$1" "$2" "$3"`, 'fixture', file, expected, output], {
        encoding: 'utf8', env: { PATH: process.env.PATH, SNAPSHOT_CALLS: calls, INVALID_ARCHIVE: invalidArchive ? 'invalid' : '' }, timeout: 5000,
      })
    },
    remove() { rmSync(directory, { recursive: true, force: true }) },
  }
}

test('explicit local snapshot is privately copied and inspected after SHA256 verification', () => {
  const f = fixture()
  try {
    const result = f.run()
    assert.equal(result.status, 0, result.stderr)
    assert.deepEqual(readFileSync(f.input), f.content)
    assert.deepEqual(readFileSync(f.output), f.content)
    assert.equal(statSync(f.output).mode & 0o777, 0o600)
    assert.equal(readFileSync(f.calls, 'utf8'), `--list ${f.output}.partial\n`)
    assert.equal(existsSync(f.output + '.partial'), false)
  } finally { f.remove() }
})

for (const [name, file, hash] of [
  ['relative path', 'relative.dump', undefined],
  ['missing hash', undefined, ''],
  ['malformed hash', undefined, 'invalid'],
  ['hash mismatch', undefined, '0'.repeat(64)],
]) test(`invalid local snapshot fails before archive or database consumption: ${name}`, () => {
  const f = fixture()
  try {
    const result = f.run(file ?? f.input, hash ?? f.hash)
    assert.equal(result.status, 1)
    assert.equal(existsSync(f.output), false)
    assert.equal(existsSync(f.output + '.partial'), false)
    assert.equal(existsSync(f.calls), false)
    assert.deepEqual(readFileSync(f.input), f.content)
  } finally { f.remove() }
})

test('matching hash cannot admit an invalid PostgreSQL archive', () => {
  const f = fixture()
  try {
    const result = f.run(f.input, f.hash, true)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /未触及数据库/)
    assert.equal(existsSync(f.output), false)
    assert.equal(existsSync(f.output + '.partial'), false)
    assert.deepEqual(readFileSync(f.input), f.content)
  } finally { f.remove() }
})
