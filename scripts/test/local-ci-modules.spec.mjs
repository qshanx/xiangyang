import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { componentCovers, moduleComponents, moduleComponent, moduleTests, moduleBrowserTests, moduleOverreach, normalizeComponents } from '../local-ci-modules.mjs'
import { classify } from '../local-ci-plan.mjs'

test('textbook changes select a nonempty textbook suite while shared services retain backend coverage', () => {
  assert.equal(classify(['skills/xiangyang-textbook-rag-ingestion/SKILL.md', 'skills/xiangyang-textbook-rag-ingestion/references/project-entrypoints.md']), 'docs')
  assert.equal(classify(['skills/xiangyang-textbook-rag-ingestion/scripts/unknown.py']), 'full')
  for (const file of [
    'backend/src/courses-admin/textbook-structure-candidate-storage.ts',
    'backend/src/courses-admin/textbook-structured-content.ts',
    'backend/src/courses-admin/textbook-knowledge-review.controller.ts',
    'backend/src/courses-admin/textbook-knowledge-review.service.ts',
    'backend/scripts/compile-grade8-math-wholebook.js',
    'skills/xiangyang-textbook-rag-ingestion/scripts/run_grade8_review.py',
    'skills/xiangyang-textbook-rag-ingestion/scripts/review-preview.html',
    'backend/scripts/policies/grade8-math-wholebook/chapter3-source.json',
    'backend/scripts/policies/grade8-math-wholebook/semantic-points.json',
    'backend/scripts/build-grade7-math-structure.js',
    'backend/scripts/enrich-grade7-math-structure.js',
    'backend/scripts/policies/grade7-math-1-1-structure.js',
    'backend/scripts/policies/grade7-math-1-1-editorial.json',
    'backend/scripts/policies/grade7-math-1-1-figure-regions.json',
    'backend/scripts/policies/grade7-math-book-editorial.json',
    'backend/scripts/policies/grade7-math-book-semantic.js',
    'backend/scripts/policies/grade7-math-semantic-source-corrections.js',
    'backend/test/grade8-math-course-bootstrap.spec.ts',
    'backend/scripts/import-textbook-structure-candidates.ts',
    'backend/scripts/lib/build-textbook-structure.js',
    'backend/scripts/policies/grade7-math-1-4-structure.js',
    'backend/scripts/verify-textbook-structure-local.ts',
    'backend/src/courses-admin/reviewed-lesson-knowledge-point-catalog.ts',
    'backend/src/courses-admin/grade8-math-course-bootstrap.ts',
    'backend/scripts/apply-reviewed-lesson-knowledge-point-catalog.ts',
    'backend/src/knowledge-admin/verified-textbook-import.service.ts',
    'backend/src/knowledge-admin/structured-textbook-package-v2.ts',
    'backend/scripts/import-staged-grade7-textbooks.ts',
    'backend/scripts/reconcile-grade7-upper-english-textbook-review.ts',
    'backend/scripts/import-grade8-upper-english-review-candidate.ts',
    'backend/scripts/import-grade7-upper-english-review-candidate.ts',
    'backend/scripts/prepare-grade9-upper-math-private-review-candidate.ts',
    'backend/scripts/import-grade9-upper-math-pending-review.ts',
    'backend/scripts/apply-grade9-all-in-one-english-teacher-reviewable-textbook.ts',
    'backend/scripts/policies/grade9-upper-math-private-review.json',
    'backend/scripts/fixed-ingress-immutable-asset-lock.ts',
    'backend/scripts/private-textbook-candidate-lock.ts',
    'backend/scripts/grade7-math-recaps-review-candidate-contract.ts',
    'backend/scripts/grade7-math-triangle-review-candidate-contract.ts',
    'backend/scripts/import-grade7-math-recaps-review-candidate.ts',
    'backend/scripts/import-grade7-math-triangle-review-candidate.ts',
    'backend/test/textbook-rag-quality.spec.ts',
    'backend/test/grade7-upper-english-review-reconciliation.spec.ts',
    'backend/scripts/audit-coach-textbook-readiness.ts',
    'scripts/import-textbook-pdf.mjs',
  ]) assert.equal(classify([file]), 'backend-textbook', file)
  for (const file of ['backend/src/rag/retrieval.service.ts', 'backend/src/knowledge-admin/document-version-artifact-compiler.ts', 'backend/src/knowledge-admin/document-versioning.service.ts', 'backend/prisma/schema.prisma']) {
    assert.equal(classify([file]), 'backend', file)
  }
  assert.equal(classify(['backend/scripts/new-textbook-runner.ts']), 'full')
  assert.equal(classify(['skills/xiangyang-textbook-rag-ingestion/scripts/unregistered.py']), 'full')
  assert.ok(moduleTests('backend-textbook').includes('test/textbook-grade8-wholebook.spec.ts'))
  const tests = moduleTests('backend-textbook')
  for (const file of ['grade8-math-course-bootstrap.spec.ts', 'grade8-vector-jsonb.postgres.integration.spec.ts', 'reviewed-lesson-knowledge-point-catalog.spec.ts', 'verified-textbook-import.service.spec.ts', 'document-versioning-postgres.integration.spec.ts']) assert.ok(tests.includes(`test/${file}`), file)
  assert.ok(!tests.includes('test/wrong-question-conversation.spec.ts'))
  assert.ok(tests.includes('test/grade7-upper-english-review-candidate.spec.ts'))
  assert.ok(tests.includes('test/grade7-upper-english-review-reconciliation.spec.ts'))
  assert.ok(tests.includes('test/grade7-math-structured-rag-http.postgres.integration.spec.ts'))
  assert.ok(!tests.includes('test/rag-schema-cutover.postgres.integration.spec.ts'))
  const select = (required, selected) => spawnSync(process.execPath, ['scripts/local-ci-coverage.mjs', 'select', selected, 'fixture'], {
    input: JSON.stringify({ scope: 'partial', components: required }), encoding: 'utf8',
  })
  assert.equal(select(['backend-textbook'], 'backend').status, 0)
  assert.equal(select(['backend'], 'backend-textbook').status, 2)
  assert.equal(select(['backend-student-learning'], 'backend-textbook').status, 2)
})

