// Routing and test selection for registered business modules.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Explicit source ownership follows the current imports and page routes. Shared
// HTTP/auth/rendering modules and new sources keep the broader existing gate.
const frontendSuites = JSON.parse(readFileSync(new URL('./local-ci-frontend-suites.json', import.meta.url), 'utf8'))
export const moduleComponents = ['backend-textbook', 'backend-student-learning', 'backend-learning-report', 'frontend-student-learning', ...Object.keys(frontendSuites.components)]
export const componentParents = {
  'frontend-browser-files': ['frontend'],
  'coach-prompts': ['backend'], 'read-aloud': ['backend'],
  'backend-textbook': ['backend'], 'backend-student-learning': ['backend'], 'backend-learning-report': ['backend'],
  'frontend-student-learning': ['frontend'],
  ...Object.fromEntries(Object.keys(frontendSuites.components).map(component => [component, ['frontend-student-learning', 'frontend']])),
}
export const componentCovers = (selected, required) => selected === 'full' || selected === required || (componentParents[required] || []).includes(selected)
export const normalizeComponents = components => [...new Set(components)].filter(component =>
  !components.some(other => other !== component && componentCovers(other, component))).sort()

function focusedFrontendComponent(file) {
  const candidates = Object.entries(frontendSuites.components).filter(([, suite]) =>
    suite.sources.includes(file) || [...suite.tests, ...suite.browser].some(test => file === `frontend/test/${test}`))
  // A shared test cannot establish just one of its consuming modules.
  return candidates.length === 1 ? candidates[0][0] : null
}

