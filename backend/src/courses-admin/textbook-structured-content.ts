/** Teacher-only candidates. These are neither approved knowledge points nor scoreable questions. */
export type StructuredFigure = { key: string; pageNumber: number; caption: string; labels: string[]; region?: number[]; imageData?: string; state: 'source_checked' | 'needs_review' }
export type StructuredBlock = { key: string; pageNumber: number; role: 'explanation' | 'activity' | 'example' | 'solution' | 'exercise' | 'review' | 'unclassified'; column: string; text: string; figureKeys: string[]; sourceText: string; state: 'source_checked' | 'needs_review' }
export type StructuredPoint = { key: string; name: string; blockKeys: string[]; state: 'pending' }
export type StructuredQuestion = { key: string; originalNumber: string; column: string; blockKeys: string[]; knowledgePointKeys: string[]; relationState: 'source_checked' | 'needs_review'; answerState: 'missing'; scoreable: false }
export type TextbookStructure = {
  schemaVersion: 1; batchId: string; sectionCode: string; title: string; status: 'pending_human_review'
  source: { pdfHash: string; pdfDocumentId: number; manifestHash: string; contentDocumentVersionRef: string; bindingDocumentVersionRef: string; bindingSectionVersionRef: string }
  blocks: StructuredBlock[]; figures: StructuredFigure[]; knowledgePoints: StructuredPoint[]; questions: StructuredQuestion[]; issues: string[]
}

export function readTextbookStructure(value: unknown, source: { documentVersionRef: string; sectionVersionRef: string } | null): TextbookStructure | null {
  try {
  const candidate = (value as any)?.textbookStructure as TextbookStructure | undefined
  if (!candidate || candidate.schemaVersion !== 1 || candidate.status !== 'pending_human_review' || !source
    || candidate.source?.bindingDocumentVersionRef !== source.documentVersionRef || candidate.source?.bindingSectionVersionRef !== source.sectionVersionRef) return null
  if (!candidate.blocks?.length || ![candidate.blocks, candidate.figures, candidate.knowledgePoints, candidate.questions, candidate.issues].every(Array.isArray)) return null
  if (!Number.isSafeInteger(candidate.source.pdfDocumentId) || candidate.source.pdfDocumentId < 1 || typeof candidate.title !== 'string' || typeof candidate.sectionCode !== 'string' || typeof candidate.source.contentDocumentVersionRef !== 'string' || !/^[a-f0-9]{64}$/.test(candidate.source.pdfHash) || !/^[a-f0-9]{64}$/.test(candidate.source.manifestHash) || typeof candidate.batchId !== 'string' || !candidate.batchId || candidate.issues.some(issue => typeof issue !== 'string')) return null
  if ([...candidate.blocks,...candidate.figures,...candidate.knowledgePoints,...candidate.questions].some(item => typeof item?.key !== 'string' || !item.key)) return null
  const blocks = new Set(candidate.blocks.map(item => item.key)); const points = new Set(candidate.knowledgePoints.map(item => item.key)); const figures = new Set(candidate.figures.map(item => item.key))
  if (blocks.size !== candidate.blocks.length || points.size !== candidate.knowledgePoints.length || figures.size !== candidate.figures.length) return null
  if (candidate.blocks.some(block => typeof block.key !== 'string' || typeof block.text !== 'string' || typeof block.column !== 'string' || !['explanation','activity','example','solution','exercise','review','unclassified'].includes(block.role) || !Number.isSafeInteger(block.pageNumber) || block.pageNumber < 1 || !Array.isArray(block.figureKeys) || block.figureKeys.some(key => !figures.has(key)))) return null
  if (candidate.knowledgePoints.some(point => typeof point.name !== 'string' || !Array.isArray(point.blockKeys) || point.state !== 'pending' || !point.blockKeys.length || point.blockKeys.some(key => !blocks.has(key)))) return null
  if (candidate.questions.some(question => !Array.isArray(question.blockKeys) || !Array.isArray(question.knowledgePointKeys) || question.scoreable !== false || question.answerState !== 'missing' || !question.blockKeys.length || question.blockKeys.some(key => !blocks.has(key)) || question.knowledgePointKeys.some(key => !points.has(key)))) return null
  if (candidate.figures.some(figure => typeof figure.caption !== 'string' || !['source_checked','needs_review'].includes(figure.state) || !Array.isArray(figure.labels) || !Number.isSafeInteger(figure.pageNumber) || (figure.imageData && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(figure.imageData)))) return null
  return candidate
  } catch { return null }
}

export function structuredSourceIdentityMatches(candidate: TextbookStructure, knowledgeBaseId: number, original: any, contentVersion: any): boolean {
  return Boolean(original?.id === candidate.source.pdfDocumentId && original.knowledgeBaseId === knowledgeBaseId && original.fileType === 'pdf' && original.fileHash === candidate.source.pdfHash
    && contentVersion?.versionRef === candidate.source.contentDocumentVersionRef && contentVersion.sourceFileHash === candidate.source.manifestHash
    && contentVersion.status === 'ready' && contentVersion.document?.knowledgeBaseId === knowledgeBaseId && contentVersion.document.currentReadyVersionId === contentVersion.id)
}
