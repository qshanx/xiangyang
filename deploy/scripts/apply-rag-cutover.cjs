#!/usr/bin/env node
// Called after the target build and verified backup, before migrate deploy.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');
const migration = '20260920220000_activate_rag_schema';
const recoverableLegacyProjectionMigrations = new Set([
  '20260930230000_reconcile_course_62_versioned_knowledge_base',
  '20260930234500_reconcile_course_62_legacy_chunk_projection',
]);

function activate(io) {
  let state = io.state();
  if (state.failed) {
    const failed = state.failedMigrations || [];
    if (state.applied && state.frozen === 33 && failed.length === 1 && recoverableLegacyProjectionMigrations.has(failed[0])) {
      io.resolveFailedMigration(failed[0]);
      state = io.state();
    }
  }
  if (state.failed || ![0, 33].includes(state.frozen) || state.applied !== (state.frozen === 33)) {
    throw new Error('RAG migration state is inconsistent; remain in maintenance and reconcile before retrying');
  }
  if (state.applied) return 'already-applied';
  io.verifyBackup();
  io.preflight();
  // Persist before stopping, so every subsequent failure forbids old-app rollback.
  io.markMaintenance();
  io.stop();
  io.apply();
  io.resolve();
  const after = io.state();
  if (!after.applied || after.failed || after.frozen !== 33) throw new Error('RAG activation verification failed');
  return 'activated';
}

function main() {
  const [backendDir, backupFile, markerFile, pm2Name] = process.argv.slice(2);
  if (!backendDir || !backupFile || !markerFile || pm2Name !== 'xiangyang-backend') throw new Error('Invalid RAG release arguments');
  const req = createRequire(path.join(backendDir, 'package.json'));
  req('dotenv').config({ path: path.join(backendDir, '.env') });
  const url = new URL(process.env.DATABASE_URL);
  // This release hook is deliberately scoped to the existing domestic database.
  if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.pathname !== '/xiangyang_db') throw new Error('Unexpected cutover database');
  const container = process.env.PG_BACKUP_DOCKER_CONTAINER;
  if (container && container !== 'xiangyang-postgres-recovery-20260901') throw new Error('Unexpected database container');
  const env = { ...process.env, PGPASSWORD: decodeURIComponent(url.password) };
  function run(cmd, args, input) {
    const result = spawnSync(cmd, args, { cwd: backendDir, env, input, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    // pm2 jlist contains the process environment: never persist its output.
    const diagnostic = (cmd === 'psql' || cmd === 'docker') ? (result.stderr || '').split(env.PGPASSWORD).join('[redacted]') : '';
    fs.appendFileSync(`${backupFile}.rag-cutover.log`, `${path.basename(cmd)} exit=${result.status}\n${diagnostic}\n`, { mode: 0o600 });
    if (result.status !== 0) {
      // Do not echo argv, connection URLs, environment, or arbitrary child output.
      throw new Error(`${cmd} failed during RAG activation (exit ${result.status}); inspect server logs`);
    }
    return result.stdout.trim();
  }
  function sql(text) {
    const args = ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', container ? '5432' : (url.port || '5432'), '-U', decodeURIComponent(url.username), '-d', 'xiangyang_db'];
    return container ? run('docker', ['exec', '-i', '--env', 'PGPASSWORD', container, 'psql', ...args], text) : run('psql', args, text);
  }
  const stateSql = `SELECT json_build_object(
    'applied', EXISTS(SELECT FROM public._prisma_migrations WHERE migration_name='${migration}' AND finished_at IS NOT NULL AND rolled_back_at IS NULL),
    'failed', EXISTS(SELECT FROM public._prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL),
    'failedMigrations', (SELECT coalesce(json_agg(migration_name ORDER BY migration_name), '[]'::json) FROM public._prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL),
    'frozen', (SELECT count(*)::int FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.tgname='rag_legacy_snapshot_read_only'))`;
  console.log(activate({
    state: () => JSON.parse(sql(stateSql)),
    verifyBackup() {
      const manifest = JSON.parse(fs.readFileSync(`${backupFile}.manifest.json`, 'utf8'));
      const data = fs.readFileSync(backupFile);
      if (data.length < 1024 || manifest.sizeBytes !== data.length || manifest.sha256 !== createHash('sha256').update(data).digest('hex')) throw new Error('Verified current backup is required');
    },
    preflight() {
      const recorded = new Set(JSON.parse(sql('SELECT coalesce(json_agg(migration_name),\'[]\'::json) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL')));
      const pending = fs.readdirSync(path.join(backendDir, 'prisma/migrations')).filter(name => fs.existsSync(path.join(backendDir, 'prisma/migrations', name, 'migration.sql')) && !recorded.has(name));
      if (pending.length !== 1 || pending[0] !== migration) throw new Error('Apply earlier migrations before the RAG maintenance release');
      const processes = JSON.parse(run('pm2', ['jlist']));
      if (!processes.some(p => p.name === pm2Name)) throw new Error('Expected backend process is missing');
      const extra = processes.filter(p => p.name !== pm2Name && /xiangyang/i.test(`${p.name} ${p.pm2_env.pm_cwd} ${p.pm2_env.pm_exec_path}`));
      if (extra.length) throw new Error('Additional Xiangyang processes need an explicit maintenance plan');
      if (sql('SELECT has_schema_privilege(current_user,\'rag\',\'USAGE\')') !== 't') throw new Error('Existing application role lacks rag usage');
    },
    markMaintenance() { fs.writeFileSync(markerFile, `${migration}\n`, { mode: 0o600 }); },
    stop() { run('pm2', ['stop', pm2Name]); },
    apply() {
      const otherConnections = sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND backend_type='client backend' AND state<>'idle'");
      if (otherConnections !== '0') throw new Error('Database still has active writers/transactions; keep maintenance');
      sql(`SET xiangyang.rag_cutover='on';\n${fs.readFileSync(path.join(backendDir, 'prisma/migrations', migration, 'migration.sql'), 'utf8')}`);
    },
    resolve() { run(path.join(backendDir, 'node_modules/.bin/prisma'), ['migrate', 'resolve', '--applied', migration]); },
    resolveFailedMigration(name) { run(path.join(backendDir, 'node_modules/.bin/prisma'), ['migrate', 'resolve', '--rolled-back', name]); },
  }));
}
module.exports = { activate };
if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
