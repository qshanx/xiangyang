import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

// Execute the production preflight with real Vite and an isolated package tree.
test('staging checks browser dependency entries and static imports before stopping services', () => {
  const root = mkdtempSync(join(tmpdir(), 'staging-vite-deps-'))
  const scratch = join(root, 'scratch')
  const modules = join(root, 'node_modules')
  const ui = join(modules, 'staging-fixture-ui')
  const script = readFileSync(new URL('../../scripts/local-staging.sh', import.meta.url), 'utf8')
  const code = script.match(/<<'FRONTEND_DEPS'\n([\s\S]*?)\nFRONTEND_DEPS/)[1]
  const run = () => spawnSync(process.execPath, ['--input-type=module'], {
    input: code, cwd: root, encoding: 'utf8', timeout: 30000,
    env: { ...process.env, TMPDIR: scratch, TMP: scratch, TEMP: scratch },
  })
  const assertClean = () => {
    assert.deepEqual(readdirSync(scratch), [], 'preflight must remove its temporary cache')
    assert.equal(existsSync(join(modules, '.vite')), false, 'preflight must not replace the serving Vite cache')
  }
  try {
    mkdirSync(scratch)
    mkdirSync(ui, { recursive: true })
    mkdirSync(join(modules, 'sass'))
    symlinkSync(fileURLToPath(new URL('../node_modules/vite', import.meta.url)), join(modules, 'vite'), 'dir')
    writeFileSync(join(modules, 'sass/index.js'), 'module.exports = {}')
    writeFileSync(join(root, 'package.json'), JSON.stringify({ type: 'module', dependencies: { 'staging-fixture-ui': '1.0.0' } }))
    writeFileSync(join(ui, 'package.json'), JSON.stringify({ name: 'staging-fixture-ui', version: '1.0.0', exports: { '.': { require: './index.cjs', import: './index.mjs' } } }))
    writeFileSync(join(ui, 'index.cjs'), 'module.exports = {}')
    writeFileSync(join(ui, 'index.mjs'), 'export { icon } from "./icon.mjs"')
    writeFileSync(join(ui, 'icon.mjs'), 'export const icon = "fixture"')
    const healthy = run()
    assert.equal(healthy.status, 0, healthy.stdout + healthy.stderr)
    assertClean()

    rmSync(join(ui, 'index.mjs'))
    const missingEntry = run()
    assert.notEqual(missingEntry.status, 0, 'CJS resolution must not hide a missing browser ESM entry')
    assertClean()

    writeFileSync(join(ui, 'index.mjs'), 'export { icon } from "./icon.mjs"')
    rmSync(join(ui, 'icon.mjs'))
    const missingImport = run()
    assert.notEqual(missingImport.status, 0, 'the package entry must not hide a missing static dependency')
    assertClean()
  } finally { rmSync(root, { recursive: true, force: true }) }
})


test('staging preflight accepts the locked frontend dependencies and actual Vite config', () => {
  const root = mkdtempSync(join(tmpdir(), 'staging-vite-locked-'))
  const scratch = join(root, 'scratch')
  const script = readFileSync(new URL('../../scripts/local-staging.sh', import.meta.url), 'utf8')
  const code = script.match(/<<'FRONTEND_DEPS'\n([\s\S]*?)\nFRONTEND_DEPS/)[1]
  try {
    mkdirSync(scratch)
    symlinkSync(fileURLToPath(new URL('../node_modules', import.meta.url)), join(root, 'node_modules'), 'dir')
    for (const name of ['package.json', 'vite.config.ts']) writeFileSync(join(root, name), readFileSync(new URL(`../${name}`, import.meta.url)))
    const result = spawnSync(process.execPath, ['--input-type=module'], {
      input: code, cwd: root, encoding: 'utf8', timeout: 30000,
      env: { ...process.env, TMPDIR: scratch, TMP: scratch, TEMP: scratch },
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.deepEqual(readdirSync(scratch), [])
  } finally { rmSync(root, { recursive: true, force: true }) }
})
