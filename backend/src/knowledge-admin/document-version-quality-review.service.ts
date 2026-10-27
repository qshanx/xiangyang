import { ConflictException, Inject, Injectable } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CHAT_COMPLETION_PORT, type ChatCompletionPort } from '../learning-core/ports/chat-completion.port'
import { readTextbookBlockSourceMetadata } from '../blockify/blockify.types'

export type DocumentVersionQualityReviewResult = {
  status: 'approved' | 'rejected'
  modelAlias: string
  policyVersion: string
  failureCode?: string
}

export const DOCUMENT_VERSION_QUALITY_POLICY_VERSION = 'textbook-semantic-quality/v2'

/**
 * Owns the semantic gate for a version candidate.  It sends a bounded sample
 * through the configured Gateway and persists references plus judgement, not
 * a second copy of textbook text.
 */
@Injectable()
export class DocumentVersionQualityReviewService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(CHAT_COMPLETION_PORT) private readonly chat: ChatCompletionPort,
  ) {}

  async review(versionRef: string, scopedModelAlias?: string): Promise<DocumentVersionQualityReviewResult> {
    const modelAlias = String(scopedModelAlias || process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS || '').trim()
    if (!modelAlias) throw new ConflictException('DOCUMENT_VERSION_QUALITY_MODEL_ALIAS_REQUIRED')

    const version = await (this.prisma as any).knowledgeDocumentVersion.findUnique({
      where: { versionRef },
      include: {
        qualityReview: true,
        blocks: {
          where: { isRagEligible: true },
          orderBy: { blockIndex: 'asc' },
          select: { blockRef: true, blockIndex: true, blockType: true, content: true, source: true },
        },
      },
    })
    if (!version || version.status !== 'building') throw new ConflictException('版本质量复核候选不可用')
    if (version.qualityReview) {
      return {
        status: version.qualityReview.status,
        modelAlias: version.qualityReview.modelAlias,
        policyVersion: version.qualityReview.policyVersion,
        ...(version.qualityReview.failureCode ? { failureCode: version.qualityReview.failureCode } : {}),
      }
    }
    if (version.blocks.length === 0) throw new ConflictException('QUALITY_REVIEW_NO_BLOCKS')

    const samples = selectSamples(version.blocks)
    if (samples.some(sample => sample.kind === 'ai_derived_summary' && !sample.groundingText)) {
      throw new ConflictException('QUALITY_REVIEW_AI_GROUNDING_MISSING')
    }
    let judgement: { approved?: unknown; lowConfidence?: unknown; failureCode?: unknown; reasons?: unknown }
    try {
      const reply = await this.chat.complete({
        modelAlias,
        temperature: 0,
        maxTokens: 600,
        messages: [
          { role: 'system', content: '你是教材入库质量门禁。只输出 JSON：{"approved":boolean,"lowConfidence":boolean,"failureCode":string|null,"reasons":string[]}。样本分为 textbook_source（原书转录）与 ai_derived_summary（明确标记为【AI整理】、待人工复核并绑定原书依据的教学讲解）。不得仅因出现【AI整理】或内容由 AI 整理而拒绝；应核对 ai_derived_summary 是否忠实于随附 groundingText，是否含编造主体、无依据结论、代填原书答案、待补内容或责任规避表述。原书样本若公式、图表、版式、阅读顺序或关键文本无法可靠用于教学，approved=false；AI讲解缺少足够依据或任何样本不确定时 lowConfidence=true 且 approved=false。' },
          { role: 'user', content: JSON.stringify({ policy: DOCUMENT_VERSION_QUALITY_POLICY_VERSION, samples }) },
        ],
      })
      judgement = parseJson(reply.content)
    } catch {
      throw new ConflictException('QUALITY_REVIEW_GATEWAY_UNAVAILABLE')
    }
    const approved = judgement.approved === true && judgement.lowConfidence !== true
    const failureCode = approved ? null : typeof judgement.failureCode === 'string' && judgement.failureCode.trim()
      ? judgement.failureCode.trim().slice(0, 100)
      : 'QUALITY_REVIEW_REJECTED'
    const review = {
      documentVersionId: version.id,
      modelAlias,
      policyVersion: DOCUMENT_VERSION_QUALITY_POLICY_VERSION,
      status: approved ? 'approved' : 'rejected',
      sampleRefs: samples.map(sample => ({ blockRef: sample.ref, blockIndex: sample.index, pageNumber: sample.page ?? null, blockType: sample.type })),
      result: {
        approved,
        lowConfidence: judgement.lowConfidence === true,
        reasons: Array.isArray(judgement.reasons) ? judgement.reasons.filter(value => typeof value === 'string').slice(0, 8) : [],
      },
      failureCode,
    }
    try {
      await (this.prisma as any).documentVersionQualityReview.create({ data: review })
    } catch (error: any) {
      if (error?.code !== 'P2002') throw error
      const existing = await (this.prisma as any).documentVersionQualityReview.findUnique({ where: { documentVersionId: version.id } })
      if (!existing) throw error
      return { status: existing.status, modelAlias: existing.modelAlias, policyVersion: existing.policyVersion, ...(existing.failureCode ? { failureCode: existing.failureCode } : {}) }
    }
    return { status: review.status as 'approved' | 'rejected', modelAlias, policyVersion: DOCUMENT_VERSION_QUALITY_POLICY_VERSION, ...(failureCode ? { failureCode } : {}) }
  }
}

