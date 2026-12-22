import test from 'node:test'
import assert from 'node:assert/strict'
import { classify, isCritical, isReadAloudVersionOnly, isDiagramPromptOnly, photoIntegrationComponent, reviewedVocabulary650Partial, textbookIngestionPartial, isReleaseFlow, focusedBrowserChanges, isReleaseTimingOnly, isReviewedBackupOptimization, previewEnvironmentOnly, focusedConfigGroup, postgresSignalCleanupOnly } from '../local-ci-plan.mjs'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const readAloudPath = 'backend/src/student/student-read-aloud.service.ts'
const oldSource = "const PREPROCESSING_VERSION = 'visible-english-v1:voice-v1'\nfunction authorize() { return true }\n"
const newSource = oldSource.replace('voice-v1', 'emily-gb-v2')

test('only the registered textbook tab visual evidence is documentation', () => {
  for (const kind of ['mock', 'masked']) for (const width of [320, 390, 430, 1024, 1440]) {
    for (const phase of ['', '-scrolled', '-source']) assert.equal(classify([`docs/acceptance/issue984-grade9-content-tabs/visuals/${kind}-tabs-${width}${phase}.png`]), 'docs')
  }
  assert.equal(classify(['docs/acceptance/issue984-grade9-content-tabs/visuals/unregistered.json']), 'full')
  assert.equal(classify(['docs/acceptance/issue984-grade9-content-tabs/visuals/mock-tabs-unknown.png']), 'full')
  assert.equal(classify(['docs/acceptance/issue984-grade9-content-tabs/visuals/run.mjs']), 'full')
})

test('repository safety entry and regression stay in config CI', () => {
  assert.equal(classify(['scripts/repository-safety-check.sh', 'scripts/test/local-ci-repository-safety.spec.mjs']), 'config')
})

test('core learning runner and its regression tests belong to config CI', () => {
  assert.equal(classify(['scripts/run-core-learning-tests.mjs', 'scripts/run-core-learning-ci.sh', 'scripts/test/core-learning-runner.spec.mjs']), 'config')
})

test('the local photo upload resume pilot participates in config CI', () => {
  const pilot = 'scripts/watch-photo-upload-resume.py'
  assert.equal(classify([pilot]), 'config')
  assert.equal(classify([pilot, 'backend/src/rag/source-citation.service.ts']), 'partial')
  assert.equal(classify(['scripts/watch-unregistered-pilot.py']), 'full')
  const help = execFileSync('python3', [pilot, '--help'], { encoding: 'utf8' })
  assert.match(help, /--worktree/)
  assert.doesNotMatch(help, /--ding-user/)
})

test('Agent synthetic visual evidence is limited to the reviewed screenshot paths', () => {
  for (const name of ['ordinary-choice-390', 'wrong-flow-390', 'ordinary-saved', 'wrong-saved']) {
    assert.equal(classify([`docs/acceptance/issue1082-local-agent/${name}.png`]), 'docs')
  }
  assert.equal(classify(['docs/acceptance/issue1082-local-agent/unreviewed.png']), 'full')
  assert.equal(classify(['docs/acceptance/issue1082-local-agent/run.mjs']), 'full')
})

test('group card receipts and screenshots have exact evidence scope without weakening runtime gates', () => {
  const prefix = 'docs/acceptance/issue1082-group-cards/'
  const files = ['screenshots.json', 'raw/first-run-backend-compile-failure.txt', 'raw/first-run-browser.json',
    'raw/first-run-formula-capture-failures.tap', 'raw/first-run-owner-browser.tap', 'raw/first-run-selected-browser.tap', 'raw/first-run-summary.txt']
  for (const surface of ['ordinary', 'wrong']) for (const theme of ['garden', 'smart-blue']) for (const width of [320, 390, 430, 1024, 1440]) files.push(`images/agent-group-${surface}-${theme}-${width}.png`)
  for (const name of ['ordinary', 'wrong', 'map-390', 'map-1440']) files.push(`images/agent-real-owner-${name}.png`)
  const evidence = files.map(file => prefix + file)
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'scripts/local-ci-plan.mjs']), 'config')
  assert.equal(classify([...evidence, 'backend/src/learning-core/public/v1/coach-agent-ui.ts']), 'partial')
  for (const file of ['run.mjs', 'screenshots.mjs', 'raw/unregistered.tap', 'raw/first-run-browser.yaml', 'images/agent-group-ordinary-garden-999.png', 'images/agent-real-owner-map-430.png']) assert.equal(classify([prefix + file]), 'full')
})

test('coach diagram and photo split evidence is limited to the reviewed files', () => {
  const prefix = 'docs/acceptance/2026-10-30-coach-diagram-photo-split/'
  const files = ['coach-agent-backend.tap', 'diagram-natural-real-model.json', 'diagram-real-model.json', 'diagram-render.png', 'old-record-browser-postgres.tap', 'old-record-identity.browser.tap', 'photo-real-redacted.json', 'diagram-with-feedback.json', 'photo-283-redacted.json', 'shared-before.tap', 'shared-after.tap', 'geometry-compat.tap', 'geometry-legacy.browser.tap', 'photo-283-question-comparison.json', ...[320, 390, 430, 1024, 1440].map(width => `wrongbook-split-garden-${width}.png`), ...[390, 1440].map(width => `wrongbook-split-smart-blue-${width}.png`)].map(name => prefix + name)
  assert.equal(classify(files), 'docs')
  assert.equal(classify([...files, 'backend/src/student/photo-study/photo-agent-tools.ts']), 'backend-student-learning')
  for (const name of ['run.mjs', 'unreviewed.json', 'extra.png', 'extra.tap']) assert.equal(classify([prefix + name]), 'full')
})

test('whole-page Agent visual evidence is restricted to registered synthetic viewports and themes', () => {
  const prefix = 'docs/acceptance/issue1109-photo-agent/'
  for (const width of [320, 390, 430, 1024, 1440]) assert.equal(classify([`${prefix}review-garden-${width}.png`]), 'docs')
  for (const width of [390, 1440]) {
    assert.equal(classify([`${prefix}review-smart-blue-${width}.png`]), 'docs')
    for (const theme of ['garden', 'smart-blue']) assert.equal(classify([`${prefix}edit-focus-${theme}-${width}.png`]), 'docs')
  }
  for (const file of ['review-garden-999.png', 'unregistered.png', 'run.mjs', 'other.json']) assert.equal(classify([prefix + file]), 'full')
})

test('quality tools stay in config while runtime and unknown changes retain their actual scope', () => {
  assert.equal(classify(['scripts/pr-agent-review.mjs', 'scripts/local-staging-lease.mjs', 'scripts/product-usage-review.mjs', 'scripts/wrongbook-eval/teaching-cases.json']), 'config')
  assert.equal(classify(['docs/product/product-function-map.json']), 'docs')
  assert.equal(classify(['docs/agents/reports/2026-10-02/teaching-before.json', 'docs/agents/reports/2026-10-02/teaching-after.json']), 'docs')
  assert.equal(classify(['docs/agents/reports/unregistered.json']), 'full', 'unregistered JSON must still block rather than silently become documentation')
  assert.equal(classify(['docs/acceptance/photo-study-latency/admin-statistics-390-top.png']), 'docs')
  assert.equal(classify(['docs/acceptance/photo-study-latency/unregistered.json']), 'full', 'only screenshots are evidence-only')
  assert.equal(classify(['scripts/pr-agent-review.mjs', 'scripts/local-staging.sh']), 'partial')
  assert.equal(classify(['scripts/wrongbook-eval/eval.test.mjs']), 'backend')
  assert.equal(classify(['scripts/wrongbook-eval/unregistered.test.mjs']), 'full')
  assert.equal(classify(['scripts/pr-agent-review.mjs', 'scripts/unregistered-review.mjs']), 'full', 'unregistered runtime cannot silently receive a smaller gate')
})

