import { ServiceUnavailableException } from '@nestjs/common'
import { ModelCompletionError } from '../rag/llm.service'
import { CoachAgentError } from '../learning-core/coach-agent/coach-agent-runner'
import { ChatCompletionError } from '../learning-core/ports/chat-completion.port'

// Only fixed field/rule codes leave validation. Never include payload values,
// student text, provider text, or arbitrary exception messages in diagnostics.
export const DIALOGUE_VALIDATION_HINTS = {
  'json.invalid': '回复必须是完整合法 JSON。',
  'payload.invalid': '回复未通过当前练习协议校验。',
  'decision.invalid': 'decision 必须为 ask、explain 或 finish。',
  'hintProvided.invalid': 'hintProvided 必须是布尔值。',
  'target.invalid_text': 'target 必须是非空文本且不超过500字。',
  'reply.invalid_text': 'reply 必须是非空文本且不超过6000字。',
  'reason.invalid_text': 'reason 必须是非空文本且不超过1500字。',
  'assessment.current_missing': '没有当前练习题，不能凭空评估。',
  'assessment.current_closed': '当前题已关闭，不能重复评估。',
  'assessment.verdict.invalid': 'assessment.verdict 必须为 correct、incorrect 或 unclear。',
  'assessment.unclear.explain_required': 'unclear 评估必须 decision=explain、question=null，保留当前题供补充作答，不能换题或结束。',
  'assessment.quote.invalid_text': 'assessment.quote 必须是非空文本且不超过4000字。',
  'assessment.quote.not_student_answer': 'assessment.quote 必须逐字摘自本次学生作答。',
  'assessment.quantity.inconsistent': '重新独立求解并换成学生所用单位，在 expectedInAnswerUnit 写出该量值。quote 完整引用原答，量值不同不能判 correct，不能可靠核对时判 unclear。',
  'assessment.feedback.invalid_text': 'assessment.feedback 必须是非空文本且不超过6000字。',
  'question.missing': 'decision=ask 必须给出完整 question。',
  'question.current_assessment_required': '当前题尚未关闭，出新题前必须给出当前作答的评估。',
  'question.responseMode.invalid': 'question.responseMode 必须为 choice、judgment 或 open。',
  'question.type_mode.mismatch': 'questionType 与 responseMode 必须一致：single_choice/multiple_choice 使用 choice，true_false 使用 judgment，fill_blank 使用 open；显式 multiple 标记必须与单选/多选题型一致。',
  'question.prompt.invalid_text': 'question.prompt 必须是非空文本且不超过6000字。',
  'question.answer.invalid_text': 'question.answer 必须是非空参考答案且不超过6000字。',
  'question.answer.inconsistent': '题面计算结果与填空参考答案不一致，请重新核对题目和答案。',
  'question.rubric.invalid_text': 'question.rubric 必须是非空判定依据且不超过6000字。',
  'question.options.invalid': '选择或判断题 options 必须含2至26项。',
  'question.options.label.invalid_text': '每项选项 label 必须是非空文本且不超过8字。',
  'question.options.content.invalid_text': '每项选项 content 必须是非空文本且不超过2000字。',
  'question.options.duplicate_label': '选项 label 不能重复。',
  'question.options.correctness_not_unique': '独立核对未确认题目具有明确答案并与参考答案一致。丢弃未通过核对的题面和选项，保留学习目标和题型，重新出一道题并核对每项真假。',
  'question.rotation.translation_contradiction': '题面以旋转为条件，但两组对应点的位移相同且不为零，对应的变换是平移，不存在满足全部条件的旋转中心。保留知识目标，重新设计条件自洽的题：绕明确的中心、方向和角度旋转并核对每组对应点，或改用平移表述重新提问，不能混合两种变换。',
  'question.options.duplicate_content': '单选题选项内容重复或等价。保留题干与条件，重新核对全部选项，只保留一个真正正确的选项，其余设计为不同且错误的干扰项，并更新 answer 与 rubric。',
  'question.answer.invalid_labels': 'answer 仅填写已有选项标签，多选用英文逗号分隔，不得重复标签，单选仅一个标签。',
  'finish.assessment_required': 'finish 必须有当前题正确作答评估，不能仅凭确认理解结束。',
  'start_practice.question_required': '开始练习需要一道完整新题，decision=ask、question 非空、assessment=null，不能只返回讲解。',
  'replace_without_assessment.question_required': '换题必须 decision=ask、question 为完整新题、assessment=null，不能只返回讲解或评估旧题。',
  'question.responseMode.open_required': '已有一道独立答对，下一题必须使用开放作答 responseMode=open，不能用选择或判断题。',
  'question.responseMode.selected_required': '新题必须遵守本轮系统题卡要求（明确指定单空时保留指定题干、唯一空位及理由与配图约束）：single_choice 使用 questionType=single_choice、responseMode=choice、multiple=false 和完整选项；fill_blank 使用 questionType=fill_blank、responseMode=open、multiple=false、options=[] 和明确blanks。',
  'question.prompt.duplicate': '新题与历史完整题目重复，重新设计同知识目标的新条件和提问；选择题比较题干及选项内容，不能仅改标签、重排同一组选项或修改参考答案/判据。',
  'question.diagram.invalid': '练习图形无效，检查坐标、点线引用和图形协议。',
  'question.diagram.required': '练习缺少必要图形，补齐有效图形或重新设计条件完整、不依赖图形的题目。',
  'question.diagram.relations_invalid': '练习图形与条件不一致，检查平行、等长和中点关系。',
  'question.rotation.initial_orientation_required': '三角板的旋转角应唯一。写清初始射线相对有向基准线的方位，并给出旋转后的射线方向，仅给共线不足。也可附上明确初始与终止射线的题图，或换一道文字条件完整的同考点题。',
  'question.rotation.segment_overlap_contradiction': '旋转保持线段长度，两条不等长的线段不能完全重合。请重新出一道条件自洽的题。如果只要求方向一致，明确使用射线表述，再核对全部选项和答案。',
  'question.geometry.square_adjacent_arcs_contradiction': '相邻顶点为圆心、正方形边长为半径时，在正方形内两条四分之一圆弧只有一个交点，不能仅靠两弧封闭区域。围绕相同考点重新出条件完整的单选题，明确闭合区域所用的边界，并重新核对选项。',
  'question.rotation.right_vertex_contradiction': '给定的直角顶点在该三角形中必须为 90°。重新出一道同考点、同题型且条件自洽的旋转题，逐项核对选项和参考答案。',
  'question.rotation.angle_position_required': '题面未限定相关射线在所求角的内部还是外部，所求角有两个成立值。补足射线的相对位置或给出与题面一致的题图，再核对选项与参考答案。',
  'math.unclosed': '练习公式不完整，补齐数学定界符。',
} as const

