import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const script = resolve(__dirname, '../../deploy/scripts/ensure-pdf-runtime.sh')
test('release PDF prerequisite checks an existing converter without installing packages', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pdf-runtime-'))
  try {
    await writeFile(join(dir, 'pdftoppm'), '#!/bin/sh\n[ "$1" = "-v" ]\n', { mode: 0o755 })
    await writeFile(join(dir, 'dnf'), '#!/bin/sh\nexit 99\n', { mode: 0o755 })
    await run('/bin/bash', [script], { env: { ...process.env, PATH: dir } })
  } finally { await rm(dir, { recursive: true, force: true }) }
})
test('release installs the missing converter and verifies it before continuing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pdf-runtime-'))
  try {
    await writeFile(join(dir, 'dnf'), '#!/bin/sh\nprintf "%s" "$*" > "$PATH/installed"\nprintf "#!/bin/sh\\nexit 0\\n" > "$PATH/pdftoppm"\n/bin/chmod +x "$PATH/pdftoppm"\n', { mode: 0o755 })
    await run('/bin/bash', [script], { env: { ...process.env, PATH: dir } })
    assert.equal(await readFile(join(dir, 'installed'), 'utf8'), 'install -y poppler-utils')
  } finally { await rm(dir, { recursive: true, force: true }) }
})
test('release stops when PDF dependency installation fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pdf-runtime-'))
  try {
    await writeFile(join(dir, 'dnf'), '#!/bin/sh\nexit 42\n', { mode: 0o755 })
    await assert.rejects(run('/bin/bash', [script], { env: { ...process.env, PATH: dir } }), { code: 42 })
  } finally { await rm(dir, { recursive: true, force: true }) }
})