test('read-aloud exception allows only one version literal and retains every other byte', () => {
  assert.equal(isReadAloudVersionOnly(oldSource, newSource), true)
  assert.equal(isReadAloudVersionOnly(oldSource.replace("voice-v1'", "voice-v1' // keep"), newSource.replace("emily-gb-v2'", "emily-gb-v2' // keep")), true)
  assert.equal(isReadAloudVersionOnly(oldSource, newSource.replace("emily-gb-v2'", "emily-gb-v2' // changed")), false)
  for (const after of [newSource.replace('true', 'false'), newSource + 'run()\n', '', newSource + newSource, newSource.replace("'visible-english-v1:emily-gb-v2'", 'getVersion()')]) {
    assert.equal(isReadAloudVersionOnly(oldSource, after), false)
  }
  assert.equal(isReadAloudVersionOnly('', newSource), false)
  assert.equal(classify([readAloudPath]), 'backend', 'path alone cannot authorize the exception')
  assert.equal(classify([readAloudPath], true), 'read-aloud')
  assert.equal(classify([readAloudPath, 'backend/src/auth/auth.service.ts'], true), 'partial')
  assert.equal(classify(['backend/test/read-aloud-audio-store.spec.ts']), 'read-aloud')
  assert.equal(classify(['prototypes/ai-gateway-prototype/runtime.domestic.env', 'prototypes/ai-gateway-prototype/.env.example']), 'config')
  assert.equal(classify(['prototypes/ai-gateway-prototype/runtime.unknown.env']), 'full')
})

