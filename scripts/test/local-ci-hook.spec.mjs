import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

test('Codex hook blocks full CI before execution across worktrees', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-hook-'))
  const repo = join(root, 'repo with spaces')
  const sibling = join(root, 'worktree')
  mkdirSync(join(repo, 'scripts/hooks'), { recursive: true })
  const hook = join(repo, 'scripts/hooks/local-ci-guard.py')
  copyFileSync(new URL('../hooks/local-ci-guard.py', import.meta.url), hook)
  copyFileSync(new URL('../local-ci-modules.mjs', import.meta.url), join(repo, 'scripts/local-ci-modules.mjs'))
  copyFileSync(new URL('../local-ci-frontend-suites.json', import.meta.url), join(repo, 'scripts/local-ci-frontend-suites.json'))
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: repo, stdio: 'pipe' })
  const plan = scope => writeFileSync(join(repo, 'scripts/local-ci-plan.mjs'), `console.log(JSON.stringify({scope:${JSON.stringify(scope)}}))`)
  const check = (command, cwd = repo, extra = {}, environment = {}) => {
    const output = execFileSync('python3', [hook], { input: JSON.stringify({ tool_name: 'Bash', cwd, tool_input: { command, ...extra } }), encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...environment } })
    return output ? JSON.parse(output).hookSpecificOutput.permissionDecision : 'pass'
  }
  try {
    git('init')
    plan('full')
    git('add', '.')
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'fixture')
    git('worktree', 'add', '--detach', sibling)
    for (const command of [
      'bash scripts/local-ci.sh --full --reason test',
      '/bin/bash scripts/local-ci.sh --full --reason test',
      'env FOO=1 bash scripts/local-ci.sh --full --reason test',
      'bash scripts/local-ci.sh',
      'echo hello\nbash scripts/local-ci.sh --full --reason test',
      'bash scripts/local-ci.sh --plan && bash scripts/local-ci.sh --full --reason test',
      "zsh -lc 'bash scripts/local-ci.sh --full --reason test'",
    ]) assert.equal(check(command), 'deny', command)
    const home = join(root, 'synthetic-home')
    mkdirSync(home)
    const environment = { HOME: home, GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
    writeFileSync(join(home, '.gitconfig'), '# synthetic default Git configuration\n')
    assert.equal(check('bash scripts/local-ci.sh --full --reason test', repo, {}, environment), 'deny')
    writeFileSync(join(home, '.gitconfig'), '[synthetic invalid config\n')
    assert.equal(check('bash scripts/local-ci.sh --full --reason test', repo, {}, environment), 'deny',
      'invalid default host Git config cannot make the actual Python guard fail open')
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'configuration-python-hook-git-isolation',
      actualPythonHook: true, changedDefaultGitConfig: true, decision: 'deny' }))
    const ignore = join(root, 'caller-ignore')
    const config = join(home, 'caller.gitconfig')
    writeFileSync(ignore, 'private-input\n')
    writeFileSync(config, '[core]\n excludesFile = ' + JSON.stringify(ignore) + '\n')
    writeFileSync(join(repo, 'private-input'), 'synthetic caller-ignored input')
    writeFileSync(join(repo, 'scripts/local-ci-plan.mjs'), `import { spawnSync } from 'node:child_process';
const result=spawnSync('git',['check-ignore','private-input']);
console.log(JSON.stringify({scope:result.status===0?'partial':'full'}));`)
    assert.equal(check('bash scripts/local-ci.sh', repo, {}, { ...environment, GIT_CONFIG_GLOBAL: config }), 'pass',
      'the actual planner Git consumer must retain caller private-file ignore rules')
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'configuration-hook-caller-ignore', actualGitCheckIgnore: true, decision: 'pass' }))
    plan('full')
    assert.equal(check('bash scripts/local-ci.sh', sibling), 'deny')
    assert.equal(check(`cd '${repo}' && bash scripts/local-ci.sh`, root), 'deny')
    assert.equal(check(`bash '${repo}/scripts/local-ci.sh'`, root), 'deny')
    assert.equal(check('bash scripts/local-ci.sh', root, { workdir: sibling }), 'deny')
    for (const command of [
      'bash scripts/local-ci.sh --plan', 'bash scripts/local-ci.sh --verify',
      'bash scripts/local-ci.sh --check backend',
      'bash scripts/local-ci.sh --partial config --reason test',
      'rg --full scripts/local-ci.sh', 'cat scripts/local-ci.sh',
      "echo 'bash scripts/local-ci.sh --full'",
    ]) assert.equal(check(command), 'pass', command)
    plan('partial')
    assert.equal(check('bash scripts/local-ci.sh'), 'pass')
    writeFileSync(join(repo, 'scripts/local-ci-plan.mjs'), 'console.log(JSON.stringify({scope:"backend",components:["backend"],files:["backend/src/student/photo-study/photo-study.service.ts"]}))')
    assert.equal(check('bash scripts/local-ci.sh'), 'pass', 'a known partial component scope does not require a human click')
    assert.equal(check('bash scripts/local-ci.sh --partial backend --reason test'), 'pass')
    assert.equal(check('bash scripts/local-ci.sh --partial backend-student-learning --reason test'), 'pass')
    writeFileSync(join(repo, 'scripts/local-ci-plan.mjs'), 'throw Error("bad plan")')
    assert.equal(check('bash scripts/local-ci.sh'), 'deny')
    assert.equal(check('bash scripts/local-ci.sh --partial backend,frontend --reason test'), 'pass', 'formal entry validates coverage even when hook replanning would fail')
    mkdirSync(join(repo, '.runtime/local-ci'), { recursive: true })
    writeFileSync(join(repo, '.runtime/local-ci/automatic-paused'), 'user paused')
    assert.equal(check('bash scripts/local-ci.sh --full --reason test'), 'pass', 'explicit pause disables automatic interception')
    const other = join(root, 'other')
    mkdirSync(other)
    execFileSync('git', ['init'], { cwd: other, stdio: 'pipe' })
    assert.equal(check('bash scripts/local-ci.sh --full --reason test', other), 'pass')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
