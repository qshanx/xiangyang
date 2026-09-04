import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderRichInline, renderRichMarkdown } from '../src/utils/richMarkdown.ts'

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

test('AI 教练题卡用安全的行内 KaTeX 渲染题干和选项', () => {
  const html = renderRichInline('把 $x^2 + 12x + 36$ 分解因式，正确结果是 $\\left(x + 6\\right)^2$。')
  const text = visibleText(html)

  assert.match(html, /class="katex"/)
  assert.doesNotMatch(text, /\$|\^|\\left/)
  assert.doesNotMatch(html, /<p>/)
})
