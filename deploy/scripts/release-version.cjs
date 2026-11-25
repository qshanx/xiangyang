// Each receipt travels with its dist, including on rollback.
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const filename = 'release-version.json'
const shaPattern = /^[0-9a-f]{40}$/
const assetPattern = /^\/assets\/[a-zA-Z0-9_.-]+\.(?:js|css)$/
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

function frontendFiles(index) {
  const assets = [...index.toString().matchAll(/\b(?:src|href)="([^"]+)"/g)]
    .map(([, path]) => path)
    .filter(path => assetPattern.test(path))
  if (!assets.some(path => path.endsWith('.js'))) throw Error('前端构建产物缺少入口脚本')
  return new Set(assets)
}

function download(origin, path) {
  if (!/^https:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?$/.test(origin)) throw Error('验收地址必须是 HTTPS 基础地址')
  return execFileSync('curl', [
    '--fail', '--silent', '--show-error', '--compressed', '--retry', '2',
    '--retry-max-time', '12', '--max-time', '8', '--max-filesize', '16777216',
    '--header', 'Cache-Control: no-cache', origin + path,
  ], { maxBuffer: 16 * 1024 * 1024 })
}

function checkFrontend(origin, receipt, index = download(origin, '/')) {
  if (!shaPattern.test(receipt?.sha || '') || !receipt.files) throw Error('前端版本回执无效')
  const assets = frontendFiles(index)
  if (digest(index) !== receipt.files['/'] || Object.keys(receipt.files).length !== assets.size + 1) {
    throw Error('正式首页与前端版本回执不匹配')
  }
  for (const asset of assets) {
    if (digest(download(origin, asset)) !== receipt.files[asset]) throw Error(`正式前端入口资源内容不匹配：${asset}`)
  }
  return receipt.sha
}

function readFrontend(origin, expected) {
  const bytes = download(origin, '/' + filename)
  if (expected && !bytes.equals(expected)) throw Error('正式前端版本回执与候选不匹配')
  // A legacy SPA may serve index.html for unrecognized paths.
  const receipt = /^\s*</.test(bytes.toString()) ? null : JSON.parse(bytes)
  return receipt === null ? null : checkFrontend(origin, receipt)
}

function backendSha(body) {
  const { releaseSha, status } = body.data ?? body
  return status === 'operational' && shaPattern.test(releaseSha || '') ? releaseSha : null
}

function readProduction(origin) {
  const frontendSha = readFrontend(origin)
  const backend = backendSha(JSON.parse(download(origin, '/api/health')))
  return { frontendSha, backendSha: backend }
}

const git = (...args) => execFileSync('git', args, { cwd: join(__dirname, '../..'), encoding: 'utf8', timeout: 10000 }).trimEnd()
function isAncestor(base, sha) {
  try {
    git('merge-base', '--is-ancestor', base, sha)
    return true
  } catch (error) {
    if (error.status === 1) return false
    throw error
  }
}

function onlyFrontendStyles(base, sha) {
  if (!base || !isAncestor(base, sha)) return false
  return git('diff', '--no-renames', '--name-only', '-z', base, sha, '--')
    .split('\0').filter(Boolean)
    .every(path => /^frontend\/src\/[^\r\n]+\.(?:css|scss|sass|less)$/.test(path))
}

function main() {
  const [command, first, second] = process.argv.slice(2)
  if (['check-backend', 'check-public-backend'].includes(command)) {
    if (!shaPattern.test(first || '')) throw Error('待验证后端版本无效')
    const body = command === 'check-backend' ? readFileSync(0, 'utf8') : download(second, '/api/health')
    if (backendSha(JSON.parse(body)) !== first) throw Error('后端进程报告的版本与发布版本不符')
    console.log(`后端版本已回读：${first}`)
    return
  }
  if (command === 'check-frontend') {
    console.log(`前端版本和入口资源已回读：${readFrontend(second, readFileSync(join(first, filename)))}`)
    return
  }
  if (command === 'read') {
    console.log(JSON.stringify(readProduction(first)))
    return
  }
  if (['mode', 'require-style-only', 'baseline'].includes(command)) {
    if (!shaPattern.test(second || '')) throw Error('待发布提交无效')
    const { frontendSha, backendSha } = readProduction(first)
    if (command === 'baseline') {
      if (!frontendSha || !backendSha || !isAncestor(frontendSha, second) || !isAncestor(backendSha, second)) {
        throw Error('缺少可用的生产前后端回执，请核对历史发布记录并明确指定基线')
      }
      if (isAncestor(frontendSha, backendSha)) console.log(frontendSha)
      else if (isAncestor(backendSha, frontendSha)) console.log(backendSha)
      else throw Error('生产前后端历史分叉，请核对发布基线')
      return
    }
    const styleOnly = onlyFrontendStyles(frontendSha, second) && onlyFrontendStyles(backendSha, second)
    if (command === 'require-style-only' && !styleOnly) throw Error('当前生产基线不允许仅发布前端样式')
    if (command === 'mode') {
      console.error(`生产前端：${frontendSha ?? '未知'}，后端：${backendSha ?? '未知'}`)
      console.log(styleOnly && frontendSha !== second ? 'domestic-frontend' : 'domestic')
    }
    return
  }
  if (!['stamp-backend', 'stamp-frontend'].includes(command) || !shaPattern.test(second || '')) throw Error('无效的发布版本命令')
  const receipt = { sha: second }
  if (command === 'stamp-frontend') {
    const index = readFileSync(join(first, 'index.html'))
    receipt.files = { '/': digest(index) }
    for (const asset of frontendFiles(index)) receipt.files[asset] = digest(readFileSync(join(first, asset)))
  }
  writeFileSync(join(first, filename), JSON.stringify(receipt) + '\n', { mode: 0o644 })
}

module.exports = { frontendFiles }

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
