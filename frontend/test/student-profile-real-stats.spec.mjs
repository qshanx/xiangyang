import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import typescript from 'typescript'

const require = createRequire(import.meta.url)
const frontendRoot = resolve(import.meta.dirname, '..')
const vueUrl = pathToFileURL(require.resolve('vue')).href
const axiosUrl = pathToFileURL(require.resolve('axios')).href
const wrongQuestionUrl = pathToFileURL(
  resolve(frontendRoot, 'src/modules/wrong-question-correction.ts'),
).href

function transpile(source) {
  return typescript.transpileModule(source, {
    compilerOptions: { module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ESNext },
  }).outputText
}

async function loadRequest() {
  const source = transpile(readFileSync(resolve(frontendRoot, 'src/api/request.ts'), 'utf8'))
    .replace("import axios from 'axios';", `import axios from '${axiosUrl}';`)
    .replace("import { invalidateSessionEpoch, isSessionRequestAllowed } from '@/modules/auth-session';", 'const invalidateSessionEpoch = () => {}; const isSessionRequestAllowed = () => true;')
    .replace('import.meta.env.VITE_API_BASE_URL || \'/api\'', "'/api'")
  return import(`data:text/javascript,${encodeURIComponent(source)}`)
}

async function loadProfile() {
  const source = readFileSync(resolve(frontendRoot, 'src/views/student/Profile.vue'), 'utf8')
  const { descriptor } = parse(source, { filename: 'Profile.vue' })
  let script = transpile(compileScript(descriptor, { id: 'student-profile-test' }).content)
  script = script
    .replace(/^import .* from 'vue';\n/gm, '')
    .replace(/^import PageHeader.*\n/gm, '')
    .replace(/^import \{ useRouter \} from 'vue-router';\n/gm, '')
    .replace(/^import \{.*\} from '@\/api\/student';\n/gm, '')
    .replace(/^import \{ toWrongQuestionView \} from '@\/modules\/wrong-question-correction';\n/gm, '')
    .replace(/^import \{ useAuthStore \} from '@\/stores\/auth';\n/gm, '')
  const runtime = `
    import { defineComponent as _defineComponent, ref, reactive, computed } from '${vueUrl}';
    import { toWrongQuestionView } from '${wrongQuestionUrl}';
    const PageHeader = {};
    const fixture = () => globalThis.__studentProfileFixture;
    const getStudentProfile = () => fixture().profile();
    const updateStudentProfile = () => fixture().profile();
    const changePassword = () => fixture().profile();
    const getGrades = () => fixture().grades();
    const getStudentDashboard = () => fixture().dashboard();
    const getStudyAnalysis = () => fixture().analysis();
    const getWrongQuestions = () => fixture().wrongQuestions();
    const useAuthStore = () => ({ logout() {} });
    const useRouter = () => ({ push() {} });
    const onMounted = (callback) => { globalThis.__studentProfileMounted = callback; };
  `
  return import(`data:text/javascript,${encodeURIComponent(runtime + script)}`)
}

const { default: request } = await loadRequest()
const { default: Profile } = await loadProfile()

function fixture(overrides) {
  return {
    profile: () => ({ data: { name: '小林', username: 'xiaolin', phone: '', createdAt: '', grade: null } }),
    grades: () => [],
    dashboard: () => ({ summary: { streakDays: 12 } }),
    analysis: () => ({ stats: { lessonCount: 7 } }),
    wrongQuestions: () => [
      { id: 1, resolved: false, isMastered: 1 },
      { id: 2, resolved: false, isMastered: 0 },
      { id: 3, resolved: true, isMastered: 0 },
    ],
    ...overrides,
  }
}

async function visibleStatistics(currentFixture) {
  globalThis.__studentProfileFixture = currentFixture
  globalThis.__studentProfileMounted = undefined
  const state = Profile.setup({}, { expose() {} })
  globalThis.__studentProfileMounted()
  for (let index = 0; index < 5; index += 1) await Promise.resolve()
  return [state.streakDays.value, state.completedLessons.value, state.wrongCount.value]
}

test('Axios 成功拦截器将响应解包为学生页面读取的 body', () => {
  const body = { summary: { streakDays: 12 } }
  assert.deepEqual(request.interceptors.response.handlers[0].fulfilled({ data: body }), body)
})

test('个人中心从三份解包后的权威 body 显示统计卡', async () => {
  assert.deepEqual(await visibleStatistics(fixture()), [12, 7, 2])
})

test('任一来源失败或畸形时仅该统计卡失败关闭，错题不回退 isMastered', async () => {
  const cases = [
    [
      { dashboard: () => Promise.reject(new Error('dashboard unavailable')) },
      ['—', 7, 2],
    ],
    [
      { dashboard: () => ({ summary: { streakDays: '12' } }) },
      ['—', 7, 2],
    ],
    [
      { analysis: () => Promise.reject(new Error('analysis unavailable')) },
      [12, '—', 2],
    ],
    [
      { analysis: () => ({ stats: { lessonCount: '7' } }) },
      [12, '—', 2],
    ],
    [
      { wrongQuestions: () => Promise.reject(new Error('wrong questions unavailable')) },
      [12, 7, '—'],
    ],
    [
      { wrongQuestions: () => [{ id: 1, resolved: 'false', isMastered: 0 }] },
      [12, 7, '—'],
    ],
  ]

  for (const [overrides, expected] of cases) {
    assert.deepEqual(await visibleStatistics(fixture(overrides)), expected)
  }
})
