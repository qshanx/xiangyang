import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
test('dependency cache reuses unchanged installs and invalidates changed or missing locks', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-install-'))
  try {
    mkdirSync(join(root, 'backend'))
    mkdirSync(join(root, 'bin'))
    for (const f of ['package.json', 'package-lock.json']) writeFileSync(join(root, 'backend', f), '{}')
    writeFileSync(join(root, 'bin/npm'), '#!/bin/sh\nif [ "$1" = --version ]; then echo 10; exit; fi\n[ "$FAIL_INSTALL" != 1 ] || exit 1\necho install >> installs\nmkdir -p backend/node_modules\ncp backend/package-lock.json backend/node_modules/.package-lock.json\n', { mode: 0o755 })
    const run = (extra={}, args=[]) => spawnSync(process.execPath, [resolve('scripts/local-ci-install.mjs'), 'backend', ...args], { cwd: root, env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, ...extra }, encoding: 'utf8' })
    assert.notEqual(run({}, ['--verify']).status, 0)
    assert.equal(run().status, 0)
    assert.equal(run({ FAIL_INSTALL: '1' }, ['--verify']).status, 0)
    assert.equal(run().status, 0)
    assert.equal(readFileSync(join(root, 'installs'), 'utf8').trim().split('\n').length, 1)
    writeFileSync(join(root, 'backend/package-lock.json'), '{"changed":true}')
    assert.notEqual(run({}, ['--verify']).status, 0)
    assert.notEqual(run({ FAIL_INSTALL: '1' }).status, 0)
    assert.equal(run().status, 0)
    rmSync(join(root, 'backend/node_modules'), { recursive: true })
    assert.equal(run().status, 0)
    assert.equal(readFileSync(join(root, 'installs'), 'utf8').trim().split('\n').length, 3)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
