import type {
  LearningAccessAudit,
  LearningAccessAuditRecord,
} from '../../implementation/learning-access-audit'

export class InMemoryLearningAccessAudit implements LearningAccessAudit {
  private readonly records: LearningAccessAuditRecord[] = []

  entries(): readonly LearningAccessAuditRecord[] {
    return this.records
  }

  async record(entry: LearningAccessAuditRecord): Promise<string> {
    this.records.push(entry)
    return `learning-access-audit:${this.records.length}`
  }
}
