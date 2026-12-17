import type { CoachAgentBinding } from '../learning-core/coach-agent/coach-agent-capability'
import { COACH_COMPONENT_VERSION } from '../learning-core/public/v1/coach-agent-ui'
import type { PresentationPurpose } from './teaching-presentation-v1.prompt'
import { FUNDED_COACH_CHECK } from './teaching-presentation.prompt'

type Plan = { purpose: PresentationPurpose; componentVersion?: string; [FUNDED_COACH_CHECK]?: true }
type Model = { provider: string; modelCode: string }

export function componentRoute(model: Model, alias?: string | null) {
  return alias ? 'gateway:' + alias : 'direct:' + model.provider + ':' + model.modelCode
}

// A tool loop has one instruction snapshot. Only advertise the intersection of
// its already verified route bindings, including a possible in-loop fallback.
export function agentComponentRoutes(binding: CoachAgentBinding) {
  return [binding.primary, ...(binding.backup ? [binding.backup] : [])].map(({ capability: c }) =>
    ['agent', c.alias, c.actualModel, c.routeRevision].join(':'))
}

const learningSelection = `按本轮学习目的主动选择呈现，学生无需指定格式。遵守专属教学、阶段和答案限制，尊重学生明确的格式要求。简单判断、短追问直接用短正文。需要组织信息时，先用一句话点明关键，再选最合适的一种增强块，避免重复：
- 分不清两个概念、比较两种方法时，优先用下列双卡。在两张卡中分别写判断依据和对应例子，替换示例内容。
[xy1-pair]: #xy '{"type":"cards","kind":"contrast","layout":"compare"}'

**概念甲**：判断依据和例子。

---

**概念乙**：判断依据和例子。

[xy1-pair-end]: #xy
- 重点是比较多项数值、逐项归类或核对记录时，优先用下方增强 table，突出关键列，计算结果写明依据。学生给出零散数值也可整理成表，图表和指标仍须满足来源限制。
- 多步推导或操作需逐步说明时，用 {"type":"list","style":"items"} 包一个有序列表。仅在层级清晰的知识归纳中用 tree。
适合增强的内容按协议成对输出，不只写普通 Markdown。格式不适用时保留可读正文。`

const base = (learning: boolean) => `【${COACH_COMPONENT_VERSION} · 可选只读呈现】
${learning ? learningSelection : '仅在确有帮助时用。简单问题仍用短正文，普通对比优先 Markdown 表格，多个题型可分组。'}服从专属规则、原题结构和答案限制。不得模拟业务操作、提交、保存或认定掌握。题卡、图示和工具沿用原协议，不能包入下列块或在块内中断调用工具。
详细批改可选全边框，长词汇表可选斑马纹，计划和独立知识点可分组。实际阶段可用文字标出，不能虚构进度。自行核算的成绩保留在文字与表格里，不冒充用户原始统计数据。
增强一段原生 Markdown 时按下例用独占行成对包围，空行保留，头内为单行严格 JSON。不要重复正文、用代码围栏或返回整篇 JSON。每条消息最多 12 块，不嵌套，id 为小写字母开头的 1–16 位小写字母数字串，不能重复。头行≤1024字符。
[xy1-size]: #xy '{"type":"table","style":"full_border","cols":[1]}'

| 项目 | 数值 |
| --- | --- |
| 示例 | 3 |

[xy1-size-end]: #xy
type 只选 table、list、cards、tree 或下文另列的类型。除 type 外仅限对应字段，均与 type 同层。块正文≤12000字符。表格只包一张，至多100行数据、16列。table.style 为 horizontal / full_border / striped / grouped，对应普通对比、批改明细、长记录、分类。border 可选 auto / outer / rows / all，显式边框优先。行列从0起，不计表头。grouped 必填 groups（从0开始严格递增的组首行数组）。可选 header 布尔、重点 rows / cols 索引数组、cells 为至多32对[行,列]。align 按每列给 left / center / right，数字宜右对齐。
list.style 为 grouped（外框与分隔）或 items（独立框），仅包一个有序或无序列表，≤80项、≤4层。
cards.kind 为 knowledge / formula / example / contrast / mistake / result，layout 为 stack / compare / grid。用空行间的 --- 分隔1至6张，两个对象 compare 仅两张。每张可用标题、段落、列表、公式和表格。
tree 只包一棵无序嵌套列表，单根、2至4层、≤24个纯文字节点，每个≤48字，同级不重名。`

const data = `type 另可选 metrics 或 chart，数据区仅在下列来源可证实时使用。头内加 source，input 必须逐字复用学生本轮给出的范围、表头和连续数据行，example 只供明确示例。块内是四级标题“#### 用户提供 · 范围”或“#### 示例数据 · 范围”，空行后仅一张明文 Markdown 表格。禁止推测成绩或学习状态。标题和各单元格≤64字，单位≤8字。标签唯一，非负数≤1000000、小数≤4位，缺失用 —。
metrics 至多6行，项目名≤32字，表头依次是 项目|数值|总量|单位|说明|状态。状态限达标/有误/注意/正常/待确认。数值不大于有效总量，百分比≤100且总量填 —。总量为零不计算比例。
chart 的 kind 为 bar / line / pie。表头依次是 类别|数值|单位，至多16行，单位一致。line 首列改为时间，严格递增的整数、YYYY-MM 或 YYYY-MM-DD，同一格式。pie 至多6项，总量为正，百分比合计100。不满足时保留普通表格或文字。`

export function coachComponentFlag(coach: 'learning' | 'wrong') {
  return (coach === 'learning' ? process.env.STUDENT_COACH_COMPONENTS_V1_ENABLED : process.env.WRONG_COACH_COMPONENTS_V1_ENABLED) === 'true'
}

export function verifiedComponentRoutes() {
  return new Set((process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES || '').split(',').map(v => v.trim())
    .filter(key => /^(?:gateway:[^:,\s*]+|direct:[^:,\s*]+:[^,\s*]+|agent:[^:,\s*]+:[^,\s*]+:[a-f0-9]{64})$/.test(key)))
}

export function componentRules(plan: Plan | undefined, route: string | string[], guide = false): string {
  if (plan?.componentVersion !== COACH_COMPONENT_VERSION || plan.purpose === 'wrong-hint' || plan.purpose === 'wrong-practice') return ''
  const scoped = plan[FUNDED_COACH_CHECK]
  if (scoped && (route !== 'gateway:coach-deepseek' || !['learning-chat', 'wrong-guide'].includes(plan.purpose))) {
    throw new Error('Unavailable coach check route')
  }
  if (!scoped && !coachComponentFlag(plan.purpose.startsWith('learning-') ? 'learning' : 'wrong')) return ''
  const verified = verifiedComponentRoutes()
  const targets = Array.isArray(route) ? route : [route]
  if (!scoped && (!targets.length || !targets.every(key => verified.has(key)))) return ''
  const basic = guide || plan.purpose === 'wrong-map' || plan.purpose === 'wrong-guide'
  const rules = base(plan.purpose.startsWith('learning-'))
  return '\n\n' + (basic ? rules : rules + '\n' + data)
}
