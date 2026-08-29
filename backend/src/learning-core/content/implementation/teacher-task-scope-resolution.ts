import { createHash, randomUUID } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  ClaimTeacherTaskScopeResolutionCommand,
  ResolvedTeacherTaskScope,
  ResolveTeacherTaskScopeCommand,
} from '../public/v1/content-catalog.interface'

export type TeacherTaskScopeBinding = {
  bindingRef: string
  bindingVersion: number
  status: 'active' | 'retired'
  documentRef: string
  documentVersionRef: string
  documentTitle: string
  outlineVersionRef?: string
  sectionVersionRef?: string
  knowledgePoints: Array<{ knowledgePointRef: string; displayName: string }>
  lessonRef: string
  lessonTitle: string
}

export type TeacherTaskVersionedContent = {
  documentRef: string
  documentVersionRef: string
  documentTitle: string
  outlineVersionRef?: string
  sectionVersionRef?: string
}

export type TeacherTaskLegacyContent = TeacherTaskVersionedContent & {
  outlineRef?: string
  sectionRef?: string
}

export interface TeacherTaskScopeResolver {
  resolve(command: ResolveTeacherTaskScopeCommand): Promise<ResolvedTeacherTaskScope>
  claim(command: ClaimTeacherTaskScopeResolutionCommand): Promise<ResolvedTeacherTaskScope>
}

export type TeacherTaskScopeResolutionRecord = ResolvedTeacherTaskScope & {
  idempotencyKey: string
  requestFingerprintV2: string
  resolvedFingerprint: string
  status: 'issued' | 'claimed'
  claimedAt?: string
  claimFingerprint?: string
}

export interface TeacherTaskScopeResolutionStore {
  findByIdempotencyKey(key: string): Promise<TeacherTaskScopeResolutionRecord | undefined>
  findByResolutionRef(ref: string): Promise<TeacherTaskScopeResolutionRecord | undefined>
  save(record: TeacherTaskScopeResolutionRecord): Promise<void>
  resolveVersionedContent(selection: Extract<ResolveTeacherTaskScopeCommand['contentSelection'], { kind: 'versioned' }>): Promise<TeacherTaskVersionedContent | undefined>
  resolveLegacyContent(selection: Extract<ResolveTeacherTaskScopeCommand['contentSelection'], { kind: 'legacy' }>): Promise<TeacherTaskLegacyContent | undefined>
  findBinding(ref: string): Promise<TeacherTaskScopeBinding | undefined>
}

export class TeacherTaskScopeResolutionService implements TeacherTaskScopeResolver {
  constructor(
    private readonly store: TeacherTaskScopeResolutionStore,
    private readonly now: () => Date = () => new Date(),
    private readonly resolutionRef: () => string = () => `teacher-task-scope-resolution:${randomUUID()}`,
  ) {}

  async resolve(raw: ResolveTeacherTaskScopeCommand): Promise<ResolvedTeacherTaskScope> {
    const command = this.command(raw)
    const expectedFingerprint = hash(canonical({
      contract: 'teacher_task_scope_resolution.v2', actor: command.actor, classRef: command.classRef,
      contentSelection: command.contentSelection, targets: command.targets,
    }))
    if (command.requestFingerprintV2 !== expectedFingerprint) throw new LearningCoreError('invalid_command', 'Teacher task scope fingerprint is invalid')
    const existing = await this.store.findByIdempotencyKey(command.idempotencyKey)
    if (existing) {
      if (existing.requestFingerprintV2 !== command.requestFingerprintV2) throw conflict()
      await this.assertActiveBindings(existing.targets)
      if (existing.claimedAt || Date.parse(existing.expiresAt) > this.now().getTime()) return publicRecord(existing)
      const refreshed = { ...existing, resolvedAt: iso(this.now()), expiresAt: iso(new Date(this.now().getTime() + 15 * 60_000)) }
      await this.store.save(refreshed)
      return publicRecord(refreshed)
    }

    const content = await this.content(command)
    const targets = await this.targets(command, content)
    const resolvedAt = iso(this.now())
    const result: ResolvedTeacherTaskScope = {
      resolutionRef: this.resolutionRef(),
      kind: targets.length ? 'knowledge_targets' : 'content_only',
      classRef: command.classRef,
      contentSnapshot: content,
      targets,
      resolvedAt,
      expiresAt: iso(new Date(this.now().getTime() + 15 * 60_000)),
      contentHash: hash(canonical(content)),
    }
    const record: TeacherTaskScopeResolutionRecord = {
      ...result,
      idempotencyKey: command.idempotencyKey,
      requestFingerprintV2: command.requestFingerprintV2,
      resolvedFingerprint: hash(canonical({ contentSnapshot: result.contentSnapshot, targets: result.targets })),
      status: 'issued',
    }
    await this.store.save(record)
    return publicRecord(record)
  }

