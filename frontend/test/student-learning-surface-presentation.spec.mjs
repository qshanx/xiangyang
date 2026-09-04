import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { renderRichMarkdown } from '../src/utils/richMarkdown.ts'

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('learning lesson renders authored Markdown as semantic lesson content', () => {
  const lesson = source('../src/views/student/LearningLesson.vue')
  const html = renderRichMarkdown('---\n\n### 学习目标\n\n**基因工程**需要三种核心工具。')

  assert.match(html, /<hr>/)
  assert.match(html, /<h3>学习目标<\/h3>/)
  assert.match(html, /<strong>基因工程<\/strong>/)
  assert.match(lesson, /import \{ renderRichMarkdown \} from '@\/utils\/richMarkdown'/)
  assert.match(lesson, /const renderedContent = computed\(\(\) => renderRichMarkdown\(lesson\.value\?\.content \?\? ''\)\)/)
  assert.match(lesson, /<article class="content" v-html="renderedContent"><\/article>/)
  assert.doesNotMatch(lesson, /<article class="content">\{\{ lesson\.content \}\}<\/article>/)
})

test('AI coach composer groups context and input in one responsive surface', () => {
  const coach = source('../src/views/student/AiTeacher.vue')

  assert.match(coach, /class="composer-shell"/)
  assert.match(coach, /class="composer-toolbar"/)
  assert.match(coach, /\.composer-shell \{[\s\S]*width: min\(920px, calc\(100% - 48px\)\);[\s\S]*border-radius: 16px;/)
  assert.match(coach, /\.composer-toolbar \{[\s\S]*display: flex;[\s\S]*align-items: center;/)
  assert.match(coach, /\.composer-shell:focus-within/)
  assert.match(coach, /@media \(max-width: 768px\)[\s\S]*\.composer-shell \{ width: calc\(100% - 28px\);/)
})

test('AI coach applies the meadow palette without changing the learning flow', () => {
  const coach = source('../src/views/student/AiTeacher.vue')

  assert.match(coach, /--meadow-green: #7CB518;/)
  assert.match(coach, /--meadow-blue: #1E9BE0;/)
  assert.match(coach, /--meadow-sun: #FF9500;/)
  assert.match(coach, /--meadow-bg: #F3FAE9;/)
  assert.match(coach, /\.round-button\.primary \{[\s\S]*background: var\(--meadow-sun-deep\);/)
  assert.match(coach, /\.source-label,[\s\S]*color: var\(--meadow-blue-deep\);/)
  assert.match(coach, /\.coach-context-entry \{[\s\S]*background: var\(--meadow-top\);/)
  assert.match(coach, /\.composer-shell \{[\s\S]*border-color: var\(--meadow-line\);/)
})
