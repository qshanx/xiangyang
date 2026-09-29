import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PiReportClient } from '../src/learning-core/learning-report/adapters/pi-report-client'
import { fixture } from './learning-report-fixture'
import { renderReportDocx } from '../src/learning-core/learning-report/adapters/report-docx-writer'
import { canonicalReportHash } from '../src/learning-core/learning-report/implementation/report-candidate'
import { createHash } from 'node:crypto'
test('Pi adapter keeps attempt identity and rejects altered downloaded artifacts', async () => {
  const content = fixture(), original = await renderReportDocx(content, new Map())
  const hash = createHash('sha256').update(original).digest('hex')
  let changed = false; const requests: any[] = []
  const transport = async (url: string, options: any) => {
    requests.push({ url, options })
    if (options.method === 'POST') return Response.json({ jobId: 'ab61caa4-074a-4b15-bd57-c9a9d7e8d257' })
    if (url.endsWith('/artifact')) return new Response(new Uint8Array(changed ? Buffer.from('invalid') : original))
    return Response.json({ status: 'succeeded', result: { result: { canonicalContentHash: canonicalReportHash(content), docxHash: hash, layout: {} } } })
  }
  const client = new PiReportClient('http://127.0.0.1:3020', 's'.repeat(32), transport as any)
  const job = { id: 'ab61caa4-074a-4b15-bd57-c9a9d7e8d257', attempt: 2, reportId: 'ab61caa4-074a-4b15-bd57-c9a9d7e8d257', requestedVersion: 1 } as any
  assert.deepEqual(await client.export(job, content, new Map()), original)
  assert.equal(JSON.parse(requests[0].options.body).taskId, `${job.id}:attempt-2:layout`)
  changed = true; await assert.rejects(client.export(job, content, new Map()))
})
