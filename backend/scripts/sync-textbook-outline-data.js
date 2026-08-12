#!/usr/bin/env node

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const bindingKeys = [
  'chapterPath',
  'sectionPath',
  'sectionCode',
  'pageStart',
  'pageEnd',
  'fileHash',
  'sourceUrl',
  'contentType',
  'documentType',
];

const readArgument = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const jsonObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const selectBinding = (metadata) => {
  const source = jsonObject(metadata);
  const binding = {};
  for (const key of bindingKeys) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== '') {
      binding[key] = source[key];
    }
  }
  return binding;
};
const outlineData = (outline) => ({
  chapterNo: outline.chapterNo,
  chapterLabel: outline.chapterLabel,
  chapterTitle: outline.chapterTitle,
  chunkStartIndex: outline.chunkStartIndex,
  chunkEndIndex: outline.chunkEndIndex,
  pageStart: outline.pageStart,
  pageEnd: outline.pageEnd,
  sourceText: outline.sourceText,
  confidence: outline.confidence,
  sortOrder: outline.sortOrder,
  sections: outline.sections.map((section) => ({
    sectionNo: section.sectionNo,
    sectionTitle: section.sectionTitle,
    pageNumber: section.pageNumber,
    sortOrder: section.sortOrder,
  })),
});

async function loadOutlines(client, documentId) {
  const outlines = await client.documentOutline.findMany({
    where: { documentId },
    orderBy: { sortOrder: 'asc' },
    include: { sections: { orderBy: { sortOrder: 'asc' } } },
  });
  return outlines.map(outlineData);
}

async function loadChunks(client, documentId) {
  return client.knowledgeChunk.findMany({
    where: { documentId },
    orderBy: { chunkIndex: 'asc' },
    select: {
      id: true,
      documentId: true,
      chunkIndex: true,
      contentHash: true,
      metadata: true,
    },
  });
}

function resolveBookChunks(payloadBook, actualChunks, environmentLabel) {
  const actualByContentHash = new Map();
  for (const chunk of actualChunks) {
    const matches = actualByContentHash.get(chunk.contentHash) || [];
    matches.push(chunk);
    actualByContentHash.set(chunk.contentHash, matches);
  }
  const payloadHashCounts = new Map();
  for (const chunk of payloadBook.chunks) {
    payloadHashCounts.set(chunk.contentHash, (payloadHashCounts.get(chunk.contentHash) || 0) + 1);
  }

  const usedActualIds = new Set();
  return payloadBook.chunks.map((chunk) => {
    if ((payloadHashCounts.get(chunk.contentHash) || 0) !== 1) {
      throw new Error(`数据包文档 ${chunk.documentId} 存在重复 contentHash，无法安全映射 chunk ${chunk.id}`);
    }
    const candidates = actualByContentHash.get(chunk.contentHash) || [];
    if (candidates.length !== 1) {
      throw new Error(
        `${environmentLabel}文档 ${chunk.documentId} 的 contentHash 无法唯一映射 chunk ${chunk.id}（候选 ${candidates.length} 个）`,
      );
    }
    const actual = candidates[0];
    if (actual.documentId !== chunk.documentId) {
      throw new Error(`${environmentLabel} chunk ${actual.id} 的 documentId 不一致`);
    }
    if (actual.chunkIndex !== chunk.chunkIndex) {
      throw new Error(
        `${environmentLabel}文档 ${chunk.documentId} 的同内容 chunk 顺序不一致：本地 ${chunk.chunkIndex}，云端 ${actual.chunkIndex}`,
      );
    }
    if (usedActualIds.has(actual.id)) {
      throw new Error(`${environmentLabel} chunk ${actual.id} 被重复映射`);
    }
    usedActualIds.add(actual.id);
    return { payload: chunk, actual };
  });
}