test('planner verifies the complete working tree diff against the real baseline', () => {
  const root = mkdtempSync(join(tmpdir(), 'read-aloud-plan-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  env.GIT_CONFIG_SYSTEM = '/dev/null'
  env.GIT_CONFIG_NOSYSTEM = '1'
  env.GIT_ATTR_NOSYSTEM = '1'
  env.XDG_CONFIG_HOME = '/dev/null'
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
    assert.deepEqual(plan().components, ['backend', 'frontend'], 'logic edits require the backend component, not the literal exemption')
    rmSync(join(root, readAloudPath))
    assert.deepEqual(plan().components, ['backend', 'frontend'], 'deletion still requires the backend component')

    git('restore', '--', readAloudPath)
    rmSync(join(root, 'frontend/src/Test.vue'))
    const oldGatewayRoot = 'prototypes/ai-gateway-prototype'
    mkdirSync(join(root, oldGatewayRoot), { recursive: true })
    writeFileSync(join(root, oldGatewayRoot, 'server.mjs'), 'export {}\n')
    writeFileSync(join(root, oldGatewayRoot, 'Dockerfile'), 'FROM node:22-alpine\n')
    git('add', oldGatewayRoot)
    git('commit', '-qm', 'old gateway layout')
    git('mv', oldGatewayRoot, 'ai-gateway')
    assert.deepEqual(plan().components, ['gateway'])
    writeFileSync(join(root, 'ai-gateway/server.mjs'), 'export const counter = 1\n')
    assert.deepEqual(plan().components, ['gateway'], 'known source still selects gateway after changes')
    writeFileSync(join(root, 'ai-gateway/Dockerfile'), 'FROM node:23-alpine\n')
    assert.equal(plan().scope, 'full', 'changed unknown build inputs cannot use the relocation scope')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('documentation and CI configuration avoid business regression', () => {
  assert.equal(classify(['scripts/import-verified-textbook-from-source-bundle.mjs', 'scripts/test/import-verified-textbook-from-source-bundle.spec.mjs']), 'config')
  assert.equal(classify(['skills/xiangyang-textbook-rag-ingestion/references/agent-recognition.md']), 'docs')
  assert.equal(classify(['skills/xiangyang-textbook-rag-ingestion/references/agent-recognition.md', 'scripts/pr-agent-review.mjs']), 'config')
  assert.equal(classify(['docs/local-ci.md', 'AGENTS.md']), 'docs')
  assert.equal(classify(['CLAUDE_MAP.md', 'PROJECT_STATUS.md', 'PROJECT_LOG.md']), 'docs')
  assert.equal(classify(['NEW_GOVERNANCE.md']), 'full', 'new root documents need scope review')
  for (const path of ['CLAUDE.md', 'ARCHITECTURE.md', 'CONTEXT.md', 'CONTRACT.md', 'PROJECT_LOG.md', 'TESTS.md', 'REGRESSION.md', 'LESSONS.md']) {
    assert.equal(classify([path]), 'docs', path)
    assert.equal(classify([path, 'frontend/src/views/student/PhotoSessionCoach.vue']), 'frontend-photo-study', 'records do not widen or reduce the business gate')
    assert.equal(classify([path, 'scripts/local-ci-plan.mjs']), 'config', 'planner edits retain configuration checks')
  }
  for (const path of ['CLAUDE.mjs', 'CONTEXT.sh', 'CONTRACT.mjs', 'CONTRACT.sh', 'ARCHITECTURE.mjs', 'PROJECT_LOG.sh', 'TESTS.mjs', 'TESTS.sh', 'REGRESSION.mjs', 'REGRESSION.sh', 'UNREVIEWED.md']) assert.equal(classify([path]), 'full', 'unreviewed adjacent paths remain blocked')
  assert.equal(classify(['scripts/local-ci.sh', '.github/workflows/deploy-production.yml', 'docs/local-ci.md']), 'config')
})
test('#1066 registers only exact synthetic review evidence without narrowing business gates', () => {
  const prefix = 'docs/acceptance/issue1066-synthetic-evidence/'
  const evidence = ['structured-output.json', 'structured-content-review.json', 'long-geometry.json', 'long-full-map-1440.png', 'long-full-map-390.png', 'long-last-step-390.png', 'long-source-diagram-1440.png'].map(name => prefix + name)
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'scripts/local-ci-plan.mjs']), 'config')
  assert.equal(classify([...evidence, 'frontend/src/views/student/PhotoSessionCoach.vue']), 'frontend-photo-study')
  assert.equal(classify([...evidence, 'backend/src/student/wrong-question-dialogue-practice.ts']), 'backend-student-learning')
  for (const path of [prefix + 'other.json', prefix + 'other.png', prefix + 'long-full-map-320.png', prefix + 'run.mjs', prefix + 'nested/structured-output.json']) assert.equal(classify([path]), 'full', path)
})
test('photo verification Skill registers only its three documentation paths', () => {
  const root = 'skills/xiangyang-photo-learning-verification/'
  const paths = [
    root + 'SKILL.md',
    root + 'references/cases.md',
    '.agents/skills/xiangyang-photo-learning-verification',
  ]
  for (const path of paths) assert.equal(classify([path]), 'docs', path)
  assert.equal(classify([...paths, 'scripts/local-ci-plan.mjs']), 'config')
  for (const path of [root + 'references/other.md', root + 'scripts/run.mjs', '.agents/skills/other-skill']) {
    assert.equal(classify([...paths, path]), 'full', path)
  }
})

test('fixed English visual evidence is documentation without exempting unknown files or runtime edits', () => {
  const prefix = 'docs/acceptance/english-ordered-vocabulary-visuals-20261006/'
  const evidence = [prefix + 'manifest.json', prefix + 'student-baseline-320-garden.png', prefix + 'student-invalid-1440-smart-blue.png', prefix + 'student-continued-390-garden.png', prefix + 'admin-search-1024.png', prefix + 'student-recovery-fixed-390-smart-blue.png', prefix + 'recovery-fixed-manifest.json', prefix + 'recovery-fixed-result.json', prefix + 'recovery-fixed-before-learning-facts.json', prefix + 'recovery-fixed-after-learning-facts.json', prefix + 'student-recovery-merged-320-garden.png', prefix + 'recovery-merged-manifest.json', prefix + 'recovery-merged-result.json', prefix + 'recovery-merged-before-learning-facts.json', prefix + 'recovery-merged-after-learning-facts.json']
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'scripts/local-ci-plan.mjs']), 'config')
  assert.equal(classify([...evidence, 'frontend/src/views/student/VocabularyCoach.vue']), 'frontend')
  for (const path of [prefix + 'run.mjs', prefix + 'other.json', prefix + 'recovery-fixed-other.json', prefix + 'recovery-merged-other.json', prefix + 'student-recovery-merged-999-smart-blue.png', prefix + 'student-recovery-fixed-999-garden.png', prefix + 'student-baseline-999-garden.png', prefix + 'unregistered.png', 'docs/acceptance/unregistered-visuals/image.png']) assert.equal(classify([path]), 'full', path)
})
test('#1055 registers only inspected synthetic card evidence and preserves business scope', () => {
  const prefix = 'docs/acceptance/issue1055/'
  const files = ['before.log', 'dialogue.log', 'browser.log', 'pg-browser.log', 'cards-390.png', 'cards-1440.png', 'manifest.json'].map(file => prefix + file)
  assert.equal(classify(files), 'docs')
  assert.equal(classify([...files, 'scripts/local-ci-plan.mjs']), 'config')
  assert.equal(classify([...files, 'frontend/src/views/student/PhotoSessionCoach.vue']), 'frontend-photo-study')
  for (const file of ['run.mjs', 'unknown.json', 'other.png']) assert.equal(classify([prefix + file]), 'full')
})
test('#984 textbook review evidence allows only the committed redacted readback and screenshots', () => {
  const prefix = 'docs/acceptance/issue984-textbook-review-evidence/'
  const evidence = [
    prefix + 'readback.redacted.json',
    prefix + 'readback-coverage.redacted.json',
    prefix + 'recovery-readback.redacted.json',
    prefix + 'recovery-steps.redacted.json',
    prefix + 'shared-asset-recovery-steps.redacted.json',
    prefix + 'triangle-recovery-steps.redacted.json',
    prefix + 'visual-capture-manifest.redacted.json',
    prefix + 'current-browser-matrix-readback.redacted.json',
    prefix + 'visuals/final-3dfec66e/candidate-1-6-initial.png',
    prefix + 'visuals/final-3dfec66e/candidate-1-6-ocr-expanded.png',
    prefix + 'visuals/final-3dfec66e/candidate-1-6-refreshed.png',
    prefix + 'visuals/final-3dfec66e/candidate-2-5-next-node.png',
    prefix + 'visuals/final-3dfec66e/candidate-3-4-refreshed.png',
    prefix + 'visuals/final-3dfec66e/candidate-5-4-reloaded.png',
    prefix + 'visuals/final-3dfec66e/triangle-p9-focused.png',
    prefix + 'visuals/final-3dfec66e/triangle-p9-whole.png',
    prefix + 'visuals/final-3dfec66e/triangle-p10-selected.png',
    prefix + 'visuals/final-3dfec66e/triangle-p10-pdf-open.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-320-switch.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-320-refresh.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-390-switch.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-390-refresh.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-430-switch.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-430-refresh.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-1024-switch.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-1024-refresh.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-1440-switch.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-1440-refresh.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/candidate-1-6-ocr-source-visible-1024.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/candidate-1-6-ocr-source-visible-1440.png',
    prefix + 'visuals/final-013857bb-pixel-mask/candidate-1-6-initial.png',
    prefix + 'visuals/final-013857bb-pixel-mask/candidate-1-6-ocr-expanded.png',
    prefix + 'visuals/final-013857bb-pixel-mask/candidate-1-6-refreshed.png',
    prefix + 'visuals/final-013857bb-pixel-mask/candidate-2-5-next-node.png',
    prefix + 'visuals/final-013857bb-pixel-mask/candidate-3-4-refreshed.png',
    prefix + 'visuals/final-013857bb-pixel-mask/candidate-5-4-reloaded.png',
    prefix + 'visuals/final-013857bb-pixel-mask/triangle-p9-focused.png',
    prefix + 'visuals/final-013857bb-pixel-mask/triangle-p9-whole.png',
    prefix + 'visuals/final-013857bb-pixel-mask/triangle-p10-selected.png',
    prefix + 'visuals/final-013857bb-pixel-mask/triangle-p10-pdf-open.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-320-switch.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-320-refresh.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-390-switch.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-390-refresh.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-430-switch.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-430-refresh.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-1024-switch.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-1024-refresh.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-1440-switch.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-1440-refresh.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-1024-ocr-source.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-1440-ocr-source.png',
    prefix + 'visuals/current-matrix-pixel-mask/triangle-p9-focused.png',
    prefix + 'visuals/current-matrix-pixel-mask/triangle-p9-whole.png',
    prefix + 'visuals/current-matrix-pixel-mask/triangle-p10-selected.png',
    prefix + 'visuals/current-matrix-pixel-mask/triangle-p10-pdf-open.png',
    prefix + 'screenshot-manifest.redacted.json',
    prefix + 'visuals/review-candidate-320.png',
    prefix + 'visuals/review-candidate-430.png',
    prefix + 'visuals/review-candidate-1024.png',
    prefix + 'visuals/review-structure-1440.png',
  ]
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'scripts/local-ci-plan.mjs']), 'config')
  assert.equal(classify([...evidence, 'frontend/src/views/admin/TextbookKnowledgeReview.vue']), 'frontend')
  assert.equal(classify([...evidence, 'backend/src/courses-admin/textbook-knowledge-review.service.ts']), 'backend-textbook')
  assert.equal(classify([...evidence, 'deploy/scripts/deploy-domestic.sh']), 'partial')
  for (const path of [
    prefix + 'readback.json',
    prefix + 'other.redacted.json',
    prefix + 'readback-coverage-copy.redacted.json',
    prefix + 'recovery-readback-copy.redacted.json',
    prefix + 'recovery-steps-copy.redacted.json',
    prefix + 'shared-asset-recovery-steps-copy.redacted.json',
    prefix + 'triangle-recovery-steps-copy.redacted.json',
    prefix + 'visual-capture-manifest-copy.redacted.json',
    prefix + 'current-browser-matrix-readback-copy.redacted.json',
    prefix + 'visuals/final-3dfec66e/candidate-1-6-initial-copy.png',
    prefix + 'visuals/final-3dfec66e/unregistered.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/matrix-390-switch-copy.png',
    prefix + 'visuals/final-3dfec66e-pixel-mask/unregistered.png',
    prefix + 'visuals/final-013857bb-pixel-mask/candidate-1-6-initial-copy.png',
    prefix + 'visuals/final-013857bb-pixel-mask/unregistered.png',
    prefix + 'visuals/current-matrix-pixel-mask/matrix-320-switch-copy.png',
    prefix + 'visuals/current-matrix-pixel-mask/unregistered.png',
    prefix + 'visuals/current-matrix-pixel-mask/triangle-p9-focused-copy.png',
    prefix + 'visuals/review-candidate-1440.png',
    prefix + 'visuals/unregistered.png',
    prefix + 'collect-evidence.mjs',
  ]) assert.equal(classify([path]), 'full', path)
})
test('#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing', () => {
  const prefix = 'docs/acceptance/issue1074-grade7-math-structured-rag/'
  const evidence = [
    prefix + 'v18-ui-screenshots/results.json',
    prefix + 'v18-image-equivalence.redacted.json',
    prefix + 'v18-isolated-postgres-http-readback.redacted.json',
    ...[320, 390, 430, 1024, 1440].flatMap(width => ['knowledge-base-source', 'knowledge-base-activity', 'knowledge-base-example', 'knowledge-base-practice', 'knowledge-base-image-zoom'].map(name => `${prefix}v18-ui-screenshots/${name}-${width}.png`)),
    ...[320, 1440].map(width => `${prefix}v18-ui-screenshots/component-image-zoom-${width}.png`),
    prefix + 'v18-ui-screenshots/original-text-before-after.png',
    ...[320, 390, 430, 1024, 1440].flatMap(width => ['component-activity', 'knowledge-base'].map(name => `${prefix}v18-ui-screenshots/${name}-${width}.png`)),
    ...[320, 1440].map(width => `${prefix}v18-ui-screenshots/knowledge-base-source-${width}.png`),
    ...[320, 390, 430, 1024, 1440].flatMap(width => ['coach-source-before', 'coach-source-open', 'coach-source-return', 'review-native-knowledge', 'review-native-thinking', 'review-native-practice'].map(name => `${prefix}v18-ui-screenshots/${name}-${width}.png`)),
    prefix + 'versioned-preview-browser-evidence.json',
    prefix + 'versioned-preview-browser.tap',
    prefix + 'isolated-postgres-http-readback.redacted.json',
    prefix + 'isolated-postgres-http.tap',
    prefix + 'source-snapshot-fingerprints.json',
    prefix + 'structured-textbook-package-v2.tap',
    ...[320, 390, 430, 1024, 1440].map(width => `${prefix}versioned-preview-screenshots/versioned-preview-${width}.png`),
  ]
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'frontend/src/views/admin/KnowledgeBase.vue']), 'frontend')
  assert.equal(classify([...evidence, 'deploy/scripts/deploy-domestic.sh']), 'partial', 'synthetic evidence does not remove release business gates')
  for (const path of [
    prefix + 'v18-ui-screenshots/other.png',
    prefix + 'v18-ui-screenshots/knowledge-base-667.png',
    prefix + 'v18-ui-screenshots/coach-source-open-667.png',
    prefix + 'v18-ui-screenshots/review-native-knowledge-390-copy.png',
    prefix + 'v18-ui-screenshots/results.mjs',
    prefix + 'v18-ui-screenshots/results-copy.json',
    prefix + 'other.json',
    prefix + 'other.tap',
    prefix + 'versioned-preview-screenshots/versioned-preview-667.png',
    prefix + 'versioned-preview-screenshots/other.png',
    prefix + 'versioned-preview-screenshots/versioned-preview-320-copy.png',
  ]) assert.equal(classify([path]), 'full', path)
})

