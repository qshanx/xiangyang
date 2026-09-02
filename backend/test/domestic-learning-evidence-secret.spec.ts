import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const scriptPath = resolve(__dirname, '../../deploy/scripts/ensure-learning-evidence-source-version-secret.cjs')
const deployScriptPath = resolve(__dirname, '../../deploy/scripts/deploy-domestic.sh')

test('domestic release provisions a stable learning evidence source version secret', () => {
  const directory = mkdtempSync(join(tmpdir(), 'xiangyang-learning-evidence-secret-'))
  const envPath = join(directory, '.env')
  const backupPath = join(directory, 'before-secret.env')
  const secondBackupPath = join(directory, 'before-secret-again.env')
  const original = 'DATABASE_URL=postgresql://example\n'

  try {
    writeFileSync(envPath, original, { mode: 0o600 })
    const first = spawnSync(process.execPath, [scriptPath, envPath, backupPath], { encoding: 'utf8' })
    assert.equal(first.status, 0, first.stderr)
    assert.equal(readFileSync(backupPath, 'utf8'), original)

    const firstSecret = readFileSync(envPath, 'utf8').match(/^LEARNING_EVIDENCE_SOURCE_VERSION_SECRET=(.+)$/m)?.[1]
    assert.ok(firstSecret && firstSecret.length >= 32)

    const second = spawnSync(process.execPath, [scriptPath, envPath, secondBackupPath], { encoding: 'utf8' })
    assert.equal(second.status, 0, second.stderr)
    assert.equal(readFileSync(envPath, 'utf8').match(/^LEARNING_EVIDENCE_SOURCE_VERSION_SECRET=(.+)$/m)?.[1], firstSecret)
    assert.equal(existsSync(secondBackupPath), false)

    assert.match(readFileSync(deployScriptPath, 'utf8'), /ensure-learning-evidence-source-version-secret\.cjs/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
