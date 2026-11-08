/** Remove only a complete option list repeated at the end of the displayed stem. */
export function photoCardDisplayTitle(title: string, options: Array<{ label: string; content: string }>): string {
  if (options.length < 2 || options.some(option => !/^[A-H]$/i.test(option.label.trim()) || !option.content.trim())) return title
  const markers = [...title.matchAll(/(?:^|\s)([A-H])[.．、:：)）]\s*/gi)]
  if (markers.length !== options.length) return title
  const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, '')
  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i]
    if (marker[1].toUpperCase() !== options[i].label.trim().toUpperCase()) return title
    const start = marker.index! + marker[0].length
    const end = i + 1 < markers.length ? markers[i + 1].index! : title.length
    if (normalize(title.slice(start, end)) !== normalize(options[i].content)) return title
  }
  const stem = title.slice(0, markers[0].index).trimEnd()
  return stem.trim() ? stem : title
}