type ReviewBlock = { blockRef: string; blockIndex: number; blockType: string; content: string; source: unknown }

function selectSamples(blocks: ReviewBlock[]) {
  const picks = new Map<number, typeof blocks[number]>()
  const add = (block: typeof blocks[number] | undefined) => { if (block) picks.set(block.blockIndex, block) }
  add(blocks[0]); add(blocks[Math.floor(blocks.length / 2)]); add(blocks.at(-1))
  for (const block of blocks) {
    if (/formula|table|image|chart|equation/i.test(block.blockType)) add(block)
    if (picks.size >= 6) break
  }
  const byTextbookKey = new Map(blocks.flatMap(block => {
    const key = readTextbookBlockSourceMetadata(block.source).textbookBlockKey
    return key ? [[key, block] as const] : []
  }))
  return [...picks.values()].slice(0, 6).map(block => {
    const source = readTextbookBlockSourceMetadata(block.source)
    const sourceRefs = source.sourceBlockRefs || []
    const groundingText = sourceRefs
      .map(ref => byTextbookKey.get(ref)?.content)
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      .join('\n')
      .slice(0, 1400)
    const kind = source.contentRole === 'knowledge_point_ai_summary' && source.structuredKind === 'knowledge_point'
      ? 'ai_derived_summary'
      : 'textbook_source'
    return {
      ref: block.blockRef,
      index: block.blockIndex,
      type: block.blockType,
      page: readPage(block.source),
      kind,
      text: block.content.slice(0, 1400),
      ...(sourceRefs.length ? { sourceRefs: sourceRefs.slice(0, 12) } : {}),
      ...(groundingText ? { groundingText } : {}),
    }
  })
}

function readPage(source: unknown): number | undefined {
  const value = source && typeof source === 'object' ? (source as Record<string, unknown>).pageNumber : undefined
  return Number.isInteger(value) && (value as number) > 0 ? value as number : undefined
}

function parseJson(value: string): { approved?: unknown; lowConfidence?: unknown; failureCode?: unknown; reasons?: unknown } {
  const trimmed = String(value || '').trim().replace(/^```json\s*/i, '').replace(/\s*```$/, '')
  const parsed = JSON.parse(trimmed)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('QUALITY_REVIEW_INVALID_RESPONSE')
  return parsed as { approved?: unknown; lowConfidence?: unknown; failureCode?: unknown; reasons?: unknown }
}
