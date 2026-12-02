import { ConflictException, NotFoundException } from '@nestjs/common'
import type { PhotoPageAgentView, WholePageReview, WholePageSource } from './photo-agent-contract'
import { decodePhotoAssessment } from './photo-agent-contract'
import { cropRegions, mergeOverlappingPreviewRegions, validateRegions } from './photo-regions'
import type { Region } from './photo-study.types'

type CandidateSource = { source?: unknown; regions: unknown; review?: unknown; status?: string }
type SourcePage = { id: string; mimeType?: string; width: number; height: number; data: Uint8Array; agentState?: unknown }
export function wholePageTeachingBatch(batch: { mode: string; contractVersion: number }) {
  return batch.mode === 'teacher' && batch.contractVersion === 3
}
export function needsRecordedAnswerReview(candidate: { source?: unknown; lineage: unknown; status: string }, batch: { mode: string; contractVersion: number }): boolean {
  const lineage = candidate.lineage as { predecessorIds?: unknown } | null
  return batch.mode === 'collect' && batch.contractVersion === 3 && candidate.status !== 'collected' && candidate.status !== 'superseded'
    && Array.isArray(lineage?.predecessorIds) && lineage.predecessorIds.length > 0 && !!wholePageSource(candidate)
}
export function photoUserEdited(candidate: { recognitionEvidence?: unknown }): boolean {
  const evidence = candidate.recognitionEvidence
  return !!evidence && typeof evidence === 'object' && !Array.isArray(evidence) && (evidence as { source?: unknown }).source === 'user'
}
export function wholePageSource(candidate: { source?: unknown }): WholePageSource | null {
  if (candidate.source == null) return null
  const source = candidate.source as WholePageSource
  if (!source || source.kind !== 'whole_page' || typeof source.pageId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(source.pageId) || typeof source.questionKey !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(source.questionKey) || typeof source.questionNo !== 'string' || !source.questionNo.trim()) throw new ConflictException('题目来源无效，请返回本次上传核对')
  return { kind: 'whole_page', pageId: source.pageId, questionKey: source.questionKey, questionNo: source.questionNo }
}
export function wholePageReview(candidate: CandidateSource): WholePageReview | null {
  if (!wholePageSource(candidate)) return null
  const review = candidate.review as WholePageReview | null
  if (!review || !decodePhotoAssessment(review.model) || !decodePhotoAssessment(review.current) || !['pending', 'collect', 'correct', 'excluded'].includes(review.decision)) throw new ConflictException('题目核对记录无效，请重新核对')
  return { model: review.model, current: review.current, decision: review.decision }
}
export function candidatePageIds(candidate: CandidateSource): string[] {
  const source = wholePageSource(candidate)
  return source ? [source.pageId] : (Array.isArray(candidate.regions) ? candidate.regions as Region[] : []).map(region => region.pageId)
}
export function wholePageResolved(candidate: CandidateSource): boolean {
  if (candidate.status === 'collected' || candidate.status === 'excluded') return true
  const review = wholePageReview(candidate)
  return review?.decision === 'correct' || review?.decision === 'excluded'
}
export async function photoCandidateImage(candidate: CandidateSource, pages: SourcePage[], mergePreviewRegions = false) {
  const source = wholePageSource(candidate)
  if (!source || (Array.isArray(candidate.regions) && candidate.regions.length)) {
    const regions = validateRegions(candidate.regions as Region[], pages)
    return cropRegions(mergePreviewRegions && !source ? mergeOverlappingPreviewRegions(regions) : regions, pages.map(page => ({ ...page, data: Buffer.from(page.data) })))
  }
  const page = pages.find(page => page.id === source.pageId)
  if (!page?.mimeType) throw new NotFoundException('原题图片不存在')
  return { mimeType: page.mimeType, data: Buffer.from(page.data) }
}
export async function photoCandidateCoachingImage(candidate: CandidateSource & { id: string }, pages: SourcePage[]) {
  const source = wholePageSource(candidate)
  if (!source) return photoCandidateImage(candidate, pages)

  const page = pages.find(item => item.id === source.pageId)
  if (!page?.mimeType) throw new NotFoundException('原题图片不存在')
  const saved = (candidate.source as { displayRegions?: Region[] }).displayRegions
  const projected = photoPageAgentView(page.agentState)
  const current = projected?.status === 'ready' ? projected : undefined
  const frame = current?.questionFrames?.find(item => item.candidateId === candidate.id)?.regions
  const storedRegions: Region[] = Array.isArray(candidate.regions) ? candidate.regions : []
  const scope = current?.region
  // A student's narrowed scope can be trusted only when that exact run produced this single candidate.
  const selectedScope = scope && current?.visibleCandidateIds?.length === 1 && current.visibleCandidateIds[0] === candidate.id
    ? storedRegions.find(region => region?.pageId === page.id && !region.role && region.rect?.x === scope.x && region.rect.y === scope.y && region.rect.width === scope.width && region.rect.height === scope.height)
    : undefined
  const bounded = (regions?: Region[]) => {
    if (!Array.isArray(regions) || !regions.length || regions.some(region => region?.pageId !== page.id)) return []
    try {
      return validateRegions(regions.slice(0, 20), [page]).filter(({ rect }) => rect.width < page.width || rect.height < page.height)
    } catch { return [] }
  }
  const savedFrame = bounded(saved)
  const projectedFrame = bounded(frame)
  const question = [savedFrame, projectedFrame, bounded(selectedScope ? [selectedScope] : undefined)].find(regions => regions.length) || []
  // Whole-page scopes and fallback stems can contain several unrelated questions.
  const supplements = storedRegions.filter(region => region?.role === 'material' || region?.role === 'answer')
  // Keep the question and its explicitly linked material ahead of inferred image regions.
  const regionsByBounds = new Map<string, Region>()
  for (const region of [...question.slice(0, 1), ...supplements, ...question.slice(1)]) {
    const { x, y, width, height } = region.rect
    regionsByBounds.set(JSON.stringify([region.pageId, x, y, width, height]), region)
  }
  const regions = [...regionsByBounds.values()].slice(0, 20)
  if (!regions.length) return undefined
  return cropRegions(regions, pages.map(item => ({ ...item, data: Buffer.from(item.data) })))
}
export function photoPageAgentView(value: unknown): PhotoPageAgentView | null {
  if (!value || typeof value !== 'object') return null
  const state = value as PhotoPageAgentView
  if (!['running', 'ready', 'failed', 'uncertain', 'cancelled'].includes(state.status) || typeof state.requestId !== 'string' || typeof state.deadlineAt !== 'string') return null
  const expired = state.status === 'running' && Date.parse(state.deadlineAt) <= Date.now()
  const uuid = (id: unknown) => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  const validRect = (rect: Region['rect'] | undefined) => !!rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isSafeInteger) && rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0
  const frames = Array.isArray(state.questionFrames) && state.questionFrames.length <= 20 && state.questionFrames.every(frame => frame && uuid(frame.candidateId) && state.visibleCandidateIds?.includes(frame.candidateId) && Array.isArray(frame.regions) && frame.regions.length > 0 && frame.regions.length <= 21 && frame.regions.every(region => region && uuid(region.pageId) && validRect(region.rect))) ? state.questionFrames : undefined
  return { status: expired ? 'failed' : state.status, requestId: state.requestId, deadlineAt: state.deadlineAt, message: expired ? '识别已中断，请重试或人工框选。' : state.message || null, ...(validRect(state.region) ? { region: state.region } : {}), ...(Array.isArray(state.visibleCandidateIds) && state.visibleCandidateIds.length <= 20 && state.visibleCandidateIds.every(uuid) ? { visibleCandidateIds: [...new Set(state.visibleCandidateIds)] } : {}), ...(frames ? { questionFrames: frames } : {}) }
}