  async claim(raw: ClaimTeacherTaskScopeResolutionCommand): Promise<ResolvedTeacherTaskScope> {
    const command = this.claimCommand(raw)
    const record = await this.store.findByResolutionRef(command.resolutionRef)
    if (!record) throw new LearningCoreError('not_found', 'Teacher task scope resolution is unavailable')
    if (record.idempotencyKey !== command.idempotencyKey || record.requestFingerprintV2 !== command.requestFingerprintV2) throw conflict()
    await this.assertActiveBindings(record.targets)
    if (record.claimedAt) return publicRecord(record)
    if (Date.parse(record.expiresAt) <= this.now().getTime()) throw new LearningCoreError('invalid_state', 'Teacher task scope resolution has expired')
    const claimed = { ...record, status: 'claimed' as const, claimedAt: iso(this.now()), claimFingerprint: command.requestFingerprintV2 }
    await this.store.save(claimed)
    return publicRecord(claimed)
  }

  private async assertActiveBindings(targets: ResolvedTeacherTaskScope['targets']) {
    for (const target of targets) {
      const binding = await this.store.findBinding(target.bindingRef)
      if (!binding || binding.status !== 'active' || binding.bindingVersion !== target.bindingVersion) {
        throw new LearningCoreError('invalid_state', 'Teacher task scope binding is no longer active')
      }
    }
  }

  private async content(command: ReturnType<TeacherTaskScopeResolutionService['command']>) {
    if (!command.contentSelection) throw new LearningCoreError('invalid_command', 'Teacher task scope requires a content selection')
    const content = command.contentSelection.kind === 'versioned'
      ? await this.store.resolveVersionedContent(command.contentSelection)
      : await this.store.resolveLegacyContent(command.contentSelection)
    if (!content) throw new LearningCoreError('invalid_state', 'Teacher task content selection is unavailable')
    return {
      documentRef: content.documentRef,
      documentVersionRef: content.documentVersionRef,
      ...(content.outlineVersionRef ? { outlineVersionRef: content.outlineVersionRef } : {}),
      ...(content.sectionVersionRef ? { sectionVersionRef: content.sectionVersionRef } : {}),
      displayTitleSnapshot: content.documentTitle,
    }
  }

  private async targets(command: ReturnType<TeacherTaskScopeResolutionService['command']>, content: ResolvedTeacherTaskScope['contentSnapshot']) {
    if (!command.targets.length) return []
    if (command.contentSelection?.kind !== 'versioned') throw new LearningCoreError('invalid_command', 'Knowledge targets require a versioned content selection')
    const resolved = [] as ResolvedTeacherTaskScope['targets']
    for (const target of command.targets) {
      const binding = await this.store.findBinding(target.bindingRef)
      if (!binding || binding.status !== 'active' || binding.documentVersionRef !== content.documentVersionRef
        || (content.outlineVersionRef !== undefined && binding.outlineVersionRef !== content.outlineVersionRef)
        || (content.sectionVersionRef !== undefined && binding.sectionVersionRef !== content.sectionVersionRef)) {
        throw new LearningCoreError('invalid_state', 'Teacher task target binding is unavailable')
      }
      const point = binding.knowledgePoints.find(item => item.knowledgePointRef === target.knowledgePointRef)
      if (!point) throw new LearningCoreError('invalid_state', 'Teacher task knowledge point is unavailable')
      resolved.push({
        knowledgePointRef: point.knowledgePointRef, knowledgePointDisplayNameSnapshot: point.displayName,
        lessonRef: binding.lessonRef, lessonDisplayNameSnapshot: binding.lessonTitle,
        bindingRef: binding.bindingRef, bindingVersion: binding.bindingVersion,
      })
    }
    return resolved
  }

