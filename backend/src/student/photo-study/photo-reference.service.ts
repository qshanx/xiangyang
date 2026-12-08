import { BadRequestException, ConflictException, Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { Prisma, PrismaClient } from '@prisma/client'
import { PHOTO_REFERENCE_PROTOCOL, photoStudySolverInput, StudentWrongQuestionAiAnalysisService, type PhotoStudySourceRecognition, type UploadedWrongQuestionCard } from '../student-wrong-question-ai-analysis.service'
import { PHOTO_STUDY_IMAGE_REFERENCE_PROMPT, PHOTO_STUDY_INDEPENDENT_REFERENCE_PROMPT } from '../wrong-question-coach-instructions'
import { WrongQuestionAnalysisUnavailableError } from '../wrong-question-ai-errors'
import type { Region } from './photo-study.types'
import { cropRegions } from './photo-regions'
import { PHOTO_CHOICE_OPTIONS_ERROR, validPhotoChoiceOptions } from './photo-choice-options'

type Tx = Prisma.TransactionClient
type PhotoBudgetState = { startedAt: number; busyUntil?: number; token?: string; recoveryAttempts?: number }
const batchBudgetMs = 600_000
const attemptBudgetMs = 45_000
// Reserve the full per-attempt ceiling, even when the provider fails fast.
const maxRecoveryAttempts = Math.floor(batchBudgetMs / attemptBudgetMs)
export type PhotoReferenceBudget = { startedAt: number; deadlineAt: number; token: string }
export type PhotoReferenceBinding = { candidateId: string; sourceEpoch: string; fingerprint: string }
export type PhotoReferenceView = PhotoReferenceBinding & { status: 'pending' | 'running' | 'ready' | 'failed' | 'unsolvable' | 'cancelled'; reference?: { correctAnswer: string; analysis: string }; error: string | null }
type Task = PhotoReferenceView & { version: 1; batchId: string; source: PhotoStudySourceRecognition; regions: Region[]; useQuestionImage?: true; budget: PhotoReferenceBudget; leaseToken?: string; leaseUntil?: number; attempt: number; budgetReleased?: boolean }
type Candidate = { id: string; batchId: string; status: string; regions: unknown; card: unknown; batch: { userId: number; status: string } }
const namespace = 'candidate:reference:'
const taskKey = (userId: number, candidateId: string) => ({ userId_operation_requestId: { userId, operation: `${namespace}${candidateId}`, requestId: 'current' } })
const active = (task: Task) => task.status === 'pending' || task.status === 'running'
const json = (value: unknown) => value as Prisma.InputJsonValue
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
const timeoutMessage = '单次识别超过45秒，已完成结果已保留，请重试'
const staleMessage = '题目来源或内容已更新，请重新识别'
const leaseMs = 5000
const fingerprint = (source: PhotoStudySourceRecognition, imageRegions?: Region[]) => createHash('sha256').update(JSON.stringify({ input: photoStudySolverInput(source.rawCard), model: { id: source.model.id, provider: source.model.provider, modelCode: source.model.modelCode, apiEndpoint: source.model.apiEndpoint, updatedAt: source.model.updatedAt }, protocol: PHOTO_REFERENCE_PROTOCOL, prompt: imageRegions ? PHOTO_STUDY_IMAGE_REFERENCE_PROMPT : PHOTO_STUDY_INDEPENDENT_REFERENCE_PROMPT, ...(imageRegions ? { imageRegions: regionInput(imageRegions) } : {}), maxTokens: 6000, temperature: 0.2, topP: 1, thinking: 'disabled' })).digest('hex')
const regionInput = (regions: unknown) => Array.isArray(regions) ? regions.map(region => ({ pageId: region.pageId, rect: { x: region.rect?.x, y: region.rect?.y, width: region.rect?.width, height: region.rect?.height }, role: region.role || 'stem' })) : regions
const referenceComplete = (reference: PhotoReferenceView['reference']) => !!reference?.correctAnswer?.trim() && !!reference.analysis?.trim()
const sourceOptionsValid = (source: PhotoStudySourceRecognition) => validPhotoChoiceOptions(source.rawCard?.options) && validPhotoChoiceOptions(source.displayCard?.options)
function taskFrom(value: unknown): Task | undefined {
  const task = value as Task | undefined
  return task?.version === 1 && typeof task.sourceEpoch === 'string' && !!task.budget?.token ? task : undefined
}
function matches(candidate: Candidate | null, task: Task, userId: number) {
  if (!candidate || candidate.id !== task.candidateId || candidate.batchId !== task.batchId || candidate.batch.userId !== userId || candidate.batch.status === 'abandoned' || candidate.status === 'superseded' || !candidate.card) return false
  return JSON.stringify(regionInput(candidate.regions)) === JSON.stringify(regionInput(task.regions)) && JSON.stringify(photoStudySolverInput(candidate.card as UploadedWrongQuestionCard)) === JSON.stringify(photoStudySolverInput(task.source.displayCard))
}
function view(task: Task): PhotoReferenceView {
  return { candidateId: task.candidateId, sourceEpoch: task.sourceEpoch, fingerprint: task.fingerprint, status: task.status === 'ready' && !referenceComplete(task.reference) ? 'failed' : task.status, error: task.status === 'ready' && !referenceComplete(task.reference) ? '参考答案不完整，请重新识别' : task.error, ...(task.status === 'ready' && referenceComplete(task.reference) ? { reference: task.reference } : {}) }
}

/** Owns only durable photo reference receipts; provider work never holds a business transaction. */
@Injectable()
export class PhotoReferenceService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>
  private stopping = false
  private scanning = false
  private readonly workers = new Map<string, { abort: AbortController; promise: Promise<void> }>()
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient, private readonly ai: StudentWrongQuestionAiAnalysisService) {}
  onModuleInit() {
    this.timer = setInterval(() => this.wake(), 1000)
    this.timer.unref()
    this.wake()
  }
  async onModuleDestroy() {
    this.stopping = true
    clearInterval(this.timer)
    for (const worker of this.workers.values()) worker.abort.abort(new Error('reference worker stopping'))
    await Promise.allSettled([...this.workers.values()].map(worker => worker.promise))
  }
  wake(): void { if (!this.stopping) void this.recover().catch(() => { /* The durable receipt is retried by the lifecycle scan. */ }) }

  /** Scans durable tasks and starts eligible leases; callable by recovery tests. */
  async recover(): Promise<void> {
    if (this.scanning || this.stopping) return
    this.scanning = true
    try {
      const receipts = await this.prisma.photoStudyReceipt.findMany({ where: { operation: { startsWith: namespace }, requestId: 'current', OR: [
        { result: { path: ['status'], equals: 'pending' } }, { result: { path: ['status'], equals: 'running' } }, { result: { path: ['budgetReleased'], equals: false } },
      ] } })
      for (const receipt of receipts) {
        if (this.stopping) break
        const task = taskFrom(receipt.result)
        if (!task) continue
        if (!active(task)) { await this.releaseTerminal(receipt.userId, task); continue }
        if (this.workers.has(receipt.id)) continue
        const abort = new AbortController()
        const promise = this.run(receipt.userId, task.candidateId, abort).catch(() => {}).finally(() => this.workers.delete(receipt.id))
        this.workers.set(receipt.id, { abort, promise })
      }
    } finally { this.scanning = false }
  }

  async withBudget<T>(userId: number, batchId: string, contractVersion: number, action: (signal?: AbortSignal, budget?: PhotoReferenceBudget) => Promise<T>, intent: 'standard' | 'selected-region' = 'standard'): Promise<T> {
    if (contractVersion < 2 || contractVersion === undefined) return action()
    let budget: PhotoReferenceBudget
    while (true) {
      const acquired = await this.prisma.$transaction(async tx => {
        const operation = `batch:model:${batchId}`, requestId = 'budget', now = Date.now()
        await this.lock(tx, `${userId}:${operation}`)
        const where = { userId_operation_requestId: { userId, operation, requestId } }
        const receipt = await tx.photoStudyReceipt.findUnique({ where })
        const state = receipt?.result as PhotoBudgetState | undefined
        if (state?.busyUntil && state.busyUntil > now) return { busyToken: state.token }
        const startedAt = state?.startedAt ?? now
        const expired = now >= startedAt + batchBudgetMs
        const recoveryAttempts = state?.recoveryAttempts ?? 0
        if (expired && intent !== 'selected-region') throw new ConflictException('整批识别已达到10分钟预算，已保留已识别的题。可框选剩余题目单独识别')
        if (expired && recoveryAttempts >= maxRecoveryAttempts) throw new ConflictException('本批框选补扫次数已用完，已保留识别结果。可新建批次，仅上传剩余题目')
        const token = randomUUID(), deadlineAt = expired ? now + attemptBudgetMs : Math.min(now + attemptBudgetMs, startedAt + batchBudgetMs)
        const result: PhotoBudgetState = { startedAt, busyUntil: deadlineAt, token, ...(expired || recoveryAttempts ? { recoveryAttempts: recoveryAttempts + Number(expired) } : {}) }
        if (receipt) await tx.photoStudyReceipt.update({ where, data: { result } })
        else await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint: 'model-budget', result } })
        return { budget: { startedAt, deadlineAt, token } }
      })
      if (acquired.budget) { budget = acquired.budget; break }
      // Concurrent source calls remain rejected until a reference task is committed.
      const receipt = acquired.busyToken ? await this.prisma.photoStudyReceipt.findFirst({ where: { userId, operation: { startsWith: namespace }, requestId: 'current', result: { path: ['budget', 'token'], equals: acquired.busyToken } } }) : null
      const task = taskFrom(receipt?.result)
      if (!task || task.batchId !== batchId) throw new ConflictException('本批次正在识别，请等待当前题目完成')
      if (!active(task)) await this.releaseTerminal(userId, task)
      else { this.wake(); await pause(Math.min(100, Math.max(1, task.budget.deadlineAt - Date.now()))) }
    }
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(new ConflictException(timeoutMessage)), Math.max(1, budget.deadlineAt - Date.now()))
    try { return await action(abort.signal, budget) }
    catch (error) { if (abort.signal.aborted) throw abort.signal.reason; throw error }
    finally {
      clearTimeout(timer)
      // Durable ownership avoids a candidate-to-budget write lock in source transactions.
      const owner = await this.prisma.photoStudyReceipt.findFirst({ where: { userId, operation: { startsWith: namespace }, requestId: 'current', result: { path: ['budget', 'token'], equals: budget.token } } })
      const task = taskFrom(owner?.result)
      if (!task || !active(task)) await this.releaseBudget(userId, batchId, budget)
    }
  }

  async createPending(tx: Tx, input: { userId: number; batchId: string; candidateId: string; source: PhotoStudySourceRecognition; regions: Region[]; useQuestionImage?: boolean }, budget?: PhotoReferenceBudget): Promise<PhotoReferenceBinding> {
    const card = input.source.rawCard
    if (!budget || Date.now() >= budget.deadlineAt) throw new ConflictException(timeoutMessage)
    if (!sourceOptionsValid(input.source)) throw new BadRequestException(PHOTO_CHOICE_OPTIONS_ERROR)
    if (!input.source.requiresReference || !card.title.trim() || card.recognitionEvidence?.complete !== true || card.recognitionEvidence.missing.length || !Array.isArray(card.options) || (['choice', 'single_choice', 'multiple_choice'].includes(card.type) && (card.options.length < 2 || card.options.some(option => !option.label.trim() || !option.content.trim())))) throw new BadRequestException('完整题面校验通过后才能生成参考答案')
    await this.lock(tx, `${input.userId}:${namespace}${input.candidateId}`)
    const task: Task = { version: 1, candidateId: input.candidateId, batchId: input.batchId, sourceEpoch: randomUUID(), fingerprint: fingerprint(input.source, input.useQuestionImage ? input.regions : undefined), source: input.source, regions: input.regions, ...(input.useQuestionImage ? { useQuestionImage: true as const } : {}), budget, status: 'pending', error: null, attempt: 0, budgetReleased: false }
    const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: input.candidateId, batch: { userId: input.userId } }, include: { batch: true } })
    if (candidate?.status !== 'source_ready' || !matches(candidate, task, input.userId)) throw new ConflictException('完整题面必须与参考任务在同一事务内保存')
    const where = taskKey(input.userId, input.candidateId)
    await tx.photoStudyReceipt.upsert({ where, create: { userId: input.userId, operation: `${namespace}${input.candidateId}`, requestId: 'current', fingerprint: task.fingerprint, result: json(task) }, update: { fingerprint: task.fingerprint, result: json(task) } })
    return { candidateId: task.candidateId, sourceEpoch: task.sourceEpoch, fingerprint: task.fingerprint }
  }

  async readMany(userId: number, candidateIds: string[], client: Tx = this.prisma): Promise<Map<string, PhotoReferenceView>> {
    if (!candidateIds.length) return new Map()
    const [receipts, candidates] = await Promise.all([
      client.photoStudyReceipt.findMany({ where: { userId, operation: { in: candidateIds.map(id => `${namespace}${id}`) }, requestId: 'current' } }),
      client.photoStudyCandidate.findMany({ where: { id: { in: candidateIds }, batch: { userId } }, include: { batch: true } }),
    ])
    const byId = new Map(candidates.map(candidate => [candidate.id, candidate]))
    const result = new Map<string, PhotoReferenceView>()
    for (const receipt of receipts) {
      const task = taskFrom(receipt.result)
      if (!task) continue
      const candidate = byId.get(task.candidateId)
      const invalidOptions = !sourceOptionsValid(task.source) || candidate?.card != null && !validPhotoChoiceOptions((candidate.card as unknown as UploadedWrongQuestionCard).options)
      result.set(task.candidateId, invalidOptions ? { ...view(task), status: 'failed', reference: undefined, error: PHOTO_CHOICE_OPTIONS_ERROR }
        : matches(candidate || null, task, userId) ? view(task) : { ...view(task), status: 'cancelled', reference: undefined, error: staleMessage })
    }
    return result
  }
  async readCurrent(userId: number, candidateId: string, client: Tx = this.prisma): Promise<PhotoReferenceView | undefined> {
    return (await this.readMany(userId, [candidateId], client)).get(candidateId)
  }
  async waitForReference(userId: number, candidateId: string): Promise<PhotoReferenceBinding | undefined> {
    let binding: PhotoReferenceBinding | undefined
    while (true) {
      const current = await this.readCurrent(userId, candidateId)
      if (!current) { if (binding) throw new ConflictException(staleMessage); return undefined }
      if (binding && (current.sourceEpoch !== binding.sourceEpoch || current.fingerprint !== binding.fingerprint)) throw new ConflictException(staleMessage)
      binding = { candidateId, sourceEpoch: current.sourceEpoch, fingerprint: current.fingerprint }
      if (current.status === 'ready' && referenceComplete(current.reference)) return binding
      if (current.status !== 'pending' && current.status !== 'running') throw new ConflictException(current.error || '参考答案未完成，请重新识别')
      if (this.stopping) throw new ConflictException('参考答案服务正在重启，请稍后重试')
      this.wake()
      await pause(75)
    }
  }
  async requireReady(tx: Tx, candidate: Candidate, binding: PhotoReferenceBinding): Promise<{ correctAnswer: string; analysis: string }>
  async requireReady(tx: Tx, candidate: Candidate, binding?: PhotoReferenceBinding): Promise<{ correctAnswer: string; analysis: string } | undefined>
  async requireReady(tx: Tx, candidate: Candidate, binding?: PhotoReferenceBinding): Promise<{ correctAnswer: string; analysis: string } | undefined> {
    if (candidate.card != null && !validPhotoChoiceOptions((candidate.card as UploadedWrongQuestionCard).options)) throw new ConflictException(PHOTO_CHOICE_OPTIONS_ERROR)
    const userId = candidate.batch.userId
    // Consumers hold the candidate row and fence the batch in their short transaction.
    // Do not take a task lock here: cancellation may already hold the batch row.
    const receipt = await tx.photoStudyReceipt.findUnique({ where: taskKey(userId, candidate.id) })
    const task = taskFrom(receipt?.result)
    if (!task) { if (binding) throw new ConflictException(staleMessage); return undefined }
    if (!sourceOptionsValid(task.source)) throw new ConflictException(PHOTO_CHOICE_OPTIONS_ERROR)
    if (!matches(candidate, task, userId) || binding && (binding.candidateId !== candidate.id || binding.sourceEpoch !== task.sourceEpoch || binding.fingerprint !== task.fingerprint)) throw new ConflictException(staleMessage)
    if (task.status !== 'ready' || !referenceComplete(task.reference)) throw new ConflictException(task.error || '参考答案尚未完成，请稍后重试')
    return task.reference!
  }
  async cancel(tx: Tx, candidateIds: string[]): Promise<void> {
    if (!candidateIds.length) return
    const receipts = await tx.photoStudyReceipt.findMany({ where: { operation: { in: candidateIds.map(id => `${namespace}${id}`) }, requestId: 'current' }, orderBy: { operation: 'asc' } })
    for (const receipt of receipts) {
      await this.lock(tx, `${receipt.userId}:${receipt.operation}`)
      const current = await tx.photoStudyReceipt.findUnique({ where: { id: receipt.id } })
      const task = taskFrom(current?.result)
      if (!task || task.status === 'cancelled') continue
      await tx.photoStudyReceipt.update({ where: { id: receipt.id }, data: { result: json({ ...task, status: 'cancelled', reference: undefined, error: staleMessage }) } })
    }
    // Renewal observes committed cancellation; rollback cannot abort valid work.
  }

  /** A synchronous legacy/edit recognition supersedes only an already cancelled task. */
  async retireCancelled(tx: Tx, userId: number, candidateId: string): Promise<void> {
    await this.lock(tx, `${userId}:${namespace}${candidateId}`)
    const receipt = await tx.photoStudyReceipt.findUnique({ where: taskKey(userId, candidateId) })
    const task = taskFrom(receipt?.result)
    if (!task) return
    if (task.status !== 'cancelled') throw new ConflictException('当前参考任务尚未取消')
    const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { batch: true } })
    const card = candidate?.card as unknown as Task['reference']
    if (!candidate || candidate.status !== 'ready' || !referenceComplete(card)) throw new ConflictException('完整新题卡保存后才能替换旧参考任务')
    const budget = await tx.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation: `batch:model:${task.batchId}`, requestId: 'budget' } } })
    if ((budget?.result as { token?: string } | undefined)?.token === task.budget.token) throw new ConflictException('旧参考预算尚未释放')
    await tx.photoStudyReceipt.delete({ where: taskKey(userId, candidateId) })
  }

  private async run(userId: number, candidateId: string, abort: AbortController): Promise<void> {
    const claimed = await this.prisma.$transaction(async tx => {
      await this.lock(tx, `${userId}:${namespace}${candidateId}`)
      const receipt = await tx.photoStudyReceipt.findUnique({ where: taskKey(userId, candidateId) })
      const task = taskFrom(receipt?.result), now = Date.now()
      if (!task || !active(task)) return undefined
      if (task.status === 'running' && (task.leaseUntil || 0) > now && task.budget.deadlineAt > now) return undefined
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { batch: true } })
      if (!sourceOptionsValid(task.source) || candidate?.card != null && !validPhotoChoiceOptions((candidate.card as unknown as UploadedWrongQuestionCard).options)) {
        const next: Task = { ...task, status: 'failed', reference: undefined, error: PHOTO_CHOICE_OPTIONS_ERROR }
        await tx.photoStudyReceipt.update({ where: taskKey(userId, candidateId), data: { result: json(next) } })
        return next
      }
      if (fingerprint(task.source, task.useQuestionImage ? task.regions : undefined) !== task.fingerprint) {
        const next: Task = { ...task, status: 'failed', error: '参考模型协议已变化，请重新识别' }
        await tx.photoStudyReceipt.update({ where: taskKey(userId, candidateId), data: { result: json(next) } })
        return next
      }
      if (task.budget.deadlineAt <= now || !matches(candidate, task, userId)) {
        const next: Task = { ...task, status: task.budget.deadlineAt <= now ? 'failed' : 'cancelled', error: task.budget.deadlineAt <= now ? timeoutMessage : staleMessage }
        await tx.photoStudyReceipt.update({ where: taskKey(userId, candidateId), data: { result: json(next) } })
        return next
      }
      const next: Task = { ...task, status: 'running', leaseToken: randomUUID(), leaseUntil: Math.min(now + leaseMs, task.budget.deadlineAt), attempt: task.attempt + 1 }
      await tx.photoStudyReceipt.update({ where: taskKey(userId, candidateId), data: { result: json(next) } })
      return next
    })
    if (!claimed) return
    if (!active(claimed)) { await this.releaseTerminal(userId, claimed); return }
    if (this.stopping) abort.abort(new Error('reference worker stopping'))
    const deadline = setTimeout(() => abort.abort(new ConflictException(timeoutMessage)), Math.max(1, claimed.budget.deadlineAt - Date.now()))
    let renewing = false
    const renewal = setInterval(() => {
      if (renewing || abort.signal.aborted) return
      renewing = true
      void this.renew(userId, claimed).then(valid => { if (!valid) abort.abort(new ConflictException(staleMessage)) }).catch(() => abort.abort(new Error('reference lease unavailable'))).finally(() => { renewing = false })
    }, 1500)
    try {
      const reference = await this.untilAborted(abort.signal, async () => {
        if (!claimed.useQuestionImage) return this.ai.reviewPhotoStudySource(claimed.source.rawCard, claimed.source.model, abort.signal)
        const pages = await this.prisma.photoStudyPage.findMany({
          where: { id: { in: [...new Set(claimed.regions.map(region => region.pageId))] }, batchId: claimed.batchId, batch: { userId } },
          select: { id: true, width: true, height: true, data: true },
        })
        const image = await cropRegions(claimed.regions, pages.map(page => ({ ...page, data: Buffer.from(page.data) })))
        abort.signal.throwIfAborted()
        return this.ai.reviewPhotoStudySource(claimed.source.rawCard, claimed.source.model, abort.signal, image)
      })
      if (!referenceComplete(reference)) throw new Error('incomplete reference')
      await this.settle(userId, claimed, 'ready', reference, null)
    } catch (error) {
      if (this.stopping) await this.returnLease(userId, claimed)
      else {
        const unsolvable = error instanceof WrongQuestionAnalysisUnavailableError && error.message === '题面仍缺必要条件，请补拍或补录'
        await this.settle(userId, claimed, unsolvable ? 'unsolvable' : 'failed', undefined, Date.now() >= claimed.budget.deadlineAt ? timeoutMessage : unsolvable ? '参考答案无法确定，请补拍或补录' : '参考答案生成失败，请重新识别')
      }
    } finally {
      clearTimeout(deadline); clearInterval(renewal)
      const current = await this.prisma.photoStudyReceipt.findUnique({ where: taskKey(userId, candidateId) })
      const task = taskFrom(current?.result)
      if (task && !active(task)) await this.releaseTerminal(userId, task)
    }
  }
  private async renew(userId: number, claimed: Task): Promise<boolean> {
    return this.prisma.$transaction(async tx => {
      await this.lock(tx, `${userId}:${namespace}${claimed.candidateId}`)
      const receipt = await tx.photoStudyReceipt.findUnique({ where: taskKey(userId, claimed.candidateId) })
      const task = taskFrom(receipt?.result), now = Date.now()
      if (!this.holdsLease(task, claimed) || (task!.leaseUntil || 0) <= now || task!.budget.deadlineAt <= now) return false
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: claimed.candidateId, batch: { userId } }, include: { batch: true } })
      if (!matches(candidate, task!, userId)) return false
      await tx.photoStudyReceipt.update({ where: taskKey(userId, claimed.candidateId), data: { result: json({ ...task!, leaseUntil: Math.min(now + leaseMs, task!.budget.deadlineAt) }) } })
      return true
    })
  }
  private async settle(userId: number, claimed: Task, status: 'ready' | 'failed' | 'unsolvable', reference: Task['reference'], error: string | null): Promise<void> {
    await this.prisma.$transaction(async tx => {
      await this.lock(tx, `${userId}:${namespace}${claimed.candidateId}`)
      const receipt = await tx.photoStudyReceipt.findUnique({ where: taskKey(userId, claimed.candidateId) })
      const task = taskFrom(receipt?.result), now = Date.now()
      if (!this.holdsLease(task, claimed)) return
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: claimed.candidateId, batch: { userId } }, include: { batch: true } })
      if (!matches(candidate, task!, userId)) { status = 'failed'; reference = undefined; error = staleMessage }
      // An expired owner may record timeout, but cannot publish a successful result.
      if (task!.budget.deadlineAt <= now) { status = 'failed'; reference = undefined; error = timeoutMessage }
      else if ((task!.leaseUntil || 0) <= now) return
      await tx.photoStudyReceipt.update({ where: taskKey(userId, claimed.candidateId), data: { result: json({ ...task!, status, reference, error }) } })
    })
  }
  private async returnLease(userId: number, claimed: Task): Promise<void> {
    await this.prisma.$transaction(async tx => {
      await this.lock(tx, `${userId}:${namespace}${claimed.candidateId}`)
      const receipt = await tx.photoStudyReceipt.findUnique({ where: taskKey(userId, claimed.candidateId) })
      const task = taskFrom(receipt?.result)
      if (this.holdsLease(task, claimed)) await tx.photoStudyReceipt.update({ where: taskKey(userId, claimed.candidateId), data: { result: json({ ...task!, status: 'pending', leaseToken: undefined, leaseUntil: undefined }) } })
    })
  }
  private holdsLease(task: Task | undefined, claimed: Task) { return !!task && task.status === 'running' && task.sourceEpoch === claimed.sourceEpoch && task.fingerprint === claimed.fingerprint && task.leaseToken === claimed.leaseToken }
  private lock(tx: Tx, key: string) { return tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))` }
  private async releaseTerminal(userId: number, task: Task): Promise<void> {
    if (task.budgetReleased || active(task)) return
    await this.releaseBudget(userId, task.batchId, task.budget)
    await this.prisma.$transaction(async tx => {
      await this.lock(tx, `${userId}:${namespace}${task.candidateId}`)
      const receipt = await tx.photoStudyReceipt.findUnique({ where: taskKey(userId, task.candidateId) })
      const current = taskFrom(receipt?.result)
      if (current && current.sourceEpoch === task.sourceEpoch && !active(current)) await tx.photoStudyReceipt.update({ where: taskKey(userId, task.candidateId), data: { result: json({ ...current, budgetReleased: true }) } })
    })
  }
  private async releaseBudget(userId: number, batchId: string, budget: PhotoReferenceBudget): Promise<void> {
    await this.prisma.$transaction(async tx => {
      const operation = `batch:model:${batchId}`
      await this.lock(tx, `${userId}:${operation}`)
      const where = { userId_operation_requestId: { userId, operation, requestId: 'budget' } }
      const receipt = await tx.photoStudyReceipt.findUnique({ where })
      const state = receipt?.result as PhotoBudgetState | undefined
      if (state?.token === budget.token) {
        await tx.photoStudyReceipt.update({ where, data: { result: { startedAt: state.startedAt, ...(state.recoveryAttempts ? { recoveryAttempts: state.recoveryAttempts } : {}) } } })
      }
    })
  }
  private async untilAborted<T>(signal: AbortSignal, action: () => Promise<T>): Promise<T> {
    signal.throwIfAborted()
    let aborted!: () => void
    const cancellation = new Promise<never>((_, reject) => { aborted = () => reject(signal.reason); signal.addEventListener('abort', aborted, { once: true }) })
    try { return await Promise.race([action(), cancellation]) }
    finally { signal.removeEventListener('abort', aborted) }
  }
}
