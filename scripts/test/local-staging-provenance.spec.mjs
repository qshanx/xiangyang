import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, realpathSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { recordBuild, stagingIdentity, formatIdentity, writeMetadata } from '../local-staging-provenance.mjs'
import { beginOperation, finishOperation, readOccupancy, stagingConfig } from '../local-staging-lease.mjs'
test('staging identifies the built code and only the snapshot actually recorded after restore',t=>{
 const root=mkdtempSync(join(tmpdir(),'staging-identity-'));t.after(()=>rmSync(root,{recursive:true,force:true}))
 const git=(...args)=>execFileSync('git',['-C',root,...args],{stdio:'pipe'})
 mkdirSync(join(root,'backend/src'),{recursive:true});writeFileSync(join(root,'backend/src/main.ts'),'original')
 git('init');git('add','.');git('-c','user.name=fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture')
 const runtime=join(root,'.local-staging/runtime');mkdirSync(runtime,{recursive:true});writeFileSync(join(root,'.gitignore'),'.local-staging/\n')
 assert.equal(stagingIdentity(root,runtime).snapshot,null)
 const build=recordBuild(root,join(runtime,'backend-build.json'),'2026-10-02T00:00:00Z')
 assert.equal(stagingIdentity(root,runtime).build.sourceMatches,true)
 writeFileSync(join(root,'backend/src/main.ts'),'changed but not rebuilt')
 const changed=stagingIdentity(root,runtime);assert.equal(changed.build.sourceMatches,false);assert.equal(changed.build.commit,build.commit)
 assert.match(formatIdentity(changed),/与当前后端源码不同/)
 const snapshot={snapshot:'production-original.dump',sha256:'a'.repeat(64),restoredAt:'2026-10-01T00:00:00Z'}
 writeMetadata(join(runtime,'database-snapshot.json'),snapshot)
 writeFileSync(join(runtime,'production-newer.dump'),'not restored')
 assert.deepEqual(stagingIdentity(root,runtime).snapshot,snapshot)
 assert.doesNotMatch(formatIdentity(stagingIdentity(root,runtime)),/postgresql:|PASSWORD/)
})

test('staging distinguishes frontend startup source from the backend build and records the checkout tree',t=>{
 const root=mkdtempSync(join(tmpdir(),'staging-startup-'));t.after(()=>rmSync(root,{recursive:true,force:true}))
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim()
 mkdirSync(join(root,'backend/src'),{recursive:true});writeFileSync(join(root,'backend/src/main.ts'),'backend original')
 mkdirSync(join(root,'frontend/src'),{recursive:true});writeFileSync(join(root,'frontend/src/App.vue'),'frontend original')
 writeFileSync(join(root,'frontend/package.json'),'{}');writeFileSync(join(root,'frontend/package-lock.json'),'{}')
 writeFileSync(join(root,'frontend/vite.config.ts'),'export default {}')
 writeFileSync(join(root,'.gitignore'),'.local-staging/\n')
 git('init');git('add','.');git('-c','user.name=fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture')
 const runtime=join(root,'.local-staging/runtime');mkdirSync(runtime,{recursive:true})
 const build=recordBuild(root,join(runtime,'backend-build.json'),'2026-10-02T00:00:00Z')
 assert.equal(build.tree,git('rev-parse','HEAD^{tree}'))
 assert.equal(stagingIdentity(root,runtime).frontend.startupSourceMatches,true)
 writeFileSync(join(root,'frontend/src/App.vue'),'frontend changed through HMR')
 const changed=stagingIdentity(root,runtime)
 assert.equal(changed.build.sourceMatches,true)
 assert.equal(changed.frontend.startupSourceMatches,false)
 assert.match(formatIdentity(changed),/与启动时前端源码不同/)
 assert.match(formatIdentity(changed),/不代表浏览器验收/)
 writeFileSync(join(root,'frontend/src/App.vue'),'frontend original')
 writeFileSync(join(root,'frontend/package-lock.json'),'{"lockfileVersion":3}')
 assert.equal(stagingIdentity(root,runtime).frontend.startupSourceMatches,false)
 const legacy={...build};delete legacy.frontendFingerprint;delete legacy.tree
 writeMetadata(join(runtime,'backend-build.json'),legacy)
 assert.equal(stagingIdentity(root,runtime).frontend,null)
 assert.match(formatIdentity(stagingIdentity(root,runtime)),/前端启动来源: 未记录/)
})


