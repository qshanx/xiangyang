import { createHash } from 'node:crypto'
import type { ChatCompletionPort } from '../../learning-core/ports/chat-completion.port'
import type {
  GuardianGuidance,
  GuardianGuidanceResult,
  GuardianGuidanceSafeInput,
} from '../public/v1'
import type { GuardianGuidanceCache, GuardianGuidanceCacheEntry } from './guardian-guidance-cache'

const PROMPT_VERSION = 'guardian-guidance-v1'
const MAX_FOCUS_LENGTH = 200
const MAX_SUPPORT_ACTION_LENGTH = 200
const MAX_SCRIPT_LENGTH = 300

type GuardianGuidanceConfig = {
  enabled: boolean
  modelAlias: string
}

type ParsedGuidance = Pick<GuardianGuidanceCacheEntry, 'focus' | 'supportAction' | 'communicationScript'>

export class GuardianGuidanceHandler implements GuardianGuidance {
  constructor(
    private readonly cache: GuardianGuidanceCache,
    private readonly chatCompletion: ChatCompletionPort,
    private readonly config: GuardianGuidanceConfig,
  ) {}

  async read(query: {
    guardianId: number
    learnerId: number
    safeInput: GuardianGuidanceSafeInput
  }): Promise<GuardianGuidanceResult> {
    if (!Number.isSafeInteger(query.guardianId) || query.guardianId <= 0 || !Number.isSafeInteger(query.learnerId) || query.learnerId <= 0) {
      throw new Error('invalid_guardian_guidance_identity')
    }
    const safeInput = this.normalizeSafeInput(query.safeInput)
    if (!this.config.enabled || !this.config.modelAlias.trim()) return { status: 'unavailable' }

    const inputVersion = this.inputVersion(safeInput)
    const identity = { guardianId: query.guardianId, learnerId: query.learnerId, inputVersion }
    const cached = await this.cache.find(identity)
    if (cached) return this.ready(cached)

    let guidance: ParsedGuidance
    try {
      const response = await this.chatCompletion.complete({
        modelAlias: this.config.modelAlias.trim(),
        messages: [
          {
            role: 'system',
            content: '你只生成家长学习支持建议。只输出严格 JSON，且只能有 focus、supportAction、communicationScript 三个键。focus 与 supportAction 是简短非空字符串；communicationScript 是简短字符串或 null。不要陈述学习事实、风险标签或自动任务。',
          },
          { role: 'user', content: JSON.stringify(safeInput) },
        ],
        maxTokens: 300,
        temperature: 0.2,
      })
      guidance = this.parse(response.content)
    } catch {
      return { status: 'unavailable' }
    }

    try {
      return this.ready(await this.cache.save({ ...identity, ...guidance }))
    } catch {
      const concurrent = await this.cache.find(identity).catch(() => null)
      return concurrent ? this.ready(concurrent) : { status: 'unavailable' }
    }
  }

  private ready(entry: GuardianGuidanceCacheEntry): GuardianGuidanceResult {
    return {
      status: 'ready',
      inputVersion: entry.inputVersion,
      focus: entry.focus,
      supportAction: entry.supportAction,
      communicationScript: entry.communicationScript,
    }
  }

  private inputVersion(safeInput: GuardianGuidanceSafeInput): string {
    return createHash('sha256')
      .update(JSON.stringify({ safeInput, promptVersion: PROMPT_VERSION, modelAlias: this.config.modelAlias.trim() }))
      .digest('hex')
  }

  private normalizeSafeInput(input: GuardianGuidanceSafeInput): GuardianGuidanceSafeInput {
    const counts = [input.pendingTasks, input.completedTasks, input.initialMasteryCount]
    if (counts.some(value => !Number.isSafeInteger(value) || value < 0)) throw new Error('invalid_safe_input')
    if (!Array.isArray(input.weakKnowledgePointNames)) throw new Error('invalid_safe_input')
    const weakKnowledgePointNames = input.weakKnowledgePointNames
      .slice(0, 3)
      .map(value => typeof value === 'string' ? value.trim() : '')
      .filter(Boolean)
    if (weakKnowledgePointNames.length !== input.weakKnowledgePointNames.slice(0, 3).length) throw new Error('invalid_safe_input')
    return { ...input, weakKnowledgePointNames }
  }

  private parse(content: string): ParsedGuidance {
    const decoded: unknown = JSON.parse(content)
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) throw new Error('invalid_guidance')
    const record = decoded as Record<string, unknown>
    const keys = Object.keys(record).sort()
    if (keys.length !== 3 || keys.join(',') !== 'communicationScript,focus,supportAction') throw new Error('invalid_guidance')
    if (!this.shortText(record.focus, MAX_FOCUS_LENGTH) || !this.shortText(record.supportAction, MAX_SUPPORT_ACTION_LENGTH)) {
      throw new Error('invalid_guidance')
    }
    if (record.communicationScript !== null && !this.shortText(record.communicationScript, MAX_SCRIPT_LENGTH)) {
      throw new Error('invalid_guidance')
    }
    return {
      focus: record.focus.trim(),
      supportAction: record.supportAction.trim(),
      communicationScript: record.communicationScript === null ? null : record.communicationScript.trim(),
    }
  }

  private shortText(value: unknown, maxLength: number): value is string {
    return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength
  }
}
