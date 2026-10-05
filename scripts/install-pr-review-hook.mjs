import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const configFile = process.argv[2] || join(homedir(), '.codex', 'hooks.json')
const config = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : {}
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'"
const definition = { matcher: 'Bash', hooks: [{ type: 'command', command: `python3 ${quote(join(root, 'scripts/hooks/pr-review-guard.py'))}`, timeout: 15, statusMessage: '检查向阳 PR 独立审查入口' }] }
config.hooks ??= {}
config.hooks.PreToolUse ??= []
// Replace this hook only; preserve unrelated CI/UI hooks and leave native trust to the user.
config.hooks.PreToolUse = config.hooks.PreToolUse.flatMap(item => {
  if (!item.hooks?.some(hook => hook.statusMessage === definition.hooks[0].statusMessage)) return [item]
  const hooks = item.hooks.filter(hook => hook.statusMessage !== definition.hooks[0].statusMessage)
  return hooks.length ? [{ ...item, hooks }] : []
})
config.hooks.PreToolUse.push(definition)
if (existsSync(configFile)) copyFileSync(configFile, `${configFile}.before-pr-review-${Date.now()}`)
writeFileSync(configFile, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 })
console.log(`已配置 ${configFile}；必须由用户在 Codex /hooks 确认信任，未确认不能声称已生效。`)
