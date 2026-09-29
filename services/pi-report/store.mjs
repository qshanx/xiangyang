import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';

export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  const encoded = JSON.stringify(value);
  if (encoded === undefined || (typeof value === 'number' && !Number.isFinite(value))) throw new Error('input_invalid');
  return encoded;
}

/** Execution state only. Business versions and publication stay in PostgreSQL. */
export class ExecutionStore {
  constructor(path, runtime = {}) {
    this.runtime = runtime;
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY, caller TEXT NOT NULL, task TEXT NOT NULL, hash TEXT NOT NULL,
        input TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('queued','running','succeeded','failed')),
        generation INTEGER NOT NULL DEFAULT 0, result TEXT, error TEXT,
        created INTEGER NOT NULL, updated INTEGER NOT NULL, retrieved INTEGER,
        UNIQUE(caller,task));`);
  }
  close() { this.db.close(); }
  enqueue(caller, input) {
    const serialized = canonical(input);
    const hash = createHash('sha256').update(canonical({ runtime: this.runtime, input })).digest('hex');
    const now = Date.now();
    this.db.prepare(`INSERT INTO jobs(id,caller,task,hash,input,state,created,updated)
      VALUES(?,?,?,?,?,'queued',?,?) ON CONFLICT(caller,task) DO NOTHING`)
      .run(randomUUID(), caller, input.taskId, hash, serialized, now, now);
    const row = this.db.prepare('SELECT * FROM jobs WHERE caller=? AND task=?').get(caller, input.taskId);
    if (row.hash !== hash) throw new Error('idempotency_conflict');
    return this.dto(row);
  }
  dto(row) {
    return row ? { id: row.id, status: row.state, generation: row.generation,
      input: JSON.parse(row.input), result: row.result ? JSON.parse(row.result) : null,
      errorCode: row.error, createdAt: row.created } : null;
  }
  get(caller, id) { return this.dto(this.db.prepare('SELECT * FROM jobs WHERE caller=? AND id=?').get(caller, id)); }
  running() { return this.db.prepare("SELECT * FROM jobs WHERE state='running'").all().map(row => this.dto(row)); }
  acknowledge(caller, id) {
    return this.db.prepare("UPDATE jobs SET retrieved=? WHERE caller=? AND id=? AND state='succeeded'").run(Date.now(), caller, id).changes === 1;
  }
  expired(now = Date.now()) {
    return this.db.prepare("SELECT id FROM jobs WHERE updated < ? AND (state='failed' OR (state='succeeded' AND retrieved IS NOT NULL)) AND error IS NOT 'execution_expired'").all(now - 86400000).map(row => row.id);
  }
  expire(id) {
    this.db.prepare("UPDATE jobs SET state='failed',input='{}',result=NULL,error='execution_expired' WHERE id=? AND (state='failed' OR (state='succeeded' AND retrieved IS NOT NULL))").run(id);
  }
  claim() {
    // A single SQL statement serializes claims even across accidental duplicate schedulers.
    const row = this.db.prepare(`UPDATE jobs SET state='running', generation=generation+1, updated=?
      WHERE id=(SELECT id FROM jobs WHERE state='queued' ORDER BY created,id LIMIT 1)
      AND NOT EXISTS(SELECT 1 FROM jobs WHERE state='running') RETURNING *`).get(Date.now());
    if (row && row.hash !== createHash('sha256').update(canonical({ runtime: this.runtime, input: JSON.parse(row.input) })).digest('hex')) { this.fail(row.id, row.generation, 'runtime_changed'); return null; }
    return this.dto(row);
  }
  finish(id, generation, result) {
    return this.db.prepare("UPDATE jobs SET state='succeeded',result=?,updated=? WHERE id=? AND generation=? AND state='running'")
      .run(canonical(result), Date.now(), id, generation).changes === 1;
  }
  fail(id, generation, code) {
    if (!/^[a-z_]{1,80}$/.test(code)) throw new Error('error_code_invalid');
    return this.db.prepare("UPDATE jobs SET state='failed',error=?,updated=? WHERE id=? AND generation=? AND state='running'")
      .run(code, Date.now(), id, generation).changes === 1;
  }
}
