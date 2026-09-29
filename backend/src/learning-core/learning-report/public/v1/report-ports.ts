import type { ChatCompletionMessage } from '../../../ports/chat-completion.port'
import type { LearningReport, ReportVersion } from './learning-report.interface'

export const REPORT_COMMANDS = Symbol('REPORT_COMMANDS')
export const REPORT_VERSION_READER = Symbol('REPORT_VERSION_READER')
export const REPORT_FILE_READER = Symbol('REPORT_FILE_READER')

export type ReportCommands = Pick<LearningReport, 'request' | 'job' | 'retry'>
export type ReportCompletion = (messages: ChatCompletionMessage[]) => Promise<string>

/** Trusted HTTP adapters authorize the learner before calling these scoped reads.
 * fileKey is an opaque internal reference and must never be sent in a response. */
export interface ReportVersionReader {
  published(learnerId: number, reportId: string, version: number | null): Promise<ReportVersion & { fileKey: string }>
  listPublished(learnerId: number, parentUserId: number, from: Date, to: Date, cursor: { at: string; id: string } | null): Promise<{
    items: Array<{ reportId: string; title: string; latestVersion: number; readVersion: number; publishedAt: string }>
    nextCursor: string | null
  }>
  versions(learnerId: number, reportId: string): Promise<Array<{ version: number; publishedAt: string }>>
  markRead(learnerId: number, parentUserId: number, reportId: string, version: number): Promise<void>
}

/** File reads follow an authorized, learner-scoped published-version lookup. */
export interface ReportFileReader {
  readReportFile(fileKey: string): Promise<Buffer>
  readReportImage(fileKey: string, contentHash: string, assetId: string): Promise<{ bytes: Buffer; mimeType: string }>
}
