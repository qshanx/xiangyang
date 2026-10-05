import { createHash } from 'node:crypto'
import type { ReportContent } from '../public/v1/learning-report.interface'
import { parseReportContent } from './report-content'

/** JSONB may reorder object keys; arrays and every character remain significant. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).sort().map(key =>
    `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(',')}}`
  const encoded = JSON.stringify(value)
  if (encoded === undefined || (typeof value === 'number' && !Number.isFinite(value))) throw new Error('report_snapshot_invalid')
  return encoded
}

export function canonicalReportHash(content: unknown): string {
  return createHash('sha256').update(canonicalJson(parseReportContent(content))).digest('hex')
}

export function reportBlockRefs(content: ReportContent): string[] {
  return parseReportContent(content).sections.flatMap(section => section.items.flatMap(item =>
    item.blocks.map((_, index) => `${section.id}/${item.id}/${index}`)))
}
