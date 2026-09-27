import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, cpSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

test('gateway npm test runs with only the files actually copied into its Docker image', t => {
  const source = resolve('prototypes/ai-gateway-prototype')
  const staged = mkdtempSync(join(tmpdir(), 'gateway-image-files-'))
  t.after(() => rmSync(staged, { recursive: true, force: true }))
  for (const line of readFileSync(join(source, 'Dockerfile'), 'utf8').split('\n')) {
    if (!line.startsWith('COPY ')) continue
    const parts = line.trim().split(/\s+/).slice(1)
    assert.equal(parts.pop(), './', 'Extend staging if the Docker COPY destination changes')
    for (const file of parts) cpSync(join(source, file), join(staged, file), { recursive: true })
  }
  const result = spawnSync('npm', ['test'], { cwd: staged, encoding: 'utf8', timeout: 30000 })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})
