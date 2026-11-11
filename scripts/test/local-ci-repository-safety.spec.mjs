import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, truncateSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

test('repository safety keeps tracked file size, env and private-key protections', () => {
  const root = mkdtempSync(join(tmpdir(), 'repository-safety-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  Object.assign(env, { GIT_CONFIG_GLOBAL:'/dev/null', GIT_CONFIG_SYSTEM:'/dev/null', GIT_CONFIG_NOSYSTEM:'1' })
  const run = (cmd, args) => spawnSync(cmd, args, { cwd:root, env, encoding:'utf8' })
  const git = (...args) => { const r=run('git', args); assert.equal(r.status,0,r.stderr); return r.stdout }
  const check = () => run('bash', ['scripts/repository-safety-check.sh'])
  try {
    mkdirSync(join(root, 'scripts'))
    copyFileSync(fileURLToPath(new URL('../repository-safety-check.sh', import.meta.url)), join(root, 'scripts/repository-safety-check.sh'))
    git('init','-q'); git('config','user.name','Fixture'); git('config','user.email','fixture@example.invalid')
    writeFileSync(join(root, 'big file\nwith newline'), 'small')
    writeFileSync(join(root, 'tracked.txt'), 'safe')
    git('add', 'big file\nwith newline', 'tracked.txt')
    assert.equal(check().status,0)
    truncateSync(join(root, 'big file\nwith newline'), 95000000)
    assert.equal(check().status,0,'exact limit remains allowed')
    truncateSync(join(root, 'big file\nwith newline'), 95000001)
    const large=check(); assert.notEqual(large.status,0); assert.match(large.stderr,/超过 95 MB/)
    truncateSync(join(root, 'big file\nwith newline'), 0)
    writeFileSync(join(root, '.env.fixture'), 'synthetic'); git('add','-f','.env.fixture')
    const sensitive=check(); assert.notEqual(sensitive.status,0); assert.match(sensitive.stderr,/敏感配置/)
    git('rm','--cached','-q','.env.fixture')
    writeFileSync(join(root, 'tracked.txt'), 'BEGIN ' + 'PRIVATE KEY' + '\n')
    const key=check(); assert.notEqual(key.status,0); assert.match(key.stderr,/私钥/)
    writeFileSync(join(root, 'tracked.txt'), 'safe')
    symlinkSync('tracked.txt',join(root,'link')); git('add','link')
    assert.equal(check().status,0,'tracked symlinks follow the existing file behavior')
    rmSync(join(root,'tracked.txt'))
    assert.equal(check().status,0,'deleted tracked worktree files retain existing behavior')
  } finally { rmSync(root,{recursive:true,force:true}) }
})
