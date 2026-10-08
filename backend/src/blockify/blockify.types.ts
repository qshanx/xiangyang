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
  /** Immutable raw-page comparison material; never eligible for RAG. */
  sourceOnly?: true;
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
  'textbookBlockKey' | 'knowledgePointKeys' | 'contentRole' | 'sourceOnly'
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
  return {
    ...(textbookBlockKey ? { textbookBlockKey } : {}),
    ...(knowledgePointKeys ? { knowledgePointKeys } : {}),
    ...(contentRole ? { contentRole } : {}),
    ...(metadata.sourceOnly === true ? { sourceOnly: true } : {}),
  };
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
