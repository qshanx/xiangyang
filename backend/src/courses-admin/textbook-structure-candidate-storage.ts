import { createHash } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { readTextbookStructure, type TextbookStructure } from './textbook-structured-content'
/** Private teacher candidates: never part of lessonContent or student source versions. */
export async function readPrivateStructureCandidate(courseId: number, lessonId: number | null, source: { documentVersionRef: string; sectionVersionRef: string } | null): Promise<TextbookStructure | null> {
  const configured = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  if (!configured || !Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(lessonId) || lessonId! < 1 || !source) return null
  try {
    const root = await realpath(resolve(configured, 'teacher-structure-candidates'))
    const target = resolve(root, String(courseId), `${lessonId}.json`)
    const stat = await lstat(target)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 10 * 1024 * 1024 || !(await realpath(target)).startsWith(root + sep)) return null
    const envelope = JSON.parse(await readFile(target, 'utf8'))
    if (envelope.schemaVersion !== 1 || envelope.courseId !== courseId || envelope.lessonId !== lessonId || envelope.payloadHash !== createHash('sha256').update(JSON.stringify(envelope.payload)).digest('hex')) return null
    if(envelope.payload?.source?.bindingScope==='course_source_anchor')return null
    return readTextbookStructure({ textbookStructure: envelope.payload }, source)
  } catch { return null }
}

/** Interrupted batches may contain applied files and untouched prior files. Third states are conflicts. */
export function candidateRecoveryState(currentHash: string | null, appliedHash: string, previousHash: string | null): 'applied' | 'unchanged' | 'conflict' {
  if (currentHash === appliedHash) return 'applied'
  if (currentHash === previousHash) return 'unchanged'
  return 'conflict'
}

export const offlineRecapCodes = ['1-6','2-5','3-4','5-4'] as const
export function offlineStructureCodes(courseId: number): readonly string[] {
  if(courseId===62)return offlineRecapCodes
  if(courseId===58)return ['1-4','1-5','2-5','2-6','3-4','3-5','4-4','4-5','4-6','5-6','5-7','5-8','P1-1','P1-2','TOTAL-1']
  return []
}
/** No database lesson is fabricated. A course binding only anchors the original-book identity. */
export async function readPrivateOfflineStructureCandidate(courseId: number, sectionCode: string) {
  if(!process.env.DOCUMENT_VERSION_SOURCE_ROOT || !Number.isSafeInteger(courseId) || courseId<1 || !offlineStructureCodes(courseId).includes(sectionCode))return null
  try {
    const root=await realpath(resolve(process.env.DOCUMENT_VERSION_SOURCE_ROOT,'teacher-structure-candidates'))
    const target=resolve(root,String(courseId),`offline-${sectionCode}.json`), stat=await lstat(target)
    if(!stat.isFile()||stat.isSymbolicLink()||stat.size>10*1024*1024||!(await realpath(target)).startsWith(root+sep))return null
    const envelope=JSON.parse(await readFile(target,'utf8')), payload=envelope.payload
    if(envelope.schemaVersion!==1||envelope.courseId!==courseId||envelope.lessonId!==null||envelope.sectionCode!==sectionCode||!Number.isSafeInteger(envelope.anchorLessonId)||envelope.anchorLessonId<1||payload?.sectionCode!==sectionCode||payload?.source?.bindingScope!=='course_source_anchor'||envelope.payloadHash!==createHash('sha256').update(JSON.stringify(payload)).digest('hex'))return null
    const candidate=readTextbookStructure({textbookStructure:payload},{documentVersionRef:payload.source.bindingDocumentVersionRef,sectionVersionRef:payload.source.bindingSectionVersionRef})
    return candidate?{candidate,anchorLessonId:envelope.anchorLessonId}:null
  }catch{return null}
}
