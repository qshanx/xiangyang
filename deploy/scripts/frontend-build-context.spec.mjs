import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const source = resolve('.')
const contract = 'backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts'
const agentContract = 'backend/src/learning-core/public/v1/coach-agent-ui.ts'
const photoAgentContract = 'backend/src/student/photo-study/photo-agent-contract.ts'
const photoChoiceOptions = 'backend/src/student/photo-study/photo-choice-options.ts'
const diagramDirectory = 'backend/src/learning-core/coach-agent/diagram'
const archiveLines = readFileSync(join(source, 'deploy/scripts/deploy-domestic-frontend.sh'), 'utf8')
  .split('\n').map(line => line.trim()).filter(line => line.startsWith('git -C "$PROJECT_DIR" archive ')
    || line.startsWith('tar -xf "$archive_file" ')
    || line === 'rm -f "$archive_file"')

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

function missingExternalImports(staged) {
  const frontend = join(staged, 'frontend')
  const missing = new Set()
  // Match the production tsconfig inputs; frontend/test also imports backend test code.
  const inputs = [...filesBelow(join(frontend, 'src')), join(frontend, 'vite.config.ts')]
  for (const file of inputs.filter(file => /\.(?:[cm]?[jt]sx?|vue)$/.test(file))) {
    for (const match of readFileSync(file, 'utf8').matchAll(/\b(?:from\s*|import\s*\(\s*)['"](\.[^'"]+)['"]/g)) {
      const target = resolve(dirname(file), match[1])
      if (!relative(frontend, target).startsWith('../')) continue
      const candidates = [target, `${target}.ts`, `${target}.js`, join(target, 'index.ts')]
      if (!candidates.some(existsSync)) missing.add(relative(staged, target))
    }
  }
  return [...missing].sort()
}

test('a frontend-only release archive reproduces the missing public type dependency', t => {
  const staged = stageArchive(t, 'archive_file="$release_dir/.frontend-source.tar"\ngit -C "$PROJECT_DIR" archive "$DEPLOY_SHA" frontend > "$archive_file"\ntar -xf "$archive_file" -C "$release_dir"')
  assert.deepEqual(missingExternalImports(staged), [contract.slice(0, -3), `${diagramDirectory}/geometryDiagram.ts`, `${diagramDirectory}/mathDiagram.ts`, agentContract, photoAgentContract.slice(0, -3), photoAgentContract, photoChoiceOptions].sort())
})

test('the actual frontend release archive resolves shared imports without backend services or private inputs', t => {
  assert.deepEqual(archiveLines, [
    'git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" frontend backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts backend/src/learning-core/public/v1/coach-agent-ui.ts backend/src/learning-core/coach-agent/diagram backend/src/student/photo-study/photo-agent-contract.ts backend/src/student/photo-study/photo-choice-options.ts > "$archive_file"',
    'tar -xf "$archive_file" -C "$release_dir"',
    'rm -f "$archive_file"',
  ], 'Update staging if the deployment archive command changes shape')
  const staged = stageArchive(t, `archive_file="$release_dir/.frontend-source.tar"\n${archiveLines.join('\n')}`)
  assert.deepEqual(missingExternalImports(staged), [])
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

  // This decoder is a runtime import. Exercise the actual archived consumer, not only path existence.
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
})
