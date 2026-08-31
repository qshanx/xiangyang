type CatalogEntry = {
  lessonId: number
  sectionVersionRef: string
  name: string
  description: string
  difficulty: 1 | 2 | 3
  sortOrder: number
}

type CatalogStore = {
  $transaction<T>(work: (tx: any) => Promise<T>): Promise<T>
}

/**
 * A controlled management capability for human-reviewed textbook knowledge
 * points. It has no AI dependency and no HTTP route; an operator supplies the
 * reviewed manifest and approval reference through the gated script.
 */
export class ReviewedLessonKnowledgePointCatalog {
  constructor(private readonly store: CatalogStore) {}

  async apply(input: { actorId: number; approvalRef: string; entries: CatalogEntry[] }) {
    this.input(input)
    return this.store.$transaction(async tx => {
      const result: Array<{ knowledgePointRef: string; lessonRef: string; sectionVersionRef: string }> = []
      for (const entry of input.entries) {
        await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', `reviewed-textbook-kp:${entry.lessonId}`)
        const lesson = await tx.chapter.findUnique({ where: { id: entry.lessonId }, select: { id: true, type: true } })
        if (!lesson || lesson.type !== 'lesson') throw new Error('REVIEWED_KNOWLEDGE_POINT_SCOPE_INVALID')
        const binding = await tx.courseContentScopeBinding.findFirst({
          where: { lessonId: entry.lessonId, status: 'active', sectionVersion: { sectionRef: entry.sectionVersionRef } },
          select: { id: true, sectionVersion: { select: { sectionRef: true } } },
        })
        if (!binding?.sectionVersion || binding.sectionVersion.sectionRef !== entry.sectionVersionRef) throw new Error('REVIEWED_KNOWLEDGE_POINT_SCOPE_INVALID')
        const existing = await tx.knowledgePoint.findFirst({ where: { chapterId: entry.lessonId, name: entry.name }, select: { id: true, chapterId: true, name: true, description: true, difficulty: true, sortOrder: true } })
        if (existing) {
          if (existing.description !== entry.description || existing.difficulty !== entry.difficulty || existing.sortOrder !== entry.sortOrder) throw new Error('REVIEWED_KNOWLEDGE_POINT_CONFLICT')
          result.push({ knowledgePointRef: `knowledge-point:${existing.id}`, lessonRef: `lesson:${entry.lessonId}`, sectionVersionRef: entry.sectionVersionRef })
          continue
        }
        const point = await tx.knowledgePoint.create({ data: { chapterId: entry.lessonId, name: entry.name, description: entry.description, difficulty: entry.difficulty, sortOrder: entry.sortOrder }, select: { id: true } })
        await tx.auditLog.create({
          data: {
            userId: input.actorId, auditType: 'textbook_kp_review', targetType: 'knowledge_point', targetId: point.id,
            action: 'reviewed_textbook_knowledge_point_created', beforeValue: null,
            afterValue: { afterValue: { approvalRef: input.approvalRef, lessonRef: `lesson:${entry.lessonId}`, sectionVersionRef: entry.sectionVersionRef, name: entry.name }, context: { source: 'reviewed-lesson-knowledge-point-catalog.v1' } },
            ipAddress: 'server',
          },
        })
        result.push({ knowledgePointRef: `knowledge-point:${point.id}`, lessonRef: `lesson:${entry.lessonId}`, sectionVersionRef: entry.sectionVersionRef })
      }
      return result
    })
  }

  private input(value: { actorId: number; approvalRef: string; entries: CatalogEntry[] }) {
    if (!Number.isSafeInteger(value.actorId) || value.actorId < 1 || typeof value.approvalRef !== 'string' || !/^approval:[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(value.approvalRef)
      || !Array.isArray(value.entries) || value.entries.length < 1 || value.entries.length > 64) throw new Error('REVIEWED_KNOWLEDGE_POINT_INPUT_INVALID')
    const identities = new Set<string>()
    for (const entry of value.entries) {
      if (!Number.isSafeInteger(entry.lessonId) || entry.lessonId < 1
        || typeof entry.sectionVersionRef !== 'string' || !/^document-section-version:document-outline-version:document-version:[1-9]\d*:[1-9]\d*:[1-9]\d*:[^\s:]{1,20}$/.test(entry.sectionVersionRef)
        || !this.text(entry.name, 1, 200) || !this.text(entry.description, 1, 4000)
        || ![1, 2, 3].includes(entry.difficulty) || !Number.isSafeInteger(entry.sortOrder) || entry.sortOrder < 0 || entry.sortOrder > 9999) throw new Error('REVIEWED_KNOWLEDGE_POINT_INPUT_INVALID')
      const identity = `${entry.lessonId}:${entry.sectionVersionRef}:${entry.name}`
      if (identities.has(identity)) throw new Error('REVIEWED_KNOWLEDGE_POINT_INPUT_INVALID')
      identities.add(identity)
    }
  }

  private text(value: unknown, min: number, max: number): value is string { return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max }
}
