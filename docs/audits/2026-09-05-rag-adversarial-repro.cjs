// Synthetic-only checks against the compiled cc43f4d0 baseline. No DB or network.
const assert = require('node:assert/strict');
const path = require('node:path');
if (!process.argv[2]) throw new Error('Pass the cc43f4d0 backend/dist directory as the first argument');
const base = path.resolve(process.argv[2]);
const { RetrievalService } = require(base + '/rag/retrieval.service');
const { SourceCitationService } = require(base + '/rag/source-citation.service');
const { EmbeddingService } = require(base + '/rag/embedding.service');
const results = [];
const doc = id => ({ id, fileName: `synthetic-${id}.pdf`, fileType: 'pdf', fileHash: `hash-${id}`, knowledgeBaseId: id, knowledgeBase: { id, name: `kb-${id}` } });
const embedder = { isLexicalMode: () => false, embedText: async () => [1, 0], getTarget: () => ({ model: 'synthetic', dimension: 2 }), cosineSimilarity: EmbeddingService.prototype.cosineSimilarity };
const legacy = (id, content, vector) => ({ metadata: { vector }, chunk: { id, documentId: 20, chunkIndex: 0, content, metadata: {}, document: doc(20) } });
function retriever(prisma) {
  const service = new RetrievalService(prisma, embedder, {});
  const logs = [];
  service.logger = { log: text => logs.push(text), warn: text => logs.push(text) };
  return { service, logs };
}
async function main() {
  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled';
  const citations = new SourceCitationService({
    knowledgeChunk: { findMany: async () => [{ id: 7, documentId: 10, chunkIndex: 0, blockIdRange: {}, metadata: { pageStart: 9 }, content: 'SYNTHETIC_OLD_UNSELECTED_TEXT', document: doc(10) }] },
    knowledgeDocument: { findMany: async () => [doc(20)] },
    documentOutline: { findMany: async () => [] },
  });
  const citation = (await citations.resolve([{ chunkId: 7, documentId: 20, knowledgeBaseId: 20, fileName: doc(20).fileName, content: 'SYNTHETIC_NEW_SELECTED_TEXT', score: 1, pageStart: 42 }]))[0];
  assert.equal(citation.documentId, 10);
  assert.equal(citation.snippet, 'SYNTHETIC_OLD_UNSELECTED_TEXT');
  assert.equal(citation.pageStart, 9);
  results.push({ case: 'version_chunk_id_collision', reproduced: true, requestedDocument: 20, citedDocument: citation.documentId, wrongSnippet: true, wrongPage: true });

  let versionReads = 0;
  let legacyFilter;
  const prisma = {
    knowledgeDocument: { findMany: async () => [] },
    knowledgeEmbedding: { findMany: async args => { legacyFilter = args.where.chunk.document; return [legacy(7, 'SYNTHETIC_OBSOLETE', [1, 0])]; } },
    documentEmbeddingVector: { findMany: async () => {
      versionReads++;
      return [{ vector: [1, 0], chunk: { id: 8, chunkIndex: 0, content: 'SYNTHETIC_CURRENT', metadata: {} }, embeddingGeneration: { id: 3 }, documentVersion: { id: 2, documentId: 20, retrievalPointer: { embeddingGenerationId: 3 }, document: { ...doc(20), currentReadyVersionId: 2 } } }];
    } },
  };
  const mixed = retriever(prisma);
  const mixedRows = await mixed.service.retrieve('zzqq', [20], 5, [20], { documentId: 20 });
  assert.equal(Object.hasOwn(legacyFilter, 'currentReadyVersionId'), false);
  assert.deepEqual(mixedRows.map(row => row.content).sort(), ['SYNTHETIC_CURRENT', 'SYNTHETIC_OBSOLETE']);
  results.push({ case: 'semantic_cutover_mixes_legacy_and_current', reproduced: true, returnedRows: mixedRows.length, legacyExclusionMissing: true });

  versionReads = 0;
  const empty = retriever({ ...prisma, knowledgeEmbedding: { findMany: async () => [] } });
  await assert.rejects(() => empty.service.retrieve('zzqq', [20], 5, [20], { documentId: 20 }), /知识库语义索引尚未就绪/);
  assert.equal(versionReads, 0);
  results.push({ case: 'version_only_index_rejected_before_lookup', reproduced: true, versionReads });

  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'disabled';
  const scoring = retriever({ knowledgeEmbedding: { findMany: async () => [legacy(1, 'ab', [-1, 0]), legacy(2, 'zyxw', [1, 0])] } });
  const ranked = await scoring.service.retrieve('abcd', [20], 5, [20], { documentId: 20 });
  assert.equal(ranked[0].chunkId, 1);
  assert.equal(ranked[0].score, 19999);
  assert.equal(ranked[1].score, 1);
  results.push({ case: 'keyword_match_dominates_opposite_semantic_score', reproduced: true, keywordScore: ranked[0].score, semanticOnlyScore: ranked[1].score });
  const unrelated = retriever({ knowledgeEmbedding: { findMany: async () => [legacy(3, 'zyxw', [-1, 0])] } });
  const unrelatedRows = await unrelated.service.retrieve('abcd', [20], 5, [20], { documentId: 20 });
  assert.equal(unrelatedRows.length, 1);
  assert.equal(unrelatedRows[0].score, -1);
  results.push({ case: 'negative_similarity_without_keywords_is_returned', reproduced: true, returnedRows: 1, score: -1 });

  const queryMarker = 'Q'.repeat(90) + '_SYNTHETIC_PRIVATE_QUERY_TAIL';
  const excerptMarker = 'SYNTHETIC_TEXTBOOK_EXCERPT';
  const logging = retriever({ knowledgeEmbedding: { findMany: async () => [legacy(4, excerptMarker, [1, 0])] } });
  await logging.service.retrieve(queryMarker, [20], 5, [20], { documentId: 20 });
  assert(logging.logs.some(line => line.includes(queryMarker)));
  assert(logging.logs.some(line => line === 'content=' + excerptMarker));
  results.push({ case: 'full_question_and_excerpt_logged', reproduced: true, fullQuery: true, excerpt: true });

  let chunkCount = 2;
  const readinessStore = {
    knowledgeBase: { count: async () => 1 },
    knowledgeChunk: { count: async () => chunkCount },
    knowledgeEmbedding: { count: async () => 1 },
  };
  const readiness = new EmbeddingService(readinessStore, async () => { throw new Error('Network forbidden'); }, { provider: 'gateway', model: 'synthetic', dimension: 2, apiKey: '' });
  assert.equal(await readiness.areKnowledgeBasesReady([20]), false);
  chunkCount = 1;
  assert.equal(await readiness.areKnowledgeBasesReady([20]), true);
  results.push({ case: 'kb_wide_incomplete_chunk_blocks_ready_check', reproduced: true });
  console.log(JSON.stringify({ baseline: 'cc43f4d0', syntheticOnly: true, databaseCalls: 0, modelCalls: 0, cases: results }, null, 2));
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
