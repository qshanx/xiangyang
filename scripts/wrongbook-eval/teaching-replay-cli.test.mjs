import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { main, prepareTeachingPacket, teachingSuite } from './teaching-replay-cli.mjs'
import { hashEvidence, promptFor } from './teaching-replay.mjs'

test('prepare exports four immutable cases with independent facts and no fabricated review', () => {
  const packet = prepareTeachingPacket(teachingSuite)
  assert.equal(packet.inputs.length, 4)
  assert.equal(packet.suiteSha256, hashEvidence(teachingSuite))
  assert.deepEqual(packet.inputs.map(row => row.input), teachingSuite.cases.map(promptFor))
  assert.equal(packet.reviewTemplate.reviewer, '')
  assert.ok(packet.reviewTemplate.cases.every(row => row.criteria.every(grade => grade.passed === null)))
  assert.ok(teachingSuite.cases.every(row => row.oracle && row.criteria.length))
})

test('CLI keeps unrun/controlled evidence pending and blocks a critical failure', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'teaching-cli-'))
  try {
    assert.equal(await main(['--prepare', join(directory, 'prepared')]), 2)
    const packet = JSON.parse(await readFile(join(directory, 'prepared/teaching-packet.json'), 'utf8'))
    assert.equal(packet.inputs.length, 4)
    const evidence = { suiteVersion: teachingSuite.version, suiteSha256: hashEvidence(teachingSuite), modelKind: 'controlled', environment: {}, results: [] }
    const evidencePath = join(directory, 'evidence.json')
    await writeFile(evidencePath, JSON.stringify(evidence))
    assert.equal(await main(['--score', evidencePath, '--out', join(directory, 'scored')]), 2)
    evidence.results = [{ caseId: teachingSuite.cases[0].id, input: promptFor(teachingSuite.cases[0]), status: 'failed', error: 'request_timeout' }]
    await writeFile(evidencePath, JSON.stringify(evidence))
    assert.equal(await main(['--score', evidencePath, '--out', join(directory, 'failed')]), 1)
    const report = JSON.parse(await readFile(join(directory, 'failed/teaching-report.json'), 'utf8'))
    assert.equal(report.hardFailures[0].reason, 'request_failed')
    assert.equal(report.teacherCalibration, 'pending')
    await assert.rejects(() => main(['--prepare', directory, '--review', evidencePath]), /invalid_mode/)
  } finally { await rm(directory, { recursive: true, force: true }) }
})
