import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { spawnSync } from 'node:child_process'

const reader = resolve('deploy/scripts/read-ai-gateway-env.mjs')

function read(contents, args) {
  const directory = mkdtempSync(join(tmpdir(), 'xiangyang-gateway-env-'))
  const file = join(directory, 'runtime.env')
  writeFileSync(file, contents)
  try {
    return spawnSync(process.execPath, [reader, '--file', file, ...args], { encoding: 'utf8' })
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

test('chat backend parsing normalizes quotes, whitespace, and case', () => {
  const result = read('AI_GATEWAY_CHAT_BACKEND = " LiteLLM " # deployment topology\n', ['--chat-backend'])
  assert.equal(result.status, 0)
  assert.equal(result.stdout, 'litellm')
})

test('chat backend defaults to direct and rejects unsupported values', () => {
  assert.equal(read('GATEWAY_SECRET=not-read\n', ['--chat-backend']).stdout, 'direct')
  const invalid = read('AI_GATEWAY_CHAT_BACKEND=sidecar\n', ['--chat-backend'])
  assert.equal(invalid.status, 2)
  assert.match(invalid.stderr, /must be direct or litellm/)
})
