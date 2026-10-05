import { readFile } from 'node:fs/promises';
import { ExecutionStore } from './store.mjs';
import { createReportServer } from './server.mjs';
import { ExecutionScheduler } from './scheduler.mjs';
import { launcherCall } from './launcher-client.mjs';
const runtime = JSON.parse(await readFile('/config/runtime.json', 'utf8'));
const store = new ExecutionStore('/state/execution.sqlite', runtime);
const credentials = JSON.parse(await readFile('/config/callers.json', 'utf8'));
const scheduler = new ExecutionScheduler({ store, root: '/jobs', launcher: launcherCall });
await scheduler.recover();
const server = createReportServer({ store, credentials, artifactRoot: '/jobs' });
server.listen(3020, '0.0.0.0');
let stopping = false, cleanedAt = 0;
const run = async () => {
  while (!stopping) {
    try { await scheduler.tick(); if (Date.now() - cleanedAt > 3600000) { await scheduler.cleanup(); cleanedAt = Date.now(); } }
    catch { process.stderr.write('scheduler_unavailable\n'); stopping = true; process.exitCode = 1; server.close(); break; }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
};
void run();
process.on('SIGTERM', () => { stopping = true; server.close(); });
