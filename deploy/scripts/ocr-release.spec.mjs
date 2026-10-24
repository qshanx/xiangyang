import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

for (const failure of ['none', 'build', 'start', 'probe', 'foreign']) test(`OCR release ${failure}: capability before URL switch and reversible candidate`, () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ocr-release-')))
  try {
    const release = join(dir, 'xiangyang-releases', 'a'.repeat(40)), root = release, backup = join(dir, 'xiangyang-backups', 'case')
    for (const folder of [root+'/deploy/scripts', dir+'/xiangyang-ocr', dir+'/xiangyang/backend', release+'/ocr-service', backup, dir+'/bin']) mkdirSync(folder, {recursive:true})
    const script = readFileSync(new URL('./deploy-ocr.cjs', import.meta.url), 'utf8').replaceAll('/data/',dir+'/').replaceAll('\\/data\\/',dir.replaceAll('/','\\/')+'\\/')
    writeFileSync(root+'/deploy/scripts/deploy-ocr.cjs', script)
    const previous = {slot:'a',port:3092,container:'xiangyang-ocr-a',image:'xiangyang/ocr:'+'b'.repeat(40)}
    writeFileSync(dir+'/xiangyang-ocr/state.json',JSON.stringify(previous))
    const original = 'OTHER=synthetic-private\nOCR_SERVICE_URL=http://localhost:3090/ocr\nPHOTO_LAYOUT_SERVICE_URL=http://127.0.0.1:3092/ocr\n'
    writeFileSync(dir+'/xiangyang/backend/.env',original)
    writeFileSync(dir+'/bin/docker', `#!/usr/bin/env node
const fs=require('fs'),p=process.env.FIXTURE,a=process.argv.slice(2),failure=process.env.FAILURE;
fs.appendFileSync(p+'/commands',JSON.stringify(a)+'\\n');
if(a[0]==='build'&&failure==='build')process.exit(9);
if(a[0]==='ps') {if(failure==='foreign'||fs.existsSync(p+'/candidate'))console.log('fixture-id');}
if(a[0]==='inspect')console.log(failure==='foreign'?'unrelated':'ocr-layout');
if(a[0]==='rm')fs.rmSync(p+'/candidate',{force:true});
if(a[0]==='run'){fs.writeFileSync(p+'/candidate','');if(failure==='start')process.exit(9);}
if(a[0]==='exec'){
 if(!fs.readFileSync(p+'/xiangyang/backend/.env','utf8').includes('127.0.0.1:3092'))process.exit(8);
 if(failure==='probe')process.exit(9);console.log('OCR_LAYOUT_V1_OK');
}
`,{mode:0o755})
    const env={...process.env,PATH:dir+'/bin:'+process.env.PATH,OCR_RELEASE_ENTRY:'domestic',FIXTURE:dir,FAILURE:failure}
    const run=action=>spawnSync(process.execPath,[root+'/deploy/scripts/deploy-ocr.cjs',action,release,backup],{env,encoding:'utf8'})
    const started=run('start')
    assert.equal(started.status, failure==='none'?0:1, started.stdout+started.stderr)
    assert.doesNotMatch(started.stdout+started.stderr,/synthetic-private/)
    if(failure==='none'){
      assert.match(readFileSync(dir+'/xiangyang/backend/.env','utf8'),/127\.0\.0\.1:3093\/ocr/)
      assert.match(readFileSync(dir+'/xiangyang/backend/.env','utf8'),/^OCR_SERVICE_URL=http:\/\/localhost:3090\/ocr$/m, 'paper assessment keeps its approved endpoint')
      assert.match(readFileSync(dir+'/xiangyang/backend/.env','utf8'),/^PHOTO_LAYOUT_SERVICE_URL=http:\/\/127\.0\.0\.1:3093\/ocr$/m)
      const commands=readFileSync(dir+'/commands','utf8').trim().split('\n').map(JSON.parse)
      const launch=commands.find(a=>a[0]==='run')
      assert.ok(launch.includes('127.0.0.1:3093:3090'))
      assert.ok(launch.includes('--read-only'))
      assert.ok(commands.some(a=>a[0]==='exec'&&a.at(-1).includes('x-xiangyang-photo-layout')))
    }else assert.equal(readFileSync(dir+'/xiangyang/backend/.env','utf8'),original)
    if(failure==='foreign')assert.equal(existsSync(backup+'/ocr.json'),false,'never records ownership of a foreign container')
    const rolledBack=run('rollback')
    assert.equal(rolledBack.status,0,rolledBack.stdout+rolledBack.stderr)
    assert.equal(readFileSync(dir+'/xiangyang/backend/.env','utf8'),original)
    assert.deepEqual(JSON.parse(readFileSync(dir+'/xiangyang-ocr/state.json','utf8')),previous)
    assert.equal(existsSync(dir+'/candidate'),false)
    const commands=readFileSync(dir+'/commands','utf8')
    assert.doesNotMatch(commands,/\["rm","-f","xiangyang-ocr-a"\]/,'the previous live service is never removed')
  }finally{rmSync(dir,{recursive:true,force:true})}
})

test('the domestic entrypoint runs OCR before backend startup and includes compensation', () => {
  const source=readFileSync(new URL('./deploy-domestic.sh',import.meta.url),'utf8')
  assert.match(source,/OCR_RELEASE_ENTRY=domestic node .*deploy-ocr\.cjs" start/)
  assert.match(source,/OCR_RELEASE_ENTRY=domestic node .*deploy-ocr\.cjs" rollback/)
  assert.ok(source.indexOf('deploy-ocr.cjs" start')<source.indexOf('cd "$release_dir/backend"'))
})
