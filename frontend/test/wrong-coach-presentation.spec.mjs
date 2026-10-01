import test from 'node:test'
import assert from 'node:assert/strict'
import {flowingCoachText} from '../src/utils/wrongCoachPresentation.ts'

test('模型写出的段内换行和段间空行都保留',()=>{
 assert.equal(flowingCoachText('先观察中间项，\n再核对符号。\n\n所以选择 **A**。'),'先观察中间项，\n再核对符号。\n\n所以选择 **A**。')
})
test('几何证明的中文步骤分别成段并突出步骤标签',()=>{
 const source='第一步：先证平行四边形。\nAF 平行 BD。\n第二步：再证一个角是直角。\n第三步：得出结论。'
 assert.equal(flowingCoachText(source),'**第一步**：先证平行四边形。\nAF 平行 BD。\n\n**第二步**：再证一个角是直角。\n\n**第三步**：得出结论。')
})
test('已有加粗步骤保留加粗且单独换行',()=>{
 const source='**第一步：先证平行四边形。** 由条件得到。 **第二步：再证直角。** 得出结论。'
 assert.equal(flowingCoachText(source),'**第一步：先证平行四边形。** 由条件得到。\n\n**第二步：再证直角。** 得出结论。')
})
test('列表、代码、多行推导和独立选项保持结构',()=>{
 for(const value of ['1. 第一项\n2. 第二项','展开：\n\n$$\n\\begin{aligned}x&=1\\\\y&=2\\end{aligned}\n$$','```text\n第一步：\n$$x^2$$\n```','A. 选项一\n\nB. 选项二'])assert.equal(flowingCoachText(value),value)
})

// Exercise the same presentation + rendering pipeline as WrongQuestionCoach.
test('独立短公式与加框答案仍独立展示，句中公式保持行内', async()=>{
 const {renderRichMarkdown,renderStreamingMarkdown}=await import('../src/utils/richMarkdown.ts')
 const source=String.raw`平均数是 $\bar{x}$。

$$\bar{x}=4$$

最终答案：

\[\boxed{s^2=\frac{8}{3}}\]

> **重要结论：** 平移不改变方差。`
 assert.equal(flowingCoachText(source),source)
 for(const render of [renderRichMarkdown,renderStreamingMarkdown]){
  const html=render(flowingCoachText(source))
  assert.equal((html.match(/class="katex-display"/g)||[]).length,2)
  assert.match(html,/<p>平均数是 <span class="katex">/)
  assert.match(html,/<blockquote>\n<p><strong>重要结论：<\/strong>/)
  assert.doesNotMatch(html,/katex-error|XY_MATH_EXPRESSION_/)
 }
})
