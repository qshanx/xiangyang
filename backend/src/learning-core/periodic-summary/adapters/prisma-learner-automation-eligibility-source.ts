import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { LearnerAutomationEligibilitySource } from '../implementation/periodic-summary-ports'

type Store = { user: { findMany(args: unknown): Promise<Array<{ id: number }>>; findUnique(args: unknown): Promise<{ id: number } | null> } }

/** Private canonical eligibility source. It never reads or persists a personal timezone. */
export class PrismaLearnerAutomationEligibilitySource implements LearnerAutomationEligibilitySource {
  constructor(private readonly store: Store) {}
  async listEligible(input: { afterLearnerRef?: string; limit: number }) {
    const after = input.afterLearnerRef ? readCanonicalNumericLearningRef(input.afterLearnerRef, 'student') : null
    const rows = await this.store.user.findMany({
      where: { status: 1, roles: { some: { role: { name: 'student' } } }, ...(after ? { id: { gt: after } } : {}) },
      select: { id: true }, orderBy: { id: 'asc' }, take: input.limit + 1,
    })
    const selected = rows.slice(0, input.limit)
    return { learnerRefs: selected.map(row => `student:${row.id}`), ...(rows.length > input.limit ? { nextLearnerRef: `student:${selected[selected.length - 1].id}` } : {}) }
  }
  async isEligible(learnerRef: string) {
    const id = readCanonicalNumericLearningRef(learnerRef, 'student')
    if (!id) return false
    return !!await this.store.user.findUnique({ where: { id, status: 1, roles: { some: { role: { name: 'student' } } } }, select: { id: true } })
  }
}
