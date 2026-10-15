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

test('英语规则对比保留表格、重点和段落；一句提示不补出模板', async()=>{
 const {renderRichMarkdown,renderStreamingMarkdown}=await import('../src/utils/richMarkdown.ts')
 const source='主语 **My brother and I** 是复数。\n\n| 主语 | be 动词 |\n| --- | --- |\n| I | am |\n| we / you / they | are |\n\n因此填 **are**。'
 assert.equal(flowingCoachText(source),source)
 for(const render of [renderRichMarkdown,renderStreamingMarkdown]){
  const html=render(flowingCoachText(source))
  assert.match(html,/<table>/)
  assert.match(html,/<th>主语<\/th>/)
  assert.match(html,/<td>we \/ you \/ they<\/td>/)
  assert.match(html,/<strong>My brother and I<\/strong>/)
  assert.doesNotMatch(html,/<h[1-6]>/)
  assert.equal(render(flowingCoachText('先观察中间项的符号。')),'<p>先观察中间项的符号。</p>\n')
 }
})

test('结构化讲解按实际标题渲染，模型HTML不能创建脚本或事件处理器', async()=>{
 const {renderRichMarkdown,renderStreamingMarkdown}=await import('../src/utils/richMarkdown.ts')
 const source='### 对应已知边角\n\n1. **AB=AC** 是已知条件。\n2. 使用相同夹角，比较两组三角形。\n\n<script>alert(1)</script><img src=x onerror=alert(1)>\n\n[下一步](javascript:alert(1))'
 assert.equal(flowingCoachText(source),source)
 for(const render of [renderRichMarkdown,renderStreamingMarkdown]){
  const html=render(flowingCoachText(source))
  assert.match(html,/<h3>对应已知边角<\/h3>/)
  assert.match(html,/<ol>/)
  assert.match(html,/<strong>AB=AC<\/strong>/)
  assert.doesNotMatch(html,/<script|<img|href="javascript:/)
 }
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