test('photo and wrongbook changes select their business chain, not whole components', () => {
  for (const file of ['backend/src/student/photo-study/photo-study.service.ts', 'backend/src/student/wrong-question-conversation.ts', 'backend/src/learning-core/correction/implementation/wrong-question-progress-history.ts']) {
    assert.equal(classify([file]), 'backend-student-learning')
  }
  for (const file of ['frontend/src/modules/wrong-question-correction.ts', 'frontend/test/desktop-wrongbook.browser.integration.spec.mjs']) {
    assert.equal(classify([file]), 'frontend-student-learning')
  }
  assert.equal(classify(['frontend/src/views/student/WrongBook.vue']), 'frontend-wrongbook')
  assert.equal(classify(['frontend/src/modules/photo-study-display.ts']), 'frontend-photo-study')
  assert.equal(classify(['frontend/src/components/photo-study/PhotoDesktopRecord.vue']), 'frontend-photo-study')
  assert.equal(classify(['frontend/test/photo-study-state.spec.mjs']), 'frontend-photo-study')
  assert.equal(classify(['frontend/test/photo-study-stream.browser.integration.spec.mjs']), 'frontend-photo-study')
  assert.equal(classify(['frontend/src/views/student/PhotoStudyEntry.vue']), 'frontend-photo-study')
  assert.equal(classify(['frontend/src/components/photo-study/PhotoCamera.vue']), 'frontend-photo-study')
  assert.equal(classify(['backend/src/student/wrong-question-conversation.ts', 'frontend/src/views/student/WrongBook.vue']), 'partial')
  assert.equal(moduleComponent('backend/prisma/schema.prisma'), null)
  assert.equal(moduleComponent('backend/src/auth/auth.service.ts'), null)
  assert.equal(classify(['backend/src/student/student.service.ts']), 'backend')
})

test('photo and wrongbook UI changes always retain the voice browser regression gate', () => {
  for (const file of ['frontend/src/views/student/WrongBook.vue', 'frontend/src/views/student/WrongQuestionCoach.vue', 'frontend/src/views/student/WrongQuestionCoach.css', 'frontend/src/views/student/PhotoStudy.vue', 'frontend/src/views/student/PhotoSessionCoach.vue']) {
    const component = moduleComponent(file)
    assert.ok(componentCovers('frontend-student-learning', component), file)
    assert.ok(moduleTests(component).includes('test/wrong-question-coach-entry.browser.integration.spec.mjs'), `${file} must run recording, transcription and manual-send browser cases`)
    assert.ok(moduleTests(component).includes('test/photo-session-math.browser.integration.spec.mjs'), `${file} must retain photo-session input layout coverage`)
    assert.ok(moduleTests(component).includes('test/photo-practice-cards.browser.integration.spec.mjs'), `${file} must retain card input, submit and restore coverage`)
  }
})

