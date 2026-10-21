// ═══ Blockify 类型定义 — 文档标准化内容块 ═══

export enum BlockType {
  TOC = 'toc',
  CHAPTER = 'chapter',
  SECTION = 'section',
  SUBSECTION = 'subsection',
  BODY = 'body',
  EXERCISE = 'exercise',
  FIGURE_CAPTION = 'figure_caption',
  TABLE_TEXT = 'table_text',
  APPENDIX = 'appendix',
  HEADER_FOOTER = 'header_footer',
  NOISE = 'noise',
  COPYRIGHT = 'copyright',
  UNKNOWN = 'unknown',
}

export type QualityLevel = 'PASS' | 'WARNING' | 'FAILED';

export interface BlockStats {
  charCount: number;
  chineseRatio: number;
  digitRatio: number;
  symbolRatio: number;
  rareCharRatio: number;
  chartNoiseScore: number;
  layoutNoiseScore: number;
}

export interface BlockSource {
  parser: string;
  parseVersion: string;
  pageNumber?: number;
  chapterPath?: string;
  sectionPath?: string;
  sectionCode?: string;
  /** Stable key from a reviewed textbook structure block. */
  textbookBlockKey?: string;
  /** Reviewed knowledge-point keys supported by this source block. */
  knowledgePointKeys?: string[];
  /** Reviewed textbook content role, such as definition or example. */
  contentRole?: string;
  /** Original PDF pages contributing to this reviewed body block. */
  sourcePages?: number[];
  /** Immutable raw-page comparison material; never eligible for RAG. */
  sourceOnly?: true;
  /** Structured records may be kept for an editor without becoming answer retrieval material. */
  ragEligible?: false;
  /** Source blocks connected to a derived knowledge point or question card. */
  sourceBlockRefs?: string[];
  /** Original-page figure/crop references required to read a mathematical item. */
  figureRefs?: string[];
  /** Stable structured package entity type. */
  structuredKind?: string;
  /** Immutable textbook question-card reference. */
  questionRef?: string;
  rawStartOffset: number;
  rawEndOffset: number;
  /** 从大段切分而来 */
  splitFromLargeSegment?: boolean;
  /** 切分子段序号 */
  splitIndex?: number;
  /** 切分总段数 */
  splitTotal?: number;
}

export type TextbookBlockSourceMetadata = Pick<
  BlockSource,
  'textbookBlockKey' | 'knowledgePointKeys' | 'contentRole' | 'sourceOnly' | 'sourcePages'
  | 'ragEligible' | 'sourceBlockRefs' | 'figureRefs' | 'structuredKind' | 'questionRef'
>;

/**
 * The reviewed textbook structure may annotate parser candidates, but only
 * these plain source fields are allowed into a persisted block source.
 */
export function readTextbookBlockSourceMetadata(value: unknown): TextbookBlockSourceMetadata {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const metadata = value as Record<string, unknown>;
  const text = (candidate: unknown) => (
    typeof candidate === 'string' && candidate.trim().length > 0 ? candidate.trim() : undefined
  );
  const strings = (candidate: unknown): string[] | undefined => {
    if (!Array.isArray(candidate)
      || !candidate.every(item => typeof item === 'string' && item.trim().length > 0)) return undefined;
    const values = [...new Set(candidate.map(item => item.trim()))];
    return values.length > 0 ? values : undefined;
  };
  const textbookBlockKey = text(metadata.textbookBlockKey);
  const knowledgePointKeys = strings(metadata.knowledgePointKeys);
  const contentRole = text(metadata.contentRole);
  const sourceBlockRefs = strings(metadata.sourceBlockRefs);
  const figureRefs = strings(metadata.figureRefs);
  const structuredKind = text(metadata.structuredKind);
  const questionRef = text(metadata.questionRef);
  const sourcePages = Array.isArray(metadata.sourcePages) && metadata.sourcePages.length > 0
    && metadata.sourcePages.every(page => Number.isSafeInteger(page) && page > 0)
    ? [...new Set(metadata.sourcePages as number[])].sort((a, b) => a - b) : undefined;
  return {
    ...(textbookBlockKey ? { textbookBlockKey } : {}),
    ...(knowledgePointKeys ? { knowledgePointKeys } : {}),
    ...(contentRole ? { contentRole } : {}),
    ...(sourcePages ? { sourcePages } : {}),
    ...(metadata.sourceOnly === true ? { sourceOnly: true } : {}),
    ...(metadata.ragEligible === false ? { ragEligible: false } : {}),
    ...(sourceBlockRefs ? { sourceBlockRefs } : {}),
    ...(figureRefs ? { figureRefs } : {}),
    ...(structuredKind ? { structuredKind } : {}),
    ...(questionRef ? { questionRef } : {}),
  };
}

export function readBlockSourcePages(value: unknown): number[] {
  const pages = readTextbookBlockSourceMetadata(value).sourcePages;
  if (pages) return pages;
  const page = value && typeof value === 'object' ? (value as Record<string, unknown>).pageNumber : undefined;
  return Number.isSafeInteger(page) && Number(page) > 0 ? [Number(page)] : [];
}

/** Explicit reviewed semantic roles take precedence over raw OCR heuristics. */
export function readSemanticTextbookBlockType(value: unknown): BlockType | undefined {
  const source = readTextbookBlockSourceMetadata(value);
  if (!source.textbookBlockKey || source.sourceOnly) return undefined;
  if (source.contentRole === 'exercise') return BlockType.EXERCISE;
  return ['explanation', 'activity', 'example', 'solution', 'review', 'knowledge_point_ai_summary'].includes(source.contentRole || '')
    ? BlockType.BODY : undefined;
}

export interface DocumentBlockData {
  blockIndex: number;
  blockType: BlockType;
  content: string;
  normalizedContent: string;
  isPreviewVisible: boolean;
  isRagEligible: boolean;
  qualityLevel: QualityLevel;
  issueReasons: string[];
  stats: BlockStats;
  source: BlockSource;
}

export interface BlockifyOptions {
  docType: string;
  fileName: string;
  parser: string;
  parseVersion: string;
  pageCount?: number;
}
