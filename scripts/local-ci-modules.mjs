// Routing and test selection for the photo / wrongbook / AI coach learning chain.
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const learningTest = /(?:wrong[-]?question|wrong[-]?book|photo[-]|ai-coach|coach[-]|five-step|guardian-progress|learning-core-import-boundary|learning-(?:cycle-correction|evidence-correction|coach-action|completion-feedback)|chat-completion|conversation-(?:context|stream-lifecycle)|student-(?:plain-chat|chat-session|ai-entry|ai-stream))/i
export const learningTestFile = file => learningTest.test(file.split('/').at(-1))
export function moduleComponent(file) {
  if (/^backend\/src\/student\/(?:photo-study\/|(?:student-(?:uploaded-wrong-question|wrong-question)|uploaded-wrong-question|wrong-question)[^/]*\.ts$)/.test(file)
    || /^backend\/src\/learning-core\/correction\/implementation\/wrong-question[^/]*\.ts$/.test(file)) return 'backend-student-learning'
  if (/^frontend\/src\/(?:views\/student\/(?:components\/WrongQuestion[^/]*|(?:DesktopPhotoStudy|PhotoStudy[^/]*|PhotoSessionCoach|WrongBook|WrongQuestionCoach))\.vue|components\/photo-study\/[^/]+\.vue|composables\/usePhotoCamera\.ts|(?:api|modules)\/(?:photo-study|wrong-question)[^/]*\.ts|utils\/(?:aiCoachQuestion|wrongCoachPresentation)\.ts)$/.test(file)) return 'frontend-student-learning'
  if (/^(backend|frontend)\/test\/[^/]+\.spec\.(ts|mjs)$/.test(file) && learningTestFile(file)) return `${file.split('/')[0]}-student-learning`
  return null
}
export function moduleTests(component, root = process.cwd()) {
  if (!['backend-student-learning', 'frontend-student-learning'].includes(component)) throw Error('未知业务模块')
  const owner = component.split('-')[0]
  const extension = owner === 'backend' ? '.spec.ts' : '.spec.mjs'
  const core = JSON.parse(readFileSync(resolve(root, 'scripts/core-learning-suites.json'), 'utf8'))
  // Preserve existing cross-cutting learning contracts; discover new module tests.
  const names = new Set(core[owner].map(file => file.replace(/^test\//, '')))
  if (owner === 'frontend') names.add('mobile-release.browser.integration.spec.mjs')
  for (const name of readdirSync(resolve(root, owner, 'test'))) {
    if (name.endsWith(extension) && learningTestFile(name)) names.add(name)
  }
  const tests = [...names].sort().map(name => `test/${name}`)
  if (!tests.length) throw Error('模块缺少测试，拒绝空检查')
  return tests
}
export function moduleOverreach(plan) {
  for (const owner of ['backend', 'frontend']) {
    const files = (plan.files || []).filter(file => file.startsWith(`${owner}/`))
    if ((plan.components || [plan.scope]).includes(owner) && files.length
      && files.every(file => moduleComponent(file) === `${owner}-student-learning`)) {
      return `改动仅涉及 ${owner}-student-learning，但计划将运行整个 ${owner}；请更新任务工作区的模块 CI 入口并使用默认规划。`
    }
  }
  return null
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--policy') {
    const reason = moduleOverreach(JSON.parse(process.argv[3]))
    if (reason) { console.error(reason); process.exitCode = 2 }
  } else console.log(JSON.stringify(moduleTests(process.argv[2])))
}
