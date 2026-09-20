import test from 'node:test'
import assert from 'node:assert/strict'
import { classify, isReadAloudVersionOnly } from '../local-ci-plan.mjs'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const readAloudPath = 'backend/src/student/student-read-aloud.service.ts'
const oldSource = "const PREPROCESSING_VERSION = 'visible-english-v1:voice-v1'\nfunction authorize() { return true }\n"
const newSource = oldSource.replace('voice-v1', 'emily-gb-v2')

test('read-aloud exception allows only one version literal and retains every other byte', () => {
  assert.equal(isReadAloudVersionOnly(oldSource, newSource), true)
  assert.equal(isReadAloudVersionOnly(oldSource.replace("voice-v1'", "voice-v1' // keep"), newSource.replace("emily-gb-v2'", "emily-gb-v2' // keep")), true)
  assert.equal(isReadAloudVersionOnly(oldSource, newSource.replace("emily-gb-v2'", "emily-gb-v2' // changed")), false)
  for (const after of [newSource.replace('true', 'false'), newSource + 'run()\n', '', newSource + newSource, newSource.replace("'visible-english-v1:emily-gb-v2'", 'getVersion()')]) {
    assert.equal(isReadAloudVersionOnly(oldSource, after), false)
  }
  assert.equal(isReadAloudVersionOnly('', newSource), false)
  assert.equal(classify([readAloudPath]), 'full', 'path alone cannot authorize the exception')
  assert.equal(classify([readAloudPath], true), 'read-aloud')
  assert.equal(classify([readAloudPath, 'backend/src/auth/auth.service.ts'], true), 'full')
  assert.equal(classify(['backend/test/read-aloud-audio-store.spec.ts']), 'read-aloud')
  assert.equal(classify(['prototypes/ai-gateway-prototype/runtime.domestic.env', 'prototypes/ai-gateway-prototype/.env.example']), 'config')
  assert.equal(classify(['prototypes/ai-gateway-prototype/runtime.unknown.env']), 'full')
})

test('planner verifies the complete working tree diff against the real baseline', () => {
  const root = mkdtempSync(join(tmpdir(), 'read-aloud-plan-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, env, encoding: 'utf8' }).trim()
  const moduleUrl = new URL('../local-ci-plan.mjs', import.meta.url).href
  const plan = () => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `import { changes } from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify(changes('HEAD', 'fixture')))`], { cwd: root, env, encoding: 'utf8' }))
  try {
    mkdirSync(join(root, 'backend/src/student'), { recursive: true })
    writeFileSync(join(root, readAloudPath), oldSource)
    git('init', '-q'); git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.invalid')
    git('add', '.'); git('commit', '-qm', 'baseline')
    writeFileSync(join(root, readAloudPath), newSource)
    assert.equal(plan().scope, 'read-aloud')
    mkdirSync(join(root, 'frontend/src'), { recursive: true })
    writeFileSync(join(root, 'frontend/src/Test.vue'), '<template />')
    assert.deepEqual(plan().components, ['frontend', 'read-aloud'])
    writeFileSync(join(root, readAloudPath), newSource.replace('true', 'false'))
    assert.equal(plan().scope, 'full', 'an extra authorization edit must not inherit the literal exemption')
    rmSync(join(root, readAloudPath))
    assert.equal(plan().scope, 'full', 'deletion must fail closed')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('documentation and CI configuration avoid business regression', () => {
  assert.equal(classify(['docs/local-ci.md', 'AGENTS.md']), 'docs')
  assert.equal(classify(['scripts/local-ci.sh', '.github/workflows/deploy-production.yml', 'docs/local-ci.md']), 'config')
})
test('isolated component changes select the component gate', () => {
  for (const [file, scope] of [['frontend/src/views/admin/Tokens.vue', 'frontend'], ['backend/src/tokens/tokens.service.ts', 'backend'], ['ocr-service/server.js', 'ocr'], ['prototypes/ai-gateway-prototype/server.mjs', 'gateway']]) assert.equal(classify([file]), scope)
})
test('diagram prompt-only changes select the constrained prompt gate', () => {
  assert.equal(classify([
    'backend/src/rag/llm.service.ts',
    'backend/src/student/wrong-question-coach-instructions.ts',
    'backend/test/llm-stream-empty-response.spec.ts',
    'backend/test/wrong-question-learning-map-ai.spec.ts',
  ]), 'coach-prompts')
})
test('vocabulary changes require the complete learner journey gate', () => {
  for (const file of [
    'backend/src/vocabulary/vocabulary-learning.service.ts',
    'backend/test/vocabulary-learning.postgres.integration.spec.ts',
    'frontend/src/views/student/VocabularyCoach.vue',
    'frontend/test/vocabulary-coach.browser.integration.spec.mjs',
  ]) assert.equal(classify([file]), 'full', file)
})
test('shared, schema, dependency and unknown changes remain full; independent components combine', () => {
  for (const paths of [['backend/prisma/schema.prisma'], ['frontend/package-lock.json'], ['backend/src/auth/auth.service.ts'], ['frontend/src/modules/auth-session.ts'], ['backend/src/learning-core/public/v1/index.ts'], ['scripts/new-unmapped-script.sh'], ['docs/prompt.txt']]) assert.equal(classify(paths), 'full', paths.join(','))
  assert.equal(classify(['frontend/src/App.vue', 'backend/src/tokens/tokens.service.ts']), 'partial')
})

test('reviewed release probe scripts select configuration without widening unknown deployment files', () => {
  const files = [
    'deploy/scripts/ai-gateway-release-lib.sh', 'deploy/scripts/ai-gateway-release-lib.spec.sh',
    'deploy/scripts/deploy-ai-gateway-release.sh', 'deploy/scripts/verify-ai-gateway-model.sh',
    'deploy/scripts/speech-probe-failure.mjs', 'deploy/scripts/speech-probe-failure.spec.mjs',
  ]
  assert.equal(classify(files), 'config')
  assert.equal(classify([...files, 'backend/prisma/schema.prisma']), 'full')
  assert.equal(classify(['deploy/scripts/new-release-command.sh']), 'full')
})
