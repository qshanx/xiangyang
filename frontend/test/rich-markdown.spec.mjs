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

test('原题保留印刷编号和跳号，普通讲解继续使用 Markdown 列表', () => {
  const source = '根据要求完成小题。\n\n1. My sister ____ yesterday.\n3. We **saw** them.\n\n07) 求 $x^2$。'
  const original = renderRichMarkdown(source, false, { preserveQuestionNumbers: true })

  assert.match(original, /<li>1\. My sister ____ yesterday\.<\/li>/)
  assert.match(original, /<li>3\. We <strong>saw<\/strong> them\.<\/li>/)
  assert.match(original, /<li>07\) 求 <span class="katex"/)
  assert.equal(renderRichMarkdown('只有一道题。', false, { preserveQuestionNumbers: true }), '<p>只有一道题。</p>\n')
  assert.match(renderRichMarkdown(source), /<ol>\n<li>My sister/)
})

test('AI 富内容渲染保留代码块中的 LaTeX 示例', () => {
  const html = renderRichMarkdown(`${String.raw`公式 $x^2$`}

\`\`\`text
${String.raw`$\angle A = 50^\circ$`}
\`\`\``)

  assert.match(html, /class="katex"/)
  assert.match(html, /<code class="language-text">\$\\angle A = 50\^\\circ\$\n<\/code>/)
})

test('变式判分反馈中的裸根式可读，保留不等号和代码示例', () => {
  const feedback = '因为 25<30<36，所以 \\sqrt{25}<\\sqrt{30}<\\sqrt{36}，即 5<\\sqrt{30}<6。得到 7<\\sqrt{30}+2<8。'
  const html = renderRichMarkdown(feedback)
  const text = visibleText(html)
  assert.equal((html.match(/class="katex"/g) || []).length, 5)
  assert.match(text, /7&lt;.*30.*\+2&lt;8/)
  assert.doesNotMatch(text, /\\sqrt|XY_MATH_EXPRESSION_/)
  assert.match(renderRichMarkdown('写法：`\\sqrt{30}`'), /<code>\\sqrt\{30\}<\/code>/)
})

test('AI 教练题卡用安全的行内 KaTeX 渲染题干和选项', () => {
  const html = renderRichInline('把 $x^2 + 12x + 36$ 分解因式，正确结果是 $\\left(x + 6\\right)^2$。')
  const text = visibleText(html)

  assert.match(html, /class="katex"/)
  assert.doesNotMatch(text, /\$|\^|\\left/)
  assert.doesNotMatch(html, /<p>/)
})

test('历史错题中的裸幂统一渲染，代码示例保持原样', () => {
  const html = renderRichMarkdown('9=3^2，选择 (x-3)^2，不是 (x+3)^2。`x^2`');
  assert.equal((html.match(/class="katex"/g) || []).length, 3);
  assert.match(html, /<code>x\^2<\/code>/);
});

test('流式半个公式暂不显示源码，定界符闭合后才排版', async () => {
  const { renderStreamingMarkdown } = await import('../src/utils/richMarkdown.ts')
  for (const incomplete of ['已知 $x^', '已知 $$x^2=', String.raw`已知 \(x^2`, String.raw`已知 \[x^2`]) {
    assert.equal(visibleText(renderStreamingMarkdown(incomplete)).trim(), '已知')
  }
  assert.match(renderStreamingMarkdown('已知 $x^2$'), /class="katex"/)
  assert.match(renderStreamingMarkdown('代码 `x^2`'), /<code>x\^2<\/code>/)
})

test('多位和负指数完整进入上标，不改变数学含义', () => {
  const html = renderRichMarkdown('x^12 与 10^-3')
  assert.match(html, /<annotation encoding="application\/x-tex">x\^\{12\}<\/annotation>/)
  assert.match(html, /<annotation encoding="application\/x-tex">10\^\{-3\}<\/annotation>/)
})

test('超过十个公式混排时正文公式不被块级公式前缀替换', async () => {
  const { renderStreamingMarkdown } = await import('../src/utils/richMarkdown.ts')
  const source = '首项 $x^2$ 是 x 的平方。\n\n' +
    Array.from({ length: 12 }, (_, i) => `$$a=${i}$$`).join('\n\n')
  for (const render of [renderRichMarkdown, renderStreamingMarkdown]) {
    const html = render(source)
    const formulas = [...html.matchAll(/<annotation encoding="application\/x-tex">([^<]*)<\/annotation>/g)].map(match => match[1])
    assert.deepEqual(formulas, ['x^2', ...Array.from({ length: 12 }, (_, i) => `a=${i}`)])
    assert.doesNotMatch(html, /XY_MATH_EXPRESSION_/)
    assert.match(html, /<p>首项 <span class="katex">/)
    assert.match(html, /<\/span> 是 x 的平方。<\/p>/)
  }
})
