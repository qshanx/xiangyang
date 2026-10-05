import { createHash } from 'node:crypto'
import { DOMParser } from '@xmldom/xmldom'
import { fromBuffer } from 'yauzl'
import type { ReportContent } from '../public/v1/learning-report.interface'
import { renderReportDocx } from './report-docx-writer'

const fail = (): never => { throw new Error('unsupported_docx_structure') }

/** Streaming inflation is bounded independently of attacker-controlled ZIP sizes. */
async function parts(bytes: Buffer): Promise<Map<string, Buffer>> {
  if (bytes.length > 20 * 1024 * 1024) fail()
  return new Promise((resolve, reject) => {
    fromBuffer(bytes, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error || !zip) { reject(new Error('unsupported_docx_structure')); return }
      const result = new Map<string, Buffer>(); let total = 0, entries = 0, stopped = false
      const abort = () => { if (stopped) return; stopped = true; zip.close(); reject(new Error('unsupported_docx_structure')) }
      zip.on('error', abort)
      zip.on('end', () => { if (!stopped) resolve(result) })
      zip.on('entry', entry => {
        if (++entries > 512 || entry.generalPurposeBitFlag & 1 || ![0, 8].includes(entry.compressionMethod) ||
          entry.fileName.startsWith('/') || entry.fileName.split('/').includes('..') || result.has(entry.fileName) ||
          entry.uncompressedSize > 100 * 1024 * 1024 || entry.uncompressedSize > Math.max(1, entry.compressedSize) * 1000) return abort()
        if (entry.fileName.endsWith('/')) { zip.readEntry(); return }
        zip.openReadStream(entry, (readError, stream) => {
          if (readError || !stream) return abort()
          const chunks: Buffer[] = []; let size = 0
          stream.on('error', abort)
          stream.on('data', (chunk: Buffer) => {
            total += chunk.length; size += chunk.length
            if (total > 100 * 1024 * 1024) { stream.destroy(); abort(); return }
            chunks.push(chunk)
          })
          stream.on('end', () => {
            if (stopped) return
            if (size !== entry.uncompressedSize) return abort()
            result.set(entry.fileName, Buffer.concat(chunks)); zip.readEntry()
          })
        })
      })
      zip.readEntry()
    })
  })
}

function xmlIdentity(bytes: Buffer, part: string): string {
  const xml = bytes.toString('utf8')
  if (/<!/.test(xml)) fail()
  const document = new DOMParser({ onError: fail }).parseFromString(xml, 'application/xml')
  const walk = (node: Node): unknown => {
    if (node.nodeType === 3) return node.nodeValue
    if (node.nodeType !== 1) return fail()
    const element = node as Element
    // Timestamps are metadata only. All report text, table geometry, math trees,
    // image relationships/bytes and unknown properties remain part of identity.
    const timestamp = part === 'docProps/core.xml' && element.namespaceURI === 'http://purl.org/dc/terms/' && ['created', 'modified'].includes(element.localName)
    const attributes = Array.from(element.attributes).filter(attribute => !(
      attribute.name === 'id' && ['wp:docPr', 'pic:cNvPr'].includes(element.tagName)
    )).map(attribute => [attribute.name, attribute.value]).sort(([a], [b]) => a.localeCompare(b))
    return [element.tagName, element.namespaceURI, attributes, timestamp ? [] : Array.from(element.childNodes).map(walk)]
  }
  return JSON.stringify(walk(document.documentElement as unknown as Node))
}

/** Compare the final package with a trusted reconstruction from frozen content.
 * This deliberately accepts only our writer's OOXML subset, not arbitrary Word.
 * It never trusts Pi's manifest, bookmarks or claimed content hash.
 */
export async function validateReportArtifact(content: ReportContent, assets: Map<string, Buffer>, bytes: Buffer, layout: unknown = {}): Promise<{ docxHash: string }> {
  const actual = await parts(bytes)
  const expected = await parts(await renderReportDocx(content, assets, layout))
  if (actual.size !== expected.size) fail()
  for (const [name, reference] of expected) {
    const candidate = actual.get(name)
    if (!candidate) fail()
    if (name.endsWith('.xml') || name.endsWith('.rels')) {
      if (xmlIdentity(candidate!, name) !== xmlIdentity(reference, name)) fail()
    } else if (!candidate!.equals(reference)) fail()
  }
  return { docxHash: createHash('sha256').update(bytes).digest('hex') }
}
