import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { recordBuild, stagingIdentity, formatIdentity, writeMetadata } from '../local-staging-provenance.mjs'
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
