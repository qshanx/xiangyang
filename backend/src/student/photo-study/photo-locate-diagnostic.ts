import { createHash, randomUUID } from 'node:crypto'

import type { PhotoLayoutStatus } from '../../ocr/photo-image-layout'

export type PhotoLocateRule =
  | 'reply.invalid_json' | 'reply.single_with_ocr' | 'reply.single_shape' | 'reply.envelope'
  | 'reply.coordinate_space' | 'reply.dimensions' | 'reply.questions_shape' | 'reply.question_shape'
  | 'ocr.groups_shape' | 'ocr.anchor_invalid' | 'ocr.anchor_reused' | 'ocr.group_shape'
  | 'ocr.anchor_not_in_group' | 'ocr.line_unknown' | 'ocr.line_reused' | 'ocr.group_crosses_anchor'
  | 'geometry.stem_bounds' | 'geometry.material_bounds' | 'geometry.stem_crosses_anchor'
  | 'geometry.material_crosses_anchor' | 'geometry.invalid' | 'geometry.no_questions'

export type PhotoLocateDiagnostic = {
  requestId: string
  ocr: PhotoLayoutStatus
  ocrLineCount: number | null
  modelReply: 'not_received' | 'invalid_json' | 'single' | 'regions' | 'other'
  firstRule: PhotoLocateRule | null
}

export const PHOTO_LOCATE_DIAGNOSTIC_HEADER = 'X-Photo-Locate-Diagnostic'

// #1227 temporary opt-in. The response is available only to the authenticated
// test student with the private, short-lived capability for this run.
const testStudentId = 1
const expiresAt = Date.parse('2026-11-22T04:00:00Z')
const capabilityHash = 'f7ae89b237650057059a9ba361d49627c7aef863f8d230afb43529c05880ebde'

export function startPhotoLocateDiagnostic(studentId: number, capability: unknown): PhotoLocateDiagnostic | undefined {
  if (studentId !== testStudentId || Date.now() >= expiresAt
    || typeof capability !== 'string' || !/^[a-f0-9]{64}$/.test(capability)
    || createHash('sha256').update(capability).digest('hex') !== capabilityHash) return undefined
  return { requestId: randomUUID(), ocr: 'not_run', ocrLineCount: null, modelReply: 'not_received', firstRule: null }
}

export function notePhotoLocateRule(diagnostic: PhotoLocateDiagnostic | undefined, rule: PhotoLocateRule): void {
  if (diagnostic) diagnostic.firstRule ??= rule
}
