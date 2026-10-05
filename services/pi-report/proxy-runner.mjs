import { readFile, chmod } from 'node:fs/promises';
import { createModelProxy } from './model-proxy.mjs';
const config = JSON.parse(await readFile('/config/model.json', 'utf8'));
const taskSecret = await readFile('/run/model/task-secret', 'utf8');
const server = createModelProxy({ endpoint: config.endpoint, apiKey: config.apiKey, model: config.model, taskSecret });
server.listen('/run/model/model.sock', async () => { await chmod('/run/model/model.sock', 0o600); });
process.on('SIGTERM', () => { server.closeAllConnections(); server.close(); });

setTimeout(() => { server.closeAllConnections(); server.close(); }, 185000).unref();
