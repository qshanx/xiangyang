/**
 * The single build-time authority for the student AI entry surface.
 * Any missing or malformed value preserves the dual-entry compatibility UI.
 */
export function parseStudentAiEntryMode(value: unknown): 'dual' | 'v1' {
  return value === 'v1' || value === 'dual' ? value : 'dual'
}

export const studentAiEntryMode = parseStudentAiEntryMode(
  (import.meta as ImportMeta & { env?: Record<string, unknown> }).env?.VITE_STUDENT_AI_ENTRY_MODE,
)

export const isStudentAiV1EntryMode = studentAiEntryMode === 'v1'
