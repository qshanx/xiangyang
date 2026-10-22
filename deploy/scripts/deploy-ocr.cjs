// Invoked only by the fixed domestic entrypoint. Never replaces an unknown OCR.
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const root = path.resolve(__dirname, '../..')
const [action, release, backup] = process.argv.slice(2)
const runtime = '/data/xiangyang-ocr'
const envFile = '/data/xiangyang/backend/.env'
const stateFile = path.join(runtime, 'state.json')
const receipt = path.join(backup || '', 'ocr.json')
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 600000, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const json = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
function write(file, data) {
  const owner = fs.existsSync(file) ? fs.statSync(file) : null
  const descriptor = fs.openSync(file + '.next', 'wx', 0o600)
  try {
    fs.writeFileSync(descriptor, data)
    if (owner) fs.fchownSync(descriptor, owner.uid, owner.gid)
  } finally { fs.closeSync(descriptor) }
  fs.renameSync(file + '.next', file)
}
function validState(state) {
  return state && ['a', 'b'].includes(state.slot) && state.port === (state.slot === 'a' ? 3092 : 3093)
    && state.container === `xiangyang-ocr-${state.slot}` && /^xiangyang\/ocr:[a-f0-9]{40}$/.test(state.image)
}
function owned(container) {
  const found = docker('ps', '-aq', '--filter', `name=^/${container}$`)
  if (!found) return false
  if (docker('inspect', '--format', '{{index .Config.Labels "xiangyang.service"}}', container) !== 'ocr-layout') throw Error('Refusing to replace an unrelated container')
  return true
}
function urlLine(text) {
  const matches = text.match(/^[ \t]*PHOTO_LAYOUT_SERVICE_URL[ \t]*=.*$/gm) || []
  if (matches.length > 1) throw Error('Duplicate PHOTO_LAYOUT_SERVICE_URL')
  return matches[0] ?? null
}
function replaceUrl(line) {
  const text = fs.readFileSync(envFile, 'utf8'), current = urlLine(text)
  write(envFile, current === null ? text + (text.endsWith('\n') ? '' : '\n') + (line === null ? '' : line + '\n') : text.replace(current, line ?? ''))
}
// Synthetic input only: the probe must exercise /ocr + the layout header, not /health.
const probe = `
const {createCanvas}=require('@napi-rs/canvas');
(async()=>{
 const c=createCanvas(1000,800),x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,1000,800);x.fillStyle='black';x.font='40px Arial';x.fillText('(1) 2 + 3 =',80,150);x.fillText('(2) 7 - 4 =',80,400);
 let last;
 for(let i=0;i<15;i++)try{
  const f=new FormData();f.set('file',new Blob([c.toBuffer('image/png')],{type:'image/png'}),'probe.png');
  const r=await fetch('http://127.0.0.1:3090/ocr',{method:'POST',headers:{'x-xiangyang-photo-layout':'1'},body:f,signal:AbortSignal.timeout(25000)}),v=await r.json(),l=v.layout;
  if(!r.ok||v.success!==true||v.pages!==1||l?.version!==1||l.coordinateSpace!=='normalized_1000'||l.lines.length<2||!l.lines.every(a=>a.rect.width>0&&a.rect.height>0&&a.rect.x+a.rect.width<=1000&&a.rect.y+a.rect.height<=1000))throw Error('OCR layout capability missing');
  const legacy=new FormData();legacy.set('file',new Blob([c.toBuffer('image/png')],{type:'image/png'}),'probe.png');
  const old=await fetch('http://127.0.0.1:3090/ocr',{method:'POST',body:legacy,signal:AbortSignal.timeout(25000)}),text=await old.json();
  if(!old.ok||text.success!==true||text.pages!==1||typeof text.text!=='string'||!text.text.trim())throw Error('Legacy OCR unavailable');
  console.log('OCR_LAYOUT_V1_AND_TEXT_OK');return;
 }catch(e){last=e;await new Promise(r=>setTimeout(r,500))}
 throw last;
})().catch(()=>{console.error('OCR_LAYOUT_PROBE_FAILED');process.exitCode=1});`
function verify(container) { execFileSync('docker', ['exec', container, 'node', '-e', probe], { timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }) }

try {
  if (root !== release || process.env.OCR_RELEASE_ENTRY !== 'domestic'
    || !/^\/data\/xiangyang-releases\/[a-f0-9]{40}$/.test(release || '') || !/^\/data\/xiangyang-backups\/[^/]+$/.test(backup || '')
    || !['start', 'rollback'].includes(action)) throw Error('Use the domestic release entrypoint')
  if (action === 'start') {
    if (fs.existsSync(receipt)) throw Error('OCR release already attempted; use its recovery receipt')
    const previous = json(stateFile)
    if (previous && !validState(previous)) throw Error('Invalid previous OCR state')
    const slot = previous?.slot === 'a' ? 'b' : 'a'
    const next = { slot, port: slot === 'a' ? 3092 : 3093, container: `xiangyang-ocr-${slot}`, image: `xiangyang/ocr:${path.basename(release)}` }
    const originalUrl = urlLine(fs.readFileSync(envFile, 'utf8'))
    // Build before changing the old process, endpoint or current state.
    docker('build', '-f', `${release}/ocr-service/Dockerfile`, '-t', next.image, `${release}/ocr-service`)
    fs.mkdirSync(runtime, { recursive: true, mode: 0o700 })
    fs.mkdirSync(backup, { recursive: true, mode: 0o700 })
    if (owned(next.container)) docker('rm', '-f', next.container)
    write(receipt, JSON.stringify({ previous, originalUrl, next }))
    docker('run', '-d', '--name', next.container, '--label', 'xiangyang.service=ocr-layout', '--restart', 'unless-stopped',
      '--memory', '1g', '--cpus', '2', '--pids-limit', '128', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true',
      '--read-only', '--tmpfs', '/tmp:rw,nosuid,size=256m', '-p', `127.0.0.1:${next.port}:3090`, next.image)
    verify(next.container)
    replaceUrl(`PHOTO_LAYOUT_SERVICE_URL=http://127.0.0.1:${next.port}/ocr`)
    write(stateFile, JSON.stringify(next))
  } else {
    const saved = json(receipt)
    if (!saved) process.exit(0)
    if (!validState(saved.next) || (saved.previous && !validState(saved.previous)) || (saved.originalUrl !== null && (typeof saved.originalUrl !== 'string' || /[\r\n]/.test(saved.originalUrl)))) throw Error('Invalid OCR recovery receipt')
    if (owned(saved.next.container)) docker('rm', '-f', saved.next.container)
    replaceUrl(saved.originalUrl)
    if (saved.previous) write(stateFile, JSON.stringify(saved.previous))
    else fs.rmSync(stateFile, { force: true })
  }
  console.log(`OCR ${action} completed`)
} catch {
  // Never dump Docker stderr, environment contents, endpoints or private paths.
  console.error('OCR release failed; preserve the recovery receipt and check the isolated service')
  process.exitCode = 1
}
