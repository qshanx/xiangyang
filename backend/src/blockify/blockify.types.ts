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
  rawStartOffset: number;
  rawEndOffset: number;
  /** 从大段切分而来 */
  splitFromLargeSegment?: boolean;
  /** 切分子段序号 */
  splitIndex?: number;
  /** 切分总段数 */
  splitTotal?: number;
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
