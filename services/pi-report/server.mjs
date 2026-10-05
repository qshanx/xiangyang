import { join } from 'node:path';
import { readBoundedFile } from './scheduler.mjs';
import { canonical } from './store.mjs';
import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const HASH = /^[a-f0-9]{64}$/;
const LIMIT = 8 * 1024 * 1024;
const positive = value => Number.isSafeInteger(value) && value > 0;
function valid(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const common = ['taskId', 'phase', 'reportId', 'reportVersion', 'attempt'];
  const fields = body.phase === 'content' ? ['sourceSnapshotHash', 'instruction', 'source', 'context', 'previous'] : body.phase === 'layout' ? ['canonicalContentHash', 'content', 'assets'] : [];
  if (!fields.length || Object.keys(body).length !== common.length + fields.length || Object.keys(body).some(key => ![...common, ...fields].includes(key))) return false;
  if (!UUID.test(body.reportId) || !positive(body.reportVersion) || !positive(body.attempt)) return false;
  const task = typeof body.taskId === 'string' && body.taskId.match(/^([a-f0-9-]{36}):attempt-([1-9][0-9]*):(content|layout)$/i);
  if (!task || !UUID.test(task[1]) || Number(task[2]) !== body.attempt || task[3] !== body.phase) return false;
  if (body.phase === 'content') return (body.previous === null || (typeof body.previous === 'object' && !Array.isArray(body.previous))) && body.context && typeof body.context === 'object' && !Array.isArray(body.context) && HASH.test(body.sourceSnapshotHash) && typeof body.instruction === 'string' && !!body.instruction.trim() &&
    body.source && typeof body.source === 'object' && !Array.isArray(body.source) &&
    Object.keys(body.source).sort().join(',') === 'assetIds,limitations,messages' &&
    ['messages', 'assetIds', 'limitations'].every(key => Array.isArray(body.source[key]));
  return HASH.test(body.canonicalContentHash) && body.content && typeof body.content === 'object' && !Array.isArray(body.content) && Array.isArray(body.assets);
}

export function createReportServer({ store, credentials, artifactRoot }) {
  const callers = Object.entries(credentials).map(([caller, secret]) => {
    if (typeof secret !== 'string' || secret.length < 32) throw new Error('service_secret_invalid');
    return [caller, createHash('sha256').update(`Bearer ${secret}`).digest()];
  });
  if (!callers.length || new Set(callers.map(([, hash]) => hash.toString('hex'))).size !== callers.length) throw new Error('service_secret_invalid');
  const server = createServer(async (request, response) => {
    const send = (status, body) => { response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); response.end(JSON.stringify(body)); };
    const token = createHash('sha256').update(request.headers.authorization || '').digest();
    const caller = callers.find(([, hash]) => timingSafeEqual(token, hash))?.[0];
    if (!caller) return send(401, { error: 'unauthorized' });
    try {
      if (request.method === 'POST' && request.url === '/v1/report-jobs') {
        if (request.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, { error: 'json_required' });
        let size = 0; const chunks = [];
        for await (const chunk of request) {
          size += chunk.length;
          if (size > LIMIT) { send(413, { error: 'input_too_large' }); return; }
          chunks.push(chunk);
        }
        let input;
        try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { error: 'input_invalid' }); }
        if (!valid(input)) return send(400, { error: 'input_invalid' });
        if (input.phase === 'layout' && createHash('sha256').update(canonical(input.content)).digest('hex') !== input.canonicalContentHash) return send(400, { error: 'content_hash_mismatch' });
        const job = store.enqueue(caller, input);
        return send(202, { jobId: job.id, status: job.status });
      }
      const ack = request.url?.match(/^\/v1\/report-jobs\/([a-f0-9-]{36})\/ack$/i);
      if (request.method === 'POST' && ack && UUID.test(ack[1])) return store.acknowledge(caller, ack[1]) ? send(200, { acknowledged: true }) : send(404, { error: 'not_found' });
      const download = request.url?.match(/^\/v1\/report-jobs\/([a-f0-9-]{36})\/artifact$/i);
      if (request.method === 'GET' && download && UUID.test(download[1])) {
        const job = store.get(caller, download[1]);
        if (!artifactRoot || !job || job.status !== 'succeeded' || job.input.phase !== 'layout') return send(404, { error: 'not_found' });
        const bytes = await readBoundedFile(join(artifactRoot, job.id, 'output/report.docx'), 20 * 1024 * 1024);
        if (createHash('sha256').update(bytes).digest('hex') !== job.result.result.docxHash) return send(500, { error: 'artifact_invalid' });
        response.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'content-length': bytes.length, 'cache-control': 'no-store' });
        response.end(bytes); return;
      }
      const match = request.url?.match(/^\/v1\/report-jobs\/([a-f0-9-]{36})$/i);
      if (request.method === 'GET' && match && UUID.test(match[1])) {
        const job = store.get(caller, match[1]);
        if (!job) return send(404, { error: 'not_found' });
        return send(200, { jobId: job.id, status: job.status, ...(job.result ? { result: job.result } : {}), ...(job.errorCode ? { errorCode: job.errorCode } : {}) });
      }
      return send(404, { error: 'not_found' });
    } catch (error) {
      return send(error.message === 'idempotency_conflict' ? 409 : 500, { error: error.message === 'idempotency_conflict' ? 'idempotency_conflict' : 'execution_service_failed' });
    }
  });
  server.requestTimeout = 30_000; server.headersTimeout = 10_000;
  return server;
}
