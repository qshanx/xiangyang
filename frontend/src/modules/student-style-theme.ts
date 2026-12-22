import { computed, ref } from 'vue'

export const STUDENT_STYLE_THEME_KEY = 'xy-student-style-theme'

export const studentStyleThemes = [
  { id: 'garden', name: '向阳绿', description: '温和自然，陪你专注学习' },
  { id: 'smart-blue', name: '智能少年蓝', description: '清爽明快，信息更聚焦' },
] as const

export type StudentStyleTheme = (typeof studentStyleThemes)[number]['id']

function isStudentStyleTheme(value: string | null): value is StudentStyleTheme {
  return studentStyleThemes.some(theme => theme.id === value)
}

function readStudentStyleTheme(): StudentStyleTheme | null {
  try {
    const value = globalThis.localStorage?.getItem(STUDENT_STYLE_THEME_KEY) ?? null
    return isStudentStyleTheme(value) ? value : null
  } catch {
    return null
  }
}

const preference = ref(readStudentStyleTheme())
const desktop = globalThis.matchMedia?.('(min-width: 769px)')
const desktopDefault = ref(desktop?.matches ?? false)
function updateDefault() { desktopDefault.value = desktop?.matches ?? false }
desktop?.addEventListener('change', updateDefault)
if (import.meta.hot) import.meta.hot.dispose(() => desktop?.removeEventListener('change', updateDefault))

// A viewport default is not a choice. Only the style picker writes a preference.
const studentStyleTheme = computed<StudentStyleTheme>(() =>
  preference.value ?? (desktopDefault.value ? 'smart-blue' : 'garden'))

export function useStudentStyleTheme() {
  function setStudentStyleTheme(theme: StudentStyleTheme) {
    preference.value = theme
    try {
      globalThis.localStorage?.setItem(STUDENT_STYLE_THEME_KEY, theme)
    } catch {
      // 本地存储不可用时，当前页面仍保持已选择的风格。
    }
  }

  return { studentStyleTheme, studentStyleThemes, setStudentStyleTheme }
}
