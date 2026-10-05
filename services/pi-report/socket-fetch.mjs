import { request } from 'node:http';
import { Readable } from 'node:stream';

/** Fixed Unix transport: the task has no IP network, DNS or arbitrary URL proxy. */
export function socketFetch(socketPath) {
  return async (url, options = {}) => {
    const target = new URL(String(url));
    if (target.origin !== 'http://model-proxy' || target.pathname !== '/v1/chat/completions' || target.search || options.method !== 'POST' || typeof options.body !== 'string') throw new Error('model_route_invalid');
    return new Promise((resolve, reject) => {
      const req = request({ socketPath, path: target.pathname, method: 'POST', headers: Object.fromEntries(new Headers(options.headers)), signal: options.signal }, res => {
        const headers = new Headers();
        for (const [key, value] of Object.entries(res.headers)) if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
        resolve(new Response(Readable.toWeb(res), { status: res.statusCode, headers }));
      });
      req.on('error', reject); req.end(options.body);
    });
  };
}
