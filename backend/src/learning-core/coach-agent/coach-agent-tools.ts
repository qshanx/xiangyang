import { coachUiInputSchema, decodeCoachUiInput } from '../public/v1/coach-agent-ui'
import type { CoachAgentTool } from './coach-agent-runner'

export const COACH_UI_TOOL: CoachAgentTool = {
  name: 'present_learning_ui',
  description: '在确实有助理解时呈现选择、填空、流程、步骤或数学图形，可组合。不要复述已经呈现的内容。诊断选择没有标准答案，不把证明或开放题改成选择题。含待答卡时本轮结束，学生仍可自由提问。结果只表示已保存排入输出，不表示学生看见或回答。',
  parameters: coachUiInputSchema, decode: decodeCoachUiInput,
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
