import sharp = require('sharp')
const AdmZip = require('adm-zip')

export const REPORT_IMAGE_MAX_BYTES = 32 * 1024 * 1024
const invalid = (): never => { throw new Error('report_image_invalid') }

/** Read only the fixed OOXML subset emitted by our writer, never arbitrary uploaded XML.
 * The caller must verify the immutable DOCX hash and authorize version membership first.
 * No XML entities, external relationships, filesystem extraction or path resolution occurs. */
export async function readReportDocxImage(bytes: Buffer, assetId: string): Promise<{ bytes: Buffer; mimeType: string }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId)) invalid()
  const zip = new AdmZip(bytes), entries = zip.getEntries()
  if (entries.length > 16384 || new Set(entries.map((entry: any) => entry.entryName)).size !== entries.length) invalid()
  const read = (name: string, limit: number): Buffer => {
    const entry = zip.getEntry(name)
    if (!entry || entry.isDirectory || entry.header.size <= 0 || entry.header.size > limit) return invalid()
    const data: Buffer = entry.getData()
    if (data.length !== entry.header.size || data.length > limit) return invalid()
    return data
  }
  const xml = read('word/document.xml', 16 * 1024 * 1024).toString('utf8')
  const rels = read('word/_rels/document.xml.rels', 1024 * 1024).toString('utf8')
  if (/<!/.test(xml) || /<!/.test(rels)) invalid()
  // IDs and targets are writer-generated ASCII values. Refuse duplicate attributes
  // and encoded values rather than interpreting a wider, ambiguous XML grammar.
  const attribute = (tag: string, name: string): string | undefined => {
    const matches = [...tag.matchAll(new RegExp(`\\s${name}="([^"<>]*)"`, 'g'))]
    if (matches.length > 1) return invalid()
    return matches[0]?.[1]
  }
  const embeds = new Set<string>()
  for (const drawing of xml.matchAll(/<w:drawing>[\s\S]*?<\/w:drawing>/g)) {
    const properties = [...drawing[0].matchAll(/<wp:docPr\s[^<>]*\/>/g)]
    if (!properties.some(property => attribute(property[0], 'name') === assetId)) continue
    const blips = [...drawing[0].matchAll(/<a:blip\s[^<>]*\/>/g)]
    if (properties.length !== 1 || blips.length !== 1) invalid()
    const embed = attribute(blips[0][0], 'r:embed')
    if (!embed || !/^rId[1-9]\d*$/.test(embed) || attribute(blips[0][0], 'r:link')) invalid()
    embeds.add(embed!)
  }
  if (!embeds.size) invalid()
  const relationships = new Map<string, string>()
  for (const match of rels.matchAll(/<Relationship\s[^<>]*\/>/g)) {
    const id = attribute(match[0], 'Id')
    if (!id || relationships.has(id)) invalid()
    relationships.set(id!, match[0])
  }
  const targets = new Set<string>()
  for (const id of embeds) {
    const relationship = relationships.get(id)
    if (!relationship || attribute(relationship, 'Type') !== 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image' ||
      attribute(relationship, 'TargetMode')) invalid()
    const target = attribute(relationship!, 'Target')
    if (!target || !/^media\/[a-f0-9]{40}\.(png|jpg|gif|bmp)$/.test(target)) invalid()
    targets.add(target!)
  }
  // Repeated placements of the same asset must reference identical original bytes.
  if (targets.size !== 1) invalid()
  const target = [...targets][0], image = read(`word/${target}`, REPORT_IMAGE_MAX_BYTES)
  const metadata = await sharp(image).metadata()
  const formats: Record<string, { extension: string; mimeType: string }> = {
    png: { extension: 'png', mimeType: 'image/png' }, jpeg: { extension: 'jpg', mimeType: 'image/jpeg' },
    gif: { extension: 'gif', mimeType: 'image/gif' }, bmp: { extension: 'bmp', mimeType: 'image/bmp' },
  }
  const format = formats[metadata.format || '']
  if (!format || !metadata.width || !metadata.height || !target.endsWith(`.${format.extension}`)) invalid()
  return { bytes: image, mimeType: format.mimeType }
}
