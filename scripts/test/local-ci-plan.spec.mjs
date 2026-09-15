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
test('vocabulary changes require the complete learner journey gate', () => {
  for (const file of [
    'backend/src/vocabulary/vocabulary-learning.service.ts',
    'backend/test/vocabulary-learning.postgres.integration.spec.ts',
    'frontend/src/views/student/VocabularyCoach.vue',
    'frontend/test/vocabulary-coach.browser.integration.spec.mjs',
  ]) assert.equal(classify([file]), 'full', file)
})
test('shared, schema, dependency, mixed and unknown changes fall back to full', () => {
  for (const paths of [['backend/prisma/schema.prisma'], ['frontend/package-lock.json'], ['backend/src/auth/auth.service.ts'], ['frontend/src/modules/auth-session.ts'], ['backend/src/learning-core/public/v1/index.ts'], ['scripts/new-unmapped-script.sh'], ['docs/prompt.txt'], ['frontend/src/App.vue', 'backend/src/tokens/tokens.service.ts']]) assert.equal(classify(paths), 'full', paths.join(','))
})
