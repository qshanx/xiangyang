import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawnSync } from 'node:child_process'

test('native hook denies direct PR commands but permits read-only commands and formal entry', () => {
  const root = mkdtempSync(join(tmpdir(), 'pr-hook-'))
  try {
    execFileSync('git', ['init', root], { stdio: 'pipe' })
    mkdirSync(join(root, 'scripts/hooks'), { recursive: true })
    copyFileSync(new URL('../hooks/pr-review-guard.py', import.meta.url), join(root, 'scripts/hooks/pr-review-guard.py'))
    const inspect = command => spawnSync('python3', [join(root, 'scripts/hooks/pr-review-guard.py')], { input: JSON.stringify({ cwd: root, tool_input: { command } }), encoding: 'utf8' })
    for (const command of ['gh pr create --title test', 'env GH_REPO=x gh pr merge 1', 'bash -c "gh pr create"', 'pwd\ngh pr merge 1']) {
      const result = inspect(command)
      assert.equal(result.status, 0, result.stderr)
      assert.equal(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision, 'deny', command)
    }
    for (const command of ['gh pr view 1', 'bash scripts/verified-pr.sh create test /tmp/body.md', 'echo "gh pr create"', 'rg "gh pr merge" scripts/verified-pr.sh']) assert.equal(inspect(command).stdout, '', command)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('installation preserves other hooks and does not create native trust', () => {
  const root = mkdtempSync(join(tmpdir(), 'install-pr-hook-'))
  try {
    const config = join(root, 'hooks.json')
    writeFileSync(config, JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'existing' }, { type: 'command', command: 'old-pr', statusMessage: '检查向阳 PR 独立审查入口' }] }], PostToolUse: [{ matcher: 'Write', hooks: [] }] } }))
    const install = () => execFileSync('node', [fileURLToPath(new URL('../install-pr-review-hook.mjs', import.meta.url)), config])
    install(); install()
    const result = JSON.parse(readFileSync(config))
    assert.equal(result.hooks.PreToolUse.length, 2)
    assert.equal(result.hooks.PreToolUse[0].hooks[0].command, 'existing')
    assert.equal(result.hooks.PreToolUse[0].hooks.length, 1)
    assert.equal(result.hooks.PostToolUse.length, 1)
    assert.equal(JSON.stringify(result).includes('trusted_hash'), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
