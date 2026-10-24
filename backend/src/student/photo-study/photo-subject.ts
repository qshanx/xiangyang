/** Fixed school subjects only; an unclear model label must never become a guessed subject. */
export const PHOTO_SUBJECT_NAMES = ['语文', '数学', '英语', '物理', '化学', '生物', '地理', '历史', '政治', '道德与法治', '思想政治', '科学', '信息技术', '通用技术', '音乐', '美术', '体育'] as const

export function photoSubject(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = value.trim()
  return (PHOTO_SUBJECT_NAMES as readonly string[]).includes(name) ? name : null
}

export async function resolvePhotoSubject(tx: { subject: { findFirst(args: any): Promise<{ id: number } | null> } }, value: unknown) {
  const name = photoSubject(value)
  return name ? tx.subject.findFirst({ where: { name }, select: { id: true } }) : null
}
