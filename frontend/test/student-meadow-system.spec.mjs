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

test('学生侧栏保留成长入口，个人资料可从侧栏底部抽屉打开', () => {
  assert.match(layout, /StudentProfileDrawer v-model="profileDrawerOpen"/)
  assert.match(layout, /class="student-account-link"[\s\S]*@click="profileDrawerOpen = true"/)
  assert.match(layout, /label: '成长档案'/)
  assert.match(layout, /path: '\/student\/profile'[\s\S]*label: '个人中心'/)
  assert.doesNotMatch(layout, /label: '待回应'/)
  assert.doesNotMatch(layout, /label: '协作提醒'/)
})

test('测试中心在学生侧栏使用可见的试卷图标', () => {
  assert.match(layout, /DocumentChecked/)
  assert.match(layout, /'\/student\/test-center': DocumentChecked/)
})

test('今日学习直接展示学习入口并保留暖色提醒', () => {
  assert.match(dashboard, /<TodayLearningSection/)
  assert.doesNotMatch(dashboard, /class="hero"|class="garden-botanical"/)
  assert.match(dashboard, /plan-btn-primary \{[^}]*background: var\(--gradient-sun\)/)
  assert.match(dashboard, /plan-btn-primary \{[^}]*color: var\(--color-text-on-bright\)/)
  assert.doesNotMatch(dashboard, /background: 'linear-gradient\(90deg,#1E9BE0,#1778C7\)'/)
  assert.doesNotMatch(dashboard, /hero-sun,\s*\.hero-field \{ display: none/)
})

test('学生页面不覆盖 Meadow 的全局主题色', () => {
  for (const page of studentViews) {
    let content = source(`src/views/student/${page}`)
    if (page === 'AiTeacher.vue') assert.doesNotMatch(content, /:root\s*\{|:global\(/)
    assert.doesNotMatch(content, /--color-primary\s*:|--color-secondary\s*:/, page)
  }
})