test('staging manages gateway launch, loopback health and stop without copying credentials',t=>{
 const dir=mkdtempSync(join(tmpdir(),'staging-gateway-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const source=readFileSync(new URL('../local-staging.sh',import.meta.url),'utf8').split('case "${1:-}" in')[0]
 const output=execFileSync('bash',['-c',source+`
root="${dir}"; staging="${dir}"; runtime="${dir}"; label=fixture; domain=gui/fixture
 gateway_managed(){ return 0; }
 remote_config(){ :; }; need(){ :; }; lsof(){ return 1; }
 launchctl(){ printf 'launch %s\\n' "$*" >> "$runtime/launch.log"; }
 wait_url(){ printf 'ready %s\\n' "$*"; }
 status_url(){ printf 'status %s\\n' "$*"; }
 gateway_start; gateway_status; stop
 gateway_managed(){ return 1; }
 gateway_start; gateway_status
 `],{encoding:'utf8',cwd:dir})
 const launches=readFileSync(join(dir,'launch.log'),'utf8')
 assert.match(launches,/launch bootstrap gui\/fixture/)
 assert.match(output,/ready gateway http:\/\/127\.0\.0\.1:33107\/health/)
 assert.match(launches,/launch bootout gui\/fixture\/fixture.gateway/)
 assert.match(output,/gateway: independent/)
 const plist=readFileSync(join(dir,'com.xiangyang.local-staging.gateway.plist'),'utf8')
 assert.match(plist,/<key>KeepAlive<\/key><true\/>/)
 assert.match(plist,/<string>gateway-serve<\/string>/)
 assert.doesNotMatch(plist,/PASSWORD|SECRET/)
})

test('canonical staging configures student citation files in the same private root as immutable textbook sources',t=>{
 const dir=mkdtempSync(join(tmpdir(),'staging-source-root-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
 mkdirSync(join(dir,'backend'),{recursive:true});mkdirSync(join(dir,'.local-staging'),{recursive:true})
 writeFileSync(join(dir,'backend/.env'),'LEARNING_SOURCE_FILE_ROOT=/old/shared-root\nDOCUMENT_VERSION_SOURCE_ROOT=/old/source-root\nUNRELATED_FIXTURE=preserved\n')
 const source=readFileSync(new URL('../local-staging.sh',import.meta.url),'utf8').split('case "${1:-}" in')[0]
 execFileSync('bash',['-c',source+`
 root="${dir}"; staging="$root/.local-staging"; env_file="$staging/backend.env"
 runtime_env
 `],{encoding:'utf8',cwd:dir})
 const env=Object.fromEntries(readFileSync(join(dir,'.local-staging/backend.env'),'utf8').trim().split('\n').map(line=>[line.slice(0,line.indexOf('=')),line.slice(line.indexOf('=')+1)]))
 assert.equal(env.LEARNING_SOURCE_FILE_ROOT,join(dir,'.local-staging/private-assets/document-version-source'))
 assert.equal(env.LEARNING_SOURCE_FILE_ROOT,env.DOCUMENT_VERSION_SOURCE_ROOT)
 assert.equal(env.UNRELATED_FIXTURE,'preserved')
})

function restoreFixture(t) {
 const root=realpathSync(mkdtempSync(join(tmpdir(),'staging-restore-')));t.after(()=>rmSync(root,{recursive:true,force:true}))
 mkdirSync(join(root,'scripts'));mkdirSync(join(root,'.local-staging/runtime'),{recursive:true})
 copyFileSync(new URL('../local-staging-provenance.mjs',import.meta.url),join(root,'scripts/local-staging-provenance.mjs'))
 const git=(...args)=>execFileSync('git',['-C',root,...args],{stdio:'pipe'})
 writeFileSync(join(root,'.gitignore'),'.local-staging/\n')
 git('init');git('add','.');git('-c','user.name=fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture')
 const runtime=join(root,'.local-staging/runtime'),registry=join(root,'leases'),old={snapshot:'old-valid.dump',sha256:'a'.repeat(64),restoredAt:'2026-10-01T00:00:00Z'}
 writeMetadata(join(runtime,'database-snapshot.json'),old)
 const config=stagingConfig(root,join(root,'.local-staging'),'fixture',[55433,3011,5181,3091],'issue:1012')
 const source=readFileSync(new URL('../local-staging.sh',import.meta.url),'utf8').split('case "${1:-}" in')[0]
 const run=phase=>spawnSync('bash',['-c',source+`
 root="${root}"; staging="$root/.local-staging"; runtime="$staging/runtime"; pg_url=postgresql://fixture.invalid/fixture; node_path="$staging/node-path"
 remote_config(){ DOMESTIC_SSH_HOST=fixture.invalid; DOMESTIC_SSH_PORT=22; DOMESTIC_SSH_USER=fixture; DOMESTIC_SSH_PASSWORD_KEYCHAIN_SERVICE=fixture; }
 need(){ :; }; expect(){ :; }; stop(){ :; }; postgres(){ :; }
 ssh_capture(){ if [[ "$1" == mkdir* ]]; then return 0; fi; printf 'LOCAL_STAGING_SNAPSHOT=/data/xiangyang-backups/local-staging-20261003T010000Z/database.dump\\n${'b'.repeat(64)} database.dump\\n'; }
 scp_snapshot(){ printf 'fixture-only-dump' > "$2"; }
 shasum(){ printf '${'b'.repeat(64)} %s\\n' "$3"; }
 awk(){ if [[ "$1" == *64* ]]; then command sed -n 's/^\\([a-f0-9]*\\) .*/\\1/p'; else command awk "$@"; fi; }
 psql(){ :; }; dropdb(){ [[ "${phase}" != drop ]]; }; createdb(){ :; }
 pg_restore(){ [[ "$1" == --list || "${phase}" != restore ]]; }
 start(){ printf 'started' > "$runtime/started"; }
 node(){ "${process.execPath}" "$@"; }
 sync
 `],{cwd:root,encoding:'utf8'})
 return {root,runtime,registry,config,old,run}
}

test('destructive sync failures invalidate the previous restored source and block start, release and inherit',t=>{
 for(const phase of ['drop','restore']) {
  const f=restoreFixture(t),probe=()=>['port:55433']
  const sync=beginOperation(f.config,'sync',{registry:f.registry,probe:()=>[]})
  const result=f.run(phase);assert.notEqual(result.status,0,result.stdout)
  const failed=finishOperation(f.config,sync.token,'sync',result.status,{registry:f.registry,probe})
  assert.equal(failed.snapshot,null)
  assert.equal(stagingIdentity(f.root,f.runtime).snapshot,null)
  assert.match(formatIdentity(stagingIdentity(f.root,f.runtime)),/恢复未完成/)
  assert.throws(()=>beginOperation(f.config,'start',{registry:f.registry,probe,inherit:true}),/恢复未完成/)
  assert.throws(()=>readFileSync(join(f.runtime,'started')),/ENOENT/)
  for(const active of [probe,()=>[]]) {
   const stop=beginOperation(f.config,'stop',{registry:f.registry,probe:active})
   assert.throws(()=>finishOperation(f.config,stop.token,'stop',0,{registry:f.registry,probe:active,release:true}),/恢复未完成/)
   assert.equal(readOccupancy(f.config,{registry:f.registry}).lease.task,'issue:1012')
  }
  const retry=beginOperation(f.config,'sync',{registry:f.registry,probe})
  assert.equal(retry.lease.snapshot,null)
  const recovered=f.run('success');assert.equal(recovered.status,0,recovered.stderr)
  const valid=finishOperation(f.config,retry.token,'sync',0,{registry:f.registry,probe})
  assert.equal(valid.snapshot.sha256,'b'.repeat(64));assert.notEqual(valid.snapshot.snapshot,f.old.snapshot)
  assert.equal(readFileSync(join(f.runtime,'started'),'utf8'),'started')
  assert.doesNotMatch(formatIdentity(stagingIdentity(f.root,f.runtime)),/恢复未完成/)
 }
})

test('provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path',t=>{
 const f=restoreFixture(t),alias=join(f.root,'alias')
 symlinkSync(f.root,alias)
 execFileSync(process.execPath,[join(alias,'scripts/local-staging-provenance.mjs'),'invalidate-snapshot',alias,f.runtime],{stdio:'pipe'})
 assert.equal(stagingIdentity(f.root,f.runtime).snapshot,null)
 assert.equal(stagingIdentity(f.root,f.runtime).snapshotRecoveryRequired,true)
})
