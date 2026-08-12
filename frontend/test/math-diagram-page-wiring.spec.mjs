import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const pages = [
  ['老师对话', new URL('../src/views/student/AiTeacher.vue', import.meta.url)],
  ['AI 对话新版', new URL('../src/views/student/AiTeacherV2.vue', import.meta.url)],
]

for (const [name, file] of pages) {
  test(`${name}接入数学图形提取和恢复流程`, async () => {
    const source = await readFile(file, 'utf8')

    assert.match(source, /import\s*\{\s*extractMathDiagrams\s*,\s*restoreMathDiagrams\s*\}/)
    assert.match(source, /extractMathDiagrams\(/)
    assert.match(source, /restoreMathDiagrams\(/)
  })
}
