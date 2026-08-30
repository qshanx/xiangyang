import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderRichMarkdown } from '../src/utils/richMarkdown.ts'

function visibleText(html) {
  return html
    .replace(/<annotation\b[\s\S]*?<\/annotation>/g, '')
    .replace(/<[^>]+>/g, '')
}

test('AI 富内容渲染统一处理中文、行内公式和块级公式', () => {
  const html = renderRichMarkdown(String.raw`请计算 $\angle C = 180^\circ - 50^\circ - 70^\circ$。

$$\frac{a}{b}+\sqrt{x^2}=1$$`)
  const text = visibleText(html)

  assert.match(html, /class="katex"/)
  assert.match(html, /katex-display/)
  assert.doesNotMatch(text, /\$|\\angle|\\circ|\\frac|\\sqrt/)
})

test('AI 富内容渲染保留代码块中的 LaTeX 示例', () => {
  const html = renderRichMarkdown(`${String.raw`公式 $x^2$`}

\`\`\`text
${String.raw`$\angle A = 50^\circ$`}
\`\`\``)

  assert.match(html, /class="katex"/)
  assert.match(html, /<code class="language-text">\$\\angle A = 50\^\\circ\$\n<\/code>/)
})
