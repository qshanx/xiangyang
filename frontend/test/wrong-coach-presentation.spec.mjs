import test from 'node:test'
import assert from 'node:assert/strict'
import {flowingCoachText} from '../src/utils/wrongCoachPresentation.ts'
test('截图的一句话总结将短公式和连续解释合为自然段',()=>{
 const source='## 8. 一句话总结\n\n$$\nx^2-6x+9\n$$\n\n是完全平方式：$x^2-2x3+3^2$\n\n所以：$x^2-6x+9=(x-3)^2$\n\n正确选项是：A'
 assert.equal(flowingCoachText(source),'## 8. 一句话总结\n\n$x^2-6x+9$ 是完全平方式：$x^2-2x3+3^2$ 所以：$x^2-6x+9=(x-3)^2$ 正确选项是：A')
})
test('同一小节的 A/B 解释连续显示，章节仍分开',()=>{
 assert.equal(flowingCoachText('如果选 A：$(x-3)^2$\n\n展开：$x^2-6x+9$\n\n所以 A 正确。\n\n## 下一节\n\n继续。'),'如果选 A：$(x-3)^2$ 展开：$x^2-6x+9$ 所以 A 正确。\n\n## 下一节\n\n继续。')
})
test('列表、代码、多行推导和独立选项保持结构',()=>{
 for(const value of ['1. 第一项\n2. 第二项','展开：\n\n$$\n\\begin{aligned}x&=1\\\\y&=2\\end{aligned}\n$$','```text\n展开：\n$$x^2$$\n```','A. 选项一\n\nB. 选项二'])assert.equal(flowingCoachText(value),value)
})
