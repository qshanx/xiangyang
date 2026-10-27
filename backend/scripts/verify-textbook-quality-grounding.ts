import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Logger } from '@nestjs/common'
import { BlockifyService } from '../src/blockify/blockify.service'
import { readTextbookBlockSourceMetadata } from '../src/blockify/blockify.types'
import { DocumentVersionArtifactCompiler } from '../src/knowledge-admin/document-version-artifact-compiler'
import { VerifiedTextbookImportService } from '../src/knowledge-admin/verified-textbook-import.service'

const [manifestPath, bookPackagePath, questionCardsPath] = process.argv.slice(2)
if (!manifestPath || !bookPackagePath || !questionCardsPath) {
  throw new Error('Usage: verify-textbook-quality-grounding.ts <manifest> <book-package> <question-cards>')
}

const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')

async function main() {
  Logger.overrideLogger(false)
  const parsed = await (new VerifiedTextbookImportService() as any).readCandidate(manifestPath, 'approved', {
    bookPackagePath,
    questionCardsPath,
  })
  const blockify = new BlockifyService({} as any)
  const compiler = new DocumentVersionArtifactCompiler({
    parser: { parse: async () => { throw new Error('UNEXPECTED_PDF_REPARSE') } },
    blockify: {
      blockify: async (candidate: any, options: any) => blockify.blockify(candidate, options),
      buildChunksFromBlocks: (blocks: any, options: any) => blockify.buildChunksFromBlocks(blocks, options),
    },
    outline: { extractOutlineFromPages: () => [] },
  } as any)
  const compiled = await compiler.compile({
    documentId: 1,
    documentKind: 'textbook',
    source: {
      filePath: '/not-read-preparsed.pdf',
      fileName: 'verified-textbook.pdf',
      storageObjectRef: 'source:grounding-verification',
      mediaType: 'application/pdf',
      sizeBytes: 1,
      sha256: parsed.sourceHash,
    },
    parsed: parsed.candidate,
  })
  if (!compiled.ok) throw new Error(compiled.failureCode)

  const blocks = compiled.candidate.blocks
  const sourceKeys = new Set(blocks.flatMap(block => {
    const key = readTextbookBlockSourceMetadata(block.source).textbookBlockKey
    return key ? [key] : []
  }))
  const summaries = blocks.filter(block => {
    const source = readTextbookBlockSourceMetadata(block.source)
    return source.contentRole === 'knowledge_point_ai_summary' && source.structuredKind === 'knowledge_point'
  })
  const missing = summaries.filter(block => {
    const refs = readTextbookBlockSourceMetadata(block.source).sourceBlockRefs || []
    return refs.length === 0 || refs.some(ref => !sourceKeys.has(ref))
  })
  const expected = (compiled.candidate.manifest.structuredTextbook as any)?.counts?.knowledgePoints
  if (!Number.isInteger(expected) || summaries.length !== expected || missing.length > 0) {
    throw new Error('TEXTBOOK_AI_GROUNDING_INCOMPLETE')
  }

  process.stdout.write(`${JSON.stringify({
    schemaVersion: 'textbook-quality-grounding-verification/v1',
    sourceHash: parsed.sourceHash,
    bookPackageSha256: sha256(bookPackagePath),
    questionCardsSha256: sha256(questionCardsPath),
    manifestSha256: sha256(manifestPath),
    ragBlocks: blocks.length,
    expectedKnowledgePoints: expected,
    aiDerivedSummaries: summaries.length,
    fullyGrounded: summaries.length - missing.length,
    missingGrounding: missing.length,
    result: 'passed',
  })}\n`)
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
