import test from 'node:test'
import assert from 'node:assert/strict'
import {target,plannedCases,verifiedHealth} from './target.mjs'
import {defaultLocalStagingPorts} from './local-staging.mjs'

const sha='a'.repeat(40)
const local={
 ports:defaultLocalStagingPorts,
 backendSource:'DATABASE_URL=postgresql://xiangyang_staging@127.0.0.1:55433/xiangyang_staging\n',
 realpathSync:path=>path,
}
test('production rejects non-official and insecure targets before any browser call',()=>{
 const base={E2E_TARGET:'production',E2E_SUITE:'smoke',E2E_RELEASE_SHA:sha,E2E_USERNAME:'synthetic',E2E_PASSWORD:'secret'}
 assert.equal(target(base).baseURL,'https://xiangyang.rippa.com')
 for(const url of ['http://xiangyang.rippa.com','https://other.example','https://xiangyang.rippa.com:8443','https://xiangyang.rippa.com/login'])
  assert.throws(()=>target({...base,E2E_BASE_URL:url}))
 assert.throws(()=>target({...base,E2E_RELEASE_SHA:''}))
 assert.throws(()=>target({...base,E2E_PASSWORD:''}))
 assert.throws(()=>target({...base,E2E_SUITE:''}))
})
test('local tests stay on isolated staging frontend and smoke plan is bounded',()=>{
 assert.equal(target({},local).baseURL,'http://127.0.0.1:5181')
 assert.equal(target({},local).apiURL,'http://127.0.0.1:3011')
 assert.throws(()=>target({E2E_BASE_URL:'https://xiangyang.rippa.com'},local))
 const cases=[{id:'math-01',coach:true},{id:'math-02',coach:false},{id:'other',coach:true}]
 assert.deepEqual(plannedCases(cases,'smoke'),['wrongbook-math-01','coach-math-01','wrongbook-math-02'])
 assert.equal(plannedCases(cases,'matrix').length,5)
})
test('production health accepts the public API envelope and rejects a disconnected database',()=>{
 assert.deepEqual(verifiedHealth({code:200,data:{status:'operational',checks:{database:'connected'},timestamp:'2026-10-02T07:24:11.447Z'}}),{status:'operational',database:'connected',timestamp:'2026-10-02T07:24:11.447Z'})
 assert.throws(()=>verifiedHealth({code:200,data:{status:'operational',checks:{database:'disconnected'}}}))
})
