/**
 * OCR 置信度标记清洗（纯函数）
 *
 * OCR 导出的 markdown 常把识别置信度（0.500 / 1.000 这类 0-1 区间的三位
 * 小数）粘在正文行首或行内，例如 "0.500 平均数"。本模块在中文语境下删除
 * 这类标记，同时保护合法小数不被动：
 *   - "0.3 米"、"1.5 倍"：小数位不足三位，不匹配置信度形态；
 *   - "3.14"：整数部分不是 0/1，不匹配；
 *   - "0.500+1.000=1.5"：前后是运算符而非中文，按普通小数保留。
 */

/** 中文语境字符类：CJK 统一表意文字 + 中文标点（。，、《》等）+ 全角符号 */
const CJK_CONTEXT = '\\u4e00-\\u9fff\\u3000-\\u303f\\uff00-\\uffef'

/** 行首置信度标记：`0.500 标题` → 删除标记与其后空白，保留标题内容 */
const LINE_START_MARKER = new RegExp(
  `^[ \\t]*[01]\\.\\d{3}(?![\\d.])[ \\t]+(?=[A-Za-z${CJK_CONTEXT}])`,
)

/** 行内置信度标记：前后都是中文（或中文标点）时删除标记本身 */
const INLINE_MARKER = new RegExp(
  `(?<=[${CJK_CONTEXT}])[01]\\.\\d{3}(?![\\d.])(?=[${CJK_CONTEXT}])`,
  'g',
)

/** 清洗整段文本：逐行应用行首/行内规则，返回新字符串（不修改入参） */
export function cleanOcrConfidenceMarkers(text: string): string {
  if (!text) return text
  return text
    .split('\n')
    .map(line => cleanOcrConfidenceLine(line))
    .join('\n')
}

/** 清洗单行文本：先试行首规则，再对剩余部分应用行内规则 */
export function cleanOcrConfidenceLine(line: string): string {
  if (!line) return line
  const afterLineStart = line.replace(LINE_START_MARKER, '')
  return afterLineStart.replace(INLINE_MARKER, '')
}
