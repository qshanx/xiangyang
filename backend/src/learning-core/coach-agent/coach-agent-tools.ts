import { coachUiInputSchema, decodeCoachUiInput, type CoachUiInput } from '../public/v1/coach-agent-ui'
import { sceneAnswer } from './diagram/coachScene'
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

// A complete illustrated reply is rendered locally. It has no learner-state
// side effects, no tool receipt and no follow-up completion.
export const COACH_SCENE_TOOL = {
  instruction: `【电脑端交互绘图工具 scene-v1】
本轮可选 draw_interactive_scene，直接给出能拖动的图文解释。先判断学生需要看清什么。若改变一个量、比较两个位置或观察全过程能直观解决疑惑，优先用这个工具让学生动手验证，不必等学生提出画图。空间位置与对应数值需要一起看时，用同一个变量联动两个视图。简单事实、只要提示、拒绝图示、待作答或不能准确表达时直接用文字。教学阶段和答案限制优先。
上文 present_learning_ui 的绘图约定只针对静态图与题卡。交互讲解单独调用以上工具，说明和观察建议一次给全，不与题卡、静态图或其他工具同时调用；不要在正文里输出图形代码。`,
  name: 'draw_interactive_scene',
  description: '用可拖动、可播放的图文回答帮助学生自己看清变化、对应关系或轨迹。选择最合适的图元和视图。只调用一次，说明和观察建议都放在参数里，本轮直接结束。静态题图和待答练习仍走原教学工具。',
  parameters: {
    type: 'object', additionalProperties: false, required: ['explanation', 'title', 'param', 'views', 'observation'],
    properties: {
      explanation: { type: 'string', description: '先直接解释问题，即使没有图也能独立读懂。示例数值先说明假设。' },
      title: { type: 'string', maxLength: 40, description: '简短图题，不带排版标记' },
      param: { type: 'array', minItems: 5, maxItems: 5, items: { type: ['string', 'number'] },
        description: '共用一个滑块，按顺序填 [变量名,数值下限,数值上限,初值,短标签]，如 ["t",0,4,1,"时间（秒）"]。变量名用英文字母。' },
      let: { type: 'object', description: '按依赖顺序定义可复用的量，如 {"s":"t*t"}。只引用参数、pi 或已定义的变量。算式只用 + - * / ^ ( ) 和 sin cos abs sqrt，角用弧度；乘号必须写 *，不写等号、脚本或 LaTeX。',
        additionalProperties: { type: ['string', 'number'] } },
      views: { type: 'array', minItems: 1, maxItems: 2, description: '一至两个联动视图，总计至多16个图元。多个视图使用相同变量，先核对位置、单位和文字。',
        items: { type: 'object', additionalProperties: false, required: ['marks'], properties: {
          axes: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string', maxLength: 20 },
            description: '数量关系用 [横轴名,纵轴名]；等比例空间位置图省略此字段。' },
          marks: { type: 'array', minItems: 1, maxItems: 16, items: { type: 'array', items: { type: ['string', 'number'] } },
            description: '每项为一个数组。用 ["plot",纵坐标] 画参数到输出的完整曲线和动点；["trace",横,纵] 画平面轨迹和动点；["line",横1,纵1,横2,纵2]、["arrow",横1,纵1,横2,纵2]、["circle",圆心横,圆心纵,半径]、["point",横,纵,"短名称"]、["text",横,纵,"短文字"]。坐标为数字或算式字符串。' },
        } } },
      observation: { type: 'string', description: '图下的一句话，指出拖动时可以观察什么。' },
    },
  },
  render: sceneAnswer,
}
