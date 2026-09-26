/**
 * 变式判分的答案规范化（#538）。
 *
 * 问题：判分原先把学生答案与参考答案做 `trim().toUpperCase()` 后直接
 * 字符串相等比较，导致数学上正确的答案因 LaTeX 包裹、空白、全角字符或
 * 大小写差异被判错。本函数做最轻量的展示层归一，不引入数学表达式求解：
 * - 去除 LaTeX 定界符 `$`、`\(` `\)` `\[` `\]`
 * - 去除所有空白
 * - 去除中文句点 `。` `．`；**保留英文句点 `.`**（小数点不能删）
 * - 全角 ASCII（U+FF01–U+FF5E）转半角；**不做整段 NFKC**，避免把上标
 *   `²` `³` 等压成普通数字（`2³` 不能变成 `23`）
 * - 忽略大小写（与既有 `toUpperCase()` 语义一致）
 *
 * 边界：不做数值等价（`2` 与 `2.0` 仍视为不同）、不做代数等价（`x+1` 与
 * `1+x` 仍视为不同）。这两类如需支持，属于后续接入结构化判分或 AI 判分的
 * 范围，不在本函数内。
 */
export function normalizeAnswer(value: string): string {
  return value
    .replace(/\\(?:\(|\)|\[|\])|\$/g, '')
    .replace(/\s+/g, '')
    .replace(/[。．]/g, '')
    .replace(/[！-～]/g, char => String.fromCharCode(char.charCodeAt(0) - 0xFEE0))
    .toLocaleLowerCase('zh-CN')
}
