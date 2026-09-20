import test from 'node:test'
import assert from 'node:assert/strict'
import { classify } from '../local-ci-plan.mjs'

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
