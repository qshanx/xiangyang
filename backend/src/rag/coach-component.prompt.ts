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

const mapTable = `[xy1-size]: #xy '{"type":"table","style":"full_border","cols":[1]}'

| 项目 | 数值 |
| --- | --- |
| 示例 | 3 |

[xy1-size-end]: #xy`

const tableExample = `[xy1-size]: #xy '{"type":"table","style":"full_border","header":true}'

| 项目 | 数值 |
| --- | --- |
| 甲 | 5 |
| 乙 | 8 |

[xy1-size-end]: #xy`

const learningPair = `[xy1-pair]: #xy '{"type":"cards","kind":"contrast","layout":"compare"}'

**对象甲**：依据与例子。

---

**对象乙**：依据与例子。

[xy1-pair-end]: #xy`

const mistakePair = `[xy1-check]: #xy '{"type":"cards","kind":"mistake","layout":"compare"}'

**当前写法**：学生实际写出的关键一步。

---

**核对依据**：用原题说明问题，遵守本阶段的答案限制。

[xy1-check-end]: #xy`

const selection = (learning: boolean) => `按内容自主选择，学生无需指定格式。根据当前学习目标、可用证据和答案限制只选适合的形式，不解释排版决策。学生指定或拒绝的格式优先。专属教学、题卡、工具和答案披露限制始终优先。
简答、只要提示、一步引导：只用必要正文，不加组件。
多条同类数据要比较或做取舍：先给结论，用一个增强表格呈现证据。完整保留标签、数值和单位，校对排序。只强调关键格，不推断等级、满分、达标或错因。照下面的格式换掉正文，成对标记独占行，不用围栏：
${tableExample}
两个对象、两种做法或正误容易混淆：把关键依据和各自例子放在一组对照卡中，不再重复列同样的表。
${learning ? learningPair : mistakePair}
连续操作或推导用 list 的 items 有序列表，独立要点用 grouped 分组，有明确单根和从属关系用 tree。若用原生 Markdown 表达更清楚，保留标题、加粗或自然文字即可。`

const base = (purpose: PresentationPurpose) => `【${COACH_COMPONENT_VERSION} · 可选只读呈现】
${purpose === 'wrong-map' ? '仅在确有帮助时用。简单问题仍用短正文，普通对比优先 Markdown 表格，多个题型可分组。服从专属规则、原题结构和答案限制。' : selection(purpose.startsWith('learning-'))}
不得模拟业务操作、提交、保存或认定掌握。题卡、图示和工具沿用原协议，不能包入下列块或在块内中断调用工具。
详细批改可选全边框，长词汇表可选斑马纹，计划和独立知识点可分组。实际阶段可用文字标出，不能虚构进度。自行核算的成绩保留在文字与表格里，不冒充用户原始统计数据。
增强一段原生 Markdown 时按${purpose === 'wrong-map' ? '下' : '上'}例用独占行成对包围，空行保留，头内为单行严格 JSON。不要重复正文、用代码围栏或返回整篇 JSON。每条消息最多 12 块，不嵌套，id 为小写字母开头的 1–16 位小写字母数字串，不能重复。头行≤1024字符。
${purpose === 'wrong-map' ? mapTable + '\n' : ''}type 只选 table、list、cards、tree 或下文另列的类型。除 type 外仅限对应字段，均与 type 同层。块正文≤12000字符。表格只包一张，至多100行数据、16列。table.style 为 horizontal / full_border / striped / grouped，对应普通对比、批改明细、长记录、分类。border 可选 auto / outer / rows / all，显式边框优先。行列从0起，不计表头。grouped 必填 groups（从0开始严格递增的组首行数组）。可选 header 布尔、重点 rows / cols 索引数组、cells 为至多32对[行,列]。align 按每列给 left / center / right，数字宜右对齐。
list.style 为 grouped（外框与分隔）或 items（独立框），仅包一个有序或无序列表，≤80项、≤4层。
cards.kind 为 knowledge / formula / example / contrast / mistake / result，layout 为 stack / compare / grid。用空行间的 --- 分隔1至6张，两个对象 compare 仅两张。每张可用标题、段落、列表、公式和表格。
tree 只包一棵无序嵌套列表，单根、2至4层、≤24个纯文字节点，每个≤48字，同级不重名。`

// Put the optional display vocabulary before the longer teaching constraints.
// Keep the protected rules, message roles and the disabled path byte-for-byte.
export function withComponentRules(instructions: string, extra: string) {
  return extra ? extra.trimStart() + '\n\n' + instructions : instructions
}

const data = `type 另可选 metrics 或 chart。原始数据可核实时，按信息关系选择：少量指标与状态用 metrics，同单位大小用 bar，时间变化用 line，整体构成用 pie。不必等待学生点名。缺少匹配的范围、表头或连续数据行时保留普通表格或文字，不能补造来源。头内加 source，input 必须逐字复用学生本轮给出的范围、表头和连续数据行，example 只供明确示例。块内是四级标题“#### 用户提供 · 范围”或“#### 示例数据 · 范围”，空行后仅一张明文 Markdown 表格。禁止推测成绩或学习状态。标题和各单元格≤64字，单位≤8字。标签唯一，非负数≤1000000、小数≤4位，缺失用 —。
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
  const rules = base(plan.purpose)
  return '\n\n' + (basic ? rules : rules + '\n' + data)
}
