import { z } from 'zod'
import type { ReportContent } from '../public/v1/learning-report.interface'
import { reportBlockRefs } from './report-candidate'

const schema = z.strictObject({
  bodyFontPt: z.number().int().min(10).max(24).default(11),
  marginTwips: z.number().int().min(720).max(1800).optional(),
  tableWidthTwips: z.number().int().min(4000).max(9360).optional(),
  imageMaxWidthPx: z.number().int().min(100).max(520).default(520),
  pageBreakBefore: z.array(z.string()).max(500).default([]),
})
export type ReportLayout = Omit<z.infer<typeof schema>, 'tableWidthTwips'> & { tableWidthTwips: number }

export function parseReportLayout(input: unknown, content: ReportContent): ReportLayout {
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new Error('report_layout_invalid')
  const layout = { ...parsed.data, tableWidthTwips: parsed.data.tableWidthTwips ?? Math.min(9360, 11906 - 2 * (parsed.data.marginTwips ?? 1273)) }, refs = new Set(reportBlockRefs(content))
  if (new Set(layout.pageBreakBefore).size !== layout.pageBreakBefore.length || layout.pageBreakBefore.some(ref => !refs.has(ref)) ||
    layout.tableWidthTwips > 11906 - 2 * (layout.marginTwips ?? 1273)) throw new Error('report_layout_invalid')
  return layout
}
