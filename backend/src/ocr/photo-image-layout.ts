export type PhotoLayoutStatus =
  | 'not_run' | 'unsupported' | 'timeout' | 'http_error' | 'invalid_response'
  | 'unavailable' | 'empty' | 'available'

export type PhotoImageLine = { id: number; text: string; confidence: number; rect: { x: number; y: number; width: number; height: number } }
export type PhotoImageLayout = { version: 1; coordinateSpace: 'normalized_1000'; lines: PhotoImageLine[] }

/** Network payload is untrusted; never guess missing or out-of-page positions. */
export function readPhotoImageLayout(value: any): PhotoImageLayout | null {
  if (value?.version !== 1 || value.coordinateSpace !== 'normalized_1000' || !Array.isArray(value.lines) || value.lines.length > 400) return null
  const seen = new Set<number>()
  for (const line of value.lines) {
    const r = line?.rect
    if (!Number.isSafeInteger(line?.id) || line.id < 1 || line.id > 400 || seen.has(line.id)
      || typeof line.text !== 'string' || !line.text.trim() || line.text.length > 1000
      || !Number.isFinite(line.confidence) || line.confidence < 0 || line.confidence > 1
      || !r || ![r.x, r.y, r.width, r.height].every(Number.isSafeInteger)
      || r.x < 0 || r.y < 0 || r.width < 1 || r.height < 1 || r.x + r.width > 1000 || r.y + r.height > 1000) return null
    seen.add(line.id)
  }
  return { version: 1, coordinateSpace: 'normalized_1000', lines: value.lines.map((line: PhotoImageLine) => ({ id: line.id, text: line.text, confidence: line.confidence, rect: { ...line.rect } })) }
}