test('focused frontend gates retain all shared unit tests and the actual consuming browser paths', () => {
  const parent = moduleTests('frontend-student-learning')
  const shared = parent.filter(file => !file.includes('.browser.integration.'))
  const expected = {
    'frontend-wrongbook': ['photo-two-entry', 'wrongbook-notebooks', 'wrongbook-subject-archive', 'desktop-wrongbook'],
    'frontend-photo-study': ['photo-two-entry', 'photo-inline-study', 'photo-region-unlink', 'photo-source-first'],
    'frontend-wrong-coach': ['photo-image-optimization', 'wrongbook-notebooks', 'wrong-question-stream', 'wrong-question-history-cards', 'wrongbook-read-aloud'],
    'frontend-question-card': ['ai-coach-flow', 'coach-card-types', 'wrong-question-history-cards'],
  }
  for (const [component, names] of Object.entries(expected)) {
    const selected = moduleTests(component)
    const browser = moduleBrowserTests(component)
    const units = selected.filter(file => !file.includes('.browser.integration.'))
    if (component === 'frontend-wrongbook') {
      assert.ok(units.length < shared.length)
      for (const name of ['auth-active-role-session', 'wrong-book-compact-layout', 'wrong-question-notebooks', 'wrong-question-coach-route', 'photo-study-state']) assert.ok(units.includes(`test/${name}.spec.mjs`), name)
      assert.ok(!units.includes('test/coach-model-selection-race.spec.mjs'))
    } else if (component === 'frontend-photo-study') {
      assert.ok(units.length < shared.length)
      for (const name of ['auth-active-role-session', 'photo-camera-crop', 'photo-study-state', 'wrong-question-learning-session', 'ai-coach-question']) assert.ok(units.includes(`test/${name}.spec.mjs`), name)
      assert.ok(!units.includes('test/coach-model-selection-race.spec.mjs'))
    } else assert.deepEqual(units, shared, component)
    for (const name of [...names, 'wrong-question-coach-entry', 'photo-session-math', 'photo-practice-cards']) {
      assert.ok(browser.includes(`test/${name}.browser.integration.spec.mjs`), `${component}: ${name}`)
    }
    assert.ok(browser.length < moduleBrowserTests('frontend-student-learning').length, component)
    assert.ok(!browser.includes('test/vocabulary-coach-ordered.browser.integration.spec.mjs'))
    assert.ok(!browser.includes('test/lesson-five-step-guided.browser.integration.spec.mjs'))
    assert.ok(!browser.includes('test/wrong-question-natural.browser.integration.spec.mjs'), 'independent real-backend acceptance is not a preview-browser test')
    assert.ok(!browser.includes('test/coach-agent-owner.browser.integration.spec.mjs'), 'the Agent owner runs through the real PostgreSQL browser gate')
  }
  assert.ok(!moduleBrowserTests('frontend-student-learning').includes('test/coach-agent-owner.browser.integration.spec.mjs'))
  assert.equal(classify(['frontend/test/coach-agent-owner.browser.integration.spec.mjs']), 'partial', 'owner browser changes require both prepared components')
  assert.ok(!moduleBrowserTests('frontend-question-card').includes('test/photo-page-order.browser.integration.spec.mjs'))
  assert.ok(!moduleBrowserTests('frontend-wrongbook').includes('test/photo-image-optimization.browser.integration.spec.mjs'))
})

