import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
test('dependency cache only reuses complete installs with unchanged locks', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-install-'))
  try {
    mkdirSync(join(root, 'backend'))
    mkdirSync(join(root, 'bin'))
    for (const f of ['package.json', 'package-lock.json']) writeFileSync(join(root, 'backend', f), '{}')
    writeFileSync(join(root, 'bin/npm'), `#!/bin/sh
if [ "$1" = --version ]; then echo 10; exit; fi
[ "$FAIL_INSTALL" != 1 ] || exit 1
echo install >> installs
mkdir -p backend/node_modules/fixture backend/node_modules/.prisma
echo 'module.exports = 1' > backend/node_modules/fixture/index.js
touch backend/node_modules/.prisma/generated.js
cp backend/package-lock.json backend/node_modules/.package-lock.json
`, { mode: 0o755 })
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
    rmSync(join(root, 'backend/node_modules/.prisma'), { recursive: true })
    assert.equal(run({ FAIL_INSTALL: '1' }, ['--verify']).status, 0, 'generated Prisma output may be rebuilt separately')

    const metadata = readFileSync(join(root, 'backend/node_modules/.package-lock.json'), 'utf8')
    for (const missing of ['fixture/index.js', 'fixture']) {
      rmSync(join(root, 'backend/node_modules', missing), { recursive: true })
      assert.equal(readFileSync(join(root, 'backend/node_modules/.package-lock.json'), 'utf8'), metadata)
      assert.notEqual(run({}, ['--verify']).status, 0, `missing ${missing} cannot verify`)
      assert.equal(run().status, 0, `normal install restores ${missing}`)
      assert.equal(run({ FAIL_INSTALL: '1' }, ['--verify']).status, 0)
    }
    assert.equal(readFileSync(join(root, 'installs'), 'utf8').trim().split('\n').length, 5)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
