import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { ExecutionStore } from './store.mjs';
import { createReportServer } from './server.mjs';

test('HTTP authenticates caller, rejects conflicts and unknown fields', async () => {
  const store = new ExecutionStore(':memory:');
  const server = createReportServer({ store, credentials: { backend: 'test-secret-'.repeat(4), other: 'other-secret-'.repeat(4) } });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/v1/report-jobs`;
  const input = { taskId: 'ab61caa4-074a-4b15-bd57-c9a9d7e8d257:attempt-1:content', phase: 'content', reportId: 'ab61caa4-074a-4b15-bd57-c9a9d7e8d257', reportVersion: 1, attempt: 1, sourceSnapshotHash: 'a'.repeat(64), instruction: '整理', context: {}, previous: null, source: { messages: [], assetIds: [], limitations: [] } };
  const post = (body, token = 'test-secret-'.repeat(4)) => fetch(base, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.equal((await post(input, 'bad')).status, 401);
    assert.equal((await post({ ...input, command: 'shell' })).status, 400);
    const response = await post(input); assert.equal(response.status, 202);
    const first = await response.json();
    assert.deepEqual(await (await post(input)).json(), first);
    assert.equal((await post({ ...input, instruction: '不同输入' })).status, 409);
    assert.equal((await fetch(`${base}/${first.jobId}`, { headers: { authorization: `Bearer ${'other-secret-'.repeat(4)}` } })).status, 404);
    const status = await (await fetch(`${base}/${first.jobId}`, { headers: { authorization: `Bearer ${'test-secret-'.repeat(4)}` } })).json();
    const layout = { taskId: input.taskId.replace('content', 'layout'), phase: 'layout', reportId: input.reportId, reportVersion: 1, attempt: 1, content: { title: 'changed' }, canonicalContentHash: 'a'.repeat(64), assets: [] };
    assert.equal((await post(layout)).status, 400);
    assert.equal(status.status, 'queued'); assert.equal(status.input, undefined);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); store.close(); }
});
