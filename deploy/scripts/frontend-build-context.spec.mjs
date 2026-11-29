import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const source = resolve('.')
const contract = 'backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts'
const agentContract = 'backend/src/learning-core/public/v1/coach-agent-ui.ts'
const photoAgentContract = 'backend/src/student/photo-study/photo-agent-contract.ts'
const photoChoiceOptions = 'backend/src/student/photo-study/photo-choice-options.ts'
const diagramDirectory = 'backend/src/learning-core/coach-agent/diagram'
function filesBelow(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? filesBelow(path) : [path]
  })
}

function stageArchive(t, command) {
  const staged = mkdtempSync(join(tmpdir(), 'frontend-release-files-'))
  t.after(() => rmSync(staged, { recursive: true, force: true }))
  const result = spawnSync('/bin/bash', ['-o', 'pipefail', '-c', command], {
    cwd: source,
    env: { ...process.env, PROJECT_DIR: source, DEPLOY_SHA: 'HEAD', release_dir: staged },
    encoding: 'utf8', timeout: 30000,
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  return staged
}

function checkSharedImports(staged) {
  return spawnSync(process.execPath, [join(source, 'scripts/local-ci-build.mjs'), '--check-frontend-shared-imports', staged], {
    cwd: staged, encoding: 'utf8', timeout: 30000,
  })
}

test('the frontend archive check explains the two historical missing dependencies', t => {
  for (const [revision, consumer, dependency] of [
    ['1994ec55', 'frontend/src/modules/learning-report.ts', 'learning-report.interface'],
    ['07821e33', 'frontend/src/modules/photo-study.ts', 'photo-choice-options.ts'],
  ]) {
    const original = spawnSync('git', ['show', `${revision}:deploy/scripts/deploy-domestic-frontend.sh`], { cwd: source, encoding: 'utf8' })
    assert.equal(original.status, 0, original.stderr)
    const paths = original.stdout.match(/archive "\$DEPLOY_SHA" (frontend[^|>\r\n]*)[|>]/)?.[1].trim()
    assert.ok(paths && /^[-\w./ ]+$/.test(paths), '历史归档命令必须有可核对的固定路径')
    const staged = stageArchive(t, `archive_file="$release_dir/.frontend-source.tar"\ngit -C "$PROJECT_DIR" archive ${revision} ${paths} > "$archive_file"\ntar -xf "$archive_file" -C "$release_dir"`)
    const result = checkSharedImports(staged)
    assert.equal(result.status, 1, result.stdout + result.stderr)
    assert.ok(result.stderr.split('\n').some(line => line.startsWith(`${consumer} → `) && line.endsWith(dependency)), result.stderr)
    assert.match(result.stderr, /frontendSharedSources/)
  }
})

test('the actual frontend release archive resolves shared imports without backend services or private inputs', t => {
  const staged = mkdtempSync(join(tmpdir(), 'frontend-release-files-'))
  t.after(() => rmSync(staged, { recursive: true, force: true }))
  const archived = spawnSync(process.execPath, [join(source, 'scripts/local-ci-build.mjs'), '--stage-frontend-source', 'HEAD', staged], {
    cwd: staged, encoding: 'utf8', timeout: 30000,
  })
  assert.equal(archived.status, 0, archived.stdout + archived.stderr)
  const imports = checkSharedImports(staged)
  assert.equal(imports.status, 0, imports.stdout + imports.stderr)
  const backendFiles = filesBelow(join(staged, 'backend')).map(file => relative(staged, file))
  const diagramFiles = filesBelow(join(source, diagramDirectory)).map(file => relative(source, file))
  assert.deepEqual(backendFiles.sort(), [contract, agentContract, photoAgentContract, photoChoiceOptions, ...diagramFiles].sort())
  for (const publicContract of [contract, agentContract, photoAgentContract, photoChoiceOptions]) {
    const expected = spawnSync('git', ['-C', source, 'show', `HEAD:${publicContract}`], { encoding: 'utf8' })
    assert.equal(expected.status, 0, expected.stdout + expected.stderr)
    assert.equal(readFileSync(join(staged, publicContract), 'utf8'), expected.stdout, 'Use contracts from the deployed commit')
  }
  assert.ok(filesBelow(staged).every(file => {
    const path = relative(staged, file)
    return path === 'frontend/.env.example' || !/(?:^|\/)\.env(?:\.[^/]+)?$|\.(?:sql|sqlite|db)$/.test(path)
  }), 'The frontend archive must not include private environment or database files')

  const consumer = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', `
    import assert from 'node:assert/strict'
    import { pathToFileURL } from 'node:url'
    const { decodePhotoReviewCard } = await import(pathToFileURL(process.argv[1]).href)
    const card = { title: '计算 1 + 1', type: 'short_answer', subject: '数学', options: [], userAnswer: '3' }
    assert.deepEqual(decodePhotoReviewCard(card), card)
    assert.equal(decodePhotoReviewCard({ ...card, type: 'unknown' }), null)
    assert.equal(decodePhotoReviewCard({ ...card, executable: 'injected' }), null)
  `, join(staged, 'frontend/src/modules/photo-study.ts')], {
    cwd: staged, encoding: 'utf8', timeout: 30000,
  })
  assert.equal(consumer.status, 0, consumer.stdout + consumer.stderr)

  const newConsumer = join(staged, 'frontend/src/modules/archive-consumer.ts')
  writeFileSync(newConsumer, [
    "// Documentation from '../../../backend/src/no-example-file'",
    "import type { CoachAgentUi } from '../../../backend/src/learning-core/public/v1/coach-agent-ui.js'",
  ].join('\n'))
  const validImports = checkSharedImports(staged)
  assert.equal(validImports.status, 0, validImports.stderr)
  writeFileSync(newConsumer, [
    "import /* optional script */ '../../../backend/src/unlisted-side-effect.ts'",
    "void import(`../../../backend/src/unlisted-lazy-module.ts`)",
  ].join('\n'))
  const missingImports = checkSharedImports(staged)
  assert.equal(missingImports.status, 1, missingImports.stderr)
  assert.match(missingImports.stderr, /unlisted-side-effect\.ts/)
  assert.match(missingImports.stderr, /unlisted-lazy-module\.ts/)
})
