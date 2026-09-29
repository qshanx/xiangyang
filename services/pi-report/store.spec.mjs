import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ExecutionStore } from './store.mjs';

test('durable caller-scoped idempotency and generation fencing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pi-execution-'));
  let store;
  try {
    store = new ExecutionStore(join(dir, 'jobs.sqlite'));
    const input = { phase: 'content', taskId: 'task-1', source: { messages: [] } };
    const one = store.enqueue('backend', input);
    assert.equal(store.enqueue('backend', input).id, one.id);
    assert.throws(() => store.enqueue('backend', { ...input, phase: 'layout' }), /idempotency_conflict/);
    assert.equal(store.get('different-caller', one.id), null);
    const running = store.claim();
    assert.equal(running.id, one.id); assert.equal(store.claim(), null);
    assert.equal(store.finish(one.id, running.generation - 1, { ok: true }), false);
    store.close();
    store = new ExecutionStore(join(dir, 'jobs.sqlite'));
    assert.equal(store.running()[0].id, one.id);
    assert.equal(store.fail(one.id, running.generation, 'execution_restarted'), true);
    assert.equal(store.finish(one.id, running.generation, { ok: true }), false);
    assert.equal(store.get('backend', one.id).errorCode, 'execution_restarted');
  } finally { store?.close(); await rm(dir, { recursive: true, force: true }); }
});

test('retention excludes running and unacknowledged output and keeps idempotency tombstones', () => {
  const store = new ExecutionStore(':memory:');
  try {
    const job = store.enqueue('caller', { taskId: 'retention' }); const claim = store.claim(); store.finish(job.id, claim.generation, { content: 'private' });
    const later = Date.now() + 86400001;
    assert.deepEqual(store.expired(later), []);
    assert.equal(store.acknowledge('other', job.id), false);
    assert.equal(store.acknowledge('caller', job.id), true);
    assert.deepEqual(store.expired(later), [job.id]);
    store.expire(job.id);
    assert.equal(store.enqueue('caller', { taskId: 'retention' }).errorCode, 'execution_expired');
    assert.deepEqual(store.get('caller', job.id).input, {});
  } finally { store.close(); }
});

test('runtime change fences queued work and same task identity cannot silently change models', () => {
  const store = new ExecutionStore(':memory:', { model: 'one', image: 'fixed' });
  try {
    const job = store.enqueue('caller', { taskId: 'pinned' });
    store.runtime = { model: 'two', image: 'fixed' };
    assert.throws(() => store.enqueue('caller', { taskId: 'pinned' }), /idempotency_conflict/);
    assert.equal(store.claim(), null);
    assert.equal(store.get('caller', job.id).errorCode, 'runtime_changed');
  } finally { store.close(); }
});
