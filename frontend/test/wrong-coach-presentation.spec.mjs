import test from 'node:test'
import assert from 'node:assert/strict'
import {flowingCoachText} from '../src/utils/wrongCoachPresentation.ts'

test('普通段落内连贯显示，段落之间保留换行',()=>{
 assert.equal(flowingCoachText('先观察中间项，\n再核对符号。\n\n所以选择 **A**。'),'先观察中间项， 再核对符号。\n\n所以选择 **A**。')
})
test('几何证明的中文步骤分别成段并突出步骤标签',()=>{
 const source='第一步：先证平行四边形。\nAF 平行 BD。\n第二步：再证一个角是直角。\n第三步：得出结论。'
 assert.equal(flowingCoachText(source),'**第一步**：先证平行四边形。 AF 平行 BD。\n\n**第二步**：再证一个角是直角。\n\n**第三步**：得出结论。')
})
test('已有加粗步骤保留加粗且单独换行',()=>{
 const source='**第一步：先证平行四边形。** 由条件得到。 **第二步：再证直角。** 得出结论。'
 assert.equal(flowingCoachText(source),'**第一步：先证平行四边形。** 由条件得到。\n\n**第二步：再证直角。** 得出结论。')
})
test('列表、代码、多行推导和独立选项保持结构',()=>{
 for(const value of ['1. 第一项\n2. 第二项','展开：\n\n$$\n\\begin{aligned}x&=1\\\\y&=2\\end{aligned}\n$$','```text\n第一步：\n$$x^2$$\n```','A. 选项一\n\nB. 选项二'])assert.equal(flowingCoachText(value),value)
})
