/**
 * The single build-time authority for the student AI entry surface.
 * The canonical coach is the only navigation entry by default. The legacy V2
 * surface remains available as an explicit deep-link compatibility page.
 */
export function parseStudentAiEntryMode(value: unknown): 'dual' | 'v1' {
  return value === 'dual' ? 'dual' : 'v1'
}

export const studentAiEntryMode = parseStudentAiEntryMode(
  (import.meta as ImportMeta & { env?: Record<string, unknown> }).env?.VITE_STUDENT_AI_ENTRY_MODE,
)

export const isStudentAiV1EntryMode = studentAiEntryMode === 'v1'
