import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, Headers, HttpCode, Inject, Post, Req, ServiceUnavailableException } from '@nestjs/common'
import { createHash, timingSafeEqual } from 'node:crypto'
import type { CoachPresentationCheck as CheckRow, PrismaClient } from '@prisma/client'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { type ChatModelRoute, STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING, STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING } from '../learning-core/public/v1/chat-model-route'
import { CHAT_COMPLETION_PORT, type ChatCompletionPort } from '../learning-core/ports/chat-completion.port'
import { COACH_COMPONENT_VERSION, type CoachCheckKind, type CoachPresentationCheck } from '../learning-core/public/v1/coach-agent-ui'
import { LlmService } from '../rag/llm.service'
import { checkedPresentation } from '../rag/teaching-presentation.prompt'
import { coachCalculator } from './coach-calculator'
import { dailyChannel, dailyPolicyRevision, dailyStatus, setDailyPolicy } from './coach-illustration-daily'
import { imageTrialCampaign, imageTrialCutoff, imageTrialDuration, trialOwner, trialReady, trialState } from './coach-illustration-trial'
import { OFFICIAL_DEEPSEEK_CHAT_ENDPOINT, StudentWrongQuestionAiAnalysisService } from './student-wrong-question-ai-analysis.service'

type StudentRequest = { user: { id: number; username: string } }
type CheckRelease = { campaign: string; commitment: string; cutoff: number; illustrationCommitment: string }
export const COACH_CHECK_RELEASE = Symbol('coach-check-release')

// Public commitment only. No alternate identity, renewal or environment override.
export const coachCheckRelease: Readonly<CheckRelease> = Object.freeze({
  campaign: 'xy-03c-20261214', cutoff: Date.parse('2026-12-15T16:00:00.000Z'),
  commitment: '94d7416bc7ff39459303898d1643e5b6bd6a6877589b13ae38b0aa7058748263',
  illustrationCommitment: 'e2bd26fb9573365504fd4b4929ba5b0498fa939eba19feb35c0f99deee040464',
})

const checkSeries = [{ name: '甲组', values: [12.30, 12.45, 12.60] }, { name: '乙组', values: [10.20, 10.50, 10.80] }]
const questions = {
  learning: checkSeries.map(row => row.name + '为' + row.values.map(n => n.toFixed(2)).join('、') + '厘米').join('，') + '。请用平台全边框表格（full_border）列出组别、第一次、第二次、第三次、最小值、最大值、平均值，共七列，保留两位小数。用两条有序列表说明发现，分别写出三次甲减乙的差值和平均值之差，关键词加粗，最后给出平均值公式。',
  wrong: '合成原题：将 $x^2-14x+49$ 因式分解。请用平台的两张并排对比卡片（cards、contrast、compare），分别用完全平方公式法和配方法说明关键步骤，写清依据。仅讲解这道原题。',
}
const denied = () => new ForbiddenException('本次验收不可用或已结束')
const unavailable = () => new ServiceUnavailableException('无法确认验收模型、路由或可用额度，未发题')
const spent = () => new ConflictException('本次机会已占用，请刷新核对')
function singleField(body: unknown, key: string) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || !Object.prototype.hasOwnProperty.call(body, key)) {
    throw new BadRequestException('只允许指定验收操作')
  }
  return (body as Record<string, unknown>)[key]
}

@ActiveRole('student')
@Controller('student/coach-acceptance')
export class CoachAcceptanceController {
  constructor(
    @Inject('PRISMA') private readonly db: PrismaClient,
    @Inject(COACH_CHECK_RELEASE) private readonly release: CheckRelease,
    @Inject(CHAT_COMPLETION_PORT) private readonly chat: ChatCompletionPort,
    @Inject(STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING) private readonly learningRoute: ChatModelRoute,
    @Inject(STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING) private readonly wrongRoute: ChatModelRoute,
    private readonly llm: LlmService,
    private readonly wrong: StudentWrongQuestionAiAnalysisService,
  ) {}

  private owner(req: StudentRequest) {
    return { campaign: this.release.campaign, userId: req.user.id }
  }

