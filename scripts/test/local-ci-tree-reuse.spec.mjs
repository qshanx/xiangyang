import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync, chmodSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

function fixture(t, config = false) {
  const root = mkdtempSync(join(tmpdir(), 'ci-tree-reuse-')), bin = join(root, 'bin'), home = join(root, 'home')
  for (const dir of ['scripts', 'backend/src/student/photo-study', 'backend/node_modules', 'frontend/node_modules', '.runtime/local-ci', 'bin', 'home']) mkdirSync(join(root, dir), { recursive:true })
  for (const name of ['local-ci-tree-reuse.mjs', 'local-ci-proof.mjs', 'local-ci-plan.mjs', 'local-ci-modules.mjs', 'local-ci-frontend-suites.json', 'local-ci-coverage.mjs', 'local-ci.sh', 'local-ci-env.sh', 'local-ci-serial.mjs']) copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
  for (const name of ['pg_ctl', 'initdb', 'createdb', 'psql']) { writeFileSync(join(bin, name), '#!/bin/sh\nexit 0\n'); chmodSync(join(bin, name), 0o755) }
  for (const name of ['backend', 'frontend']) {
    writeFileSync(join(root, name, 'node_modules/.package-lock.json'), '{}')
    writeFileSync(join(root, name, 'node_modules/fixture.js'), 'fixture')
  }
  writeFileSync(join(root, '.gitignore'), '.runtime/\n**/node_modules/\nbin/\nhome/\n')
  let path = `${bin}:${process.env.PATH}`
  for (const candidate of ['/opt/homebrew/opt/postgresql@16/bin','/opt/homebrew/opt/postgresql@15/bin','/usr/local/opt/postgresql@16/bin']) {
    if (existsSync(candidate)) path = `${candidate}:${path}`
  }
  // local-ci-env prepends these directories once more; match the effective CI environment.
  let initialPath = `${bin}:${process.env.PATH}`
  const env = { PATH:initialPath, HOME:home, PWD:root, LANG:'C', CI:'true', NODE_ENV:'test', LOCAL_CI_STRICT:'1', DATABASE_URL:'postgresql://codex@127.0.0.1:1/local_ci_unavailable' }
  const fingerprintEnv = { PATH:path }

  const run = (cmd, args, extra = {}) => spawnSync(cmd, args, { cwd:root, encoding:'utf8', env:{...env, ...extra} })
  const git = (...args) => { const r=run('git', ['-c', 'core.hooksPath=/dev/null', ...args]); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() }
  const node = (...args) => run(process.execPath, args)
  const file = join(root, config ? 'scripts/local-ci-env.sh' : 'backend/src/student/photo-study/photo-page-agent.service.ts')
  if (!config) writeFileSync(file, 'before\n')
  git('init', '-q'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid'); git('add', '.'); git('commit', '-qm', 'base')
  const base=git('rev-parse','HEAD'); git('checkout','-qb','feature'); if (config) writeFileSync(file, readFileSync(file, 'utf8') + '\n# release fixture\n'); else writeFileSync(file,'after\n'); git('add','.'); git('commit','-qm','feature')
  const source=git('rev-parse','HEAD'), tree=git('rev-parse','HEAD^{tree}')
  const context=run(process.execPath,['scripts/local-ci-tree-reuse.mjs','fingerprint', ...(config ? ['config'] : [])],fingerprintEnv); assert.equal(context.status,0,context.stderr); assert.match(context.stdout.trim(), /^[a-f0-9]{64}$/)
  const machine=node('--input-type=module','-e', 'import {proofEnvironment} from "./scripts/local-ci-proof.mjs";console.log(proofEnvironment())'); assert.equal(machine.status,0,machine.stderr)
  const coverage={sha:source,tree,node:process.version,scope:'partial',components:config ? ['config'] : ['backend-student-learning'],base,environment:machine.stdout.trim(),...(config ? {checks:['release-flow']} : {}),reuseContext:context.stdout.trim()}
  writeFileSync(join(root,'.runtime/local-ci/coverage.json'),JSON.stringify(coverage))
  writeFileSync(join(root,'.runtime/local-ci/scope'),'partial\n')
  writeFileSync(join(root,'.runtime/local-ci/success'),`${source} ${process.version}\n`)
  const recorded=node('scripts/local-ci-proof.mjs','record'); assert.equal(recorded.status,0,recorded.stderr)
  git('checkout','-qb','integration-fixture',base); git('merge','--no-ff','feature','-m','merge feature')
  const target=git('rev-parse','HEAD'); assert.equal(git('rev-parse','HEAD^{tree}'),tree)
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return {root,env,run,git,node,fingerprintEnv,source,target,tree,base,coverage,context:context.stdout.trim(),sourceProof:join(root,'.git/local-ci-proofs',`${source}.json`),targetProof:join(root,'.git/local-ci-proofs',`${target}.json`)}
}

test('only matching same-tree merge reuses backend scope, and revoked source invalidates it', t => {
  const f=fixture(t), promote=()=>f.run(process.execPath,['scripts/local-ci-tree-reuse.mjs','promote'],f.fingerprintEnv)
  const altered=f.run(process.execPath,['scripts/local-ci-tree-reuse.mjs','promote'],{...f.fingerprintEnv,TZ:'Different'})
  assert.equal(altered.status,1,'environment changes must refuse reuse')
  writeFileSync(join(f.root,'backend/node_modules/fixture.js'),'changed')
  assert.equal(promote().status,1,'changed installed dependencies refuse reuse')
  writeFileSync(join(f.root,'backend/node_modules/fixture.js'),'fixture')
  // Restore by recomputing the source fingerprint only in this synthetic fixture.
  const current=f.run(process.execPath,['scripts/local-ci-tree-reuse.mjs','fingerprint'],f.fingerprintEnv).stdout.trim()
  const sourceRecord=JSON.parse(readFileSync(f.sourceProof,'utf8'))
  writeFileSync(f.sourceProof,JSON.stringify({...sourceRecord,reuseContext:current}))
  writeFileSync(join(f.root,'.runtime/local-ci/coverage.json'),JSON.stringify({...f.coverage,reuseContext:current}))
  writeFileSync(f.targetProof,JSON.stringify({sha:f.target,state:'revoked'}))
  assert.equal(promote().status,1,'a target failure must never be overwritten')
  rmSync(f.targetProof)
  assert.equal(promote().status,0)
  const result=JSON.parse(readFileSync(join(f.root,'.runtime/local-ci/coverage.json'),'utf8'))
  assert.equal(result.sha,f.target); assert.equal(result.reusedFrom,f.source)
  assert.deepEqual(result.components,['backend-student-learning'])
  assert.equal(f.node('scripts/local-ci-proof.mjs','record').status,0)
  assert.equal(f.node('scripts/local-ci-coverage.mjs','verify').status,0)
  const list = () => JSON.parse(f.node('--input-type=module','-e', 'import {localProofs} from "./scripts/local-ci-proof.mjs";console.log(JSON.stringify(localProofs().map(p=>p.sha)))').stdout)
  assert.ok(list().includes(f.target))
  const lock = join(f.root, '.git', `local-ci-run-${f.source}.lock`)
  mkdirSync(lock)
  assert.equal(list().includes(f.target),false,'a source rerun in progress cannot be a planning baseline')
  rmSync(lock,{recursive:true})
  writeFileSync(f.sourceProof,JSON.stringify({...sourceRecord,state:'revoked',reuseContext:current}))
  assert.notEqual(f.node('scripts/local-ci-coverage.mjs','verify').status,0,'revoked source invalidates promoted proof')
  assert.equal(list().includes(f.target),false,'revoked source also invalidates reuse as a planning baseline')
})

test('dirty worktree and missing original fingerprint cannot promote a proof', t => {
  const f=fixture(t)
  writeFileSync(join(f.root,'dirty.txt'),'untracked')
  assert.equal(f.node('scripts/local-ci-tree-reuse.mjs','promote').status,1)
  rmSync(join(f.root,'dirty.txt'))
  const proof=JSON.parse(readFileSync(f.sourceProof,'utf8')); delete proof.reuseContext
  writeFileSync(f.sourceProof,JSON.stringify(proof))
  assert.equal(f.node('scripts/local-ci-tree-reuse.mjs','promote').status,1)
})

test('normal CI entry promotes the same-tree merge without running tests again', t => {
  const f=fixture(t)
  f.git('update-ref','refs/remotes/origin/main',f.base)
  const result=f.run('bash',['scripts/local-ci.sh'])
  assert.equal(result.status,0,result.stdout + result.stderr)
  assert.match(result.stdout,/复用相同代码树的 CI 检查/)
  assert.doesNotMatch(result.stdout,/▶ repository-safety|▶ backend-student-learning/)
  const coverage=JSON.parse(readFileSync(join(f.root,'.runtime/local-ci/coverage.json'),'utf8'))
  assert.equal(coverage.sha,f.target); assert.equal(coverage.reusedFrom,f.source)
  assert.deepEqual(coverage.components,['backend-student-learning'])
})

test('same-tree merge without reusable evidence still plans its actual backend impact', t => {
  const f=fixture(t)
  f.git('update-ref','refs/remotes/origin/main',f.base)
  const proof=JSON.parse(readFileSync(f.sourceProof,'utf8'))
  delete proof.reuseContext
  writeFileSync(f.sourceProof,JSON.stringify(proof))
  const result=f.run('bash',['scripts/local-ci.sh','--plan'])
  assert.equal(result.status,0,result.stderr)
  const plan=JSON.parse(result.stdout)
  assert.ok(plan.components.includes('backend-student-learning'), JSON.stringify(plan))
})


test('release-flow proof is promoted only with unchanged input and complete checks', t => {
  const f=fixture(t,true)
  f.git('update-ref','refs/remotes/origin/main',f.base)
  const original=JSON.parse(readFileSync(f.sourceProof,'utf8'))
  writeFileSync(f.sourceProof,JSON.stringify({...original,checks:undefined}))
  assert.equal(f.run(process.execPath,['scripts/local-ci-tree-reuse.mjs','promote'],f.fingerprintEnv).status,1)
  writeFileSync(f.sourceProof,JSON.stringify(original))
  assert.equal(f.run(process.execPath,['scripts/local-ci-tree-reuse.mjs','promote'],{...f.fingerprintEnv,TZ:'different'}).status,1)
  const result=f.run('bash',['scripts/local-ci.sh'])
  assert.equal(result.status,0,result.stdout+result.stderr)
  assert.match(result.stdout,/复用相同代码树的 CI 检查/)
  const coverage=JSON.parse(readFileSync(join(f.root,'.runtime/local-ci/coverage.json'),'utf8'))
  assert.equal(coverage.sha,f.target); assert.equal(coverage.reusedFrom,f.source)
  assert.deepEqual(coverage.components,['config']); assert.deepEqual(coverage.checks,['release-flow'])
})
