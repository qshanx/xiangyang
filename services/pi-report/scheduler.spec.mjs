import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ExecutionStore } from './store.mjs';
import { ExecutionScheduler } from './scheduler.mjs';

test('scheduler publishes only after container exit and kills old execution on recovery', async () => {
  const root = await mkdtemp(join(tmpdir(), 'pi-scheduler-'));
  const store = new ExecutionStore(':memory:'); const events = [];
  const launcher = async (action, id) => {
    events.push(action);
    if (action === 'start') await writeFile(join(root, id, 'output/result.json'), JSON.stringify({ result: { title: 'report' }, toolCalls: 1, modelAlias: 'pi-report-deepseek', piVersion: '0.85.1' }));
    return { state: 'exited', exitCode: 0, imageDigest: `sha256:${'a'.repeat(64)}` };
  };
  const scheduler = new ExecutionScheduler({ store, root, launcher, pollMs: 1 });
  try {
    const first = store.enqueue('backend', { taskId: 'one', phase: 'content' });
    await scheduler.tick();
    assert.equal(store.get('backend', first.id).status, 'succeeded');
    assert.deepEqual(events, ['start', 'status', 'kill']);
    const second = store.enqueue('backend', { taskId: 'two', phase: 'content' }); store.claim();
    await scheduler.recover();
    assert.equal(store.get('backend', second.id).errorCode, 'execution_interrupted');
    assert.equal(events.at(-1), 'kill');
  } finally { store.close(); await rm(root, { recursive: true, force: true }); }
});

test('failed kill prevents recovery from releasing the serial execution slot', async () => {
  const store = new ExecutionStore(':memory:');
  const first = store.enqueue('backend', { taskId: 'one' }); store.claim();
  const scheduler = new ExecutionScheduler({ store, root: '/unused', launcher: async () => { throw new Error('unavailable'); } });
  try { await assert.rejects(scheduler.recover()); assert.equal(store.get('backend', first.id).status, 'running'); assert.equal(store.claim(), null); }
  finally { store.close(); }
});
