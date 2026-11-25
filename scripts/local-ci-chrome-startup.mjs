import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const profile = mkdtempSync(join(tmpdir(), 'xiangyang-chrome-startup-'))
try {
  const result = spawnSync(process.env.CHROME_EXECUTABLE_PATH, [
    '--headless=new', '--no-first-run', '--disable-background-networking',
    `--user-data-dir=${profile}`, '--dump-dom', 'about:blank',
  ], { timeout: 15000, encoding: 'utf8' })
  if (result.status !== 0 || !result.stdout?.includes('<html')) {
    console.error('Chrome 启动预检失败。请核对本批使用的 Chrome 后重试。')
    console.error(result.error?.message || result.stderr?.trim() || '浏览器没有返回空白页。')
    process.exitCode = 1
  } else console.log('Chrome 已实际启动并返回空白页。')
} finally { rmSync(profile, { recursive: true, force: true }) }
