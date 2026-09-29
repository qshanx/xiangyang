import { request } from 'node:http';
export function launcherCall(action, jobId, socketPath = '/run/launcher/launcher.sock') {
  if (!['start', 'kill', 'status'].includes(action) || !/^[a-f0-9-]{36}$/i.test(jobId)) throw new Error('launcher_request_invalid');
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, path: `/${action}`, method: 'POST', headers: { 'content-type': 'application/json' }, timeout: 20000 }, res => {
      let raw = ''; res.setEncoding('utf8');
      res.on('data', data => { raw += data; if (raw.length > 8192) res.destroy(new Error('launcher_response_invalid')); });
      res.on('error', reject); res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error('launcher_failed'));
        try { resolve(JSON.parse(raw)); } catch { reject(new Error('launcher_response_invalid')); }
      });
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('launcher_timeout')));
    req.end(JSON.stringify({ jobId }));
  });
}
