import { REPORT_IMAGE_MAX_BYTES } from './report-docx-images'
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType,
  BorderStyle, ImageRun, Math as WordMath, MathRun, MathFraction, MathSuperScript, MathRoundBrackets,
  MathSquareBrackets, type MathComponent, type ParagraphChild } from 'docx'
import sharp = require('sharp')
import type { Block, Inline, ReportContent } from '../public/v1/learning-report.interface'
import { parseReportLayout, ReportLayout } from '../implementation/report-layout'
import { parseReportContent } from '../implementation/report-content'

export const REPORT_DOCX_WRITER = Symbol('REPORT_DOCX_WRITER')

/** A deliberately bounded LaTeX grammar: unsupported syntax fails rather than changing mathematics. */
function formula(latex: string): WordMath {
  const input = latex.trim(); let at = 0
  const fail = (): never => { throw new Error('unsupported_formula') }
  const space = () => { while (/\s/.test(input[at] || '') && at < input.length) at++ }
  const group = (): MathComponent[] => {
    space(); if (input[at++] !== '{') return fail()
    const result = sequence('}'); if (!result.length) return fail(); return result
  }
  const atom = (): MathComponent[] => {
    space(); const c = input[at++]
    if (c === '{') { const result = sequence('}'); return result.length ? result : fail() }
    if (c === '(' || c === '[') {
      const children = sequence(c === '(' ? ')' : ']')
      if (!children.length) return fail()
      return [c === '(' ? new MathRoundBrackets({ children }) : new MathSquareBrackets({ children })]
    }
    if (c === '\\') {
      const command = /^[a-zA-Z]+/.exec(input.slice(at))?.[0]
      if (!command) return fail(); at += command.length
      if (['frac', 'dfrac', 'tfrac'].includes(command)) return [new MathFraction({ numerator: group(), denominator: group() })]
      const symbols: Record<string, string> = { le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', times: '×', div: '÷', cdot: '·', pm: '±' }
      if (!(command in symbols)) return fail()
      return [new MathRun(symbols[command])]
    }
    if (!c || !/[0-9a-zA-Z+\-−=<>≤≥≠×÷·±.,:;/]/.test(c)) return fail()
    return [new MathRun(c)]
  }
  const sequence = (closing?: string): MathComponent[] => {
    const result: MathComponent[] = []
    while (at < input.length) {
      space()
      if (closing && input[at] === closing) { at++; return result }
      if (at >= input.length) break
      let base = atom(); space()
      if (input[at] === '^') {
        at++; space(); const exponent = input[at] === '{' ? group() : atom()
        base = [new MathSuperScript({ children: base, superScript: exponent })]
      }
      result.push(...base)
    }
    if (closing) return fail()
    return result
  }
  const children = sequence()
  if (!children.length) fail()
  return new WordMath({ children })
}

function inline(content: Inline[]): ParagraphChild[] {
  return content.map(part => part.kind === 'math' ? formula(part.latex) : new TextRun(part.text))
}
const paragraph = (content: Inline[], keepNext = false) => new Paragraph({ children: inline(content), keepNext, keepLines: true, spacing: { after: 120, line: 320 } })
const border = { style: BorderStyle.SINGLE, size: 4, color: 'D9D9D9' }
async function block(value: Block, assets: Map<string, Buffer>, layout: ReportLayout, keepNext = false): Promise<Paragraph | Table> {
  switch (value.kind) {
    case 'paragraph': return paragraph(value.content, keepNext)
    case 'table': {
      if (value.rows.some(row => row.length !== value.headers.length)) throw new Error('report_table_invalid')
      const width = Math.floor(layout.tableWidthTwips / value.headers.length)
      const cell = (children: Inline[], header: boolean) => new TableCell({ width: { size: width, type: WidthType.DXA },
        margins: { top: 100, bottom: 100, left: 120, right: 120 }, ...(header ? { shading: { fill: 'E8EEF4' } } : {}),
        children: [paragraph(children)] })
      return new Table({ width: { size: layout.tableWidthTwips, type: WidthType.DXA }, columnWidths: value.headers.map(() => width),
        borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
        rows: [new TableRow({ tableHeader: true, children: value.headers.map(text => cell([{ kind: 'text', text }], true)) }),
          ...value.rows.map(row => new TableRow({ children: row.map(content => cell(content, false)) }))] })
    }
    case 'image': {
      const bytes = assets.get(value.assetId)
      if (!bytes) throw new Error('report_asset_unavailable')
      if (bytes.length > REPORT_IMAGE_MAX_BYTES) throw new Error('report_image_unsupported')
      const meta = await sharp(bytes).metadata()
      if (!meta.width || !meta.height || !['png', 'jpeg', 'gif', 'bmp'].includes(meta.format || '')) throw new Error('report_image_unsupported')
      const ratio = Math.min(1, layout.imageMaxWidthPx / meta.width, 360 / meta.height)
      return new Paragraph({ keepNext, children: [new ImageRun({ type: meta.format === 'jpeg' ? 'jpg' : meta.format as 'png' | 'gif' | 'bmp', data: bytes,
        transformation: { width: Math.max(1, Math.round(meta.width * ratio)), height: Math.max(1, Math.round(meta.height * ratio)) },
        altText: { title: value.alt, description: value.alt, name: value.assetId } })], spacing: { after: 180 } })
    }
    default: { const exhaustive: never = value; throw new Error(`report_block_invalid:${exhaustive}`) }
  }
}

export async function renderReportDocx(raw: ReportContent, assets: Map<string, Buffer>, rawLayout: unknown = {}): Promise<Buffer> {
  const content = parseReportContent(raw)
  const layout = parseReportLayout(rawLayout, content)
  const children: Array<Paragraph | Table> = [new Paragraph({ text: content.title, heading: HeadingLevel.TITLE }),
    paragraph([{ kind: 'text', text: `${content.learnerName}　学习范围：${content.scope.subjects.join('、') || '本次对话实际涉及学科'}` }])]
  for (const section of content.sections) {
    children.push(new Paragraph({ text: section.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: section.kind === 'answers', keepNext: true }))
    for (const item of section.items) {
      if (item.title.trim() !== section.title.trim())
        children.push(new Paragraph({ text: item.title, heading: HeadingLevel.HEADING_2, keepNext: true }))
      for (const [index, entry] of item.blocks.entries()) {
        if (layout.pageBreakBefore.includes(`${section.id}/${item.id}/${index}`)) children.push(new Paragraph({ pageBreakBefore: true, keepNext: true, children: [] }))
        children.push(await block(entry, assets, layout, section.kind === 'practice'))
      }
    }
  }
  if (content.limitations.length) {
    children.push(new Paragraph({ text: '材料缺失与说明', heading: HeadingLevel.HEADING_1 }))
    for (const limitation of content.limitations) children.push(paragraph([{ kind: 'text', text: limitation }]))
  }
  return Packer.toBuffer(new Document({ creator: '向阳学力', title: content.title,
    styles: { default: { document: { run: { font: { ascii: 'Arial', hAnsi: 'Arial', eastAsia: 'PingFang SC' }, size: layout.bodyFontPt * 2, color: '000000' } },
      title: { run: { size: 38, bold: true, color: '000000' }, paragraph: { spacing: { after: 260 } } },
      heading1: { run: { size: 28, bold: true, color: '000000' }, paragraph: { spacing: { before: 240, after: 160 } } },
      heading2: { run: { size: 24, bold: true, color: '000000' }, paragraph: { spacing: { before: 160, after: 100 } } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: layout.marginTwips ?? 1100, right: layout.marginTwips ?? 1273, bottom: layout.marginTwips ?? 1100, left: layout.marginTwips ?? 1273 } } }, children }] }))
}