test('health compatibility and staging status tests use config checks without weakening deployment scope', () => {
  assert.equal(classify(['scripts/local-ci-build.mjs', 'scripts/test/local-ci-build.spec.mjs']), 'config')
  assert.equal(classify(['TESTS.md', 'REGRESSION.md']), 'docs')
  assert.equal(classify(['deploy/scripts/deploy-domestic-frontend.sh']), 'config')
  assert.equal(classify(['deploy/scripts/new-frontend-release.sh']), 'full')
  assert.equal(classify(['scripts/health-check.sh', 'scripts/health-check.bat', 'scripts/test/local-staging.spec.mjs', 'scripts/test/local-staging-snapshot.spec.mjs']), 'config')
  assert.equal(classify(['scripts/local-staging.sh']), 'partial')
  assert.equal(isCritical('scripts/local-staging.sh'), true)
  assert.equal(classify(['scripts/health-check.sh', 'scripts/local-staging-new.sh']), 'full')
  assert.equal(classify(['scripts/test/local-staging-new.spec.mjs']), 'full')
})
test('release account cleanup requires both backend and config checks, not adjacent scripts', () => {
  const cleanup = 'backend/scripts/cleanup-release-test-accounts.cjs'
  assert.equal(classify([cleanup]), 'partial')
  assert.equal(classify([cleanup, 'backend/scripts/cleanup-unregistered.cjs']), 'full')
})
test('report storage runtime config is critical; named database runners execute backend checks', () => {
  assert.equal(classify(['.gitignore']), 'config')
  for (const path of [
    'backend/scripts/test-learning-report-postgres.sh',
    'backend/scripts/test-with-isolated-postgres.sh',
    'backend/scripts/build-verified-textbook-manifest.ts',
    'backend/scripts/run-textbook-rag-quality.js',
    'backend/scripts/run-cloud-textbook-api-acceptance.js',
    'backend/scripts/lib/textbook-rag-quality.js',
  ]) {
    assert.equal(classify([path]), path.includes('textbook') && !path.includes('/lib/') ? 'backend-textbook' : 'backend', path)
  }
  for (const [path, scope] of [['backend/.env.example', 'backend'], ['docker-compose.yml', 'partial']]) {
    assert.equal(classify([path]), scope, path)
    assert.equal(isCritical(path), true, 'known runtime configuration retains explicit component mapping')
  }
  for (const path of ['backend/scripts/new-unreviewed-runner.sh', 'backend/.env.production', 'docker-compose.override.yml']) {
    assert.equal(classify([path]), 'full', path)
    assert.equal(isCritical(path), false, 'unknown adjacent files still require scope review')
  }
})
test('isolated component changes select the component gate', () => {
  for (const [file, scope] of [['frontend/src/views/admin/Tokens.vue', 'frontend'], ['backend/src/tokens/tokens.service.ts', 'backend'], ['backend/scripts/audit-textbook-review-coverage.ts', 'backend'], ['ocr-service/server.js', 'ocr'], ['prototypes/ai-gateway-prototype/server.mjs', 'gateway']]) assert.equal(classify([file]), scope)
})

