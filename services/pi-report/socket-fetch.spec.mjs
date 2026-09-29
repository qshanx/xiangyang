import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { socketFetch } from './socket-fetch.mjs';

test('Unix transport can only reach the fixed chat route', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'pi-socket-')), path = join(directory, 'model.sock');
  const server = createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end('{"ok":true}'); });
  server.listen(path); await once(server, 'listening');
  try {
    const fetch = socketFetch(path);
    assert.deepEqual(await (await fetch('http://model-proxy/v1/chat/completions', { method: 'POST', body: '{}' })).json(), { ok: true });
    for (const url of ['http://model-proxy/admin', 'https://example.invalid/v1/chat/completions', 'http://model-proxy/v1/chat/completions?target=x'])
      await assert.rejects(fetch(url, { method: 'POST', body: '{}' }), /model_route_invalid/);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await rm(directory, { recursive: true, force: true }); }
});
