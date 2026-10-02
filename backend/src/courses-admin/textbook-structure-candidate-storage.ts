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
    return readTextbookStructure({ textbookStructure: envelope.payload }, source)
  } catch { return null }
}

/** Interrupted batches may contain applied files and untouched prior files. Third states are conflicts. */
export function candidateRecoveryState(currentHash: string | null, appliedHash: string, previousHash: string | null): 'applied' | 'unchanged' | 'conflict' {
  if (currentHash === appliedHash) return 'applied'
  if (currentHash === previousHash) return 'unchanged'
  return 'conflict'
}