async function exportPayload(outputPath) {
  const planPath = path.resolve(
    __dirname,
    '../reports/evidence/all-book-ui-traceability/plan.json',
  );
  const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  const expectedBySourceId = new Map();
  for (const book of plan.books) {
    const existing = expectedBySourceId.get(book.sourceDocumentId);
    if (existing && existing.fileHash !== book.fileHash) {
      throw new Error(`sourceDocumentId ${book.sourceDocumentId} 对应多个文件哈希`);
    }
    expectedBySourceId.set(book.sourceDocumentId, {
      documentId: book.sourceDocumentId,
      fileHash: book.fileHash,
      fileName: book.fileName,
    });
  }

  const documentIds = [...expectedBySourceId.keys()].sort((a, b) => a - b);
  const documents = await prisma.knowledgeDocument.findMany({
    where: { id: { in: documentIds } },
    select: {
      id: true,
      knowledgeBaseId: true,
      fileName: true,
      fileHash: true,
      totalPages: true,
    },
  });
  const documentById = new Map(documents.map((document) => [document.id, document]));
  const books = [];

  for (const documentId of documentIds) {
    const expected = expectedBySourceId.get(documentId);
    const document = documentById.get(documentId);
    if (!document) throw new Error(`本地缺少 sourceDocumentId ${documentId}`);
    if (document.fileHash !== expected.fileHash) {
      throw new Error(`本地文档 ${documentId} 文件哈希与执行计划不一致`);
    }
    const outlines = await loadOutlines(prisma, documentId);
    if (outlines.length === 0) throw new Error(`本地文档 ${documentId} 没有已验收章节树`);
    const chunks = await loadChunks(prisma, documentId);
    const boundChunks = chunks
      .map((chunk) => ({
        id: chunk.id,
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex,
        contentHash: chunk.contentHash,
        binding: selectBinding(chunk.metadata),
      }))
      .filter(
        (chunk) =>
          chunk.binding.chapterPath ||
          chunk.binding.sectionPath ||
          chunk.binding.sectionCode,
      );
    books.push({ document, outlines, chunks: boundChunks });
  }

  const payload = {
    schemaVersion: 1,
    exportType: 'TEXTBOOK_OUTLINE_AND_CHUNK_BINDINGS',
    exportedAt: new Date().toISOString(),
    planGeneratedAt: plan.generatedAt,
    books,
  };
  payload.payloadHash = sha256(JSON.stringify(payload.books));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`);
  return {
    mode: 'export',
    outputPath,
    books: books.length,
    outlines: books.reduce((sum, book) => sum + book.outlines.length, 0),
    sections: books.reduce(
      (sum, book) => sum + book.outlines.reduce((count, outline) => count + outline.sections.length, 0),
      0,
    ),
    boundChunks: books.reduce((sum, book) => sum + book.chunks.length, 0),
    payloadHash: payload.payloadHash,
  };
}

function readPayload(inputPath, expectedType) {
  const payload = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  if (payload.schemaVersion !== 1 || payload.exportType !== expectedType) {
    throw new Error(`不支持的数据包类型: ${payload.exportType}`);
  }
  if (payload.payloadHash && sha256(JSON.stringify(payload.books)) !== payload.payloadHash) {
    throw new Error('数据包哈希校验失败');
  }
  return payload;
}

async function preflight(payload) {
  const documentIds = payload.books.map((book) => book.document.id);
  if (new Set(documentIds).size !== documentIds.length) throw new Error('数据包 documentId 重复');
  const documents = await prisma.knowledgeDocument.findMany({
    where: { id: { in: documentIds } },
    select: { id: true, knowledgeBaseId: true, fileName: true, fileHash: true, totalPages: true },
  });
  const documentById = new Map(documents.map((document) => [document.id, document]));
  let chunkCount = 0;
  let changedOutlineBooks = 0;
  let changedChunkBindings = 0;
  let remappedChunks = 0;

  for (const book of payload.books) {
    const expected = book.document;
    const actual = documentById.get(expected.id);
    if (!actual) throw new Error(`云端缺少文档 ${expected.id}`);
    for (const key of ['knowledgeBaseId', 'fileName', 'fileHash', 'totalPages']) {
      if (actual[key] !== expected[key]) throw new Error(`云端文档 ${expected.id} 的 ${key} 不一致`);
    }
    const actualOutlines = await loadOutlines(prisma, expected.id);
    if (JSON.stringify(actualOutlines) !== JSON.stringify(book.outlines)) changedOutlineBooks += 1;
    const actualChunks = book.chunks.length ? await loadChunks(prisma, expected.id) : [];
    const resolvedChunks = resolveBookChunks(book, actualChunks, '云端');
    for (const { payload: chunk, actual: actualChunk } of resolvedChunks) {
      chunkCount += 1;
      if (actualChunk.id !== chunk.id) remappedChunks += 1;
      const actualBinding = selectBinding(actualChunk.metadata);
      if (JSON.stringify(actualBinding) !== JSON.stringify(chunk.binding)) changedChunkBindings += 1;
    }
  }
  return {
    books: payload.books.length,
    chunks: chunkCount,
    changedOutlineBooks,
    changedChunkBindings,
    remappedChunks,
  };
}

async function createBackup(payload, outputPath) {
  const books = [];
  for (const payloadBook of payload.books) {
    const documentId = payloadBook.document.id;
    const document = await prisma.knowledgeDocument.findUniqueOrThrow({
      where: { id: documentId },
      select: { id: true, knowledgeBaseId: true, fileName: true, fileHash: true, totalPages: true },
    });
    const outlines = await loadOutlines(prisma, documentId);
    const actualChunks = payloadBook.chunks.length ? await loadChunks(prisma, documentId) : [];
    const chunks = resolveBookChunks(payloadBook, actualChunks, '云端')
      .map(({ actual }) => actual)
      .sort((left, right) => left.chunkIndex - right.chunkIndex);
    books.push({ document, outlines, chunks });
  }
  const backup = {
    schemaVersion: 1,
    exportType: 'TEXTBOOK_OUTLINE_SYNC_BACKUP',
    exportedAt: new Date().toISOString(),
    books,
  };
  backup.payloadHash = sha256(JSON.stringify(backup.books));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(backup, null, 2)}\n`);
  return backup;
}

