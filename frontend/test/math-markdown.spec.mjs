import assert from 'node:assert/strict'
import { test } from 'node:test'
import MarkdownIt from 'markdown-it'
import {
  extractMathExpressions,
  normalizeMathSymbols,
  restoreMathExpressions,
} from '../src/utils/mathMarkdown.ts'

test('模型输出的裸 LaTeX 命令转换为学生可读的数学符号', () => {
  const source = String.raw`如果 \triangle ABC \sim \triangle A'B'C'，且 AB \perp CD`
  const normalized = normalizeMathSymbols(source)

  assert.equal(normalized, `如果 △ ABC ∼ △ A'B'C'，且 AB ⟂ CD`)
  assert.doesNotMatch(normalized, /\\triangle|\\sim|\\perp/)
})

test('行内和块级公式由 KaTeX 渲染，不暴露 LaTeX 源码', () => {
  const renderer = new MarkdownIt({ html: false, breaks: true })
  const extracted = extractMathExpressions(String.raw`面积为 $S=\frac{1}{2}bh$。

$$a^2+b^2=c^2$$`)
  const html = restoreMathExpressions(renderer.render(extracted.markdown), extracted.expressions)
  const visibleHtml = html.replace(/<annotation\b[\s\S]*?<\/annotation>/g, '')

  assert.match(html, /class="katex"/)
  assert.match(html, /katex-display/)
  assert.doesNotMatch(visibleHtml, /\\frac|\$\$/)
})

test('教材回答中未加定界符的简单分式也由 KaTeX 渲染', () => {
  const renderer = new MarkdownIt({ html: false, breaks: true })
  const extracted = extractMathExpressions(String.raw`三角形的面积可以写成 \\frac{底×高}{2}。`)
  const html = restoreMathExpressions(renderer.render(extracted.markdown), extracted.expressions)
  const visibleHtml = html.replace(/<annotation\b[\s\S]*?<\/annotation>/g, '')

  assert.match(html, /class="katex"/)
  assert.doesNotMatch(visibleHtml, /\\frac/)
})

test('代码块内的反斜杠命令保持原样，避免破坏编程示例', () => {
  const source = `${String.raw`\triangle ABC`}

\`\`\`text
${String.raw`\triangle ABC`}
\`\`\``
  const normalized = normalizeMathSymbols(source)

  assert.match(normalized, /^△ ABC/)
  assert.match(normalized, /```text\n\\triangle ABC\n```/)
})
