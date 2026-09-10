/** Student-facing aliases only; never changes the model ID or routing configuration. */
export function coachModelLabel(label?: string | null): string {
  const value = label?.trim() || '暂无可用模型'
  if (/^DeepSeek\s+直连$/i.test(value)) return 'DeepSeek'
  if (/^GPT[ -]5\.6\s*[（(]ERGO[）)]$/i.test(value)) return 'GPT-5.6'
  if (/^GLM[ -]5\.3\s*[（(]智谱[）)]$/i.test(value)) return 'GLM-5.3'
  return value
}