test('course navigation routes the real shelf tests and retains shared coverage', () => {
  const files = ['frontend/src/views/student/LearningCourseDetail.vue', 'frontend/src/views/student/SelfDirectedLearning.vue',
    'frontend/test/self-directed-navigation.browser.integration.spec.mjs']
  const group = 'frontend-course-navigation'
  assert.equal(classify(files), group)
  assert.equal(classify([...files, 'frontend/src/router/index.ts']), 'frontend')
  assert.equal(classify([...files, 'frontend/src/views/student/NewLearningView.vue']), 'frontend')
  assert.equal(componentCovers('frontend-wrongbook', group), false)
  assert.equal(componentCovers('frontend-student-learning', group), true)
  const unit = moduleTests(group)
  for (const test of ['course-shelf', 'self-directed-meadow-presentation', 'learning-round', 'student-ai-entry', 'student-practice-entry', 'auth-active-role-session']) {
    assert.ok(unit.includes('test/' + test + '.spec.mjs'), test)
    assert.ok(moduleTests('frontend-student-learning').includes('test/' + test + '.spec.mjs'), test)
  }
  const browser = moduleBrowserTests(group)
  for (const test of ['self-directed-navigation', 'lesson-animation', 'photo-session-math']) {
    const file = 'test/' + test + '.browser.integration.spec.mjs'
    assert.ok(browser.includes(file), file)
    assert.ok(moduleBrowserTests('frontend-student-learning').includes(file), file)
  }
  assert.ok(!browser.includes('test/photo-inline-study.browser.integration.spec.mjs'))
  // The formal entry exports all changed files, whereas --check has no diff.
  const previous = process.env.LOCAL_CI_CHANGED_FILES
  try {
    process.env.LOCAL_CI_CHANGED_FILES = JSON.stringify(files)
    assert.deepEqual(moduleBrowserTests(group), browser)
    assert.deepEqual(moduleTests(group), unit)
    process.env.LOCAL_CI_CHANGED_FILES = JSON.stringify([...files, 'frontend/src/utils/aiCoachQuestion.ts'])
    for (const file of browser) assert.ok(moduleBrowserTests('frontend-student-learning').includes(file), file)
  } finally {
    if (previous === undefined) delete process.env.LOCAL_CI_CHANGED_FILES
    else process.env.LOCAL_CI_CHANGED_FILES = previous
  }
})

test('only reviewed source and test ownership narrows a frontend gate', () => {
  const cases = {
    'frontend/src/views/student/WrongBook.vue': 'frontend-wrongbook',
    'frontend/src/views/student/PhotoStudy.vue': 'frontend-photo-study',
    'frontend/src/views/student/PhotoSessionCoach.vue': 'frontend-photo-study',
    'frontend/src/views/student/WrongQuestionCoach.vue': 'frontend-wrong-coach',
    'frontend/src/views/student/WrongQuestionCoach.css': 'frontend-wrong-coach',
    'frontend/src/utils/wrongCoachPresentation.ts': 'frontend-wrong-coach',
    'frontend/src/utils/aiCoachQuestion.ts': 'frontend-student-learning',
    'frontend/src/components/student/CoachQuestionAnswer.vue': 'frontend-question-card',
    'frontend/test/ai-coach-open-question.spec.mjs': 'frontend-question-card',
    'frontend/test/wrongbook-notebooks.browser.integration.spec.mjs': 'frontend-student-learning',
    'frontend/test/photo-image-optimization.browser.integration.spec.mjs': 'frontend-student-learning',
    'frontend/test/photo-two-entry.browser.integration.spec.mjs': 'frontend-student-learning',
    // Shared sources retain the broad learning gate; unknown sources expand.
    'frontend/src/views/student/components/WrongQuestionSourceImage.vue': 'frontend-student-learning',
    'frontend/src/modules/wrong-question-learning-session.ts': 'frontend-student-learning',
    'frontend/src/api/photo-study.ts': 'frontend-student-learning',
    'frontend/src/components/photo-study/NewFeature.vue': 'frontend-student-learning',
    'frontend/test/photo-new-behavior.spec.mjs': 'frontend-student-learning',
  }
  for (const [file, component] of Object.entries(cases)) assert.equal(moduleComponent(file), component, file)
  const parserBrowser = moduleBrowserTests(moduleComponent('frontend/src/utils/aiCoachQuestion.ts'))
  for (const name of ['photo-image-optimization', 'ai-coach-formula-layout', 'wrong-question-stream', 'wrongbook-read-aloud', 'lesson-five-step-guided']) {
    assert.ok(parserBrowser.includes(`test/${name}.browser.integration.spec.mjs`), `shared parser consumer: ${name}`)
  }
  for (const file of ['frontend/src/router/index.ts', 'frontend/src/modules/auth-session.ts', 'frontend/src/utils/richMarkdown.ts', 'frontend/src/style.css', 'frontend/src/views/student/NewShared.css', 'frontend/src/components/NewSharedHelper.vue']) assert.equal(moduleComponent(file), null, file)
  assert.equal(classify(['frontend/src/views/student/WrongQuestionCoach.css']), 'frontend-wrong-coach')
  assert.equal(classify(['frontend/src/views/student/WrongQuestionCoach.css', 'frontend/src/style.css']), 'frontend')
  assert.equal(classify(['frontend/src/views/student/WrongBook.vue', 'frontend/src/components/NewSharedHelper.vue']), 'frontend')
  assert.deepEqual(normalizeComponents(['frontend-wrongbook', 'frontend']), ['frontend'])
})

