import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

test('explicit all/off and ordinary keep; credentials stay at the gateway', t => {
  const dir = mkdtempSync(join(tmpdir(), 'voice-config-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const gateway = join(dir, 'gateway.env'), backend = join(dir, 'backend.env')
  writeFileSync(gateway, 'GATEWAY_SECRET=existing\n')
  writeFileSync(backend, 'STUDENT_VOICE_INPUT_TEST_ENABLED=false\nSTUDENT_VOICE_INPUT_TEST_USER_IDS=7\nOTHER=keep\n')
  const run = input => spawnSync(process.execPath, ['deploy/scripts/configure-domestic-voice.cjs', gateway, backend], { input, encoding: 'utf8' })
  assert.equal(run('').status, 0)
  assert.match(readFileSync(backend, 'utf8'), /ENABLED=false/)
  const key = 'synthetic-provider-key-1234'
  const configured = run(JSON.stringify({ audience: 'all', apiKey: key }))
  assert.equal(configured.status, 0, configured.stderr)
  assert.match(readFileSync(backend, 'utf8'), /ENABLED=true/)
  assert.match(readFileSync(backend, 'utf8'), /USER_IDS=\*/)
  assert.match(readFileSync(backend, 'utf8'), /DAILY_LIMIT=20/)
  assert.match(readFileSync(backend, 'utf8'), /OTHER=keep/)
  assert.equal(readFileSync(backend, 'utf8').includes(key), false)
  assert.equal(configured.stdout.includes(key), false)
  assert.equal(statSync(gateway).mode & 0o777, 0o600)
  assert.match(readFileSync(gateway, 'utf8'), /volcengine-asr/)
  assert.equal(run(JSON.stringify({ audience: 'off' })).status, 0)
  assert.equal(run(JSON.stringify({ audience: 'keep', apiKey: key })).status, 0)
  assert.match(readFileSync(backend, 'utf8'), /ENABLED=false/)
  const before = readFileSync(gateway, 'utf8')
  assert.notEqual(run(JSON.stringify({ audience: 'all', apiKey: 'bad\nINJECTED=true' })).status, 0)
  assert.equal(readFileSync(gateway, 'utf8'), before)
  assert.notEqual(run(JSON.stringify({ audience: 'all', command: 'arbitrary' })).status, 0)
})

test('ordinary domestic releases close optional voice configuration stdin', () => {
  const release = readFileSync('deploy/scripts/deploy-domestic.sh', 'utf8')
  assert.match(release, /configure-domestic-voice\.cjs" "\$domestic_gateway_env" "\$backend_dir\/\.env" <\/dev\/null/)
})