  private async ownsQuestion(userId: number, id: number) {
    return !!await this.db.wrongQuestion.findFirst({ where: { id, userId, photoSupersededAt: null }, select: { id: true } })
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async status(@Req() req: StudentRequest): Promise<CoachPresentationCheck> {
    const row = await this.db.coachPresentationCheck.findFirst({ where: this.owner(req) })
    if (!row) return { state: 'inactive' }
    if (row.revokedAt) return { state: 'revoked' }
    if (Date.now() >= Math.min(row.expiresAt.getTime(), this.release.cutoff)) return { state: 'expired' }
    if (!await this.ownsQuestion(row.userId, row.wrongQuestionId)) return { state: 'inactive' }
    return {
      state: 'active', expiresAt: row.expiresAt.toISOString(), wrongQuestionId: row.wrongQuestionId,
      learning: { question: questions.learning, claimed: !!row.learningAt, answer: row.learningAnswer },
      wrong: { question: questions.wrong, claimed: !!row.wrongAt, answer: row.wrongAnswer },
    }
  }

  private async preflight(row?: CheckRow) {
    const models = await this.db.aiModel.findMany({
      where: { name: 'deepseek-direct', provider: 'deepseek', modelCode: 'deepseek-flash', isDefault: 1,
        apiEndpoint: OFFICIAL_DEEPSEEK_CHAT_ENDPOINT, capability: 'chat', isActive: 1,
        allowStudentSelect: 1, fallbackModelId: null, maxTokensLimit: { gte: 1000 } },
      select: { id: true, provider: true, modelCode: true, maxTokensLimit: true }, take: 2,
    })
    const [model] = models
    if (models.length !== 1 || (row && row.modelId !== model.id) || this.learningRoute.resolve(model) !== 'coach-deepseek'
      || this.wrongRoute.resolve(model) !== 'coach-deepseek' || !this.chat.checkCoachCredit) throw unavailable()
    const proof = await this.chat.checkCoachCredit(row?.wrongAt || row?.learningAt ? 1 : 2).catch(() => null)
    if (!proof || proof.reserveFen !== 212 || (row && row.routeRevision !== proof.routeRevision)) throw unavailable()
    return { model, routeRevision: proof.routeRevision }
  }

  @Get('illustration/daily')
  @Header('Cache-Control', 'private, no-store')
  async dailyIllustration(@Req() req: StudentRequest) {
    return dailyStatus(this.db, req.user.id)
  }

  @ActiveRole('admin_super')
  @Post('illustration/daily')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async changeDailyIllustration(@Req() req: StudentRequest, @Body() body: unknown) {
    const enabled = singleField(body, 'enabled')
    if (typeof enabled !== 'boolean') throw new BadRequestException('请明确开启或关闭自动插图')
    if (enabled) {
      const expectedRevision = await dailyPolicyRevision(this.db)
      const { model, routeRevision } = await this.preflight()
      const gateway = dailyChannel(req.user.id, routeRevision)
      if (!gateway) throw unavailable()
      const activated = await setDailyPolicy(this.db, req.user.id, { expectedRevision, modelId: model.id, routeRevision, imageOrigin: gateway.origin })
      if (!activated) throw new ConflictException('自动配图设置已变化，请刷新核对')
    } else {
      // Always permit a stop, even when the channel or credit check is down.
      await setDailyPolicy(this.db, req.user.id)
    }
    return dailyStatus(this.db, req.user.id)
  }

  @ActiveRole('admin_super')
  @Post('illustration/open')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async openIllustration(@Req() req: StudentRequest, @Body() body: unknown) {
    const ticket = singleField(body, 'ticket')
    const id = typeof ticket === 'string' && /^([1-9]\d{0,9})\.[0-9a-f]{64}$/.exec(ticket)
    if (!id || Number(id[1]) > 2147483647 || Date.now() >= imageTrialCutoff) throw denied()
    const campaign = imageTrialCampaign, userId = req.user.id, wrongQuestionId = Number(id[1])
    const actual = createHash('sha256').update(JSON.stringify([campaign, userId, req.user.username, ticket])).digest()
    if (!timingSafeEqual(actual, Buffer.from(this.release.illustrationCommitment, 'hex'))
      || !await trialOwner(this.db, userId, wrongQuestionId)) throw denied()
    if (await this.db.coachPresentationCheck.findUnique({ where: { campaign }, select: { campaign: true } })) throw spent()
    const { model, routeRevision } = await this.preflight()
    if (!trialReady(userId, routeRevision)) throw unavailable()
    // Keep the full window in storage so its start is exact even when the
    // release cutoff takes effect sooner. Reads enforce the earlier deadline.
    const expiresAt = new Date(Date.now() + imageTrialDuration)
    const result = await this.db.coachPresentationCheck.createMany({ skipDuplicates: true,
      data: [{ campaign, userId, wrongQuestionId, modelId: model.id, routeRevision, expiresAt }] })
    if (result.count !== 1) throw spent()
    return this.illustrationStatus(req)
  }

  @Get('illustration')
  @Header('Cache-Control', 'private, no-store')
  async illustrationStatus(@Req() req: StudentRequest) {
    const row = await this.db.coachPresentationCheck.findFirst({ where: { campaign: imageTrialCampaign, userId: req.user.id } })
    const status = trialState(row)
    if (!row || status.state !== 'active') return status
    return { ...status, ready: trialReady(row.userId, row.routeRevision) && await trialOwner(this.db, row.userId, row.wrongQuestionId) }
  }

  @Post('illustration/revoke')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async revokeIllustration(@Req() req: StudentRequest) {
    await this.db.coachPresentationCheck.updateMany({ where: { campaign: imageTrialCampaign, userId: req.user.id, revokedAt: null },
      data: { revokedAt: new Date(), learningAnswer: null, wrongAnswer: null } })
    return this.illustrationStatus(req)
  }

  @Post('open')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async open(@Req() req: StudentRequest, @Body() body: unknown) {
    const ticket = singleField(body, 'ticket')
    const id = typeof ticket === 'string' && /^([1-9]\d{0,9})\.[0-9a-f]{64}$/.exec(ticket)
    const { campaign, commitment, cutoff } = this.release
    if (!id || Number(id[1]) > 2147483647 || Date.now() >= cutoff) throw denied()
    const actual = createHash('sha256').update(JSON.stringify([campaign, req.user.username, ticket])).digest()
    const wrongQuestionId = Number(id[1])
    if (!timingSafeEqual(actual, Buffer.from(commitment, 'hex')) || !await this.ownsQuestion(req.user.id, wrongQuestionId)) throw denied()
    if (await this.db.coachPresentationCheck.findUnique({ where: { campaign }, select: { campaign: true } })) throw spent()
    const { model, routeRevision } = await this.preflight()
    if (Date.now() >= cutoff) throw denied()
    const expiresAt = new Date(Math.min(cutoff, Date.now() + 30 * 60000))
    const result = await this.db.coachPresentationCheck.createMany({ skipDuplicates: true,
      data: [{ ...this.owner(req), wrongQuestionId, modelId: model.id, routeRevision, expiresAt }] })
    if (result.count !== 1) throw spent()
    return this.status(req)
  }

  @Post('revoke')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async revoke(@Req() req: StudentRequest) {
    await this.db.coachPresentationCheck.updateMany({ where: { ...this.owner(req), revokedAt: null },
      data: { revokedAt: new Date(), learningAnswer: null, wrongAnswer: null } })
    return this.status(req)
  }

  @Post('ask')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async ask(@Req() req: StudentRequest, @Headers('x-coach-components') version: string, @Body() body: unknown) {
    const coach = singleField(body, 'coach')
    if (version !== COACH_COMPONENT_VERSION || (coach !== 'learning' && coach !== 'wrong')) throw new BadRequestException('不支持的验收请求')
    const active = () => ({ ...this.owner(req), revokedAt: null, expiresAt: { gt: new Date() } })
    const row = await this.db.coachPresentationCheck.findFirst({ where: active() })
    if (!row || Date.now() >= this.release.cutoff || !await this.ownsQuestion(row.userId, row.wrongQuestionId)) throw denied()
    const slot = coach === 'learning' ? 'learningAt' : 'wrongAt'
    if (row[slot]) throw spent()
    const { model, routeRevision } = await this.preflight(row)
    const until = Math.min(row.expiresAt.getTime(), this.release.cutoff)
    if (Date.now() >= until) throw denied()
    // Commit first. A concurrent tab, disconnect, restart or ambiguous upstream failure cannot reclaim this slot.
    const claim = await this.db.coachPresentationCheck.updateMany({ where: { ...active(), routeRevision, [slot]: null },
      data: { [slot]: new Date() } })
    if (claim.count !== 1) throw spent()
    const answer = await this.generate(coach, model, routeRevision, until).catch(() => {
      throw new ServiceUnavailableException('未取得完整验收结果，本次机会已占用，不会重发')
    })
    const saved = await this.db.coachPresentationCheck.updateMany({ where: active(),
      data: coach === 'learning' ? { learningAnswer: answer } : { wrongAnswer: answer } })
    if (saved.count !== 1) throw denied()
    return this.status(req)
  }

  private async generate(coach: CoachCheckKind, model: { id: number; provider: string; modelCode: string; maxTokensLimit: number },
    revision: string, until: number) {
    const signal = AbortSignal.timeout(Math.max(1, Math.min(90000, until - Date.now())))
    const question = questions[coach]
    // This reserved synthetic check has one immutable question and one paid call.
    const checked = coach === 'learning' ? coachCalculator(question).render(JSON.stringify({
      series: checkSeries,
      columns: ['min', 'max', 'mean'], unit: '厘米', places: 2, table: true, fullBorder: true, findings: true, formula: true,
    })) : undefined
    const stream = coach === 'learning'
      ? (await this.llm.answerWithGatewayModelStream(question, [], 'coach-deepseek', Math.min(model.maxTokensLimit, 2048), {
        calculationGuidance: '【测量计算工具已核算】' + checked + '\n只选择先讲组内或组间。', rawConversation: true, richContentOutput: true, presentation: checkedPresentation('learning-chat'),
        pinnedGatewayRevision: revision, coachCheckUntil: until, signal,
      })).stream
      : this.wrong.discussLearningStream({ targetKind: 'wrong-question', componentVersion: COACH_COMPONENT_VERSION,
        mode: 'guide', messages: [{ role: 'user', content: question }] }, signal, false,
        { model, expectedRouteRevision: revision, coachCheckUntil: until })
    let answer = ''
    for await (const chunk of stream) {
      signal.throwIfAborted()
      answer += chunk
      if (answer.length > 12000) throw unavailable()
    }
    if (!answer.trim() || answer.length > 12000 || Date.now() >= until) throw unavailable()
    return checked ?? answer
  }
}
