import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, readFileSync, readlinkSync, writeFileSync, statSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
const require = createRequire(import.meta.url)
const { configuration } = require('./configure-domestic-coach-agent.cjs')
const script = resolve('deploy/scripts/configure-domestic-coach-agent.cjs')
const model = { id: 42, name: 'deepseek-direct', provider: 'deepseek', modelCode: 'deepseek-flash',
  isActive: 1, isDefault: 1, capability: 'chat', fallbackModelId: null,
  apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', encryptedApiKey: 'fixture-only' }
const key = 'synthetic-deepseek-credential-only'

test('the deployed DeepSeek route, non-thinking mode and both business entrances agree', () => {
  const runtime = readFileSync('prototypes/ai-gateway-prototype/runtime.domestic.env', 'utf8')
  const routes = JSON.parse(runtime.match(/^AI_GATEWAY_MODEL_ROUTES=(.+)$/m)[1])
  const result = configuration(model, key, { AI_GATEWAY_MODEL_ALIASES: '{"qwen:qwen-plus":"coach-main"}' })
  const aliases = JSON.parse(result.backend.get('AI_GATEWAY_MODEL_ALIASES'))
  const route = routes[aliases['deepseek:deepseek-flash']]
  assert.ok(route, 'the actual domestic release must provide the configured DeepSeek alias')
  assert.equal(route.model, model.modelCode)
  assert.equal(route.disableThinking, true)
  assert.equal(result.gateway.get(route.apiKeyEnv), key)
  assert.equal(result.gateway.get(route.endpointEnv), model.apiEndpoint)
  assert.equal(result.backend.get('STUDENT_V1_SSE_AI_GATEWAY_ENABLED'), 'true')
  assert.equal(result.backend.get('STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED'), 'true')
  assert.equal(result.backend.get('STUDENT_CHAT_IMAGE_AI_GATEWAY_ENABLED'), 'false')
  assert.equal(aliases['qwen:qwen-plus'], 'coach-main')
  assert.ok(!JSON.stringify([...result.backend]).includes(key))
})

test('reject identity drift, new fallback, unapproved endpoint, bad key and route conflicts before writing', () => {
  for (const change of [{ name: 'another-model' }, { provider: 'qwen' }, { modelCode: 'another-model' },
    { isActive: 0 }, { isDefault: 0 }, { capability: 'transcription' }, { fallbackModelId: 7 },
    { apiEndpoint: 'https://example.com/chat' }, { apiEndpoint: 'https://api.deepseek.com/chat/completions' },
    { apiEndpoint: '' }, { apiEndpoint: null }]) {
    assert.throws(() => configuration({ ...model, ...change }, key, {}))
  }
  assert.throws(() => configuration(model, 'invalid\nkey', {}))
  assert.throws(() => configuration(model, key, { AI_GATEWAY_MODEL_ALIASES: '[]' }))
  assert.throws(() => configuration(model, key, { AI_GATEWAY_MODEL_ALIASES: '{"deepseek:deepseek-flash":"other"}' }))
})

function fixture(t, configuredModel = model) {
  const root = mkdtempSync(join(tmpdir(), 'coach-release-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const backend = join(root, 'backend'), gateway = join(root, 'gateway.env')
  for (const dir of ['node_modules/dotenv', 'node_modules/@prisma/client', 'dist/common']) mkdirSync(join(backend, dir), { recursive: true })
  writeFileSync(join(backend, 'package.json'), '{}')
  writeFileSync(join(backend, 'node_modules/dotenv/index.js'), `exports.parse = text => Object.fromEntries(text.split(/\\n/).filter(l => l.includes('=')).map(l => [l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));`)
  writeFileSync(join(backend, 'node_modules/@prisma/client/index.js'), `exports.PrismaClient = class { aiModel = { findMany: async query => {
    if (query.where.name !== 'deepseek-direct' || query.where.provider !== 'deepseek' || query.where.modelCode !== 'deepseek-flash' || query.where.fallbackModelId !== null || query.where.apiEndpoint !== '${model.apiEndpoint}' || query.where.isDefault !== 1 || !query.select.encryptedApiKey) throw Error('scope');
    return [${JSON.stringify(configuredModel)}]; } }; async $disconnect() {} };`)
  writeFileSync(join(backend, 'dist/common/crypto.util.js'), `exports.decrypt = () => '${key}';`)
  writeFileSync(join(backend, '.env'), 'DATABASE_URL=synthetic-only\nENCRYPTION_KEY=synthetic-only\nOTHER_SETTING=keep\nSTUDENT_V1_SSE_AI_GATEWAY_ENABLED=false\n')
  writeFileSync(gateway, 'GATEWAY_SECRET=synthetic-gateway-only\nOTHER_GATEWAY_SETTING=keep\n')
  return { backend, gateway, run: () => spawnSync(process.execPath, [script, gateway, backend], { encoding: 'utf8' }) }
}

test('actual provision CLI writes private config only, preserves unrelated settings and skips subsequent key access', t => {
  const f = fixture(t)
  const result = f.run()
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /modelId=42/)
  assert.ok(!(result.stdout + result.stderr).includes(key))
  for (const file of [f.gateway, join(f.backend, '.env')]) assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.match(readFileSync(f.gateway, 'utf8'), /OTHER_GATEWAY_SETTING=keep/)
  const backend = readFileSync(join(f.backend, '.env'), 'utf8')
  assert.match(backend, /OTHER_SETTING=keep/)
  assert.ok(!backend.includes(key))
  writeFileSync(join(f.backend, '.env'), backend.replace('STUDENT_V1_SSE_AI_GATEWAY_ENABLED=true', 'STUDENT_V1_SSE_AI_GATEWAY_ENABLED=false'))
  const operatorDisabled = readFileSync(join(f.backend, '.env'), 'utf8')
  writeFileSync(join(f.backend, 'node_modules/@prisma/client/index.js'), 'throw Error("must not read credentials again")')
  assert.equal(f.run().status, 0)
  assert.equal(readFileSync(join(f.backend, '.env'), 'utf8'), operatorDisabled)
})

test('a changed default aborts without mutation and without printing provider errors or secrets', t => {
  const f = fixture(t, { ...model, fallbackModelId: 7 })
  const before = [f.gateway, join(f.backend, '.env')].map(file => readFileSync(file, 'utf8'))
  const result = f.run()
  assert.notEqual(result.status, 0)
  assert.ok(!(result.stdout + result.stderr).includes(key))
  assert.deepEqual([f.gateway, join(f.backend, '.env')].map(file => readFileSync(file, 'utf8')), before)
})

test('actual release rollback restores both private configurations and the old gateway even before app switch', t => {
  const root = mkdtempSync(join(tmpdir(), 'coach-rollback-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const dir of ['backup', 'backend', 'release/deploy/scripts', 'project/deploy/targets', 'project/deploy/scripts', 'gateway']) mkdirSync(join(root, dir), { recursive: true })
  writeFileSync(join(root, 'backup/backend.env'), 'old-backend')
  writeFileSync(join(root, 'backup/domestic-gateway.env'), 'old-gateway')
  writeFileSync(join(root, 'backend/.env'), 'new-backend')
  writeFileSync(join(root, 'gateway/.env'), 'new-gateway')
  writeFileSync(join(root, 'release/deploy/scripts/deploy-ocr.cjs'), '')
  writeFileSync(join(root, 'project/deploy/scripts/deploy-pi-report.sh'), 'exit 0')
  writeFileSync(join(root, 'project/deploy/targets/domestic-ai-gateway.env'), 'DEPLOY_PATH="$ROOT/gateway"\n')
  writeFileSync(join(root, 'project/deploy/scripts/ai-gateway-release-lib.sh'), 'start_gateway() { printf "%s" "$1" > "$ROOT/restarted"; }; verify_gateway() { test "$(cat "$shared_env")" = old-gateway; }\n')
  const release = readFileSync('deploy/scripts/deploy-domestic.sh', 'utf8')
  const rollback = release.match(/rollback\(\) \{[\s\S]*?\n\}\ntrap rollback ERR(?: EXIT)?/)[0]
  const command = `
    set -eu
    ROOT="$1"; export ROOT
    PROJECT_DIR="$ROOT/project"; release_dir="$ROOT/release"; backup_dir="$ROOT/backup"; backend_dir="$ROOT/backend"
    domestic_gateway_env="$ROOT/gateway/.env"; coach_gateway_previous_release="$ROOT/old-release"
    rag_maintenance_marker="$ROOT/absent"; BACKEND_PM2_NAME=fixture
    backend_env_mutated=1; coach_gateway_mutated=1; switched=0
    rollback_grade7_math_recaps_candidate() { :; }; rollback_grade7_math_triangle_candidate() { :; }
    restore_path() { cp "$1" "$2"; }
    # The production script targets GNU mv; macOS fixtures use the same file move.
    mv() { if [ "$1" = -Tf ]; then shift; command mv -f "$@"; else command mv "$@"; fi; }
    ${rollback}
    exit 9
  `
  // Reproduce the previous entry behavior with the exact same exit path and
  // assertions: ERR alone does not catch an explicit exit; EXIT must restore it.
  const previous = spawnSync('bash', ['-c', command.replace('trap rollback ERR EXIT', 'trap rollback ERR'), 'fixture', root], { encoding: 'utf8' })
  assert.equal(previous.status, 9)
  assert.equal(readFileSync(join(root, 'backend/.env'), 'utf8'), 'new-backend')
  assert.equal(readFileSync(join(root, 'gateway/.env'), 'utf8'), 'new-gateway')
  const result = spawnSync('bash', ['-c', command, 'fixture', root], { encoding: 'utf8' })
  assert.equal(result.status, 9, result.stderr)
  assert.equal(readFileSync(join(root, 'backend/.env'), 'utf8'), 'old-backend')
  assert.equal(readFileSync(join(root, 'gateway/.env'), 'utf8'), 'old-gateway')
  assert.equal(readFileSync(join(root, 'restarted'), 'utf8'), join(root, 'old-release'))
  assert.equal(readlinkSync(join(root, 'gateway/current')), join(root, 'old-release'))
  writeFileSync(join(root, 'project/deploy/scripts/ai-gateway-release-lib.sh'), 'start_gateway() { return 13; }; verify_gateway() { touch "$ROOT/false-success"; }\n')
  const failed = spawnSync('bash', ['-c', command, 'fixture', root], { encoding: 'utf8' })
  assert.equal(failed.status, 9)
  assert.match(failed.stderr, /网关回滚需管理员处理/)
  assert.throws(() => statSync(join(root, 'false-success')))
})
