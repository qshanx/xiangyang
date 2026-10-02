import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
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