export type DialogueValidationReason = keyof typeof DIALOGUE_VALIDATION_HINTS
export type DialogueValidationDiagnostic = { initial: DialogueValidationReason; repair: DialogueValidationReason }

export class WrongQuestionDialogueValidationError extends ServiceUnavailableException {
  constructor(readonly validationReason: DialogueValidationReason, message = '这次练习回复不完整，你的回答已保留，请重试。') {
    super(message)
  }
}

export function dialogueValidationReason(error: unknown, parsed: boolean): DialogueValidationReason {
  if (!parsed) return 'json.invalid'
  return error instanceof WrongQuestionDialogueValidationError && Object.prototype.hasOwnProperty.call(DIALOGUE_VALIDATION_HINTS, error.validationReason)
    ? error.validationReason : 'payload.invalid'
}

export class WrongQuestionAnalysisUnavailableError extends ServiceUnavailableException {
  constructor(
    message: string,
    readonly failure = 'invalid_response',
    readonly upstreamStatus?: number,
    readonly responseFormat?: ModelCompletionError['responseFormat'],
    readonly modelDiagnostic?: { modelId: number; endpointKind: 'chat_completions' | 'other'; htmlCategory?: ModelCompletionError['htmlCategory'] },
    readonly validationDiagnostic?: DialogueValidationDiagnostic,
  ) {
    super({
      code: 'wrong_question_ai_unavailable',
      message,
      errors: { failure, ...(upstreamStatus !== undefined ? { upstreamStatus } : {}), ...(responseFormat ? { responseFormat } : {}), ...(modelDiagnostic ? { modelDiagnostic } : {}), ...(validationDiagnostic ? { validationDiagnostic } : {}) },
    })
  }
}

/** One decision shared by structured requests and streams; domain repair stays with teaching. */
export function canTryNextWrongQuestionModel(error: unknown, content = '', signal?: AbortSignal): boolean {
  if (content || signal?.aborted || !(error instanceof WrongQuestionAnalysisUnavailableError)) return false
  if (error.upstreamStatus === 401 || error.upstreamStatus === 403) return false
  if (error.failure === 'upstream_http' || error.failure === 'upstream_rejected') {
    return error.upstreamStatus === 429 || (error.upstreamStatus !== undefined && error.upstreamStatus >= 500)
  }
  return ['model_unconfigured', 'model_not_available', 'timeout', 'first_content_timeout', 'upstream_timeout',
    'upstream_unavailable', 'gateway_request_failed', 'connection_or_response'].includes(error.failure)
}

export function wrongQuestionRequestError(error: unknown): WrongQuestionAnalysisUnavailableError {
  if (error instanceof WrongQuestionAnalysisUnavailableError) return error
  const failure = error instanceof ChatCompletionError || error instanceof CoachAgentError ? error.code
    : error instanceof ModelCompletionError ? error.failure
    : error instanceof SyntaxError ? 'invalid_provider_response'
    : error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name) ? 'timeout'
    : error instanceof TypeError ? 'connection_or_response' : 'request_failed'
  return new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用，请稍后重试。', failure,
    error instanceof ChatCompletionError ? error.status : error instanceof ModelCompletionError ? error.upstreamStatus : undefined,
    error instanceof ModelCompletionError ? error.responseFormat : undefined)
}
