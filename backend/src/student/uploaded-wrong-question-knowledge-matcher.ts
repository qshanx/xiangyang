export type UploadedQuestionKnowledgePoint = {
  id: number
  name: string
  chapterId: number
  subjectId: number
}

/** Only published, subject-scoped catalog points may confirm a private tag. */
export async function privateKnowledgeTags(store: Pick<import('@prisma/client').Prisma.TransactionClient, 'knowledgePoint'>, subjectId: number | null, labels: string[], revision = 1) {
  const clean = [...new Set(labels.filter(label => typeof label === 'string').map(label => label.trim()).filter(Boolean))].slice(0, 5).map(label => label.slice(0, 80))
  const points = subjectId && clean.length ? await store.knowledgePoint.findMany({
    where: { chapter: { subjectId, course: { status: 1 } } },
    select: { id: true, name: true, chapterId: true },
  }) : []
  const match = matchUploadedQuestionKnowledgePoints({ subjectId, labels: clean, knowledgePoints: points.map(point => ({ ...point, subjectId: subjectId! })) })
  return { revision, labels: clean, subjectId, matchedIds: match.matched.map(point => point.id), status: !clean.length ? 'missing' : match.matched.length && !match.unmatchedLabels.length && !match.ambiguousLabels.length ? 'matched' : 'pending' }
}

export type UploadedQuestionKnowledgeMatch = {
  matched: UploadedQuestionKnowledgePoint[]
  unmatchedLabels: string[]
  ambiguousLabels: string[]
  status: 'matched' | 'unmatched' | 'ambiguous' | 'missing_subject' | 'missing_labels'
}

/**
 * Keep matching deliberately conservative: a label may bind only to one point
 * in the question's own subject. Similar names require a maintained alias or review.
 */
export function normalizeUploadedKnowledgePointName(value: string): string {
  return value.normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase('zh-CN')
}

export function matchUploadedQuestionKnowledgePoints(input: {
  subjectId: number | null
  labels: string[]
  knowledgePoints: UploadedQuestionKnowledgePoint[]
}): UploadedQuestionKnowledgeMatch {
  const labels = [...new Set(input.labels
    .filter((label): label is string => typeof label === 'string')
    .map(label => label.trim())
    .filter(Boolean))]
  if (!labels.length) return { matched: [], unmatchedLabels: [], ambiguousLabels: [], status: 'missing_labels' }
  if (!input.subjectId) return { matched: [], unmatchedLabels: labels, ambiguousLabels: [], status: 'missing_subject' }

  const byName = new Map<string, UploadedQuestionKnowledgePoint[]>()
  for (const point of input.knowledgePoints) {
    if (point.subjectId !== input.subjectId) continue
    const name = normalizeUploadedKnowledgePointName(point.name)
    if (!name) continue
    byName.set(name, [...(byName.get(name) || []), point])
  }

  const matched = new Map<number, UploadedQuestionKnowledgePoint>()
  const unmatchedLabels: string[] = []
  const ambiguousLabels: string[] = []
  for (const label of labels) {
    const candidates = byName.get(normalizeUploadedKnowledgePointName(label)) || []
    if (candidates.length === 1) matched.set(candidates[0].id, candidates[0])
    else if (candidates.length === 0) unmatchedLabels.push(label)
    else ambiguousLabels.push(label)
  }
  const result = [...matched.values()].sort((left, right) => left.id - right.id)
  return {
    matched: result,
    unmatchedLabels,
    ambiguousLabels,
    status: result.length ? 'matched' : ambiguousLabels.length ? 'ambiguous' : 'unmatched',
  }
}
