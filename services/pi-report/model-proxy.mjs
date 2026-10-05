import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';

/** One instance per task; only this process receives the upstream credential. */
export function createModelProxy({ endpoint, apiKey, model, taskSecret, allowLoopbackHttp = false }) {
  const target = new URL(endpoint);
  if ((target.protocol !== 'https:' && !(allowLoopbackHttp && target.protocol === 'http:' && target.hostname === '127.0.0.1')) || target.username || target.password || target.hash || !apiKey || !model || typeof taskSecret !== 'string' || taskSecret.length < 32) throw new Error('model_proxy_config_invalid');
  const auth = createHash('sha256').update(`Bearer ${taskSecret}`).digest();
  let busy = false, calls = 0, reservedTokens = 0;
  const allowed = new Set(['model', 'messages', 'tools', 'tool_choice', 'parallel_tool_calls', 'temperature', 'max_tokens', 'max_completion_tokens', 'stream', 'stream_options', 'reasoning_effort']);
  const server = createServer(async (request, response) => {
    const fail = (status, error) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify({ error })); };
    if (!timingSafeEqual(auth, createHash('sha256').update(request.headers.authorization || '').digest())) return fail(401, 'unauthorized');
    if (request.method !== 'POST' || request.url !== '/v1/chat/completions') return fail(404, 'not_found');
    if (busy || calls >= 40) return fail(429, 'model_budget_exceeded');
    busy = true;
    try {
      let size = 0; const chunks = [];
      for await (const chunk of request) {
        size += chunk.length; if (size > 8 * 1024 * 1024) return fail(413, 'input_too_large'); chunks.push(chunk);
      }
      let body; try { body = JSON.parse(Buffer.concat(chunks)); } catch { return fail(400, 'input_invalid'); }
      if (!body || typeof body !== 'object' || Array.isArray(body) || body.model !== 'pi-report-deepseek' || !Array.isArray(body.messages) || Object.keys(body).some(key => !allowed.has(key))) return fail(400, 'input_invalid');
      for (const key of ['max_tokens', 'max_completion_tokens']) if (body[key] !== undefined && (!Number.isSafeInteger(body[key]) || body[key] < 1 || body[key] > 32000)) return fail(400, 'token_budget_invalid');
      const tokenLimit = Math.max(body.max_tokens || 0, body.max_completion_tokens || 0) || 16000;
      if (reservedTokens + tokenLimit > 32000) return fail(429, 'model_budget_exceeded');
      // Reserve the full requested limit before forwarding, including failed calls.
      // Conservative accounting bounds even providers that omit usage in SSE.
      reservedTokens += tokenLimit;
      calls++;
      const upstream = await fetch(target, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(180000),
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, model, ...(!body.max_tokens && !body.max_completion_tokens ? { max_tokens: 16000 } : {}) }) });
      if (!upstream.ok || !upstream.body) return fail(502, 'model_upstream_failed');
      const type = upstream.headers.get('content-type') || '';
      if (!type.startsWith('application/json') && !type.startsWith('text/event-stream')) return fail(502, 'model_response_invalid');
      response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
      let bytes = 0;
      for await (const chunk of upstream.body) {
        bytes += chunk.length;
        if (bytes > 8 * 1024 * 1024) { response.destroy(); return; }
        if (response.destroyed) return;
        response.write(chunk);
      }
      response.end();
    } catch {
      if (response.headersSent) response.destroy(); else fail(502, 'model_upstream_failed');
    } finally { busy = false; }
  });
  server.requestTimeout = 190000; server.headersTimeout = 10000;
  return server;
}
