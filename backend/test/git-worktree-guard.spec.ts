import * as assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')
const hooksPath = resolve(projectRoot, '.githooks')
// Git hooks export repository-local variables; fixtures must never inherit them.
const fixtureEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))

function run(command: string, args: string[], cwd: string, input?: string) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', input, env: { ...fixtureEnv, GIT_CONFIG_GLOBAL: '/dev/null' } })
}

function mustRun(command: string, args: string[], cwd: string) {
  const result = run(command, args, cwd)
  assert.equal(result.status, 0, result.stderr || result.stdout)
}

test('项目 Git 钩子阻止主目录提交和直推 main，但允许独立 worktree 提交', () => {
  for (const hook of ['pre-commit', 'pre-push']) {
    const hookPath = resolve(hooksPath, hook)
    assert.equal(existsSync(hookPath), true, `缺少 ${hook}`)
    assert.notEqual(statSync(hookPath).mode & 0o111, 0, `${hook} 必须可执行`)
  }

  const installer = readFileSync(resolve(projectRoot, 'scripts/install-git-worktree-guard.sh'), 'utf8')
  assert.match(installer, /git config --local core\.hooksPath/)
  assert.match(installer, /git-common-dir/)
  assert.match(installer, /hooks\/xiangyang-worktree-guard/)

  const fixtureRoot = mkdtempSync(resolve(tmpdir(), 'xiangyang-git-guard-'))
  const linkedWorktree = `${fixtureRoot}-feature`
  const mergeWorktree = `${fixtureRoot}-merge`
  const integrationWorktree = `${fixtureRoot}-main`
  try {
    mustRun('git', ['init'], fixtureRoot)
    mustRun('git', ['config', 'user.email', 'test@example.com'], fixtureRoot)
    mustRun('git', ['config', 'user.name', 'Git Guard Test'], fixtureRoot)
    mkdirSync(resolve(fixtureRoot, '.githooks'))
    for (const hook of ['pre-commit', 'pre-push', 'worktree-pre-push']) {
      copyFileSync(resolve(hooksPath, hook), resolve(fixtureRoot, '.githooks', hook))
      mustRun('chmod', ['+x', resolve(fixtureRoot, '.githooks', hook)], fixtureRoot)
    }
    mustRun('bash', [resolve(projectRoot, 'scripts/install-git-worktree-guard.sh')], fixtureRoot)
    const installedHooksPath = resolve(realpathSync(resolve(fixtureRoot, '.git')), 'hooks/xiangyang-worktree-guard')
    assert.equal(run('git', ['config', '--local', 'core.hooksPath'], fixtureRoot).stdout.trim(), installedHooksPath)
    writeFileSync(resolve(fixtureRoot, 'README.md'), 'initial\n')
    mustRun('git', ['add', 'README.md'], fixtureRoot)
    mustRun('git', ['commit', '--no-verify', '-m', 'initial'], fixtureRoot)
    mustRun('git', ['branch', '-M', 'source'], fixtureRoot)
    mustRun('git', ['worktree', 'add', '-b', 'merge-feature', mergeWorktree, 'HEAD'], fixtureRoot)
    writeFileSync(resolve(mergeWorktree, 'feature.md'), 'merge feature\n')
    mustRun('git', ['add', 'feature.md'], mergeWorktree)
    mustRun('git', ['commit', '-m', 'prepare merge feature'], mergeWorktree)

    writeFileSync(resolve(fixtureRoot, 'README.md'), 'root edit\n')
    mustRun('git', ['add', 'README.md'], fixtureRoot)
    const rootCommit = run('git', ['commit', '-m', 'blocked root commit'], fixtureRoot)
    assert.notEqual(rootCommit.status, 0)
    assert.match(`${rootCommit.stderr}${rootCommit.stdout}`, /主目录/)

    mustRun('git', ['commit', '--allow-empty', '--no-verify', '-m', 'advance main'], fixtureRoot)
    mustRun('git', ['update-ref', 'refs/remotes/origin/main', 'HEAD'], fixtureRoot)
    mustRun('git', ['merge', '--no-commit', '--no-ff', 'refs/remotes/origin/main'], mergeWorktree)
    mustRun('git', ['commit', '-m', 'allow merge with current main'], mergeWorktree)
    mustRun('git', ['worktree', 'add', '-b', 'stale-feature', linkedWorktree, 'HEAD~1'], fixtureRoot)
    writeFileSync(resolve(linkedWorktree, 'README.md'), 'feature edit\n')
    mustRun('git', ['add', 'README.md'], linkedWorktree)
    const staleCommit = run('git', ['commit', '-m', 'blocked stale feature commit'], linkedWorktree)
    assert.notEqual(staleCommit.status, 0)
    assert.match(`${staleCommit.stderr}${staleCommit.stdout}`, /没有包含已拉取的 origin\/main/)

    const freshWorktree = `${fixtureRoot}-fresh`
    mustRun('git', ['worktree', 'add', '-b', 'fresh-feature', freshWorktree, 'refs/remotes/origin/main'], fixtureRoot)
    writeFileSync(resolve(freshWorktree, 'README.md'), 'fresh feature edit\n')
    mustRun('git', ['add', 'README.md'], freshWorktree)
    mustRun('git', ['commit', '-m', 'allowed fresh feature commit'], freshWorktree)

    const directMainPush = run(
      resolve(fixtureRoot, '.githooks/worktree-pre-push'),
      ['origin', 'https://example.invalid/repo.git'],
      fixtureRoot,
      'refs/heads/main deadbeef refs/heads/main deadbeef\n',
    )
    assert.notEqual(directMainPush.status, 0)
    assert.match(`${directMainPush.stderr}${directMainPush.stdout}`, /尚未配置本地 main 集成 worktree/)

    mustRun('git', ['branch', 'main', 'refs/remotes/origin/main'], fixtureRoot)
    mustRun('git', ['worktree', 'add', integrationWorktree, 'main'], fixtureRoot)
    mustRun('git', ['config', '--local', 'xiangyang.integrationWorktree', integrationWorktree], fixtureRoot)
    const integrationPush = run(
      resolve(fixtureRoot, '.githooks/worktree-pre-push'),
      ['origin', 'https://example.invalid/repo.git'],
      integrationWorktree,
      'refs/heads/main deadbeef refs/heads/main deadbeef\n',
    )
    assert.equal(integrationPush.status, 0, integrationPush.stderr || integrationPush.stdout)

    writeFileSync(resolve(integrationWorktree, 'README.md'), 'forbidden main edit\n')
    mustRun('git', ['add', 'README.md'], integrationWorktree)
    const mainCommit = run('git', ['commit', '-m', 'blocked main commit'], integrationWorktree)
    assert.notEqual(mainCommit.status, 0)
    assert.match(`${mainCommit.stderr}${mainCommit.stdout}`, /本地 main 是集成分支/)
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true })
    rmSync(linkedWorktree, { recursive: true, force: true })
    rmSync(mergeWorktree, { recursive: true, force: true })
    rmSync(`${fixtureRoot}-fresh`, { recursive: true, force: true })
    rmSync(integrationWorktree, { recursive: true, force: true })
  }
})
