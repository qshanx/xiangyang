import { createServer } from 'node:http';
import { lstat, realpath, chmod, unlink } from 'node:fs/promises';
import { dockerApi } from './docker-api.mjs';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const image = process.env.PI_REPORT_IMAGE;
const volume = process.env.PI_REPORT_JOBS_VOLUME;
const configVolume = process.env.PI_REPORT_MODEL_VOLUME;
const deployment = process.env.PI_REPORT_DEPLOYMENT || 'pi-report-local';
if (!/^[a-z0-9-]{1,50}$/.test(deployment)) throw new Error('deployment_invalid');
if (!/^sha256:[a-f0-9]{64}$/.test(image || '') || !/^[a-z0-9_-]+$/.test(volume || '') || !/^[a-z0-9_-]+$/.test(configVolume || '')) throw new Error('launcher_config_invalid');
const name = (id, proxy = false) => `xiangyang-pi-${proxy ? 'proxy' : 'task'}-${id}`;
async function inspect(id, proxy = false) {
  try { const result = await dockerApi('GET', `/containers/${name(id, proxy)}/json`); if (result.Config.Labels?.['xiangyang.pi.job'] !== id) throw new Error('container_owner_invalid'); return result; }
  catch (error) { if (error.status === 404) return null; throw error; }
}
async function kill(id) {
  for (const proxy of [false, true]) if (await inspect(id, proxy)) await dockerApi('DELETE', `/containers/${name(id, proxy)}?force=true&v=true`);
}
const mount = (id, subpath, target, readOnly) => ({ Type: 'volume', Source: volume, Target: target, ReadOnly: readOnly, VolumeOptions: { Subpath: `${id}/${subpath}` } });
async function start(id) {
  for (const path of [`/jobs/${id}`, `/jobs/${id}/input`, `/jobs/${id}/output`, `/jobs/${id}/run`, `/jobs/${id}/input/request.json`, `/jobs/${id}/run/task-secret`]) {
    if ((await lstat(path)).isSymbolicLink() || await realpath(path) !== path) throw new Error('job_path_invalid');
  }
  for (const proxy of [true, false]) {
    if (await inspect(id, proxy)) continue;
    const created = await dockerApi('POST', `/containers/create?name=${name(id, proxy)}`, {
      Image: image, User: '1000:1000', Entrypoint: ['node', proxy ? 'proxy-runner.mjs' : 'task-runner.mjs'],
      Labels: { 'xiangyang.pi.job': id, 'xiangyang.pi.managed': 'true', 'xiangyang.pi.deployment': deployment },
      HostConfig: { NetworkMode: proxy ? 'bridge' : 'none', ReadonlyRootfs: true, CapDrop: ['ALL'], SecurityOpt: ['no-new-privileges:true'],
        Memory: 1073741824, NanoCpus: 1000000000, PidsLimit: 64, Tmpfs: { '/tmp': 'rw,noexec,nosuid,size=16777216' },
        Mounts: proxy ? [mount(id, 'run', '/run/model', false), { Type: 'volume', Source: configVolume, Target: '/config', ReadOnly: true }] : [mount(id, 'input', '/input', true), mount(id, 'output', '/output', false), mount(id, 'run', '/run/model', true)] },
    });
    await dockerApi('POST', `/containers/${created.Id}/start`);
    if (proxy) {
      let ready = false;
      for (let count = 0; count < 100; count++) { try { ready = (await lstat(`/jobs/${id}/run/model.sock`)).isSocket(); } catch {} if (ready) break; await new Promise(resolve => setTimeout(resolve, 100)); }
      if (!ready) { await kill(id); throw new Error('proxy_not_ready'); }
    }
  }
  const timer = setTimeout(() => { void kill(id).catch(() => {}); }, 180000); timer.unref();
}
const socket = '/run/launcher/launcher.sock';
try { await unlink(socket); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const server = createServer(async (req, res) => {
  const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  try {
    if (req.method !== 'POST' || !['/start', '/kill', '/status'].includes(req.url)) return send(404, { error: 'not_found' });
    let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 100) return send(413, { error: 'input_invalid' }); }
    const body = JSON.parse(raw); if (!body || Object.keys(body).join() !== 'jobId' || !uuid.test(body.jobId)) return send(400, { error: 'input_invalid' });
    if (req.url === '/start') { await start(body.jobId); return send(200, { accepted: true }); }
    if (req.url === '/kill') { await kill(body.jobId); return send(200, { stopped: true }); }
    const state = await inspect(body.jobId);
    return send(200, { state: !state ? 'missing' : state.State.Running ? 'running' : 'exited', exitCode: state?.State.ExitCode, imageDigest: image });
  } catch { return send(500, { error: 'launcher_failed' }); }
});
server.requestTimeout = 15000;
server.listen(socket, async () => { await chmod(socket, 0o600); });
