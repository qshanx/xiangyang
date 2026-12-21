import { COACH_COMPONENT_VERSION, COACH_COMPONENTS_WITH_FIGURES } from '../learning-core/public/v1/coach-agent-ui'
import { composePresentation, type PresentationPurpose } from './teaching-presentation-v1.prompt'

/** Shared display contract; teaching flow and answer disclosure stay with each coach. */
export const TEACHING_PRESENTATION_RULES = `【教学回复排版】
- 每个段落围绕一个意思，段落之间空一行。较长讲解按关键步骤使用 Markdown 小标题或编号列表；简短反馈直接回答，不凑标题、不把整篇讲解挤成一段。
- 用 **加粗** 突出关键概念、关键条件和易错点，只加粗短语，不整段加粗。
- 句中的量和短关系用 $...$；关键公式、完整等式和推导即使较短，也可用 $$...$$ 独立展示，前后空一行。解释写在公式前后，不把一句话拆成多个公式块。
- 本轮允许给出最终答案时，数学最终答案用独立公式中的 \\boxed{...} 加框；文字最终结论或重要规律用 Markdown 引用块（> **结论：** ...）突出。只框必要结论，不把整段证明放进框里，也不重复同一答案。
- 排版不改变教学流程或答案披露规则：只给提示、等待学生作答时，不提前给出或加框答案。题卡协议中的公式仍按题卡规范使用行内公式。`

export const COACH_PRESENTATION_VERSION = '02c-v1'

// Only for internal, trusted templates. Never scan student history or source material.
export function wrongQuestionJsonInstruction(template: string) {
  return process.env.WRONG_COACH_PRESENTATION_V1_ENABLED === 'true'
    ? template.replace(TEACHING_PRESENTATION_RULES + '\n', '') : template
}

// Only student-visible callers opt in. Tool schemas and disclosure limits remain
// owned by the verified binding and the current teaching stage, respectively.
export function presentationPlan(purpose: PresentationPurpose, hintOnly = false, componentVersion?: string) {
  const enabled = purpose.startsWith('learning-')
    ? process.env.STUDENT_COACH_PRESENTATION_V1_ENABLED
    : process.env.WRONG_COACH_PRESENTATION_V1_ENABLED
  if (enabled !== 'true') return undefined
  return assemblePresentation(purpose, hintOnly, componentVersion)
}

// The restricted endpoint authorizes these two fixed turns independently of
// the normal rollout. Its marker cannot arrive in a JSON body or HTTP header.
export const FUNDED_COACH_CHECK = Symbol('funded-coach-check')
export function checkedPresentation(purpose: 'learning-chat' | 'wrong-guide') {
  return { ...assemblePresentation(purpose, false, COACH_COMPONENT_VERSION), [FUNDED_COACH_CHECK]: true as const }
}

function assemblePresentation(purpose: PresentationPurpose, hintOnly: boolean, componentVersion?: string) {
  const { modules, rules } = composePresentation(purpose, hintOnly)
  // The two coach renderers recognize only this attribute-free cell separator.
  const english = modules.includes('OUT-10')
    ? "\n\n英文只加粗核心词或语法结构，词间空格放在加粗标记外，普通解释不整段加粗。英文缩写写成 I'm、isn't，不拆开，引用保留原文。同格多组英汉搭配时，每组词组与对应释义放在一起，组间用无属性的 <br> 分行；这只是表格数据格的分隔符，不输出其他标签。"
    : ''
  return {
    purpose, version: COACH_PRESENTATION_VERSION,
    ...((componentVersion === COACH_COMPONENT_VERSION || componentVersion === COACH_COMPONENTS_WITH_FIGURES)
      && !hintOnly && purpose !== 'wrong-practice' && purpose !== 'wrong-hint' ? { componentVersion } : {}),
    protocol: purpose.endsWith('-agent') && !(purpose === 'wrong-agent' && hintOnly) ? 'verified-tools' : 'markdown-katex',
    modules, rules: rules + english,
  }
}
