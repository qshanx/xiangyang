// Run from the trusted primary checkout after fetching origin/main.
// Exit 0 means continue the manual checks, never permission to remove.
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { isAbsolute } from 'node:path'

function git(...args) {
  return execFileSync('git', ['--no-optional-locks', ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  })
}
function check(ok, reason) {
  if (!ok) throw new Error(reason)
}
try {
  const [path, sha] = process.argv.slice(2)
  check(process.argv.length === 4 && isAbsolute(path) && /^[a-f0-9]{40}$/.test(sha),
    '需要登记的绝对路径和完整提交 SHA')
  check(!process.env.GIT_DIR && !process.env.GIT_WORK_TREE && !process.env.GIT_INDEX_FILE &&
    !process.env.GIT_COMMON_DIR, '请清除 Git 路径覆盖')
  const [primary, ...linked] = git('worktree', 'list', '--porcelain', '-z').split('\0\0')
  check(primary.split('\0')[0] === 'worktree ' + realpathSync('.'), '请从主工作区根目录执行')
  check(path === realpathSync(path), '路径与实际位置不符')
  const fields = linked.map(row => row.split('\0')).find(row => row[0] === 'worktree ' + path)
  check(fields && fields.includes('HEAD ' + sha), '不是本仓库的附加工作树或版本已变')
  check(!fields.some(x => /^(locked|prunable)( |$)/.test(x)), '工作树已锁定或登记异常')
  check(git('-C', path, 'rev-parse', 'HEAD').trim() === sha, '工作树版本已变化')
  git('merge-base', '--is-ancestor', sha, 'refs/remotes/origin/main')
  check(!git('-C', path, 'ls-files', '-v', '-z').split('\0').some(x => /^[a-zS] /.test(x)),
    '存在隐藏索引标记')
  check(!git('-C', path, 'status', '--porcelain', '--untracked-files=all', '--ignored=matching',
    '--ignore-submodules=none'), '存在改动、未跟踪或忽略文件，须先核查并保留资料')
  console.log('待复核：Git 基础检查通过。仍须确认任务归属、PR、进程、共享引用和证据。禁止据此直接删除。')
} catch (err) {
  console.error('保留工作树：' + (err.status !== undefined ? '无法确认已合入或 Git 检查失败' : err.message))
  process.exitCode = 1
}
