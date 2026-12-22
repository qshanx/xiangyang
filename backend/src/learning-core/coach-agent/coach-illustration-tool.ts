import { readSceneArguments } from './diagram/coachScene'
import { COACH_LINKED_SCENE_TOOL } from './coach-agent-tools'

// This catalogue is the entire outbound vocabulary. No student text, images,
// lesson content, callback URLs or chat identifiers cross the provider boundary.
const subjectsByName = {
  observation_wheel: '公园里竖直的摩天轮和地面，远处有树，完整轮廓，斜侧视图',
  hinged_rods: '桌面上两根用一颗铆钉连接的木条，铆钉在两根木条各自的一个端点，木条张开',
  clock: '墙面上一个用小圆点表示刻度的指针式时钟',
  sliding_window: '房间里半开的水平推拉窗，清晰展现窗框与滑轨',
  river: '山间河流从山坡流入湖泊，岸边有树木',
  garden: '一株幼苗从松软的土中长出，叶片朝向阳光',
  street: '白天路边安静的公交车站和一辆停靠的公交车，侧面远景',
  night_sky: '有月亮和星星的夜空，地平线和远处小山',
}
const stylesByName = { daylight: '自然照片风格', story: '清晰的水彩绘本', simple: '干净的扁平科普插画' }
const subjects = Object.keys(subjectsByName)
const styles = Object.keys(stylesByName)
export type IllustrationChoice = { subject: keyof typeof subjectsByName; style: keyof typeof stylesByName }

export function illustrationPrompt(choice: IllustrationChoice) {
  if (!choice || Object.keys(choice).length !== 2 || typeof choice.subject !== 'string' ||
      typeof choice.style !== 'string' || !subjects.includes(choice.subject) || !styles.includes(choice.style)) return
  return stylesByName[choice.style] + '。' + subjectsByName[choice.subject] + '。情境用图，背景简洁。不要人物、标注、文字、公式、数字、徽标、水印或图表。'
}

export const COACH_ILLUSTRATION_TOOL = {
  name: 'illustrate_context',
  description: '只有生活情境或外观有助于理解时选用。插图是非精确背景，不能作题图、读数、推导、证明、答案或判分依据。先写脱离图片也能读懂的讲解。可从生活情境过渡到精确的可操作模型。学生不想看图、只求提示、正在作答或已要求停止时不用。',
  parameters: {
    type: 'object', additionalProperties: false, required: ['subject', 'style', 'explanation'],
    properties: {
      subject: { type: 'string', enum: subjects, description: '仅选相关情境，依次为摩天轮、铰接木条、指针钟、推拉窗、河流、植物、公交站、夜空。没有匹配项时改用其他教学方式。' },
      style: { type: 'string', enum: styles, description: '自然写实、绘本或简洁插画' },
      explanation: COACH_LINKED_SCENE_TOOL.parameters.properties.explanation,
      construction: { ...COACH_LINKED_SCENE_TOOL.parameters.properties.construction, description: '可选。仅铰接木条可同时传入两段定长构造。' },
      motion: { ...COACH_LINKED_SCENE_TOOL.parameters.properties.motion, description: '可选。仅摩天轮可同时演示竖直匀速圆周运动，从最低点起一圈。默认按周期和半径计。' },
      scale: COACH_LINKED_SCENE_TOOL.parameters.properties.scale,
      observation: { type: 'string', description: '联动运动图必填。说明学生可以改变和观察什么。' },
    },
  },
}

export function illustrationReply(raw: string): { content: string; illustration?: IllustrationChoice } | undefined {
  const args = readSceneArguments(raw, '')
  if (!args || typeof args.explanation !== 'string' || !args.explanation.trim() || args.explanation.length > 8000) return
  const { subject, style, explanation, ...rest } = args
  if (typeof subject !== 'string' || !subjects.some(x => x === subject) ||
      typeof style !== 'string' || !styles.some(x => x === style)) return { content: explanation }
  const illustration = { subject, style } as IllustrationChoice
  if (!Object.keys(rest).length) return { content: explanation, illustration }
  // A contextual illustration cannot be used to vouch for arbitrary geometry.
  const wheel = subject === 'observation_wheel' && 'motion' in rest &&
    Object.keys(rest).every(k => ['motion', 'observation', 'scale'].includes(k))
  const rods = subject === 'hinged_rods' && 'construction' in rest &&
    Object.keys(rest).every(k => k === 'construction' || k === 'observation')
  if (wheel || rods) {
    const content = COACH_LINKED_SCENE_TOOL.render(JSON.stringify({ ...rest, explanation }), '')
    if (content?.includes('[xy1-scene-inline]')) return { content, illustration }
  }
  return { content: explanation + '\n\n图示条件无法核对，未显示这一幅图。' }
}

// This changes neither the teacher's lesson state nor the set of tools. The
// model reads the exchange, not a substring or a classifier on the student text.
export const ADAPT_EXPLANATION = '沿用对话目标和当前教学阶段。结合前一轮学生的尝试和这次反馈，判断卡在概念、条件还是某一步。仍困惑时换一个小例子或可验证的视角，不重复原话；愿意尝试时只给当前可操作的一步并等待。已理解就简短收束，不因一句反馈认定掌握或自动出题。明确结束就停止。不要改变作答和判分规则，也不要假定学生看过尚未加载的插图。'
