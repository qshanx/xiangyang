import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extractMathDiagrams, restoreMathDiagrams } from '../src/utils/mathDiagram.ts'

const diagram = JSON.stringify({
  title: '等腰三角形 ABC',
  xRange: [-1, 6],
  yRange: [-1, 5],
  axes: false,
  points: [
    { x: 2.5, y: 4, label: 'A' },
    { x: 0, y: 0, label: 'B' },
    { x: 5, y: 0, label: 'C' },
  ],
  paths: [{ points: [[2.5, 4], [0, 0], [5, 0]], closed: true }],
})

for (const [name, answer] of [
  ['标准 math-diagram 代码块', `第1题图\n\n\`\`\`math-diagram\n${diagram}\n\`\`\``],
  ['模型误用 json 代码块', `第1题图\n\n\`\`\`json\n${diagram}\n\`\`\``],
  ['模型直接输出 JSON', `第1题图\n\n${diagram}`],
]) {
  test(`${name}最终渲染为 SVG，不向学生暴露代码`, () => {
    const extracted = extractMathDiagrams(answer)
    const html = restoreMathDiagrams(extracted.markdown, extracted.diagrams)

    assert.equal(extracted.diagrams.length, 1)
    assert.match(html, /<svg\b/)
    assert.match(html, /等腰三角形 ABC/)
    assert.doesNotMatch(html, /"xRange"|"points"|```/)
  })
}

test('损坏的 math-diagram 数据显示友好提示，不暴露原始代码', () => {
  const raw = '```math-diagram\n{"title":"坏图","points":[\n```'
  const extracted = extractMathDiagrams(raw)

  assert.match(extracted.markdown, /图示数据暂时无法显示/)
  assert.doesNotMatch(extracted.markdown, /"points"/)
})