test('focused certificates cover only their own scope and module unions remove duplicates without losing children', () => {
  assert.deepEqual(normalizeComponents(['frontend-wrongbook', 'frontend-question-card', 'frontend-wrongbook']), ['frontend-question-card', 'frontend-wrongbook'])
  assert.deepEqual(normalizeComponents(['frontend-wrongbook', 'frontend-student-learning', 'frontend-question-card']), ['frontend-student-learning'])
  assert.deepEqual(normalizeComponents(['backend', 'backend-textbook', 'coach-prompts', 'read-aloud']), ['backend'])
  assert.deepEqual(normalizeComponents(['frontend-wrongbook', 'backend', 'full']), ['full'])
  assert.equal(componentCovers('frontend-wrongbook', 'frontend-question-card'), false)
  assert.equal(componentCovers('frontend-wrongbook', 'frontend-student-learning'), false)
  assert.equal(componentCovers('frontend-student-learning', 'frontend-question-card'), true)
  assert.equal(componentCovers('frontend', 'frontend-question-card'), true)
  assert.equal(componentCovers('full', 'config'), true)
  for (const component of ['frontend-wrongbook', 'frontend-photo-study', 'frontend-wrong-coach', 'frontend-question-card']) assert.ok(moduleComponents.includes(component))
})

