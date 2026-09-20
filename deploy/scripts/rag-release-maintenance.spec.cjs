const { test } = require('node:test');
const assert = require('node:assert/strict');
const { activate } = require('./apply-rag-cutover.cjs');
function fixture(fail) {
  let applied = false;
  const calls = [];
  const io = { state: () => ({ applied, failed: false, frozen: applied ? 33 : 0 }) };
  for (const step of ['verifyBackup', 'preflight', 'markMaintenance', 'stop', 'apply', 'resolve']) io[step] = () => { calls.push(step); if (step === fail) throw Error(step); if (step === 'resolve') applied = true; };
  return { io, calls };
}
test('backup and preflight precede maintenance; stop precedes SQL and recording', () => {
  const { io, calls } = fixture();
  assert.equal(activate(io), 'activated');
  assert.deepEqual(calls, ['verifyBackup', 'preflight', 'markMaintenance', 'stop', 'apply', 'resolve']);
});
for (const failure of ['verifyBackup', 'preflight', 'stop', 'apply', 'resolve']) test(`failure at ${failure} does not continue or restart old code`, () => {
  const { io, calls } = fixture(failure);
  assert.throws(() => activate(io), new RegExp(failure));
  assert.equal(calls.at(-1), failure);
  assert.equal(calls.includes('markMaintenance'), ['stop', 'apply', 'resolve'].includes(failure));
});
test('completed release does not repeat namespace exchange', () => {
  const { io, calls } = fixture();
  io.state = () => ({ applied: true, failed: false, frozen: 33 });
  assert.equal(activate(io), 'already-applied');
  assert.deepEqual(calls, []);
});
test('committed SQL without migration receipt fails closed rather than exchanging again', () => {
  const { io, calls } = fixture();
  io.state = () => ({ applied: false, failed: false, frozen: 33 });
  assert.throws(() => activate(io), /inconsistent/);
  assert.deepEqual(calls, []);
});
