import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { moduleComponent, moduleTests, moduleOverreach } from '../local-ci-modules.mjs'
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
  ]) assert.equal(classify([file]), 'backend-textbook', file)
  for (const file of ['backend/src/rag/retrieval.service.ts', 'backend/src/knowledge-admin/document-version-artifact-compiler.ts', 'backend/src/knowledge-admin/document-versioning.service.ts', 'backend/prisma/schema.prisma']) {
    assert.equal(classify([file]), 'backend', file)
  }
  assert.equal(classify(['backend/scripts/new-textbook-runner.ts']), 'full')
  const tests = moduleTests('backend-textbook')
  for (const file of ['grade8-math-course-bootstrap.spec.ts', 'reviewed-lesson-knowledge-point-catalog.spec.ts', 'verified-textbook-import.service.spec.ts', 'document-versioning-postgres.integration.spec.ts']) assert.ok(tests.includes(`test/${file}`), file)
  assert.ok(!tests.includes('test/wrong-question-conversation.spec.ts'))
  assert.ok(tests.includes('test/grade7-upper-english-review-candidate.spec.ts'))
  assert.ok(tests.includes('test/grade7-upper-english-review-reconciliation.spec.ts'))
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
  for (const file of ['frontend/src/views/student/WrongBook.vue', 'frontend/src/views/student/PhotoStudyEntry.vue', 'frontend/src/components/photo-study/PhotoCamera.vue', 'frontend/src/modules/wrong-question-correction.ts', 'frontend/test/mobile-release.browser.integration.spec.mjs']) {
    assert.equal(classify([file]), 'frontend-student-learning')
  }
  assert.equal(classify(['backend/src/student/wrong-question-conversation.ts', 'frontend/src/views/student/WrongBook.vue']), 'partial')
  assert.equal(moduleComponent('backend/prisma/schema.prisma'), null)
  assert.equal(moduleComponent('backend/src/auth/auth.service.ts'), null)
  assert.equal(classify(['backend/src/student/student.service.ts']), 'backend')
})

test('photo and wrongbook UI changes always retain the voice browser regression gate', () => {
  for (const file of ['frontend/src/views/student/WrongBook.vue', 'frontend/src/views/student/WrongQuestionCoach.vue', 'frontend/src/views/student/PhotoStudy.vue', 'frontend/src/views/student/PhotoSessionCoach.vue']) {
    const component = moduleComponent(file)
    assert.equal(component, 'frontend-student-learning', file)
    assert.ok(moduleTests(component).includes('test/wrong-question-coach-entry.browser.integration.spec.mjs'), `${file} must run recording, transcription and manual-send browser cases`)
    assert.ok(moduleTests(component).includes('test/photo-session-math.browser.integration.spec.mjs'), `${file} must retain photo-session input layout coverage`)
    assert.ok(moduleTests(component).includes('test/photo-practice-cards.browser.integration.spec.mjs'), `${file} must retain card input, submit and restore coverage`)
  }
})

test('module includes database, shared contracts and browser cases but excludes unrelated suites', () => {
  const backend = moduleTests('backend-student-learning')
  for (const file of ['photo-study-batch.postgres.integration.spec.ts', 'wrong-question-source-image-postgres.integration.spec.ts', 'guardian-progress-report.spec.ts', 'learning-core-import-boundary.spec.ts', 'active-role.guard.spec.ts']) assert.ok(backend.includes(`test/${file}`), file)
  assert.ok(!backend.includes('test/document-version-artifact-compiler.spec.ts'))
  assert.ok(!backend.includes('test/test-center.service.spec.ts'))
  const frontend = moduleTests('frontend-student-learning')
  for (const file of ['wrong-question-coach-entry.browser.integration.spec.mjs', 'desktop-photo-study.browser.integration.spec.mjs', 'mobile-release.browser.integration.spec.mjs', 'wrong-book-compact-layout.spec.mjs']) assert.ok(frontend.includes(`test/${file}`), file)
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