async function replaceOutlines(tx, documentId, outlines) {
  await tx.documentOutline.deleteMany({ where: { documentId } });
  for (const outline of outlines) {
    const { sections, ...chapter } = outline;
    await tx.documentOutline.create({
      data: {
        documentId,
        ...chapter,
        sections: { create: sections },
      },
    });
  }
}

async function applyPayload(payload) {
  await prisma.$transaction(
    async (tx) => {
      for (const book of payload.books) {
        const documentId = book.document.id;
        await replaceOutlines(tx, documentId, book.outlines);
        if (book.chunks.length === 0) continue;
        const actualChunks = await loadChunks(tx, documentId);
        const resolvedChunks = resolveBookChunks(book, actualChunks, '事务内云端');
        for (const { payload: chunk, actual } of resolvedChunks) {
          await tx.knowledgeChunk.update({
            where: { id: actual.id },
            data: { metadata: { ...jsonObject(actual.metadata), ...chunk.binding } },
          });
        }
      }
    },
    { maxWait: 30_000, timeout: 600_000 },
  );
}

async function restoreBackup(backup) {
  await prisma.$transaction(
    async (tx) => {
      for (const book of backup.books) {
        await replaceOutlines(tx, book.document.id, book.outlines);
        for (const chunk of book.chunks) {
          const actual = await tx.knowledgeChunk.findUnique({
            where: { id: chunk.id },
            select: { documentId: true, chunkIndex: true, contentHash: true },
          });
          if (
            !actual ||
            actual.documentId !== chunk.documentId ||
            actual.chunkIndex !== chunk.chunkIndex ||
            actual.contentHash !== chunk.contentHash
          ) {
            throw new Error(`回滚 chunk ${chunk.id} 身份校验失败`);
          }
          await tx.knowledgeChunk.update({
            where: { id: chunk.id },
            data: { metadata: chunk.metadata },
          });
        }
      }
    },
    { maxWait: 30_000, timeout: 600_000 },
  );
}

async function main() {
  const exportPath = readArgument('--export');
  const inputPath = readArgument('--input');
  const backupPath = readArgument('--backup');
  const apply = process.argv.includes('--apply');
  const restore = process.argv.includes('--restore');
  let result;

  if (exportPath) {
    result = await exportPayload(path.resolve(exportPath));
  } else if (restore) {
    if (!inputPath) throw new Error('--restore 必须提供 --input');
    const backup = readPayload(path.resolve(inputPath), 'TEXTBOOK_OUTLINE_SYNC_BACKUP');
    await preflight({ ...backup, books: backup.books.map((book) => ({
      ...book,
      chunks: book.chunks.map((chunk) => ({ ...chunk, binding: selectBinding(chunk.metadata) })),
    })) });
    await restoreBackup(backup);
    result = { mode: 'restore', books: backup.books.length, status: 'PASS' };
  } else {
    if (!inputPath) throw new Error('必须提供 --export 或 --input');
    const payload = readPayload(
      path.resolve(inputPath),
      'TEXTBOOK_OUTLINE_AND_CHUNK_BINDINGS',
    );
    const before = await preflight(payload);
    if (!apply) {
      result = { mode: 'dry-run', ...before, status: 'PASS' };
    } else {
      if (!backupPath) throw new Error('--apply 必须提供 --backup');
      const backup = await createBackup(payload, path.resolve(backupPath));
      await applyPayload(payload);
      const after = await preflight(payload);
      if (after.changedOutlineBooks !== 0 || after.changedChunkBindings !== 0) {
        throw new Error('写入后复核未通过');
      }
      result = {
        mode: 'apply',
        before,
        after,
        backupPath: path.resolve(backupPath),
        backupHash: backup.payloadHash,
        status: 'PASS',
      };
    }
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main()
  .catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
