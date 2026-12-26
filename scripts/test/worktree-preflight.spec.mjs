import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('工作树预检只读，无法确认时保留', t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'xy-check-')))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  env.GIT_CONFIG_NOSYSTEM = '1'
  const run = (...args) => execFileSync('git', ['-c','user.name=test','-c','user.email=test@example.org',...args],
    { cwd: dir, env, encoding: 'utf8', stdio: ['ignore','pipe','pipe'] }).trim()
  const tool = fileURLToPath(new URL('../worktree-preflight.mjs', import.meta.url))
  const check = (path, sha) => spawnSync(process.execPath, [tool,path,sha], { cwd: dir, env }).status
  run('init','-b','main')
  writeFileSync(join(dir,'.gitignore'),'cache\n')
  run('add','.gitignore')
  run('commit','-m','init')
  const sha = run('rev-parse','HEAD')
  const path = join(dir,'task copy')
  run('worktree','add','--detach',path,sha)
  assert.equal(check(path,sha),1)
  run('update-ref','refs/remotes/origin/main',sha)
  assert.equal(check(dir,sha),1)
  assert.equal(check(path,'0'.repeat(40)),1)
  assert.equal(check(path,sha),0)
  run('worktree','lock',path)
  assert.equal(check(path,sha),1)
  run('worktree','unlock',path)
  run('-C',path,'commit','--allow-empty','-m','unmerged')
  const next = run('-C',path,'rev-parse','HEAD')
  assert.equal(check(path,next),1)
  run('update-ref','refs/remotes/origin/main',next)
  assert.equal(check(path,next),0)
  writeFileSync(join(path,'cache'),'evidence')
  assert.equal(check(path,next),1)
  assert.ok(existsSync(join(path,'cache')))
})
