import katex from 'katex'

const SYMBOLS: Array<[RegExp, string]> = [
  [/\\triangle\b/g, '△'],
  [/\\angle\b/g, '∠'],
  [/\\sim\b/g, '∼'],
  [/\\cong\b/g, '≅'],
  [/\\perp\b/g, '⟂'],
  [/\\parallel\b/g, '∥'],
  [/\\(?:leq|le)\b/g, '≤'],
  [/\\(?:geq|ge)\b/g, '≥'],
  [/\\(?:neq|ne)\b/g, '≠'],
  [/\\times\b/g, '×'],
  [/\\div\b/g, '÷'],
  [/\\pm\b/g, '±'],
  [/\\cdot\b/g, '·'],
  [/\\infty\b/g, '∞'],
]

function transformOutsideCode(markdown: string, transform: (text: string) => string): string {
  return markdown
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map(segment => segment.startsWith('`') ? segment : transform(segment))
    .join('')
}

function replaceSymbols(text: string): string {
  return SYMBOLS.reduce((result, [pattern, symbol]) => result.replace(pattern, symbol), text)
}

export function normalizeMathSymbols(markdown: string): string {
  return transformOutsideCode(markdown, replaceSymbols)
}

function renderFormula(source: string, displayMode: boolean): string {
  return katex.renderToString(source.trim(), {
    displayMode,
    throwOnError: false,
    strict: 'ignore',
    trust: false,
    output: 'htmlAndMathml',
  })
}

export function extractMathExpressions(markdown: string): { markdown: string; expressions: string[] } {
  const expressions: string[] = []
  const markerFor = (source: string, displayMode: boolean) => {
    const index = expressions.push(renderFormula(source, displayMode)) - 1
    return displayMode
      ? `\n\nXY_MATH_EXPRESSION_${index}\n\n`
      : `XY_MATH_EXPRESSION_${index}`
  }

  const output = transformOutsideCode(markdown, text => {
    let result = text
      .replace(/\$\$([\s\S]+?)\$\$/g, (_original, source: string) => markerFor(source, true))
      .replace(/\\\[([\s\S]+?)\\\]/g, (_original, source: string) => markerFor(source, true))
      .replace(/\$([^$\n]+?)\$/g, (_original, source: string) => markerFor(source, false))
      .replace(/\\\(([\s\S]+?)\\\)/g, (_original, source: string) => markerFor(source, false))
      .replace(/(?<!\\)\\sqrt[ \t]*\{(?:[^{}\r\n]|\{[^{}\r\n]*\})+\}/g, source => markerFor(source, false))
      .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, (_original, numerator: string, denominator: string) =>
        markerFor(`\\frac{${numerator}}{${denominator}}`, false),
      )
    // Legacy question cards sometimes contain a plain-text power instead of LaTeX.
    // Keep this narrow: numeric powers of a number, variable or simple polynomial.
    result = result.replace(/(?<![\w/])(?:\([A-Za-z0-9 +\-.*]+\)|[A-Za-z]|\d+(?:\.\d+)?)\^(?:\{[-+]?\d+\}|[-+]?\d+)(?![\w/])/g,
      source => markerFor(source.replace(/\^(?!\{)([-+]?\d+)$/, '^{$1}'), false))
    result = replaceSymbols(result)
    return result
  })

  return { markdown: output, expressions }
}

export function restoreMathExpressions(html: string, expressions: string[]): string {
  // Match the complete index in one pass: formula 1 must not consume formula 10.
  return html.replace(/<p>XY_MATH_EXPRESSION_(\d+)<\/p>|XY_MATH_EXPRESSION_(\d+)/g,
    (marker, blockIndex: string | undefined, inlineIndex: string | undefined) =>
      expressions[Number(blockIndex ?? inlineIndex)] ?? marker)
}
