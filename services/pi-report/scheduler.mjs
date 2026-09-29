import { mkdir, writeFile, open, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { join } from 'node:path';

export async function readBoundedFile(path, limit) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > limit) throw new Error('artifact_invalid');
    // Container must already be stopped; read at most limit+1 even if file changes.
    const bytes = Buffer.alloc(Math.min(stat.size + 1, limit + 1));
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    if (bytesRead !== stat.size) throw new Error('artifact_invalid');
    return bytes.subarray(0, bytesRead);
  } finally { await file.close(); }
}
export class ExecutionScheduler {
  constructor({ store, root, launcher, pollMs = 500, timeoutMs = 180000 }) {
    Object.assign(this, { store, root, launcher, pollMs, timeoutMs }); this.busy = false;
  }
  async recover() {
    for (const job of this.store.running()) {
      await this.launcher('kill', job.id);
      this.store.fail(job.id, job.generation, 'execution_interrupted');
    }
  }
  async cleanup() {
    for (const id of this.store.expired()) {
      await rm(join(this.root, id), { recursive: true, force: true });
      this.store.expire(id);
    }
  }
  async tick() {
    if (this.busy) return;
    this.busy = true;
    let job;
    try {
      job = this.store.claim(); if (!job) return;
      const base = join(this.root, job.id);
      await mkdir(base, { mode: 0o700 });
      for (const dir of ['input', 'output', 'run']) await mkdir(join(base, dir), { mode: 0o700 });
      await writeFile(join(base, 'input/request.json'), JSON.stringify(job.input), { mode: 0o600, flag: 'wx' });
      await writeFile(join(base, 'run/task-secret'), randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
      const deadline = Date.now() + this.timeoutMs;
      await this.launcher('start', job.id);
      let status;
      do {
        if (Date.now() >= deadline) throw new Error('execution_timeout');
        status = await this.launcher('status', job.id);
        if (status.state === 'running') await new Promise(resolve => setTimeout(resolve, this.pollMs));
      } while (status.state === 'running');
      // Stop proxy and confirm all processes are gone before trusting output bytes.
      await this.launcher('kill', job.id);
      if (status.state !== 'exited' || status.exitCode !== 0) {
        let code = 'execution_failed';
        try { const error = JSON.parse(await readBoundedFile(join(base, 'output/error.json'), 1024)); if (/^(report_|layout_|content_|asset_|unsupported_|execution_)[a-z_]+$/.test(error.code)) code = error.code; } catch {}
        throw new Error(code);
      }
      const result = JSON.parse(await readBoundedFile(join(base, 'output/result.json'), 8 * 1024 * 1024));
      if (result?.piVersion !== '0.85.1' || result.modelAlias !== 'pi-report-deepseek' || !Number.isInteger(result.toolCalls) || result.toolCalls < 1 || result.toolCalls > 40 || !result.result) throw new Error('artifact_invalid');
      if (job.input.phase === 'layout') {
        const bytes = await readBoundedFile(join(base, 'output/report.docx'), 20 * 1024 * 1024);
        if (createHash('sha256').update(bytes).digest('hex') !== result.result.docxHash || result.result.canonicalContentHash !== job.input.canonicalContentHash) throw new Error('artifact_invalid');
      }
      this.store.finish(job.id, job.generation, { ...result, runtime: this.store.runtime, imageDigest: status.imageDigest });
    } catch (error) {
      if (!job) throw error;
      // Failure to confirm termination keeps the slot running; next recovery retries.
      await this.launcher('kill', job.id);
      this.store.fail(job.id, job.generation, /^(report_|layout_|content_|asset_|unsupported_|execution_|artifact_)[a-z_]+$/.test(error.message) ? error.message : 'execution_failed');
    } finally { this.busy = false; }
  }
}