test('the transcription contract already executed by gateway npm test belongs to gateway', () => {
  assert.equal(classify(['prototypes/ai-gateway-prototype/transcription.spec.mjs']), 'gateway')
  assert.equal(classify(['prototypes/ai-gateway-prototype/unreviewed.spec.mjs']), 'full')
  assert.equal(classify(['ai-gateway/transcription.spec.mjs']), 'gateway')
  assert.equal(classify(['ai-gateway/unreviewed.spec.mjs']), 'full')
})
test('the browser server runner covers config and both consumers without accepting unknown neighbors', () => {
  assert.equal(classify(['scripts/run-core-learning-browser.sh']), 'partial')
  assert.equal(classify(['scripts/run-core-learning-unknown.sh']), 'full')
})
test('photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files', () => {
  for (const file of ['ocr-service/photo-layout.js', 'ocr-service/photo-layout.schema.json', 'ocr-service/Dockerfile']) assert.equal(classify([file]), 'ocr', file)
  assert.equal(classify(['backend/scripts/ocr-page-images.swift']), 'partial')
  for (const file of ['deploy/scripts/deploy-ocr.cjs', 'deploy/scripts/ocr-release.spec.mjs']) assert.equal(classify([file]), 'partial', file)
  for (const file of ['ocr-service/new-worker.js', 'backend/scripts/new-ocr.swift']) assert.equal(classify([file]), 'full', file)
})
test('diagram prompt-only changes select the constrained prompt gate', () => {
  assert.equal(classify([
    'backend/src/rag/llm.service.ts',
    'backend/src/student/wrong-question-coach-instructions.ts',
    'backend/test/llm-stream-empty-response.spec.ts',
    'backend/test/wrong-question-learning-map-ai.spec.ts',
  ], false, new Set(['backend/src/rag/llm.service.ts', 'backend/src/student/wrong-question-coach-instructions.ts'])), 'coach-prompts')
})
test('vocabulary changes select the affected component gate', () => {
  for (const file of [
    'backend/src/vocabulary/vocabulary-learning.service.ts',
    'backend/test/vocabulary-learning.postgres.integration.spec.ts',
    'frontend/src/views/student/VocabularyCoach.vue',
    'frontend/test/vocabulary-coach.browser.integration.spec.mjs',
  ]) assert.equal(classify([file]), file.startsWith('backend/') ? 'backend' : 'frontend', file)
})
test('#650 partial exception matches only reviewed contents and rejects widened scope', () => {
  const files = [
    'backend/prisma/migrations/20260927190000_vocabulary_evidence_demo/migration.sql',
    'backend/prisma/schema.prisma',
    'backend/prisma/seed-vocabulary-admin-demo.ts',
    'backend/prisma/publish-vocabulary-study-content.ts',
    'deploy/requests/vocabulary-admin-demo-v1.json',
    'deploy/requests/vocabulary-grade7-study-content-v1.json',
    'deploy/scripts/deploy-domestic.sh',
    'design.md',
    'frontend/src/components/VocabularyProgressMap.vue',
  ]
  assert.equal(classify(files), 'full', 'critical changes remain full by default')
  // The one-off authorization is historical, not an assertion that every future
  // feature branch must keep the reviewed schema and design document unchanged.
  const snapshot = '4890e943458a3e5e3a980679b385d49edbb8924a'
  const contents = new Map(files.map(path => [path, execFileSync('git', ['show', `${snapshot}:${path}`])]))
  const readReviewed = path => contents.get(path)
  assert.equal(reviewedVocabulary650Partial(files, readReviewed), true)
  assert.equal(reviewedVocabulary650Partial([...files, 'backend/src/auth/auth.service.ts'], readReviewed), false)
  assert.equal(reviewedVocabulary650Partial([...files, 'deploy/scripts/new-release-command.sh'], readReviewed), false)
  for (const changed of files.filter(path => path !== 'frontend/src/components/VocabularyProgressMap.vue')) {
    assert.equal(reviewedVocabulary650Partial(files, path => path === changed ? 'changed' : readReviewed(path)), false, changed)
  }
})

test('textbook ingestion maps only textbook-owned changes to textbook plus config CI', () => {
  const files = [
    'backend/scripts/reconcile-grade7-upper-math-textbook-review.ts',
    'backend/src/courses-admin/grade8-math-course-bootstrap.ts',
    'backend/src/knowledge-admin/structured-textbook-package-v2.ts',
    'backend/src/knowledge-admin/verified-textbook-import.service.ts',
    'backend/scripts/import-grade8-upper-english-review-candidate.ts',
    'backend/test/grade7-upper-math-review-reconciliation.spec.ts',
    'backend/scripts/test-with-isolated-postgres.sh',
    'scripts/local-ci-modules.mjs',
    'scripts/test/local-ci-modules.spec.mjs',
    'deploy/scripts/verify-grade7-math-review-ingress.cjs',
    'deploy/scripts/deploy-domestic.sh',
    'ARCHITECTURE.md',
    'PROJECT_LOG.md',
  ]
  assert.equal(classify(files), 'full')
  assert.equal(textbookIngestionPartial(files), true)
  assert.equal(textbookIngestionPartial([...files, 'backend/src/knowledge-admin/document-version-artifact-compiler.ts']), false)
  assert.equal(textbookIngestionPartial([...files, 'backend/src/auth/auth.service.ts']), false)
  assert.equal(textbookIngestionPartial([...files, 'backend/prisma/migrations/example/migration.sql']), false)
  assert.equal(textbookIngestionPartial([...files, 'frontend/src/views/student/AiTeacher.vue']), false)
  assert.equal(textbookIngestionPartial(['backend/scripts/new-unreviewed-runner.sh', 'deploy/scripts/deploy-domestic.sh']), false)
  assert.equal(textbookIngestionPartial(['deploy/scripts/verify-grade7-math-review-ingress.cjs']), false)
  assert.equal(textbookIngestionPartial([...files, 'deploy/scripts/unknown-textbook-release.cjs']), false)
})

test('shared, schema and dependency changes select components; unknown paths block', () => {
  assert.equal(classify(['backend/src/student/photo-study/photo-agent-contract.ts']), 'partial', 'photo wire contract changes cover both consumers')
  assert.equal(classify(['tests/e2e/helpers/target.mjs', 'tests/e2e/evals/RUBRIC.md']), 'config')
  assert.equal(classify(['tests/e2e/PRODUCTION-ACCEPTANCE.md']), 'config')
  assert.equal(classify(['tests/e2e/package.json']), 'partial')
  for (const [path, scope] of [['backend/prisma/schema.prisma', 'backend'], ['backend/prisma/migrations/new/migration.sql', 'backend'], ['frontend/package-lock.json', 'frontend'], ['backend/src/auth/auth.service.ts', 'partial'], ['frontend/src/modules/auth-session.ts', 'partial'], ['backend/src/learning-core/public/v1/index.ts', 'partial'], ['scripts/new-unmapped-script.sh', 'full'], ['docs/prompt.txt', 'full']]) assert.equal(classify([path]), scope, path)

  assert.equal(classify(['frontend/src/App.vue', 'backend/src/tokens/tokens.service.ts']), 'partial')
})

test('the Vite HTML entry requires frontend checks and leaves adjacent unknown files blocked', () => {
  assert.equal(classify(['frontend/index.html']), 'frontend')
  assert.equal(classify(['frontend/index.html', 'backend/src/main.ts']), 'partial')
  assert.equal(classify(['frontend/index.html', 'scripts/local-ci-plan.mjs']), 'partial')
  assert.equal(classify(['frontend/index.html', 'frontend/preview.html']), 'full')
})

test('frontend archive release and its regression test select config without exempting adjacent deployment files', () => {
  assert.equal(classify(['deploy/scripts/deploy-domestic-frontend.sh', 'deploy/scripts/frontend-build-context.spec.mjs']), 'config')
  assert.equal(classify(['deploy/scripts/deploy-domestic-frontend.sh', 'backend/prisma/schema.prisma']), 'partial')
  assert.equal(classify(['deploy/scripts/unknown-frontend-release.sh']), 'full')
})

test('reviewed release probe scripts select configuration without widening unknown deployment files', () => {
  const files = [
    'deploy/scripts/ai-gateway-release-lib.sh', 'deploy/scripts/ai-gateway-release-lib.spec.sh',
    'deploy/scripts/deploy-ai-gateway-release.sh', 'deploy/scripts/verify-ai-gateway-model.sh',
    'deploy/scripts/speech-probe-failure.mjs', 'deploy/scripts/speech-probe-failure.spec.mjs',
  ]
  assert.equal(classify(files), 'config')
  assert.equal(classify([...files, 'backend/prisma/schema.prisma']), 'partial')
  assert.equal(classify(['deploy/scripts/new-release-command.sh']), 'full')
})

test('fixed Grade 7 math review rollback scripts retain textbook and release-config coverage', () => {
  for (const path of [
    'deploy/scripts/fixed-ingress-immutable-asset-lock.cjs',
    'deploy/scripts/private-textbook-candidate-lock.cjs',
    'deploy/scripts/grade7-math-triangle-review-rollback.cjs',
    'deploy/scripts/grade7-math-recaps-review-rollback.cjs',
  ]) assert.equal(classify([path]), 'partial', path)
})