  private command(value: ResolveTeacherTaskScopeCommand) {
    if (!value || value.actor?.role !== 'teacher' || !ref(value.actor.actorId, 'teacher') || !ref(value.classRef, 'class') || !key(value.idempotencyKey) || !hashValue(value.requestFingerprintV2) || !trace(value.context)
      || !Array.isArray(value.targets) || !value.contentSelection || !selection(value.contentSelection)) {
      throw new LearningCoreError('invalid_command', 'Teacher task scope resolution is invalid')
    }
    const targets = value.targets.map(target => ({ knowledgePointRef: target?.knowledgePointRef, bindingRef: target?.bindingRef }))
    if (targets.some(target => !ref(target.knowledgePointRef, 'knowledge-point') || !bindingRef(target.bindingRef))
      || new Set(targets.map(target => target.knowledgePointRef)).size !== targets.length) {
      throw new LearningCoreError('invalid_command', 'Teacher task scope targets are invalid')
    }
    return { ...value, idempotencyKey: value.idempotencyKey.trim(), targets: targets.sort((left, right) => left.knowledgePointRef.localeCompare(right.knowledgePointRef) || left.bindingRef.localeCompare(right.bindingRef)) }
  }

  private claimCommand(value: ClaimTeacherTaskScopeResolutionCommand) {
    if (!value || !resolutionRef(value.resolutionRef) || !key(value.idempotencyKey) || !hashValue(value.requestFingerprintV2)) {
      throw new LearningCoreError('invalid_command', 'Teacher task scope claim is invalid')
    }
    return { resolutionRef: value.resolutionRef, idempotencyKey: value.idempotencyKey.trim(), requestFingerprintV2: value.requestFingerprintV2 }
  }
}

function publicRecord(record: TeacherTaskScopeResolutionRecord): ResolvedTeacherTaskScope {
  const { idempotencyKey: _key, requestFingerprintV2: _request, resolvedFingerprint: _resolved, status: _status, claimedAt: _claimedAt, claimFingerprint: _claim, ...result } = record
  return result
}
function conflict() { return new LearningCoreError('idempotency_conflict', 'Idempotency-Key has already been used for another command') }
function iso(value: Date) { return value.toISOString() }
function ref(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
function bindingRef(value: unknown) { return typeof value === 'string' && /^course-content-binding:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) }
function resolutionRef(value: unknown) { return typeof value === 'string' && /^teacher-task-scope-resolution:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) }
function key(value: unknown) { return typeof value === 'string' && !!value.trim() && value.trim().length <= 160 }
function hashValue(value: unknown) { return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value) }
function trace(value: unknown) {
  const context = value as { requestId?: unknown; correlationId?: unknown; occurredAt?: unknown }
  return [context?.requestId, context?.correlationId].every(item => typeof item === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(item))
    && typeof context?.occurredAt === 'string' && new Date(context.occurredAt).toISOString() === context.occurredAt
}
function selection(value: ResolveTeacherTaskScopeCommand['contentSelection']) {
  if (!value || (value.kind !== 'legacy' && value.kind !== 'versioned')) return false
  if (value.kind === 'legacy') return ref(value.documentRef, 'document') && (value.outlineRef === undefined || ref(value.outlineRef, 'document-outline')) && (value.sectionRef === undefined || ref(value.sectionRef, 'document-section'))
  return versionRef(value.documentVersionRef) && (value.outlineVersionRef === undefined || versionedRef(value.outlineVersionRef, 'document-outline-version')) && (value.sectionVersionRef === undefined || versionedRef(value.sectionVersionRef, 'document-section-version'))
}
function versionRef(value: unknown) { return typeof value === 'string' && /^document-version:[1-9]\d*:[1-9]\d*$/.test(value) }
function versionedRef(value: unknown, prefix: string) { return typeof value === 'string' && value.startsWith(`${prefix}:`) && value.length <= 220 }
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(name => `${JSON.stringify(name)}:${canonical(record[name])}`).join(',')}}`
  }
  return JSON.stringify(value)
}
function hash(value: string) { return createHash('sha256').update(value).digest('hex') }
