import test from 'node:test'
import assert from 'node:assert/strict'
import {verifiedLocalBuild} from './local-runtime.mjs'
const sha='a'.repeat(40)
test('live local E2E rejects a stale, dirty, or unlabeled staging build',()=>{
 const build={commit:sha,path:'/isolated',dirty:false,builtAt:'2026-10-02T00:00:00Z'}
 assert.deepEqual(verifiedLocalBuild(build,sha),{commit:sha,path:build.path,builtAt:build.builtAt})
 assert.throws(()=>verifiedLocalBuild({...build,dirty:true},sha))
 assert.throws(()=>verifiedLocalBuild(build,'b'.repeat(40)))
 assert.throws(()=>verifiedLocalBuild({...build,commit:'unknown'},sha))
})
