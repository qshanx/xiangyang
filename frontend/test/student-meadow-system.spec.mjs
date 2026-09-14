import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'

const root = resolve(import.meta.dirname, '..')
const source = (path) => readFileSync(resolve(root, path), 'utf8')
const studentViews = readdirSync(resolve(root, 'src/views/student')).filter(name => name.endsWith('.vue'))
const dashboard = source('src/views/student/Dashboard.vue')
const layout = source('src/layout/StudentLayout.vue')
const theme = source('src/assets/styles/student-meadow.scss')

test('学生端 Meadow 主题只挂在学生 Layout，且覆盖所有学生页面', () => {
  assert.ok(studentViews.includes('WrongQuestionCoach.vue'))
  assert.match(layout, /<AppMainLayout data-student-meadow/)
  assert.match(theme, /\[data-student-meadow\]/)
  assert.match(theme, /--gradient-sun/)
  assert.match(theme, /--gradient-green/)
  assert.match(theme, /--color-brand-blue-dark/)
})

test('学生侧栏只保留成长档案，个人中心以抽屉打开', () => {
  assert.match(layout, /StudentProfileDrawer v-model="profileDrawerOpen"/)
  assert.match(layout, /label: '成长档案'/)
  assert.match(layout, /label: '个人中心'[\s\S]*action: 'profile'/)
  assert.doesNotMatch(layout, /label: '待回应'/)
  assert.doesNotMatch(layout, /label: '协作提醒'/)
})

test('今日学习保留晨光田野与多色学习语义，不得回退单绿覆盖', () => {
  assert.match(dashboard, /class="hero-sun"/)
  assert.match(dashboard, /class="hero-field"/)
  assert.match(dashboard, /background: 'linear-gradient\(90deg,#FFB400,#FF7A00\)'/)
  assert.match(dashboard, /background: 'linear-gradient\(90deg,#1E9BE0,#1778C7\)'/)
  assert.match(dashboard, /background: 'linear-gradient\(90deg,#8CC63F,#5E9A0E\)'/)
  assert.match(dashboard, /plan-btn-primary \{[^}]*background: var\(--gradient-sun\)/)
  assert.match(dashboard, /plan-btn-primary \{[^}]*color: var\(--color-text-on-bright\)/)
  assert.doesNotMatch(dashboard, /--dashboard-accent|#41633b|#2f4d2e|hero-sun,\s*\.hero-field \{ display: none/)
})

test('AI 教练的 Meadow 色彩只在页面作用域内定义', () => {
  for (const page of studentViews) {
    let content = source(`src/views/student/${page}`)
    if (page === 'AiTeacher.vue') {
      const theme = [...content.matchAll(/\.ai-teacher-page \{[^}]+\}/g)].map(match => match[0]).join('\n')
      assert.ok(theme)
      assert.match(theme, /--coach-accent: #447f4f;/)
      assert.doesNotMatch(content, /:root\s*\{|:global\(/)
      content = content.replace(/\.ai-teacher-page \{[^}]+\}/g, '')
    }
    assert.doesNotMatch(content, /--color-primary\s*:|--color-secondary\s*:/, page)
  }
})
