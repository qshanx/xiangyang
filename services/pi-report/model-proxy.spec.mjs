import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createModelProxy } from './model-proxy.mjs';

test('proxy fixes model and credentials while preserving tool calls; redirects fail closed', async () => {
  let received; let redirect = false;
  const upstream = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    received = { headers: req.headers, body: JSON.parse(Buffer.concat(chunks)) };
    if (redirect) { res.writeHead(302, { location: 'http://127.0.0.1:1/secret' }); res.end(); return; }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ choices: [{ message: { tool_calls: [{ id: 'call1', type: 'function', function: { name: 'submit_report', arguments: '{}' } }] } }] }));
  });
  upstream.listen(0, '127.0.0.1'); await once(upstream, 'listening');
  const proxy = createModelProxy({ endpoint: `http://127.0.0.1:${upstream.address().port}/chat`, apiKey: 'upstream-secret', model: 'configured-deepseek', taskSecret: 'task-local'.repeat(4), allowLoopbackHttp: true });
  proxy.listen(0, '127.0.0.1'); await once(proxy, 'listening');
  const send = body => fetch(`http://127.0.0.1:${proxy.address().port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${'task-local'.repeat(4)}` }, body: JSON.stringify(body) });
  try {
    const body = { model: 'pi-report-deepseek', messages: [{ role: 'user', content: '整理' }], tools: [{ type: 'function', function: { name: 'submit_report', parameters: { type: 'object' } } }] };
    const response = await send(body); assert.equal(response.status, 200);
    assert.equal((await response.json()).choices[0].message.tool_calls[0].function.name, 'submit_report');
    assert.equal(received.headers.authorization, 'Bearer upstream-secret');
    assert.equal(received.body.model, 'configured-deepseek'); assert.deepEqual(received.body.tools, body.tools);
    assert.equal((await send({ ...body, model: 'other' })).status, 400);
    assert.equal((await send({ ...body, baseURL: 'http://other' })).status, 400);
    redirect = true; assert.equal((await send(body)).status, 502);
    redirect = false; assert.equal((await send(body)).status, 429); // two reserved 16000-token calls exhaust this task
  } finally {
    for (const server of [proxy, upstream]) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  }
});
