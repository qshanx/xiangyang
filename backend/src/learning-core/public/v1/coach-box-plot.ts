/** Five-number summaries only: whiskers denote the minimum and maximum. */
export type CoachBoxPlot = { kind: 'box-plot'; groups: Array<{ label: string; values: [number, number, number, number, number] }> }

export function decodeCoachBoxPlot(value: unknown): CoachBoxPlot | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  if (input.kind !== 'box-plot' || Object.keys(input).some(key => key !== 'kind' && key !== 'groups')) return null
  if (!Array.isArray(input.groups) || input.groups.length < 1 || input.groups.length > 2) return null
  for (const group of input.groups) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) return null
    const item = group as Record<string, unknown>
    if (Object.keys(item).some(key => key !== 'label' && key !== 'values') || typeof item.label !== 'string' || !item.label.trim() || item.label.length > 40) return null
    const values = item.values
    if (!Array.isArray(values) || values.length !== 5 || values.some(n => typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1000000)) return null
    if (values.some((n, i) => i > 0 && n < values[i - 1])) return null
  }
  return input as CoachBoxPlot
}
