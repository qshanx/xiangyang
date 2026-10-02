/** Teacher-only candidates. These are neither approved knowledge points nor scoreable questions. */
export type StructuredFigure = { key: string; pageNumber: number; caption: string; labels: string[]; region?: number[]; imageData?: string; kind?: 'crop' | 'page_preview'; state: 'source_checked' | 'needs_review' }
export type StructuredBlock = { key: string; pageNumber: number; role: 'explanation' | 'activity' | 'example' | 'solution' | 'exercise' | 'review' | 'unclassified'; column: string; text: string; figureKeys: string[]; sourceText: string; state: 'source_checked' | 'needs_review' }
export type StructuredPoint = { key: string; name: string; blockKeys: string[]; state: 'pending'; definition?: string; figureKeys?: string[]; sourceReview?: 'source_checked' | 'ocr_support_not_pdf_verified'; aiExplanation?: { label: 'AI整理'; text: string; goal: string; state: 'pending_human_review' } }
export type StructuredQuestion = { key: string; originalNumber: string; column: string; blockKeys: string[]; knowledgePointKeys: string[]; relationState: 'source_checked' | 'needs_review'; answerState: 'missing'; scoreable: false }
export type TextbookStructure = {
  schemaVersion: 1; batchId: string; sectionCode: string; title: string; status: 'pending_human_review'
  source: { pdfHash: string; pdfDocumentId: number; manifestHash: string; contentDocumentVersionRef: string; bindingDocumentVersionRef: string; bindingSectionVersionRef: string }
  blocks: StructuredBlock[]; figures: StructuredFigure[]; knowledgePoints: StructuredPoint[]; questions: StructuredQuestion[]; issues: string[]
  exampleSolutions?: { exampleBlockKey: string; solutionBlockKey: string; state: 'source_checked' | 'needs_review' }[]
  pagePreviews?: { pageNumber: number; imageData: string; state: 'needs_review'; purpose: 'whole_page_unlocated' }[]
  reviewReferences?: { sectionCode: string; knowledgePointKey: string; name: string; state: 'needs_review' }[]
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
  if (blocks.size !== candidate.blocks.length || points.size !== candidate.knowledgePoints.length || figures.size !== candidate.figures.length || new Set(candidate.questions.map(item=>item.key)).size !== candidate.questions.length) return null
  if (candidate.blocks.some(block => typeof block.key !== 'string' || typeof block.text !== 'string' || typeof block.column !== 'string' || !['explanation','activity','example','solution','exercise','review','unclassified'].includes(block.role) || !Number.isSafeInteger(block.pageNumber) || block.pageNumber < 1 || !Array.isArray(block.figureKeys) || block.figureKeys.some(key => !figures.has(key)))) return null
  if (candidate.knowledgePoints.some(point => typeof point.name !== 'string' || !Array.isArray(point.blockKeys) || point.state !== 'pending' || !point.blockKeys.length || point.blockKeys.some(key => !blocks.has(key)))) return null
  if (candidate.knowledgePoints.some(point => point.aiExplanation !== undefined && (typeof point.definition !== 'string' || !point.definition.trim() || !Array.isArray(point.figureKeys) || point.figureKeys.some(key => !figures.has(key)) || point.aiExplanation?.label !== 'AI整理' || point.aiExplanation.state !== 'pending_human_review' || typeof point.aiExplanation.text !== 'string' || !point.aiExplanation.text.trim() || typeof point.aiExplanation.goal !== 'string' || !point.aiExplanation.goal.trim()))) return null
  if (candidate.knowledgePoints.some(point=>point.sourceReview !== undefined && !['source_checked','ocr_support_not_pdf_verified'].includes(point.sourceReview))) return null
  if (candidate.knowledgePoints.some(point => point.aiExplanation && point.definition!.split('\n').filter(line => line.trim()).some(line => !point.blockKeys.map(key=>candidate.blocks.find(block=>block.key===key)!.text).join('\n').replace(/\s/g,'').includes(line.replace(/\s/g,''))))) return null
  if (candidate.questions.some(question => !Array.isArray(question.blockKeys) || !Array.isArray(question.knowledgePointKeys) || question.scoreable !== false || question.answerState !== 'missing' || !question.blockKeys.length || question.blockKeys.some(key => !blocks.has(key)) || question.knowledgePointKeys.some(key => !points.has(key)))) return null
  if (candidate.figures.some(figure => typeof figure.caption !== 'string' || !['source_checked','needs_review'].includes(figure.state) || !Array.isArray(figure.labels) || !Number.isSafeInteger(figure.pageNumber) || (figure.imageData && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(figure.imageData)))) return null
  if (candidate.exampleSolutions !== undefined && (!Array.isArray(candidate.exampleSolutions) || candidate.exampleSolutions.some(link => !link || !blocks.has(link.exampleBlockKey) || !blocks.has(link.solutionBlockKey) || candidate.blocks.find(block => block.key === link.exampleBlockKey)?.role !== 'example' || candidate.blocks.find(block => block.key === link.solutionBlockKey)?.role !== 'solution' || !['source_checked','needs_review'].includes(link.state)))) return null
  if (candidate.pagePreviews !== undefined && (!Array.isArray(candidate.pagePreviews) || new Set(candidate.pagePreviews.map(page=>page?.pageNumber)).size !== candidate.pagePreviews.length || candidate.pagePreviews.some(page => !page || !Number.isSafeInteger(page.pageNumber) || page.pageNumber < 1 || page.state !== 'needs_review' || page.purpose !== 'whole_page_unlocated' || typeof page.imageData !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(page.imageData)))) return null
  if (candidate.reviewReferences !== undefined && (!Array.isArray(candidate.reviewReferences) || candidate.reviewReferences.some(ref=>!ref || typeof ref.sectionCode !== 'string' || typeof ref.knowledgePointKey !== 'string' || !ref.knowledgePointKey.startsWith(`${ref.sectionCode}:kp:`) || typeof ref.name !== 'string' || !ref.name.trim() || ref.state !== 'needs_review'))) return null
  return candidate
  } catch { return null }
}

export function structuredSourceIdentityMatches(candidate: TextbookStructure, knowledgeBaseId: number, original: any, contentVersion: any): boolean {
  return Boolean(original?.id === candidate.source.pdfDocumentId && original.knowledgeBaseId === knowledgeBaseId && original.fileType === 'pdf' && original.fileHash === candidate.source.pdfHash
    && contentVersion?.versionRef === candidate.source.contentDocumentVersionRef && contentVersion.sourceFileHash === candidate.source.manifestHash
    && contentVersion.status === 'ready' && contentVersion.document?.knowledgeBaseId === knowledgeBaseId && contentVersion.document.currentReadyVersionId === contentVersion.id)
}