const learningTest = /(?:wrong[-]?question|wrong[-]?book|photo[-]|ai-coach|coach[-]|five-step|guardian-progress|learning-core-import-boundary|learning-(?:cycle-correction|evidence-correction|coach-action|completion-feedback)|chat-completion|conversation-(?:context|stream-lifecycle)|student-(?:plain-chat|chat-session|ai-entry|ai-stream))/i
export const learningTestFile = file => learningTest.test(file.split('/').at(-1))
const textbookTest = /(?:grade8-(?:math-course-bootstrap|vector-jsonb)|grade7-math-structured-rag-http|grade[0-9].*-review-|textbook|reviewed-lesson-knowledge-point-catalog|curriculum-source-bundle|document-version|knowledge-document|knowledge-admin-vector|rag-version-consistency|retrieval-textbook)/i
const textbookSource = /^backend\/src\/(?:courses-admin\/(?:verified-textbook-course-bootstrap\.service|grade8-math-course-bootstrap|staged-textbook-course-bootstrap|textbook-knowledge-point-candidate-supply|staged-textbook-knowledge-base-isolation|chat-textbook-knowledge-point-candidate-generator|reviewed-lesson-knowledge-point-catalog|textbook-knowledge-review\.service|textbook-knowledge-review\.controller|textbook-structured-content|textbook-structure-candidate-storage)\.ts$|knowledge-admin\/(?:structured-textbook-package-v[23]|verified-textbook-import\.(?:service|cli)|staged-textbook-markdown-catalog)\.ts$)/
const textbookScripts = new Set([
  'skills/xiangyang-textbook-rag-ingestion/scripts/run_grade8_review.py',
  'skills/xiangyang-textbook-rag-ingestion/scripts/review-preview.html',
  'scripts/build-grade7-math-visual-rag-package.mjs',
  'backend/scripts/compile-grade8-math-wholebook.js',
  'backend/scripts/policies/grade8-math-wholebook/bookend-source.json',
  'backend/scripts/policies/grade8-math-wholebook/chapter1-2-source-audit.json',
  'backend/scripts/policies/grade8-math-wholebook/chapter1-2-source.json',
  'backend/scripts/policies/grade8-math-wholebook/chapter3-source.json',
  'backend/scripts/policies/grade8-math-wholebook/chapter4-source.json',
  'backend/scripts/policies/grade8-math-wholebook/chapter5-source.json',
  'backend/scripts/policies/grade8-math-wholebook/semantic-points.json',
  'backend/scripts/compile-grade7-math-wholebook.js',
  'backend/scripts/fixed-ingress-immutable-asset-lock.ts',
  'backend/scripts/private-textbook-candidate-lock.ts',
  'backend/scripts/grade7-math-recaps-review-candidate-contract.ts',
  'backend/scripts/grade7-math-triangle-review-candidate-contract.ts',
  'backend/scripts/import-grade7-math-recaps-review-candidate.ts',
  'backend/scripts/import-grade7-math-triangle-review-candidate.ts',
  'backend/scripts/policies/grade7-math-wholebook/chapters1-2-source.json',
  'backend/scripts/policies/grade7-math-wholebook/chapter3-source.json',
  'backend/scripts/policies/grade7-math-wholebook/chapter4-source.json',
  'backend/scripts/policies/grade7-math-wholebook/chapter5-source.json',
  'backend/scripts/policies/grade7-math-wholebook/chapter6-head-source.json',
  'backend/scripts/policies/grade7-math-wholebook/chapter6-tail-source.json',
  'backend/scripts/policies/grade7-math-wholebook/book-end-source.json',
  'backend/scripts/policies/grade7-math-wholebook/knowledge-point-core-blocks.json',
  'backend/scripts/policies/grade7-math-wholebook/question-type-mapping.json',
  'backend/scripts/build-grade7-math-structure.js',
  'backend/scripts/enrich-grade7-math-structure.js',
  'backend/scripts/policies/grade7-math-1-1-structure.js',
  'backend/scripts/policies/grade7-math-1-1-editorial.json',
  'backend/scripts/policies/grade7-math-book-editorial.json',
  'backend/scripts/policies/grade7-math-book-semantic.js',
  'backend/scripts/policies/grade7-math-semantic-source-corrections.js',
  'backend/scripts/policies/grade7-math-1-1-figure-regions.json',
  'backend/scripts/import-textbook-structure-candidates.ts',
  'backend/scripts/verify-textbook-structure-local.ts',
  'backend/scripts/lib/build-textbook-structure.js',
  'backend/scripts/policies/grade7-math-1-4-structure.js',
  'backend/scripts/apply-reviewed-lesson-knowledge-point-catalog.ts',
  'backend/scripts/batch-rebuild-textbook-outlines.ts',
  'backend/scripts/bootstrap-student-textbook-courses.ts',
  'backend/scripts/build-verified-textbook-manifest.ts',
  'backend/scripts/extract-textbook-golden-outline.js',
  'backend/scripts/generate-textbook-acceptance-plan.js',
  'backend/scripts/generate-textbook-content-context-plan.js',
  'backend/scripts/generate-textbook-knowledge-point-candidates.ts',
  'backend/scripts/import-staged-grade7-textbooks.ts',
  'backend/scripts/import-staged-textbook-markdown-corpus.ts',
  'backend/scripts/import-grade8-upper-english-review-candidate.ts',
  'backend/scripts/import-grade7-upper-english-review-candidate.ts',
  'backend/scripts/prepare-grade9-upper-math-private-review-candidate.ts',
  'backend/scripts/import-grade9-upper-math-pending-review.ts',
  'backend/scripts/apply-grade9-all-in-one-english-teacher-reviewable-textbook.ts',
  'backend/scripts/policies/grade9-upper-math-private-review.json',
  'backend/scripts/import-textbook-resources.ts',
  'backend/scripts/import-verified-textbook.ts',
  'backend/scripts/audit-coach-textbook-readiness.ts',
  'scripts/import-textbook-pdf.mjs',
  'backend/scripts/isolate-staged-grade7-textbook-sources.ts',
  'backend/scripts/prepare-textbook-ocr-candidate.ts',
  'backend/scripts/publish-staged-grade7-textbook-courses.ts',
  'backend/scripts/publish-staged-markdown-textbook-courses.ts',
  'backend/scripts/reconcile-grade7-upper-english-textbook-review.ts',
  'backend/scripts/reassign-versioned-textbook-root.ts',
  'backend/scripts/rebuild-textbook-outline.ts',
  'backend/scripts/restore-textbook-outline-backup.ts',
  'backend/scripts/run-cloud-textbook-api-acceptance.js',
  'backend/scripts/run-cloud-textbook-remediation.js',
  'backend/scripts/run-textbook-ocr-rebuild.ts',
  'backend/scripts/run-textbook-rag-quality.js',
  'backend/scripts/safe-sync-complete-textbook-outlines.js',
  'backend/scripts/safe-sync-textbook-corpus.js',
  'backend/scripts/stage-textbook-ocr-candidates.ts',
  'backend/scripts/sync-textbook-outline-data.js',
  'backend/scripts/textbook-outline-audit.js'
])
export function moduleComponent(file) {
  if (/^backend\/src\/learning-core\/learning-report\/implementation\/(?:report-lifecycle|report-generator|report-content|report-layout|report-prompts|report-candidate|report-worker)\.ts$/.test(file) || /^backend\/test\/(?:learning-report|student-report-tool|report-candidate|parent-learning-report)[^/]*\.spec\.ts$/.test(file)) return 'backend-learning-report'
  const focused = focusedFrontendComponent(file)
  if (focused) return focused
  // This cross-cutting browser suite is already part of the learning module gate.
  if (file === 'frontend/test/desktop-wrongbook.browser.integration.spec.mjs') return 'frontend-student-learning'
  if (textbookSource.test(file)
    || textbookScripts.has(file)
    || /^backend\/test\/[^/]+\.spec\.ts$/.test(file) && (textbookTest.test(file.split('/').at(-1)) || /grade[0-9].*-review-/i.test(file.split('/').at(-1)))
    || /^backend\/test\/fixtures\/textbook-[^/]+\.json$/.test(file)) return 'backend-textbook'
  if (/^backend\/src\/student\/(?:photo-study\/|(?:student-(?:uploaded-wrong-question|wrong-question)|uploaded-wrong-question|wrong-question)[^/]*\.ts$)/.test(file)
    || /^backend\/src\/learning-core\/correction\/implementation\/wrong-question[^/]*\.ts$/.test(file)) return 'backend-student-learning'
  if (/^frontend\/src\/(?:views\/student\/(?:components\/WrongQuestion[^/]*|(?:DesktopPhotoStudy|PhotoStudy[^/]*|PhotoSession(?:Coach|Study)|WrongBook|WrongQuestionCoach))\.vue|components\/photo-study\/[^/]+\.vue|composables\/usePhotoCamera\.ts|(?:api|modules)\/(?:photo-study|wrong-question)[^/]*\.ts|utils\/(?:aiCoachQuestion|wrongCoachPresentation)\.ts)$/.test(file)) return 'frontend-student-learning'
  if ((/^(backend|frontend)\/test\/[^/]+\.spec\.(ts|mjs)$/.test(file) || file === 'backend/scripts/test-photo-study-postgres.sh') && learningTestFile(file)) return `${file.split('/')[0]}-student-learning`
  return null
}
function changedModuleTests(component, root) {
  const raw = process.env.LOCAL_CI_CHANGED_FILES
  if (!raw) return null
  const changed = JSON.parse(raw)
  if (!Array.isArray(changed)) return null
  // A changed navigation test must not replace the parent discovery list.
  // The navigation suite adds its own protections and unassigned browsers.
  if (component === 'frontend-student-learning'
    && changed.some(file => focusedFrontendComponent(file) === 'frontend-course-navigation')) return null
  const owner = component.startsWith('frontend') ? 'frontend' : 'backend'
  const extension = owner === 'backend' ? '.spec.ts' : '.spec.mjs'
  const names = changed.filter(file => file.startsWith(`${owner}/test/`) && file.endsWith(extension) && !file.slice(`${owner}/test/`.length).includes('/'))
    .map(file => file.slice(`${owner}/`.length))
    // Standalone servers run in their own gate and cannot replace ordinary coverage.
    .filter(file => owner !== 'frontend' || !frontendSuites.standaloneBrowser.includes(file.split('/').at(-1)))
  if (!names.length || names.some(file => file.split('/').length !== 2)) return null
  const sourceChanged = changed.some(file => file.startsWith(`${owner}/src/`) || file.startsWith(`${owner}/prisma/`) || file.endsWith('package.json') || file.endsWith('package-lock.json'))
  if (!sourceChanged) return [...new Set(names)].sort()
  const related = names.filter(file => {
    const stem = file.split('/').at(-1).replace(/\.(browser\.integration|postgres\.integration|integration)?\.spec\.(ts|mjs)$/, '')
    return changed.some(source => {
      const sourceName = source.split('/').at(-1).replace(/\.(vue|ts)$/, '')
      return sourceName === stem || sourceName.includes(stem) || stem.includes(sourceName)
    })
  })
  return related.length ? [...new Set(related)].sort() : null
}
export function moduleTests(component, root = process.cwd()) {
  if (component === 'frontend-course-navigation') {
    const units = [...frontendSuites.components[component].tests, 'auth-active-role-session.spec.mjs',
      'student-ai-entry.spec.mjs', 'student-practice-entry.spec.mjs', 'learning-round.spec.mjs']
    return [...units.map(file => 'test/' + file), ...moduleBrowserTests(component, root)].sort()
  }
  if (Object.hasOwn(frontendSuites.components, component)) {
    const allShared = moduleTests('frontend-student-learning', root).filter(file => !file.includes('.browser.integration.'))
    // WrongBook's own pages consume auth, photo and wrong-question modules;
    // changes to shared dependencies still select the broader parent scope.
    const shared = component === 'frontend-wrongbook'
      ? allShared.filter(file => /^test\/(?:auth-active-role|photo-|wrong[-])/.test(file))
      : component === 'frontend-photo-study'
        ? allShared.filter(file => /^test\/(?:auth-active-role|photo-|wrong[-]|ai-coach-(?:question|card-types|open-question|submission)|learning-(?:coach-action|completion-feedback))/.test(file))
        : allShared
    const tests = [...new Set([...shared, ...moduleBrowserTests(component, root)])].sort()
    if (!shared.length) throw Error('模块缺少共享测试，拒绝空检查')
    return tests
  }
  if (component === 'backend-learning-report') return ['test/student-report-tool.spec.ts', 'test/learning-report-generator.spec.ts']
  if (component === 'backend-textbook') {
    const tests = readdirSync(resolve(root, 'backend/test')).filter(name => name.endsWith('.spec.ts') && textbookTest.test(name)).sort().map(name => `test/${name}`)
    if (!tests.length) throw Error('模块缺少测试，拒绝空检查')
    return tests
  }
  const focused = changedModuleTests(component, root)
  const frontendBrowserOnly = component === 'frontend-student-learning'
    && focused?.every(file => file.includes('.browser.integration.'))
  if (focused && !frontendBrowserOnly) return focused
  if (!['backend-student-learning', 'frontend-student-learning'].includes(component)) throw Error('未知业务模块')
  const owner = component.split('-')[0]
  const extension = owner === 'backend' ? '.spec.ts' : '.spec.mjs'
  const core = JSON.parse(readFileSync(resolve(root, 'scripts/core-learning-suites.json'), 'utf8'))
  // Preserve existing cross-cutting learning contracts; discover new module tests.
  const names = new Set(core[owner].map(file => file.replace(/^test\//, '')))
  if (owner === 'frontend') names.add('desktop-wrongbook.browser.integration.spec.mjs')
  for (const name of readdirSync(resolve(root, owner, 'test'))) {
    if (name.endsWith(extension) && learningTestFile(name)) names.add(name)
    if (owner === 'frontend' && /^(?:self-directed-|course-shelf\.|student-practice-entry\.|learning-round\.|lesson-animation\.)/.test(name)
      && name.endsWith(extension)) names.add(name)
  }
  const tests = [...names].filter(name => owner !== 'frontend' || !/^mobile[-.]/i.test(name)).sort().map(name => `test/${name}`)
  if (!tests.length) throw Error('模块缺少测试，拒绝空检查')
  // A focused browser change still needs unit tests because the runners
  // execute and verify those two test groups separately.
  if (frontendBrowserOnly) return [...tests.filter(file => !file.includes('.browser.integration.')), ...focused].sort()
  return tests
}
export function moduleBrowserTests(component, root = process.cwd()) {
  if (!componentCovers('frontend-student-learning', component)) throw Error('未知前端业务模块')
  const all = moduleTests('frontend-student-learning', root).filter(file => file.includes('.browser.integration.'))
  // These pre-existing files have independent servers/environment requirements;
  // they were not executed by the old core-browser gate. Do not silently add them.
  const standalone = new Set(frontendSuites.standaloneBrowser.map(file => `test/${file}`))
  const available = all.filter(file => !standalone.has(file))
  let tests = available
  if (component !== 'frontend-student-learning') {
    const suite = frontendSuites.components[component]
    const registered = new Set([
      ...frontendSuites.protectedBrowser, ...frontendSuites.parentOnlyBrowser,
      ...Object.values(frontendSuites.components).flatMap(value => value.browser),
    ].map(file => `test/${file}`))
    // A newly discovered browser test is included until its ownership is reviewed.
    tests = [...new Set([...frontendSuites.protectedBrowser, ...suite.browser].map(file => `test/${file}`)
      .concat(available.filter(file => !registered.has(file))))]
  }
  tests = tests.filter(file => !/^test\/mobile[-.]/i.test(file))
  if (!tests.length || tests.some(file => !existsSync(resolve(root, 'frontend', file)))) throw Error('模块浏览器测试缺失或为空，拒绝检查')
  return tests.sort()
}
export function moduleOverreach(plan) {
  for (const owner of ['backend', 'frontend']) {
    const files = (plan.files || []).filter(file => file.startsWith(`${owner}/`))
    if ((plan.components || [plan.scope]).includes(owner) && files.length
      && files.every(file => componentCovers(`${owner}-student-learning`, moduleComponent(file)))) {
      return `改动仅涉及 ${owner}-student-learning，但计划将运行整个 ${owner}；请更新任务工作区的模块 CI 入口并使用默认规划。`
    }
  }
  return null
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--components') console.log(JSON.stringify(moduleComponents))
  else if (process.argv[2] === '--parents') console.log(JSON.stringify(componentParents))
  else if (process.argv[2] === '--browser') console.log(JSON.stringify(moduleBrowserTests(process.argv[3])))
  else if (process.argv[2] === '--policy') {
    const reason = moduleOverreach(JSON.parse(process.argv[3]))
    if (reason) { console.error(reason); process.exitCode = 2 }
  } else console.log(JSON.stringify(moduleTests(process.argv[2])))
}
