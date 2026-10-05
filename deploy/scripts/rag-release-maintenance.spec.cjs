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
test('only the known frozen legacy projection failure is reset before continuing', () => {
  const { io, calls } = fixture();
  let recovered = false;
  io.state = () => recovered
    ? ({ applied: true, failed: false, frozen: 33, failedMigrations: [] })
    : ({ applied: true, failed: true, frozen: 33, failedMigrations: ['20260930234500_reconcile_course_62_legacy_chunk_projection'] });
  io.resolveFailedMigration = (name) => { calls.push(`resolveFailedMigration:${name}`); recovered = true; };
  assert.equal(activate(io), 'already-applied');
  assert.deepEqual(calls, ['resolveFailedMigration:20260930234500_reconcile_course_62_legacy_chunk_projection']);
});
test('an unrelated failed migration remains blocked', () => {
  const { io, calls } = fixture();
  io.state = () => ({ applied: true, failed: true, frozen: 33, failedMigrations: ['unexpected_failure'] });
  assert.throws(() => activate(io), /inconsistent/);
  assert.deepEqual(calls, []);
});
test('committed SQL without migration receipt fails closed rather than exchanging again', () => {
  const { io, calls } = fixture();
  io.state = () => ({ applied: false, failed: false, frozen: 33 });
  assert.throws(() => activate(io), /inconsistent/);
  assert.deepEqual(calls, []);
});

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
test('actual release rollback keeps maintenance and never restores/restarts the old application', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-release-trap-'));
  try {
    const marker = path.join(root, 'maintenance');
    fs.writeFileSync(marker, 'cutover');
    const source = fs.readFileSync(path.join(__dirname, 'deploy-domestic.sh'), 'utf8');
    const rollback = source.slice(source.indexOf('rollback() {'), source.indexOf('\ntrap rollback ERR'));
    const run = spawnSync('bash', ['-c', `${rollback}\nrag_maintenance_marker="$1"; BACKEND_PM2_NAME=xiangyang-backend; backup_dir=/backup; switched=1; backend_env_mutated=1\nrestore_path() { echo RESTORED_OLD_APP; }; pm2() { echo "PM2 $*"; }; false; rollback`, 'test', marker], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stdout, /PM2 stop xiangyang-backend/);
    assert.doesNotMatch(run.stdout, /RESTORED_OLD_APP|restart/);
    assert.equal(fs.existsSync(marker), true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