test('new browser cases are included conservatively and missing browser coverage fails closed', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-focused-selection-'))
  try {
    mkdirSync(join(root, 'frontend/test'), { recursive: true })
    mkdirSync(join(root, 'scripts'))
    copyFileSync(new URL('../core-learning-suites.json', import.meta.url), join(root, 'scripts/core-learning-suites.json'))
    for (const file of moduleTests('frontend-student-learning')) writeFileSync(join(root, 'frontend', file), '')
    const added = 'test/photo-new-interaction.browser.integration.spec.mjs'
    writeFileSync(join(root, 'frontend', added), '')
    for (const component of ['frontend-student-learning', 'frontend-course-navigation', 'frontend-wrongbook', 'frontend-photo-study', 'frontend-wrong-coach', 'frontend-question-card']) assert.ok(moduleBrowserTests(component, root).includes(added), component)
    rmSync(join(root, 'frontend/test/photo-session-math.browser.integration.spec.mjs'))
    assert.throws(() => moduleTests('frontend-wrongbook', root), /缺失或为空/)
    assert.throws(() => moduleBrowserTests('backend-student-learning', root), /未知/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('focused registry points to existing reviewed sources and tests', () => {
  const config = JSON.parse(readFileSync(new URL('../local-ci-frontend-suites.json', import.meta.url), 'utf8'))
  for (const suite of Object.values(config.components)) {
    for (const source of suite.sources) assert.ok(existsSync(source), source)
    for (const test of [...suite.tests, ...suite.browser]) assert.ok(existsSync(`frontend/test/${test}`), test)
  }
})

test('frontend browser-only focus keeps module unit coverage alongside the selected browser file', () => {
  const previous = process.env.LOCAL_CI_CHANGED_FILES
  const browser = 'test/wrong-question-coach-entry.browser.integration.spec.mjs'
  try {
    process.env.LOCAL_CI_CHANGED_FILES = JSON.stringify([
      'frontend/src/views/student/WrongQuestionCoach.vue',
      'frontend/' + browser,
    ])
    const main = 'frontend-student-learning'
    assert.ok(moduleTests(main).includes('test/wrong-question-learning-session.spec.mjs'))
    assert.deepEqual(moduleBrowserTests(main), [browser])
  } finally {
    if (previous === undefined) delete process.env.LOCAL_CI_CHANGED_FILES
    else process.env.LOCAL_CI_CHANGED_FILES = previous
  }
})

test('changed source selects only its directly named module test', () => {
  const previous = process.env.LOCAL_CI_CHANGED_FILES
  process.env.LOCAL_CI_CHANGED_FILES = JSON.stringify([
    'backend/src/student/photo-study/photo-page-agent.service.ts',
    'backend/test/photo-page-preview.spec.ts',
  ])
  try {
    assert.deepEqual(moduleTests('backend-student-learning'), ['test/photo-page-preview.spec.ts'])
  } finally {
    if (previous === undefined) delete process.env.LOCAL_CI_CHANGED_FILES
    else process.env.LOCAL_CI_CHANGED_FILES = previous
  }
})

test('a standalone PostgreSQL browser change keeps the regular learning unit and browser coverage', () => {
  const previous = process.env.LOCAL_CI_CHANGED_FILES
  const component = 'frontend-student-learning'
  const standalone = 'test/coach-agent-owner.browser.integration.spec.mjs'
  delete process.env.LOCAL_CI_CHANGED_FILES
  try {
    const units = moduleTests(component)
    const browser = moduleBrowserTests(component)
    process.env.LOCAL_CI_CHANGED_FILES = JSON.stringify([`frontend/${standalone}`])
    assert.deepEqual(moduleTests(component), units)
    assert.deepEqual(moduleBrowserTests(component), browser)
    assert.ok(!browser.includes(standalone))
  } finally {
    if (previous === undefined) delete process.env.LOCAL_CI_CHANGED_FILES
    else process.env.LOCAL_CI_CHANGED_FILES = previous
  }
})

test('module includes database, shared contracts and browser cases but excludes unrelated suites', () => {
  const backend = moduleTests('backend-student-learning')
  for (const file of ['photo-study-batch.postgres.integration.spec.ts', 'wrong-question-source-image-postgres.integration.spec.ts', 'guardian-progress-report.spec.ts', 'learning-core-import-boundary.spec.ts', 'active-role.guard.spec.ts']) assert.ok(backend.includes(`test/${file}`), file)
  assert.ok(!backend.includes('test/document-version-artifact-compiler.spec.ts'))
  assert.ok(!backend.includes('test/test-center.service.spec.ts'))
  const frontend = moduleTests('frontend-student-learning')
  for (const file of ['wrong-question-coach-entry.browser.integration.spec.mjs', 'desktop-photo-study.browser.integration.spec.mjs', 'desktop-wrongbook.browser.integration.spec.mjs', 'wrong-book-compact-layout.spec.mjs']) assert.ok(frontend.includes(`test/${file}`), file)
  assert.ok(!frontend.includes('test/today-learning.browser.integration.spec.mjs'))
  assert.throws(() => moduleTests('unknown'), /未知/)
})

test('supervisor selects module files, preserves builds and clears external selection', () => {
  const shell = readFileSync(new URL('../local-ci.sh', import.meta.url), 'utf8')
  assert.match(shell, /unset LOCAL_CI_TEST_FILES LOCAL_CI_BUSINESS_MODULE/)
  const module = shell.split('module_checks() {')[1].split('read_aloud_checks()')[0]
  assert.match(module, /local-ci-modules\.mjs/)
  assert.match(module, /test-with-isolated-postgres\.sh --ci/)
  assert.match(module, /backend-build/)
  assert.match(module, /student-learning-browser/)
  assert.doesNotMatch(module, /test:rag-quality|test-test-center-postgres/)
})

test('isolated PostgreSQL runner only appends learning-report e2e for a selected report suite', () => {
  const shell = readFileSync(new URL('../../backend/scripts/test-with-isolated-postgres.sh', import.meta.url), 'utf8')
  assert.match(shell, /LOCAL_CI_TEST_FILES/)
  assert.match(shell, /files\.includes\("test\/learning-report-e2e\.postgres\.spec\.ts"\)/)
  assert.match(shell, /run_learning_report_tests_if_selected/)
})

test('module coverage cannot certify another module or the whole component', () => {
  const select = (required, selected) => spawnSync(process.execPath, ['scripts/local-ci-coverage.mjs', 'select', selected, 'fixture'], {
    input: JSON.stringify({ scope: 'partial', components: required }), encoding: 'utf8',
  })
  assert.equal(select(['backend-student-learning'], 'backend').status, 0)
  assert.equal(select(['backend'], 'backend-student-learning').status, 2)
  assert.equal(select(['backend-student-learning'], 'frontend-student-learning').status, 2)
  assert.equal(select(['backend-student-learning', 'frontend-student-learning'], 'backend-student-learning').status, 2)
})

test('shared policy stops old worktrees from rerunning a whole component for module-only edits', () => {
  const files = ['backend/src/student/photo-study/photo-study.service.ts']
  assert.match(moduleOverreach({ components: ['backend', 'frontend'], files }), /整个 backend/)
  assert.equal(moduleOverreach({ components: ['backend-student-learning'], files }), null)
  assert.equal(moduleOverreach({ components: ['backend'], files: [...files, 'backend/prisma/schema.prisma'] }), null)
})

test('real component runners execute only selected files and reject empty or failed selections', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ci-module-runner-'))
  const env = { ...process.env, LOCAL_CI_STRICT: '1' }
  delete env.NODE_TEST_CONTEXT
  try {
    for (const owner of ['backend', 'frontend']) {
      const root = join(temp, owner), extension = owner === 'backend' ? 'ts' : 'mjs'
      mkdirSync(join(root, 'scripts'), { recursive: true })
      mkdirSync(join(root, 'test'))
      writeFileSync(join(root, 'scripts/ci-known-failure-baseline.txt'), '')
      copyFileSync(new URL(`../../${owner}/scripts/run-ci-tests.js`, import.meta.url), join(root, 'scripts/run-ci-tests.js'))
      if (owner === 'backend') {
        mkdirSync(join(root, 'node_modules/ts-node'), { recursive: true })
        writeFileSync(join(root, 'node_modules/ts-node/register.js'), "require.extensions['.ts'] = require.extensions['.js']\n")
      } else writeFileSync(join(root, 'package.json'), '{"type":"module"}')
      writeFileSync(join(root, `test/chosen.spec.${extension}`), owner === 'backend'
        ? "require('node:test')('selected case', () => {})\n"
        : "import test from 'node:test'; import assert from 'node:assert/strict'; test('selected case', () => assert.ok(process.execArgv.includes('--test-concurrency=1')))\n")
      writeFileSync(join(root, `test/unrelated.spec.${extension}`), "throw Error('unrelated file was executed')\n")
      const run = files => spawnSync(process.execPath, ['scripts/run-ci-tests.js'], {
        cwd: root, env: { ...env, LOCAL_CI_TEST_FILES: JSON.stringify(files) }, encoding: 'utf8',
      })
      const selected = run([`test/chosen.spec.${extension}`])
      assert.equal(selected.status, 0, selected.stdout + selected.stderr)
      assert.match(selected.stdout, /selected case/)
      assert.doesNotMatch(selected.stdout, /unrelated file/)
      assert.notEqual(run([]).status, 0)
      assert.notEqual(run([`test/unrelated.spec.${extension}`]).status, 0)
    }
  } finally { rmSync(temp, { recursive: true, force: true }) }
})

test('verified textbook CLI shares the closed textbook module scope', () => {
  assert.equal(moduleComponent('backend/src/knowledge-admin/verified-textbook-import.cli.ts'), 'backend-textbook')
})

test('focused browser-file receipts never cover the whole frontend module', () => {
  assert.equal(componentCovers('frontend-browser-files', 'frontend-student-learning'), false)
  assert.equal(componentCovers('frontend-student-learning', 'frontend-browser-files'), false)
  assert.deepEqual(normalizeComponents(['frontend-browser-files', 'frontend-student-learning']), ['frontend-browser-files', 'frontend-student-learning'])
})

test('learning report changes use the report component, not the full backend suite', () => {
  assert.equal(classify(['backend/src/learning-core/learning-report/implementation/report-lifecycle.ts']), 'backend-learning-report')
  assert.equal(classify(['backend/test/learning-report-generator.spec.ts']), 'backend-learning-report')
  assert.equal(componentCovers('backend', 'backend-learning-report'), true)
  assert.equal(componentCovers('backend-learning-report', 'backend-student-learning'), false)
  assert.deepEqual(moduleTests('backend-learning-report'), ['test/student-report-tool.spec.ts', 'test/learning-report-generator.spec.ts'])
  assert.equal(classify(['backend/prisma/schema.prisma']), 'backend')
  assert.equal(classify(['backend/src/learning-core/learning-report/adapters/private-report-files.ts']), 'backend')
})
