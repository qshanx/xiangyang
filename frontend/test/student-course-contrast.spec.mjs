import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const variables = source('../src/assets/styles/variables.scss')
const theme = source('../src/assets/styles/student-meadow.scss')
const globalStyles = source('../src/assets/styles/global.scss')
const courses = source('../src/views/student/Courses.vue')
const shell = source('../src/layout/AppMainLayout.vue')

function token(name) {
  const match = variables.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`))
  assert.ok(match, `missing ${name}`)
  return match[1]
}

function luminance(hex) {
  const channels = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
  return channels
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
}

function contrast(first, second) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

test('学生端正文、辅助文字和占位文字在浅绿与白色表面达到 AA', () => {
  for (const name of ['--color-text-regular', '--color-text-secondary', '--color-text-placeholder']) {
    assert.ok(contrast(token(name), '#F3FAE9') >= 4.5, `${name} must pass on page background`)
    assert.ok(contrast(token(name), '#FFFFFF') >= 4.5, `${name} must pass on white surface`)
  }
})

test('学生端控件边界和明亮品牌底色前景达到 AA', () => {
  const border = token('--color-control-border')
  assert.ok(contrast(border, '#F3FAE9') >= 3, 'control border must pass on page background')
  assert.ok(contrast(border, '#FFFFFF') >= 3, 'control border must pass on white surface')

  const foreground = token('--color-text-on-bright')
  for (const background of ['#FF9500', '#7CB518', '#1E9BE0', '#E6A23C', '#F56C6C', '#67C23A', '#909399', '#B37FEB']) {
    assert.ok(contrast(foreground, background) >= 4.5, `bright foreground must pass on ${background}`)
  }
})

test('课程筛选、标签与行动按钮使用学生端高对比度令牌和键盘焦点', () => {
  assert.match(courses, /aria-label="搜索课程"/)
  assert.match(courses, /aria-label="筛选学科"/)
  assert.match(courses, /\.course-btn[^}]+background: var\(--gradient-sun\)[^}]+color: var\(--color-text-on-bright\)/)
  assert.doesNotMatch(courses, /class="course-btn"\s+:style=/)
  assert.match(courses, /\.tab\.active[^}]+color: var\(--color-text-on-bright\)/)
  assert.match(courses, /:focus-visible/)
  assert.doesNotMatch(courses, /\.course-btn:hover \{ opacity:/)
  assert.match(shell, /var\(--color-control-border, var\(--color-border-light\)\)/)
  assert.match(globalStyles, /--el-border-color: var\(--color-control-border\)/)
  assert.doesNotMatch(theme, /--color-text-regular\s*:/)
})
