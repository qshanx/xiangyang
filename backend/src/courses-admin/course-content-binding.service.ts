import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'

type TraceContext = { requestId: string; correlationId: string }
type ScopeCommand = { lessonId: number; documentVersionRef: string; outlineVersionRef?: string; sectionVersionRef?: string; idempotencyKey: string; context: TraceContext }
type ReassignCommand = { lessonId: number; expectedUpdatedAt: string; reason: string; idempotencyKey: string; context: TraceContext }

@Injectable()
export class CourseContentBindingService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async list(lessonId?: number) {
    if (lessonId !== undefined) this.positive(lessonId, 'lessonId')
    const rows = await (this.prisma as any).courseContentScopeBinding.findMany({
      where: lessonId === undefined ? undefined : { lessonId }, select: this.bindingSelect(),
      orderBy: [{ lessonId: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    })
    return rows.map((row: any) => this.publicBinding(row))
  }

  async create(raw: ScopeCommand, actorId: number) {
    const command = this.scopeCommand(raw); this.actor(actorId)
    return (this.prisma as any).$transaction(async (tx: any) => {
      const fingerprint = this.fingerprint('create', command)
      await this.lockReceipt(tx, actorId, command.idempotencyKey)
      const replay = await this.replay(tx, actorId, command.idempotencyKey, fingerprint)
      if (replay) return this.publicBinding(replay)
      await this.lockLesson(tx, command.lessonId); await this.lockActive(tx, command.lessonId)
      const scope = await this.readyScope(tx, command)
      const generation = await this.nextGeneration(tx, scope.scopeFingerprint)
      try {
        const binding = await tx.courseContentScopeBinding.create({
          data: { bindingRef: `course-content-binding:${randomUUID()}`, lessonId: command.lessonId, documentVersionId: scope.documentVersionId, outlineVersionId: scope.outlineVersionId, sectionVersionId: scope.sectionVersionId, scopeFingerprint: scope.scopeFingerprint, generation, status: 'active', createdById: actorId },
          select: this.bindingSelect(),
        })
        await this.writeReceipt(tx, actorId, command.idempotencyKey, fingerprint, binding.id)
        await this.audit(tx, actorId, 'course_content_scope_binding', binding.id, 'course_content_binding_created', null, { bindingRef: binding.bindingRef, scopeFingerprint: scope.scopeFingerprint }, command.context)
        return this.publicBinding(binding)
      } catch (error) {
        if ((error as { code?: string }).code !== 'P2002') throw error
        throw new ConflictException('内容范围已存在有效绑定')
      }
    })
  }

  async replace(bindingRef: string, raw: ScopeCommand & { reason: string }, actorId: number) {
    this.bindingRef(bindingRef)
    const command = { ...this.scopeCommand(raw), reason: this.reason(raw.reason) }; this.actor(actorId)
    return (this.prisma as any).$transaction(async (tx: any) => {
      const fingerprint = this.fingerprint('replace', { bindingRef, ...command })
      await this.lockReceipt(tx, actorId, command.idempotencyKey)
      const replay = await this.replay(tx, actorId, command.idempotencyKey, fingerprint)
      if (replay) return this.publicBinding(replay)
      const discovered = await tx.courseContentScopeBinding.findUnique({ where: { bindingRef }, select: { lessonId: true } })
      if (!discovered) throw new NotFoundException('内容绑定不存在')
      if (discovered.lessonId !== command.lessonId) throw new BadRequestException('替代目标必须属于同一课时')
      await this.lockLesson(tx, discovered.lessonId); await this.lockActive(tx, discovered.lessonId)
      const predecessor = await tx.courseContentScopeBinding.findUnique({ where: { bindingRef }, select: this.bindingSelect() })
      if (!predecessor || predecessor.status !== 'active') throw new NotFoundException('有效内容绑定不存在')
      const scope = await this.readyScope(tx, command)
      if (scope.scopeFingerprint === predecessor.scopeFingerprint) throw new ConflictException('替代范围与当前绑定相同')
      const generation = await this.nextGeneration(tx, scope.scopeFingerprint)
      try {
        const successor = await tx.courseContentScopeBinding.create({
          data: { bindingRef: `course-content-binding:${randomUUID()}`, lessonId: predecessor.lessonId, documentVersionId: scope.documentVersionId, outlineVersionId: scope.outlineVersionId, sectionVersionId: scope.sectionVersionId, scopeFingerprint: scope.scopeFingerprint, generation, status: 'active', createdById: actorId, supersedesBindingId: predecessor.id },
          select: this.bindingSelect(),
        })
        await tx.courseContentScopeBinding.update({ where: { id: predecessor.id }, data: { status: 'retired', stateVersion: { increment: 1 }, retiredById: actorId, retiredAt: new Date(), retireReason: command.reason } })
        await this.writeReceipt(tx, actorId, command.idempotencyKey, fingerprint, successor.id)
        await this.audit(tx, actorId, 'course_content_scope_binding', successor.id, 'course_content_binding_replaced', { bindingRef: predecessor.bindingRef, status: 'active' }, { bindingRef: successor.bindingRef, reason: command.reason }, command.context)
        return this.publicBinding(successor)
      } catch (error) {
        if ((error as { code?: string }).code !== 'P2002') throw error
        throw new ConflictException('内容范围已存在有效绑定')
      }
    })
  }

  async retire(bindingRef: string, raw: { idempotencyKey: string; reason: string; context: TraceContext }, actorId: number) {
    this.bindingRef(bindingRef); this.actor(actorId)
    const command = { idempotencyKey: this.key(raw.idempotencyKey), reason: this.reason(raw.reason), context: this.trace(raw.context) }
    return (this.prisma as any).$transaction(async (tx: any) => {
      const fingerprint = this.fingerprint('retire', { bindingRef, reason: command.reason })
      await this.lockReceipt(tx, actorId, command.idempotencyKey)
      const replay = await this.replay(tx, actorId, command.idempotencyKey, fingerprint)
      if (replay) return this.publicBinding(replay)
      const discovered = await tx.courseContentScopeBinding.findUnique({ where: { bindingRef }, select: { lessonId: true } })
      if (!discovered) throw new NotFoundException('内容绑定不存在')
      await this.lockLesson(tx, discovered.lessonId); await this.lockActive(tx, discovered.lessonId)
      const binding = await tx.courseContentScopeBinding.findUnique({ where: { bindingRef }, select: this.bindingSelect() })
      if (!binding || binding.status !== 'active') throw new NotFoundException('有效内容绑定不存在')
      const retired = await tx.courseContentScopeBinding.update({ where: { id: binding.id }, data: { status: 'retired', stateVersion: { increment: 1 }, retiredById: actorId, retiredAt: new Date(), retireReason: command.reason }, select: this.bindingSelect() })
      await this.writeReceipt(tx, actorId, command.idempotencyKey, fingerprint, retired.id)
      await this.audit(tx, actorId, 'course_content_scope_binding', retired.id, 'course_content_binding_retired', { status: 'active' }, { status: 'retired', reason: command.reason }, command.context)
      return this.publicBinding(retired)
    })
  }

  async reassignKnowledgePoint(knowledgePointId: number, raw: ReassignCommand, actorId: number) {
    this.positive(knowledgePointId, 'knowledgePointId'); this.positive(raw.lessonId, 'lessonId'); this.actor(actorId)
    const command = { ...raw, idempotencyKey: this.key(raw.idempotencyKey), reason: this.reason(raw.reason), expectedUpdatedAt: this.utc(raw.expectedUpdatedAt), context: this.trace(raw.context) }
    return (this.prisma as any).$transaction(async (tx: any) => {
      const fingerprint = this.fingerprint('reassign_knowledge_point', { knowledgePointId, ...command })
      await this.lockReceipt(tx, actorId, command.idempotencyKey)
      const existing = await tx.knowledgePointLessonReassignment.findUnique({ where: { actorId_idempotencyKey: { actorId, idempotencyKey: command.idempotencyKey } } })
      if (existing) {
        if (existing.commandFingerprint !== fingerprint) throw new ConflictException('Idempotency-Key 已用于不同命令')
        return this.publicReassignment(existing)
      }
      const point = await tx.knowledgePoint.findUnique({ where: { id: knowledgePointId } })
      if (!point) throw new NotFoundException('知识点不存在')
      const lesson = await tx.chapter.findUnique({ where: { id: command.lessonId }, select: { id: true, type: true } })
      if (!lesson || lesson.type !== 'lesson') throw new BadRequestException('知识点只能重绑到有效课时')
      if (point.updatedAt.getTime() !== command.expectedUpdatedAt.getTime()) throw new ConflictException('知识点已被更新，请刷新后重试')
      const changed = await tx.knowledgePoint.updateMany({ where: { id: knowledgePointId, updatedAt: command.expectedUpdatedAt }, data: { chapterId: lesson.id } })
      if (changed.count !== 1) throw new ConflictException('知识点已被更新，请刷新后重试')
      const reassignment = await tx.knowledgePointLessonReassignment.create({ data: { knowledgePointId, oldChapterId: point.chapterId, newLessonId: lesson.id, expectedUpdatedAt: command.expectedUpdatedAt, reason: command.reason, actorId, idempotencyKey: command.idempotencyKey, commandFingerprint: fingerprint } })
      await this.audit(tx, actorId, 'knowledge_point', knowledgePointId, 'knowledge_point_reassigned_lesson', { chapterId: point.chapterId }, { chapterId: lesson.id, reason: command.reason }, command.context)
      return this.publicReassignment(reassignment)
    })
  }

  private async readyScope(tx: any, command: ScopeCommand) {
    const lesson = await tx.chapter.findUnique({ where: { id: command.lessonId }, select: { id: true, type: true } })
    if (!lesson || lesson.type !== 'lesson') throw new BadRequestException('仅有效 lesson 可绑定教材范围')
    const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: command.documentVersionRef }, select: { id: true, versionRef: true, status: true } })
    if (!version || version.status !== 'ready') throw new BadRequestException('教材版本必须处于 ready 状态')
    const outline = command.outlineVersionRef ? await tx.documentOutlineVersion.findUnique({ where: { outlineRef: command.outlineVersionRef }, select: { id: true, outlineRef: true, documentVersionId: true } }) : null
    const section = command.sectionVersionRef ? await tx.documentSectionVersion.findUnique({ where: { sectionRef: command.sectionVersionRef }, select: { id: true, sectionRef: true, outlineVersionId: true, documentVersionId: true } }) : null
    await this.lockTarget(tx, version.id, outline?.id, section?.id)
    if (command.outlineVersionRef && (!outline || outline.documentVersionId !== version.id)) throw new BadRequestException('目录必须属于指定教材版本')
    if (command.sectionVersionRef && (!outline || !section || section.outlineVersionId !== outline.id || section.documentVersionId !== version.id)) throw new BadRequestException('小节必须同时固定同版本目录')
    return { documentVersionId: version.id, outlineVersionId: outline?.id ?? null, sectionVersionId: section?.id ?? null, scopeFingerprint: this.scopeHash(lesson.id, version.versionRef, outline?.outlineRef, section?.sectionRef) }
  }

  private async replay(tx: any, actorId: number, idempotencyKey: string, fingerprint: string) {
    const receipt = await tx.courseContentScopeBindingIdempotency.findUnique({ where: { actorId_idempotencyKey: { actorId, idempotencyKey } }, include: { binding: { select: this.bindingSelect() } } })
    if (!receipt) return null
    if (receipt.commandFingerprint !== fingerprint) throw new ConflictException('Idempotency-Key 已用于不同命令')
    return receipt.binding
  }
  private async nextGeneration(tx: any, scopeFingerprint: string) { const previous = await tx.courseContentScopeBinding.aggregate({ where: { scopeFingerprint }, _max: { generation: true } }); return (previous._max.generation ?? 0) + 1 }
  private async writeReceipt(tx: any, actorId: number, key: string, fingerprint: string, bindingId: number) { await tx.courseContentScopeBindingIdempotency.create({ data: { actorId, idempotencyKey: key, fingerprintVersion: 'v1', commandFingerprint: fingerprint, bindingId } }) }
  private async lockReceipt(tx: any, actorId: number, key: string) { const execute = tx.$executeRawUnsafe ?? tx.$queryRawUnsafe; await execute.call(tx, 'SELECT pg_advisory_xact_lock(hashtext($1))', `course-content-binding:v1:${actorId}:${key}`) }
  private async lockLesson(tx: any, lessonId: number) { await tx.$queryRawUnsafe('SELECT id FROM chapters WHERE id = $1 FOR UPDATE', lessonId) }
  private async lockActive(tx: any, lessonId: number) { await tx.$queryRawUnsafe("SELECT id FROM course_content_scope_bindings WHERE lesson_id = $1 AND status = 'active' FOR UPDATE", lessonId) }
  private async lockTarget(tx: any, versionId: number, outlineId?: number, sectionId?: number) { await tx.$queryRawUnsafe('SELECT id FROM rag.knowledge_document_versions WHERE id = $1 FOR SHARE', versionId); if (outlineId) await tx.$queryRawUnsafe('SELECT id FROM rag.document_outline_versions WHERE id = $1 FOR SHARE', outlineId); if (sectionId) await tx.$queryRawUnsafe('SELECT id FROM rag.document_section_versions WHERE id = $1 FOR SHARE', sectionId) }
  private async audit(tx: any, actorId: number, targetType: string, targetId: number, action: string, beforeValue: unknown, afterValue: unknown, context: TraceContext) { await tx.auditLog.create({ data: { userId: actorId, auditType: 'course_content_scope', targetType, targetId, action, beforeValue, afterValue: { afterValue, context }, ipAddress: 'server' } }) }

  private publicBinding(row: any) { return { bindingRef: row.bindingRef, lessonRef: `lesson:${row.lessonId}`, documentVersionRef: row.documentVersion.versionRef, ...(row.outlineVersion ? { outlineVersionRef: row.outlineVersion.outlineRef } : {}), ...(row.sectionVersion ? { sectionVersionRef: row.sectionVersion.sectionRef } : {}), generation: row.generation, status: row.status, stateVersion: row.stateVersion, createdAt: row.createdAt, ...(row.retiredAt ? { retiredAt: row.retiredAt } : {}), ...(row.retireReason ? { retireReason: row.retireReason } : {}), ...(row.supersedes ? { supersedesBindingRef: row.supersedes.bindingRef } : {}) } }
  private publicReassignment(row: any) { return { knowledgePointRef: `knowledge-point:${row.knowledgePointId}`, previousChapterRef: `chapter:${row.oldChapterId}`, lessonRef: `lesson:${row.newLessonId}`, expectedUpdatedAt: row.expectedUpdatedAt, createdAt: row.createdAt } }
  private bindingSelect() { return { id: true, bindingRef: true, lessonId: true, generation: true, status: true, stateVersion: true, createdAt: true, retiredAt: true, retireReason: true, documentVersion: { select: { versionRef: true } }, outlineVersion: { select: { outlineRef: true } }, sectionVersion: { select: { sectionRef: true } }, supersedes: { select: { bindingRef: true } } } }
  private scopeCommand(value: ScopeCommand): ScopeCommand { this.positive(value.lessonId, 'lessonId'); return { lessonId: value.lessonId, documentVersionRef: this.versionRef(value.documentVersionRef), ...(value.outlineVersionRef ? { outlineVersionRef: this.ref(value.outlineVersionRef, 'document-outline-version:', 'outlineVersionRef') } : {}), ...(value.sectionVersionRef ? { sectionVersionRef: this.ref(value.sectionVersionRef, 'document-section-version:', 'sectionVersionRef') } : {}), idempotencyKey: this.key(value.idempotencyKey), context: this.trace(value.context) } }
  private scopeHash(lessonId: number, documentVersionRef: string, outlineVersionRef?: string, sectionVersionRef?: string) { return this.hash(this.json({ v: 1, lessonRef: `lesson:${lessonId}`, documentVersionRef, ...(outlineVersionRef ? { outlineVersionRef } : {}), ...(sectionVersionRef ? { sectionVersionRef } : {}) })) }
  private fingerprint(kind: string, value: object) { const { idempotencyKey: _key, context: _trace, ...meaning } = value as Record<string, unknown>; return this.hash(this.json({ v: 1, kind, ...meaning })) }
  private json(value: unknown): string { if (value instanceof Date) return JSON.stringify(value.toISOString()); if (Array.isArray(value)) return `[${value.map(item => this.json(item)).join(',')}]`; if (value && typeof value === 'object') { const record = value as Record<string, unknown>; return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${this.json(record[key])}`).join(',')}}` }; return JSON.stringify(value) }
  private hash(value: string) { return createHash('sha256').update(value).digest('hex') }
  private actor(value: number) { this.positive(value, 'actorId') }
  private positive(value: number, name: string) { if (!Number.isSafeInteger(value) || value <= 0) throw new BadRequestException(`${name} 必须是正整数`) }
  private versionRef(value: string) { if (typeof value !== 'string' || !/^document-version:[1-9]\d*:[1-9]\d*$/.test(value.trim())) throw new BadRequestException('documentVersionRef 非法'); return value.trim() }
  private bindingRef(value: string) { if (typeof value !== 'string' || !/^course-content-binding:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.trim())) throw new BadRequestException('bindingRef 非法'); return value.trim() }
  private ref(value: string, prefix: string, name: string) { if (typeof value !== 'string' || !value.trim().startsWith(prefix) || value.trim().length > 220) throw new BadRequestException(`${name} 非法`); return value.trim() }
  private reason(value: string) { if (typeof value !== 'string' || !value.trim() || value.trim().length > 500) throw new BadRequestException('必须提供不超过 500 字的原因'); return value.trim() }
  private key(value: string) { if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) throw new BadRequestException('必须提供有效的 Idempotency-Key'); return value.trim() }
  private trace(value: TraceContext) { return { requestId: this.traceValue(value?.requestId, 'X-Request-Id'), correlationId: this.traceValue(value?.correlationId, 'X-Correlation-Id') } }
  private traceValue(value: unknown, name: string) { if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(value.trim())) throw new BadRequestException(`${name} 非法`); return value.trim() }
  private utc(value: string) { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) throw new BadRequestException('expectedUpdatedAt 必须是 UTC ISO 毫秒时间'); const date = new Date(value); if (Number.isNaN(date.getTime()) || date.toISOString() !== value) throw new BadRequestException('expectedUpdatedAt 必须是 UTC ISO 毫秒时间'); return date }
}
