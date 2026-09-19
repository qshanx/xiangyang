import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const root = resolve(import.meta.dirname, '..')
const themeModule = readFileSync(resolve(root, 'src/modules/student-style-theme.ts'), 'utf8')
const profileSource = readFileSync(resolve(root, 'src/views/student/Profile.vue'), 'utf8')
const layoutSource = readFileSync(resolve(root, 'src/layout/StudentLayout.vue'), 'utf8')
const gardenStyles = readFileSync(resolve(root, 'src/assets/styles/student-garden.scss'), 'utf8')

test('student style themes offer the garden and smart blue styles with local persistence', () => {
  for (const required of ["id: 'garden'", "id: 'smart-blue'", 'STUDENT_STYLE_THEME_KEY', 'localStorage?.setItem']) {
    if (!themeModule.includes(required)) throw new Error(`student style theme behavior is absent: ${required}`)
  }
})

test('student profile selects the style and the student shell applies it globally', () => {
  for (const required of ['界面风格', 'data-theme-option', 'setStudentStyleTheme(theme.id)', 'role="radiogroup"']) {
    if (!profileSource.includes(required)) throw new Error(`profile style picker is absent: ${required}`)
  }
  if (!layoutSource.includes(':data-student-style="studentStyleTheme"')) {
    throw new Error('student layout does not expose the selected style to all student pages')
  }
  for (const required of ['[data-student-style="smart-blue"]', '--color-primary: #1565c0', '--workspace-green:#1565c0']) {
    if (!gardenStyles.includes(required)) throw new Error(`smart blue visual token is absent: ${required}`)
  }
})
