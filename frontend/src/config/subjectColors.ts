/** 学科 → 颜色映射（供所有页面统一使用） */
export const SUBJECT_COLORS: Record<string, string> = {
  '数学': '#FF9500',
  '英语': '#7CB518',
  '语文': '#1E9BE0',
  '物理': '#E6A23C',
  '化学': '#F56C6C',
  '生物': '#67C23A',
  '地理': '#909399',
  '历史': '#B37FEB',
  '政治': '#F56C6C',
}

export function subjectColor(subject: string): string {
  return SUBJECT_COLORS[subject] || '#909399'
}

export function subjectTagStyle(subject: string) {
  const c = subjectColor(subject)
  return { background: c + '15', color: c }
}
