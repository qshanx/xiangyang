export type WrongQuestionNotebook = { id: number; name: string; count: number }

export function decodeNotebooks(value: unknown): WrongQuestionNotebook[] {
  if (!Array.isArray(value)) throw new Error('错题本数据无效')
  const seen = new Set<number>()
  return value.map(item => {
    if (!item || !Number.isSafeInteger(item.id) || item.id < 1 || seen.has(item.id)
      || typeof item.name !== 'string' || !item.name.trim()
      || !Number.isSafeInteger(item.count) || item.count < 0) throw new Error('错题本数据无效')
    seen.add(item.id)
    return { id: item.id, name: item.name, count: item.count }
  })
}