const llmPath = 'backend/src/rag/llm.service.ts'
test('diagram exception checks literal contents, never trusts the service path', () => {
  const before = 'const MATH_DIAGRAM_OUTPUT_RULES = `old\\` diagram`\nfunction request() { return true }\n'
  const after = before.replace('old', 'new')
  assert.equal(isDiagramPromptOnly(llmPath, before, after), true)
  for (const changed of [after.replace('true', 'false'), after.replace('new', '${execute()}'), after + 'request()\n', '', after + after]) {
    assert.equal(isDiagramPromptOnly(llmPath, before, changed), false)
  }
  assert.equal(isDiagramPromptOnly(llmPath, '', after), false)
  assert.equal(isDiagramPromptOnly('backend/src/student/student.service.ts', before, after), false)
  assert.equal(classify([llmPath]), 'backend')
  assert.equal(classify(['backend/src/student/wrong-question-coach-instructions.ts']), 'backend-student-learning')
  assert.equal(classify([llmPath], false, new Set([llmPath])), 'coach-prompts')
  assert.equal(classify([llmPath, 'backend/src/auth/auth.service.ts'], false, new Set([llmPath])), 'partial')
})

test('reviewed chat lifecycle module uses frontend gate without exempting shared contracts', () => {
  assert.equal(classify(['frontend/src/modules/chat-turn.ts', 'frontend/src/views/student/AiTeacher.vue']), 'frontend')
  for (const path of ['frontend/src/modules/auth-session.ts', 'frontend/src/modules/unknown.ts', 'frontend/src/api/student.ts', 'frontend/src/router/index.ts']) {
    assert.equal(classify(['frontend/src/modules/chat-turn.ts', path]), path.endsWith('auth-session.ts') ? 'partial' : 'frontend')
  }
})

test('actual diagram sources narrow only named literals and preserve surrounding instructions', () => {
  for (const [file, oldText] of [
    [llmPath, '▎数学题图示'],
    ['backend/src/student/wrong-question-coach-instructions.ts', '【聊天图示】'],
  ]) {
    const before = readFileSync(file, 'utf8')
    assert.equal(isDiagramPromptOnly(file, before, before.replace(oldText, '已修改图示提示')), true, file)
    assert.equal(isDiagramPromptOnly(file, before, before.replace(oldText, '${run()}')), false)
    assert.equal(isDiagramPromptOnly(file, before, before + '\nexecute()\n'), false)
  }
})

test('planner validates prompt changes against Git, including untracked and deleted services', () => {
  const root = mkdtempSync(join(tmpdir(), 'diagram-plan-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  env.GIT_CONFIG_SYSTEM = '/dev/null'
  env.GIT_CONFIG_NOSYSTEM = '1'
  env.GIT_ATTR_NOSYSTEM = '1'
  env.XDG_CONFIG_HOME = '/dev/null'
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd:root, env, encoding:'utf8' }).trim()
  const moduleUrl = new URL('../local-ci-plan.mjs', import.meta.url).href
  const plan = () => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `import { changes } from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify(changes('HEAD', 'fixture')))`], {cwd:root, env, encoding:'utf8'}))
  const original = 'const MATH_DIAGRAM_OUTPUT_RULES = `old`\nfunction request() { return true }\n'
  try {
    mkdirSync(join(root, 'backend/src/rag'), {recursive:true})
    writeFileSync(join(root, llmPath), original)
    git('init', '-q'); git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.invalid')
    git('add', '.'); git('commit', '-qm', 'baseline')
    writeFileSync(join(root, llmPath), original.replace('old', 'new'))
    assert.equal(plan().scope, 'coach-prompts')
    git('add', '.')
    writeFileSync(join(root, llmPath), original.replace('old', 'new').replace('true', 'false'))
    assert.equal(plan().scope, 'backend', 'unstaged logic requires backend checks')
    rmSync(join(root, llmPath))
    assert.equal(plan().scope, 'backend')
    git('reset', '--hard', 'HEAD')
    git('rm', llmPath); git('commit', '-qm', 'remove service')
    mkdirSync(join(root, 'backend/src/rag'), {recursive:true})
    writeFileSync(join(root, llmPath), original)
    assert.equal(plan().scope, 'backend', 'a new untracked service requires backend checks')
  } finally { rmSync(root, {recursive:true, force:true}) }
})


test('ordinary student, API, router and backend feature changes stay component-scoped', () => {
  for (const file of ['backend/src/student/student.service.ts', 'backend/src/common/answer-normalization.ts', 'backend/src/vocabulary/vocabulary-learning.service.ts']) {
    assert.equal(classify([file]), 'backend', file)
  }
  for (const file of ['frontend/src/api/student.ts', 'frontend/src/router/index.ts', 'frontend/src/views/student/VocabularyCoach.vue']) {
    assert.equal(classify([file]), 'frontend', file)
  }
  assert.equal(classify(['frontend/src/api/student.ts', 'backend/src/student/student.service.ts']), 'partial')
})

test('security and nested public contracts retain affected component gates', () => {
  for (const file of [ 'backend/src/common/crypto.util.ts', 'frontend/src/stores/auth.ts', 'backend/src/learning-core/access/implementation/learning-access-handler.ts', 'backend/src/learning-core/content/public/v1/content.interface.ts']) {
    assert.equal(classify([file]), 'partial', file)
  }
})

test('RBAC services, controllers and DTOs require backend and frontend CI', () => {
  for (const file of ['backend/src/roles/roles.service.ts', 'backend/src/roles/dto/role.dto.ts', 'backend/src/users/users.service.ts', 'backend/src/users/users.controller.ts', 'backend/src/permissions/permissions.controller.ts']) {
    assert.equal(classify([file]), 'partial', file)
  }
  assert.equal(classify(['backend/src/student/student.service.ts']), 'backend')
})

