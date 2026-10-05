import { request } from 'node:http';
export function dockerApi(method, path, body) {
  return new Promise((resolve, reject) => {
    const req = request({ socketPath: '/var/run/docker.sock', method, path: `/v1.47${path}`, headers: { 'content-type': 'application/json' }, timeout: 15000 }, res => {
      const chunks = []; let size = 0;
      res.on('data', chunk => { size += chunk.length; if (size > 1024 * 1024) { req.destroy(new Error('docker_response_limit')); return; } chunks.push(chunk); });
      res.on('end', () => { let value; try { value = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { reject(new Error('docker_response_invalid')); return; }
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(value); else { const error = new Error('docker_operation_failed'); error.status = res.statusCode; reject(error); } });
    });
    req.on('timeout', () => req.destroy(new Error('docker_timeout'))); req.on('error', reject); req.end(body ? JSON.stringify(body) : undefined);
  });
}
