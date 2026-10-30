import { coachUiInputSchema, decodeCoachUiInput, type CoachUiInput } from '../public/v1/coach-agent-ui'
import type { CoachAgentTool } from './coach-agent-runner'
import { geometryDiagramError } from './diagram/geometryDiagram'
import { validateMathDiagram } from './diagram/mathDiagram'

export const COACH_UI_TOOL: CoachAgentTool = {
  name: 'present_learning_ui',
  description: '在确实有助理解时呈现选择、填空、流程、步骤或数学图形，可组合。几何图使用 math 块、format=geometry，source 是逐行几何语句，不是 JSON：例如 A=point(0,3)\nB=point(0,0)\nC=point(4,0)\nAB=line(A,B)\nBC=line(B,C)\nCA=line(C,A)\nmark(right,A,B,C)。mark 的第二个点是直角顶点；图中须用 T1=text(-0.5,1.5,"3")、T2=text(2,-0.5,"4") 标注题目已给的边长，每条文字使用不同变量名，顶点名称会自动显示。箱线图使用 math 块、format=math-diagram，source 为 JSON 字符串 {"kind":"box-plot","groups":[{"label":"组名","values":[最小值,Q1,中位数,Q3,最大值]}]}；可放一或两组，五数按顺序且须为最小值和最大值。只使用题目已给或可靠算出的数值，遵循题目规定的四分位方法。不要复述已经呈现的内容。诊断选择没有标准答案，不把证明或开放题改成选择题。含待答卡时本轮结束，学生仍可自由提问。结果只表示已保存排入输出，不表示学生看见或回答。',
  parameters: coachUiInputSchema, decode: decodeCoachUiInput,
  validate(value) {
    for (const block of (value as CoachUiInput).blocks) {
      if (block.type !== 'math') continue
      const message = block.format === 'geometry' && block.source.trimStart().startsWith('{')
        ? 'geometry 的 source 必须是逐行几何语句，不能是 JSON。请按工具示例用 point、line 和 mark 重新调用，并用 text 标注题目已给出的边长。'
        : block.format === 'geometry' ? geometryDiagramError(block.source) : validateMathDiagram(block.source) ? null : '图形数据无法绘制。检查 JSON 格式、坐标范围和图形元素；修正后重新调用。'
      if (message) return { error: 'invalid_diagram', blockId: block.id, format: block.format, message }
    }
    return null
  },
}
export const COACH_SEARCH_TOOL: CoachAgentTool = {
  name: 'search_learning_material', description: '按问题查询当前会话已经授权的教材。没有结果时如实说明，不编造来源。',
  parameters: { type: 'object', properties: { query: { type: 'string', minLength: 1, maxLength: 1000 } }, required: ['query'], additionalProperties: false },
  decode(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1) return null
    const query = (value as { query?: unknown }).query
    return typeof query === 'string' && query.trim() && query.length <= 1000 ? { query: query.trim() } : null
  },
}
