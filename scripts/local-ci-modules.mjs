// Routing and test selection for registered business modules.
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const learningTest = /(?:wrong[-]?question|wrong[-]?book|photo[-]|ai-coach|coach[-]|five-step|guardian-progress|learning-core-import-boundary|learning-(?:cycle-correction|evidence-correction|coach-action|completion-feedback)|chat-completion|conversation-(?:context|stream-lifecycle)|student-(?:plain-chat|chat-session|ai-entry|ai-stream))/i
export const learningTestFile = file => learningTest.test(file.split('/').at(-1))
const textbookTest = /(?:grade8-math-course-bootstrap|grade[0-9].*-review-|textbook|reviewed-lesson-knowledge-point-catalog|curriculum-source-bundle|document-version|knowledge-document|knowledge-admin-vector|rag-version-consistency|retrieval-textbook)/i
const textbookSource = /^backend\/src\/(?:courses-admin\/(?:verified-textbook-course-bootstrap\.service|grade8-math-course-bootstrap|staged-textbook-course-bootstrap|textbook-knowledge-point-candidate-supply|staged-textbook-knowledge-base-isolation|chat-textbook-knowledge-point-candidate-generator|reviewed-lesson-knowledge-point-catalog|textbook-knowledge-review\.service|textbook-knowledge-review\.controller|textbook-structured-content|textbook-structure-candidate-storage)\.ts$|knowledge-admin\/(?:structured-textbook-package-v2|verified-textbook-import\.service|staged-textbook-markdown-catalog)\.ts$)/
const textbookScripts = new Set([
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
  // This cross-cutting browser suite is already part of the learning module gate.
  if (file === 'frontend/test/mobile-release.browser.integration.spec.mjs') return 'frontend-student-learning'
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
export function moduleTests(component, root = process.cwd()) {
  if (component === 'backend-textbook') {
    const tests = readdirSync(resolve(root, 'backend/test')).filter(name => name.endsWith('.spec.ts') && textbookTest.test(name)).sort().map(name => `test/${name}`)
    if (!tests.length) throw Error('模块缺少测试，拒绝空检查')
    return tests
  }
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
