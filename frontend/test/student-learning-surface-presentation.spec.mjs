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

test('AI coach keeps context, upload and input on the same working surface', () => {
  const coach = source('../src/views/student/AiTeacher.vue')
  assert.match(coach, /class="composer-shell"/)
  assert.match(coach, /class="composer-toolbar"/)
  assert.match(coach, /class="input-row"/)
  assert.match(coach, /@paste="handlePaste"/)
  assert.match(coach, /@change="handleFileSelect"/)
  assert.match(coach, /@keydown="handleKeydown"/)
})

test('Meadow coach theme is scoped with readable action text', () => {
  const coach = source('../src/views/student/AiTeacher.vue')
  const theme = [...coach.matchAll(/\.ai-teacher-page \{([^}]+)\}/g)].map(match => match[1]).join('\n')
  assert.ok(theme)
  assert.match(theme, /--coach-accent: #447f4f;/)
  assert.match(theme, /--coach-accent-strong: #285d35;/)
  assert.match(theme, /--coach-text: #233329;/)
  assert.match(coach, /<style scoped>/)
  assert.match(coach, /createLearningRoundResource/)
  assert.match(coach, /@click="openSource\(source\)"/)
})
