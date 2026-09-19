import { ref } from 'vue'

export const STUDENT_STYLE_THEME_KEY = 'xy-student-style-theme'

export const studentStyleThemes = [
  { id: 'garden', name: '向阳绿', description: '温和自然，陪你专注学习' },
  { id: 'smart-blue', name: '智能少年蓝', description: '清爽明快，信息更聚焦' },
] as const

export type StudentStyleTheme = (typeof studentStyleThemes)[number]['id']

function isStudentStyleTheme(value: string | null): value is StudentStyleTheme {
  return studentStyleThemes.some(theme => theme.id === value)
}

function readStudentStyleTheme(): StudentStyleTheme {
  try {
    const value = globalThis.localStorage?.getItem(STUDENT_STYLE_THEME_KEY) ?? null
    return isStudentStyleTheme(value) ? value : 'garden'
  } catch {
    return 'garden'
  }
}

const studentStyleTheme = ref<StudentStyleTheme>(readStudentStyleTheme())

export function useStudentStyleTheme() {
  function setStudentStyleTheme(theme: StudentStyleTheme) {
    studentStyleTheme.value = theme
    try {
      globalThis.localStorage?.setItem(STUDENT_STYLE_THEME_KEY, theme)
    } catch {
      // 本地存储不可用时，当前页面仍保持已选择的风格。
    }
  }

  return { studentStyleTheme, studentStyleThemes, setStudentStyleTheme }
}