test('#911 exact reviewed before/after trees select partial and reject drift or extra critical files', () => {
  const root = mkdtempSync(join(tmpdir(), 'manual911-plan-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  env.GIT_CONFIG_SYSTEM = '/dev/null'
  env.GIT_CONFIG_NOSYSTEM = '1'
  env.GIT_ATTR_NOSYSTEM = '1'
  env.XDG_CONFIG_HOME = '/dev/null'
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, env, encoding: 'utf8' }).trim()
  const files = ['backend/prisma/schema.prisma', 'backend/prisma/migrations/20260927000000_manual_photo_collection/migration.sql', 'backend/scripts/test-photo-study-postgres.sh', 'design.md']
  const before = '07e93fa492796c2c9206341f4b909b9dac4379a5'
  const after = 'de6516fb2507da75863ef859c793622ef2ddf22b'
  const snapshot = (ref, path) => execFileSync('git', ['show', `${ref}:${path}`], { stdio: ['ignore', 'pipe', 'pipe'] })
  const put = (path, data) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), data) }
  const moduleUrl = new URL('../local-ci-plan.mjs', import.meta.url).href
  const plan = () => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `import { changes } from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify(changes('HEAD', 'fixture')))`], { cwd: root, env, encoding: 'utf8' }))
  try {
    for (const path of files.filter(path => !path.includes('/migrations/'))) put(path, snapshot(before, path))
    git('init', '-q'); git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.invalid')
    git('add', '.'); git('commit', '-qm', 'reviewed baseline')
    for (const path of files) put(path, snapshot(after, path))
    const result = plan()
    assert.equal(result.scope, 'partial')
    assert.deepEqual(result.components, ['backend', 'config', 'frontend'])
    assert.equal(result.reviewedScopeException, 'Issue #905 / PR #911: approved exact-diff partial CI')
    for (const path of files) {
      put(path, Buffer.concat([snapshot(after, path), Buffer.from('\nchanged')]))
      assert.equal(plan().scope, 'full', `content drift: ${path}`)
      rmSync(join(root, path))
      assert.equal(plan().scope, 'full', `missing: ${path}`)
      put(path, snapshot(after, path))
    }
    for (const path of ['backend/prisma/migrations/extra/migration.sql', 'backend/src/auth/new.ts', 'scripts/unknown.sh', 'frontend/package.json']) {
      put(path, 'unreviewed')
      assert.equal(plan().scope, 'full', `untracked scope expansion: ${path}`)
      rmSync(join(root, path))
    }
    // The same destination schema is not approval for a different migration source.
    for (const path of files.filter(path => !path.includes('/migrations/'))) put(path, snapshot(before, path))
    rmSync(join(root, files[1]))
    put(files[0], Buffer.concat([snapshot(before, files[0]), Buffer.from('\nchanged baseline')]))
    git('add', '.'); git('commit', '-qm', 'different baseline')
    for (const path of files) put(path, snapshot(after, path))
    assert.equal(plan().scope, 'full', 'unreviewed source tree is not exempt')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('Pi container and staging configuration require backend and config checks', () => {
  for (const file of ['deploy/pi-report/compose.yml', 'scripts/local-pi-report.sh', 'scripts/local-staging.sh', 'services/pi-report/Dockerfile', 'services/pi-report/Dockerfile.dockerignore']) {
    assert.equal(isCritical(file), true)
    assert.equal(classify([file]), 'partial')
  }
  assert.equal(classify(['services/pi-report/package-lock.json']), 'partial')
  assert.equal(classify(['services/pi-report/agent.mjs']), 'backend')
  assert.equal(isCritical('services/unknown/Dockerfile'), false)
})

test('only versioned Unit 1 final media is registered as frontend impact', () => {
  const media = ['mp4','vtt','jpg'].map(ext => 'frontend/public/learning-media/english-unit1/v1/u1-02-abcdef12.' + ext)
  media.push('frontend/public/learning-media/english-unit1/v1/media-manifest.json')
  assert.equal(classify(media), 'frontend')
  assert.equal(classify([...media, 'backend/prisma/schema.prisma', 'frontend/src/views/student/CourseCoach.vue', 'scripts/local-ci-plan.mjs']), 'partial')
  assert.equal(classify(['frontend/public/unknown.mp4']), 'full')
  assert.equal(classify(['frontend/public/learning-media/english-unit1/v1/private-answers.json']), 'full')
})


test('photo reference integration narrows only exact additions in shared entrypoints', () => {
  const cases = [
    ['backend/src/student/student.module.ts', 'backend-student-learning', "import { PhotoReferenceService } from './photo-study/photo-reference.service'\n", '    PhotoReferenceService,\n'],
    ['frontend/src/views/admin/Tokens.vue', 'frontend-student-learning', "photo_page_intake:'拍题整页判读', "],
    ['backend/scripts/test-photo-study-postgres.sh', 'backend-student-learning', 'node --test --require ts-node/register test/photo-source-first.postgres.integration.spec.ts\n'],
  ]
  for (const [file, expected, ...additions] of cases) {
    const before = 'original code\n'
    const after = additions.join('') + before
    assert.equal(photoIntegrationComponent(file, before, after), expected)
    assert.equal(photoIntegrationComponent(file, before, after + 'unrelated()'), null)
    assert.equal(photoIntegrationComponent(file, before, after + additions[0]), null)
    assert.equal(photoIntegrationComponent(file, after, after), null)
    assert.equal(photoIntegrationComponent(file, '', after), null)
    assert.equal(classify([file]), file.startsWith('backend') ? 'backend' : 'frontend')
  }
})

// Fixed synthetic execution artifacts; unknown files and runtime edits stay guarded.
test('#984 Grade 9 code evidence registers only the inspected artifact paths', () => {
  const files = [
    'docs/acceptance/issue984-grade9-code-evidence/README.md',
    'docs/acceptance/issue984-grade9-code-evidence/artifact-index.json',
    'docs/acceptance/issue984-grade9-code-evidence/logs/backend-summary-1-2091.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/backend-summary-2-2091.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/browser-summary-1-2091.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/ci-plan-2091.json',
    'docs/acceptance/issue984-grade9-code-evidence/logs/ci-summary-2091.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/ci-summary-9202.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/frontend-summary-1-2091.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/postgres-grade9-2091.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/postgres-stale-ready-replay-2091-plus-patch.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/vue-grade9-2091.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/vue-grade9-9202.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/logs/vue-grade9-standalone-2091.tap.txt',
    'docs/acceptance/issue984-grade9-code-evidence/patch-source-identity.json',
    'docs/acceptance/issue984-grade9-code-evidence/provenance.json',
    'docs/acceptance/issue984-grade9-code-evidence/ui-checks-2091.json',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-1024.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-1440.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-320.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-390.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-430.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-1024.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-1440.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-320.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-390.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-430.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-1024.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-1440.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-320.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-390.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-430.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-1024.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-1440.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-320.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-390.png',
    'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-430.png',
  ]
  assert.equal(classify(files), 'docs')
  assert.equal(classify([...files, 'scripts/local-ci-plan.mjs']), 'config')
  assert.equal(classify([...files, 'backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts']), 'backend')
  for (const name of ['other.json', 'logs/other.txt', 'visuals/unregistered.png', 'run.mjs']) {
    assert.equal(classify(['docs/acceptance/issue984-grade9-code-evidence/' + name]), 'full')
  }
})

test('composer spacing screenshots are fixed evidence and do not narrow runtime gates', () => {
  const prefix = 'docs/verification/coach-composer-spacing/'
  const evidence = [prefix + 'desktop.png', prefix + 'mobile.png']
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'scripts/local-ci-plan.mjs']), 'config')
  assert.equal(classify([...evidence, 'frontend/src/views/student/WrongQuestionCoach.vue']), 'frontend-wrong-coach')
  for (const path of [prefix + 'other.png', prefix + 'nested/desktop.png', prefix + 'desktop.mjs']) assert.equal(classify([path]), 'full', path)
})

test('box plot evidence is bounded and retains runtime component checks', () => {
  const prefix = 'docs/acceptance/issue1082-box-plot/'
  const evidence = ['ordinary.png', 'wrong.png', 'reading-top.png', 'reading-bottom.png', 'boundaries.tap', 'owner-backend.tap', 'owner-browser.tap', 'legacy-service.tap', 'reading.tap', 'existing-diagrams.tap', 'legacy-replay.txt'].map(name => prefix + name)
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'scripts/local-ci-plan.mjs']), 'config')
  assert.equal(classify([...evidence, 'frontend/src/components/student/CoachAgentCard.vue']), 'frontend')
  assert.equal(classify([prefix + 'unknown.png']), 'full')
})

test('photo compact composer screenshots are fixed evidence and preserve runtime gates', () => {
  const prefix = 'docs/verification/photo-composer-compact/'
  const evidence = [prefix + 'desktop.png', prefix + 'mobile.png']
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'frontend/src/views/student/PhotoSessionCoach.vue']), 'frontend-photo-study')
  assert.equal(classify([...evidence, 'scripts/local-ci-plan.mjs']), 'config')
  for (const path of [prefix + 'other.png', prefix + 'nested/desktop.png', prefix + 'desktop.mjs']) assert.equal(classify([path]), 'full', path)
})
test('grade-eight raw evidence has exact docs scope without admitting neighbouring files', () => {
  const root = 'docs/acceptance/issue1117-grade8-processing/'
  const files = ['after.tap.txt', 'before.tap.txt', 'browser-result.json', 'browser-runner.mjs.txt', 'guarded-execution.json', 'run-receipt.json', 'scope.tap.txt', 'source-fingerprints.json'].map(name => root + name)
  files.push(...['knowledge', 'practice', 'grade8-entry'].flatMap(name => [320, 390, 430, 1024, 1440].map(width => root + `${name}-${width}.png`)))
  assert.equal(classify(files), 'docs')
  assert.equal(classify([...files, 'backend/src/knowledge-admin/structured-textbook-package-v3.ts']), 'backend-textbook')
  assert.equal(classify([...files, root + 'unregistered.json']), 'full')
})

 test('single photo capture evidence has exact docs scope and preserves runtime gates', () => {
  const prefix = 'docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/'
  const evidence = ['320-crop.png', '1440-review.png', 'final-boundaries.log', 'source-sha256.json'].map(name => prefix + name)
  assert.equal(classify(evidence), 'docs')
  assert.equal(classify([...evidence, 'frontend/src/views/student/PhotoStudy.vue']), 'frontend-photo-study')
  assert.equal(classify([...evidence, 'scripts/local-ci-plan.mjs']), 'config')
  for (const file of ['unknown.log', '1441-crop.png', 'runner.mjs']) assert.equal(classify([prefix + file]), 'full')
 })


