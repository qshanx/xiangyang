import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const productSource = /^(?:backend\/src|frontend\/(?:src|public))\//
const frontendBuild = /^frontend\/(?:index\.html|package(?:-lock)?\.json|vite\.config\.[^/]+|tsconfig[^/]*\.json)$/
const sourceReadme = /^(?:backend|frontend)\/src\/(?:.*\/)?README\.md$/
const imageFile = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i
const videoFile = /\.(?:m4v|mov|mp4|ogv|webm)$/i

function fail(message) {
  console.error('UI 验收：' + message + ' 见 docs/local-ci.md 的「UI 验收证据」。')
  process.exit(1)
}

function evidenceFields(body) {
  const fields = new Map()
  let found = false
  let inSection = false
  let fence = ''
  for (const line of body.replace(/<!--[\s\S]*?(?:-->|$)/g, '\n').split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = ''
      continue
    }
    if (marker) {
      fence = marker[1]
      continue
    }

    if (/^ {0,3}#{1,2}(?:[ \t]|$)/.test(line)) {
      inSection = /^ {0,3}##[ \t]+UI[ \t]+验收(?:[ \t]+#+)?[ \t]*$/.test(line)
      if (inSection && found) fail('正文只需保留一个「## UI 验收」。')
      found ||= inSection
      continue
    }
    if (!inSection) continue

    const field = /^ {0,3}(?:[-*][ \t]+)?(类型|版本|环境|对照图|H5|录屏|原因)[ \t]*[:：][ \t]*(.*)$/.exec(line)
    if (!field) continue
    if (fields.has(field[1])) fail('正文中的「' + field[1] + '」应只写一次。')
    fields.set(field[1], field[2].trim())
  }
  return found ? fields : null
}

function evidenceUrl(value, image = false) {
  const markdown = /^(!?)\[[^\]]+\]\(([^\s<>()]+)\)$/.exec(value ?? '')
  if (image && !markdown?.[1]) return null
  const target = markdown && Boolean(markdown[1]) === image ? markdown[2] : value
  if (!target || !/^https:\/\/[^\s<>()\\]+$/i.test(target)) return null

  try {
    const url = new URL(target)
    return url.username || url.password ? null : url
  } catch {
    return null
  }
}

const head = process.argv[2]
const body = readFileSync(0, 'utf8')
let changed
try {
  changed = execFileSync('git', ['diff', '--name-only', '-z', '--no-renames', 'origin/main...' + head, '--'], { encoding: 'utf8' })
} catch {
  fail('无法确认 PR 的文件差异，请重新同步 main 并检查任务提交。')
}

const fields = evidenceFields(body)
if (!fields) {
  const requiresDeclaration = changed.split('\0').some(file =>
    (productSource.test(file) || frontendBuild.test(file)) && !sourceReadme.test(file))
  if (requiresDeclaration) {
    fail('涉及产品运行文件，请在 PR 正文补充「## UI 验收」及类型。')
  }
  process.exit(0)
}

const type = fields.get('类型')
if (!['视觉', '交互', '无可见变化'].includes(type)) fail('「类型」请填写「视觉」「交互」或「无可见变化」。')

const version = fields.get('版本')
if (version !== head && version !== '`' + head + '`') {
  fail('请在「版本」填写本次 PR 的完整提交 SHA ' + head + '，并使用该版本的证据。')
}
if (type === '无可见变化') {
  if (!fields.get('原因')) fail('请在「原因」说明为什么界面与操作结果无可见变化。')
  process.exit(0)
}
if (!fields.get('环境')) fail('请在「环境」填写实际验证环境。')

const comparison = evidenceUrl(fields.get('对照图'), true)
if (!comparison || videoFile.test(comparison.pathname)) {
  fail('请在「对照图」用 Markdown 内嵌关键状态的改前改后截图。')
}
const h5 = evidenceUrl(fields.get('H5'))
if (!h5 || imageFile.test(h5.pathname) || videoFile.test(h5.pathname)) {
  fail('请在「H5」填写完整验收页面的 HTTPS 链接。')
}
if (comparison.href === h5.href) fail('「对照图」与「H5」必须分别指向不同的证据。')

if (type === '交互') {
  const recording = evidenceUrl(fields.get('录屏'))
  if (!recording || imageFile.test(recording.pathname)) fail('请在「录屏」填写演示入口、操作与结果的可播放 HTTPS 链接或附件。')
  if (recording.href === comparison.href || recording.href === h5.href) {
    fail('「录屏」必须指向不同于对照图和 H5 的播放入口。')
  }
}
