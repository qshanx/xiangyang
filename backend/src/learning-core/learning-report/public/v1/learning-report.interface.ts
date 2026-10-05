export type Actor = { userId: number; role: 'student' | 'parent' }
export type Scope = {
  sessionId: number; cutoffSequence: number
  subjects: string[]; from: string | null; to: string | null
}
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'math'; latex: string }
export type Block =
  | { kind: 'paragraph'; content: Inline[] }
  | { kind: 'table'; headers: string[]; rows: Inline[][][] }
  | { kind: 'image'; assetId: string; alt: string }
export type ReportItem = {
  id: string; title: string; blocks: Block[]
  basis: 'observed' | 'inferred' | 'suggested'
  evidenceRefs: string[]
  questionIds: string[]; answerFor: string[]
}
export type ReportContent = {
  schemaVersion: 1; title: string; learnerName: string; scope: Scope
  sections: Array<{
    id: string; title: string
    kind: 'goals' | 'diagnosis' | 'mistakes' | 'explanation' | 'practice' | 'plan' | 'answers' | 'self_check' | 'other'
    subject: string | null; items: ReportItem[]
  }>
  limitations: string[]
}
export type ReportVersion = {
  reportId: string; version: number; content: ReportContent
  publishedAt: string; sourceMessageIds: number[]; contentHash: string
}
export type ReportJob = {
  id: string; reportId: string; requestedVersion: number
  status: 'collecting' | 'rendering' | 'completed' | 'failed'
  errorCode: string | null
}
export type GenerateRequest = {
  actor: Actor; scope: Scope; requestMessageId: number
  requestKey: string; instruction: string
  reportId: string | null; baseVersion: number | null
}
export interface LearningReport {
  request(input: GenerateRequest): Promise<ReportJob>
  job(actor: Actor, jobId: string): Promise<ReportJob>
  retry(actor: Actor, jobId: string, requestKey: string): Promise<ReportJob>
  read(actor: Actor, learnerId: number, reportId: string, version: number | null): Promise<ReportVersion>
  list(actor: Actor, learnerId: number, from: string, to: string, cursor: string | null): Promise<{
    items: Array<{ reportId: string; title: string; latestVersion: number; readVersion: number; publishedAt: string }>
    nextCursor: string | null
  }>
  versions(actor: Actor, learnerId: number, reportId: string): Promise<Array<{ version: number; publishedAt: string }>>
  markRead(actor: Actor, learnerId: number, reportId: string, version: number): Promise<void>
  download(actor: Actor, learnerId: number, reportId: string, version: number): Promise<{ fileName: string; bytes: Buffer }>
}
