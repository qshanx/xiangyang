export const GRADES = [
  { id: 1, name: '三年级', code: 'grade_3', sort_order: 1 },
  { id: 2, name: '四年级', code: 'grade_4', sort_order: 2 },
  { id: 3, name: '五年级', code: 'grade_5', sort_order: 3 },
  { id: 4, name: '六年级', code: 'grade_6', sort_order: 4 },
  { id: 5, name: '六年级', code: 'grade_7', sort_order: 5 },
  { id: 6, name: '七年级', code: 'grade_8', sort_order: 6 },
  { id: 7, name: '八年级', code: 'grade_9', sort_order: 7 },
  { id: 8, name: '九年级', code: 'grade_10', sort_order: 8 },
] as const

export const SUBJECTS = [
  { id: 1, name: '数学', code: 'math' },
  { id: 2, name: '英语', code: 'english' },
  { id: 3, name: '语文', code: 'chinese' },
  { id: 4, name: '物理', code: 'physics' },
  { id: 5, name: '化学', code: 'chemistry' },
  { id: 6, name: '生物', code: 'biology' },
  { id: 7, name: '历史', code: 'history' },
  { id: 8, name: '地理', code: 'geography' },
  { id: 9, name: '政治', code: 'politics' },
] as const

export const EXPERIENCE_OPTIONS = [
  { label: '1年以内', value: '0-1' },
  { label: '1-3年', value: '1-3' },
  { label: '3-5年', value: '3-5' },
  { label: '5年以上', value: '5+' },
] as const

export const PARENT_TYPES = [
  { label: '父亲', value: 'father' },
  { label: '母亲', value: 'mother' },
  { label: '其他', value: 'other' },
] as const

export const ROLES = [
  { key: 'student', label: '学生', icon: '🧑‍🎓' },
  { key: 'parent', label: '家长', icon: '👨‍👩‍👧‍👦' },
  { key: 'teacher', label: '教师', icon: '👩‍🏫' },
  { key: 'admin', label: '管理员', icon: '🔧', disabled: true },
] as const