test('release flow fast gate applies only to the closed release file set', () => {
  assert.equal(isReleaseFlow(['scripts/verified-pr.sh', 'scripts/local-ci.sh', 'AGENTS.md']), true)
  assert.equal(isReleaseFlow(['scripts/verified-pr.sh', 'backend/src/student/student.service.ts']), false)
  assert.equal(isReleaseFlow(['scripts/verified-pr.sh', 'scripts/local-ci-config.sh']), false)
  assert.equal(isReleaseFlow(['docs/local-ci.md']), false)
})

test('only registered existing desktop browser-only diffs use single-file CI', () => {
  const file = 'frontend/test/photo-study-stream.browser.integration.spec.mjs'
  const allowed = new Set(['test/photo-study-stream.browser.integration.spec.mjs'])
  const exists = () => true
  assert.deepEqual(focusedBrowserChanges([file, 'PROJECT_STATUS.md'], allowed, exists), [file])
  for (const extra of ['frontend/src/App.vue', 'backend/src/main.ts', 'scripts/local-ci.sh', 'frontend/test/new-helper.mjs']) {
    assert.deepEqual(focusedBrowserChanges([file, extra], allowed, exists), [], extra)
  }
  assert.deepEqual(focusedBrowserChanges([file], new Set(), exists), [])
  assert.deepEqual(focusedBrowserChanges([file], allowed, () => false), [])
  assert.deepEqual(focusedBrowserChanges(['frontend/test/mobile-release.browser.integration.spec.mjs'], new Set(['test/mobile-release.browser.integration.spec.mjs']), exists), [])
})

test('release timing scope permits only the audited timing and npm cache changes', () => {
  const before = 'start\n  npm ci\nfinish\n'
  const header = `phase_started=$SECONDS\nphase_mark() { printf '发布耗时 服务器/%s: %ss\\n' "$1" "$((SECONDS - phase_started))"; phase_started=$SECONDS; }\n\n`
  const labels = ['归档及产物校验', '网关和 OCR 准备', '依赖安装及客户端生成', '应用文件备份', '数据库准备及备份', '数据库处理和配套服务（包含数据库备份）', '启动验收和应用切换', '最终验收']
  const marks = labels.map(name => `${name === '数据库准备及备份' ? '  ' : ''}phase_mark "${name}"\n`).join('')
  const after = header + marks + before.replace('npm ci\n', 'npm ci --prefer-offline --no-audit --no-fund\n')
  assert.equal(isReleaseTimingOnly(before, after), true)
  assert.equal(isReleaseTimingOnly(before, after + 'rm -rf /important\n'), false)
  assert.equal(isReleaseTimingOnly(before, after.replace('--no-fund', '--ignore-scripts')), false)
  assert.equal(isReleaseTimingOnly(before, after + marks), false)
  assert.equal(isReleaseFlow(['scripts/local-ci.sh', 'deploy/scripts/deploy-domestic.sh'], false), false)
  assert.equal(isReleaseFlow(['scripts/local-ci.sh', 'deploy/scripts/deploy-domestic.sh'], true), true)
})


test('reviewed backup optimization accepts only its exact before and after content', async () => {
  const { createHash } = await import('node:crypto')
  const hash = value => createHash('sha256').update(value).digest('hex')
  const pair = { 'deploy/example.sh': [hash('old'), hash('new')] }
  assert.equal(isReviewedBackupOptimization('deploy/example.sh', 'old', 'new', pair), true)
  assert.equal(isReviewedBackupOptimization('deploy/example.sh', 'old!', 'new', pair), false)
  assert.equal(isReviewedBackupOptimization('deploy/example.sh', 'old', 'new!', pair), false)
  assert.equal(isReviewedBackupOptimization('deploy/other.sh', 'old', 'new', pair), false)
})

test('only preview environment cleanup narrows the shared browser launcher', () => {
  const before = '(cd frontend && exec node node_modules/vite/bin/vite.js preview --port "$port")\nother backend runner\n'
  const after = before.replace('(cd frontend && exec node', '(cd frontend && unset LOCAL_CI_TEST_FILES LOCAL_CI_BUSINESS_MODULE LOCAL_CI_MODULE_COMPONENTS LOCAL_CI_REUSE_BROWSER_FILE LOCAL_CI_DESKTOP_ONLY LOCAL_CI_DIAGNOSTIC_FILE_REUSE && exec node')
  assert.equal(previewEnvironmentOnly(before, after), true)
  assert.equal(previewEnvironmentOnly(before, after + 'changed backend\n'), false)
  assert.equal(previewEnvironmentOnly(before, before), false)
})

test('configuration groups only narrow exact related existing files', () => {
  const exists = () => true
  assert.equal(focusedConfigGroup(['scripts/pr-agent-review.mjs', 'scripts/test/pr-review-hook.spec.mjs'], exists), 'review')
  assert.equal(focusedConfigGroup(['scripts/textbook-upload.mjs'], exists), 'textbook')
  assert.equal(focusedConfigGroup(['scripts/local-staging-provenance.mjs'], exists), 'staging')
  assert.equal(focusedConfigGroup(['scripts/pr-agent-review.mjs', 'scripts/textbook-upload.mjs'], exists), null)
  assert.equal(focusedConfigGroup(['scripts/pr-agent-review.mjs', 'scripts/local-ci.sh'], exists), null)
  assert.equal(focusedConfigGroup(['scripts/pr-agent-review.mjs'], () => false), null)
})

test("test-center postgres runner selects backend instead of unknown scope", () => {
  assert.equal(classify(["backend/scripts/test-test-center-postgres.sh"]), "backend")
})

test('only the exact PostgreSQL cancellation cleanup addition narrows runner scope', () => {
  const before = "trap cleanup EXIT\nrun-test\n"
  const after = before.replace('trap cleanup EXIT\n', "trap cleanup EXIT\n# CI cancellation must enter EXIT cleanup before the supervisor escalates.\ntrap 'exit 143' TERM\ntrap 'exit 130' INT\n")
  assert.equal(postgresSignalCleanupOnly(before, after), true)
  assert.equal(postgresSignalCleanupOnly(before, after + 'changed test\n'), false)
  assert.equal(postgresSignalCleanupOnly(before, before), false)
  assert.equal(postgresSignalCleanupOnly(before + before, after + after), false)
})

test('app-only release swaps unchanged locks without repeating migration work', () => {
  const source = readFileSync('deploy/scripts/deploy-domestic.sh', 'utf8')
  assert.match(source, /app_swap_only=1/)
  assert.match(source, /跳过本次数据库迁移、种子和配套入库/)
  assert.match(source, /跳过切换前重复启动/)
})

test('the ordinary-coach wrong-book browser runner selects both app components and configuration', () => {
  assert.equal(classify(['scripts/run-coach-card-wrongbook.sh']), 'partial')
})
