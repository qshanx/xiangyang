import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const ciFiles = new Set([
  'scripts/local-ci.sh', 'scripts/local-ci-config.sh', 'scripts/local-ci-env.sh', 'scripts/local-ci-plan.mjs',
  'scripts/local-ci-contract.test.mjs', 'scripts/setup-local-ci.sh',
  'scripts/publish-local-ci.sh', 'scripts/require-successful-ci.sh',
  'scripts/local-ci-serial.mjs',
  'scripts/local-ci-install.mjs', 'scripts/test/local-ci-plan.spec.mjs',
  'backend/test/production-ci-gate.spec.ts',
])
const coachPromptFiles = new Set([
  'backend/src/rag/llm.service.ts',
  'backend/src/student/wrong-question-coach-instructions.ts',
  'backend/test/llm-stream-empty-response.spec.ts',
  'backend/test/wrong-question-learning-map-ai.spec.ts',
])
export function classify(files) {
  const scopes = new Set()
  for (const file of files) {
    if (/^(docs\/.*\.md|README\.md|AGENTS\.md)$/.test(file)) continue
    if (ciFiles.has(file) || /^scripts\/test\/local-ci-.*\.spec\.mjs$/.test(file) || file.startsWith('.githooks/') || /^\.github\/(workflows\/[^/]+\.yml|actions\/[^/]+\/action\.yml)$/.test(file)) { scopes.add('config'); continue }
    // This is a closed allowlist for pure diagram prompt constants and their tests.
    // Service, persistence, routing and every other student-domain change stay full CI.
    if (coachPromptFiles.has(file)) { scopes.add('coach-prompts'); continue }
    if (/^(backend\/prisma\/|backend\/src\/(common|auth|learning-core|student|ai|ai-models|vocabulary)\/|backend\/test\/vocabulary.*\.spec\.ts|frontend\/src\/(modules|router|stores|api|views\/student\/VocabularyCoach\.vue)|frontend\/test\/vocabulary-coach\.browser\.integration\.spec\.mjs)/.test(file) || /(^|\/)(package(-lock)?\.json|tsconfig[^/]*|vite\.config\.[^/]+)$/.test(file)) return 'full'
    if (/^frontend\/(src\/|test\/)/.test(file)) scopes.add('frontend')
    else if (/^backend\/(src\/|test\/)/.test(file)) scopes.add('backend')
    else if (/^ocr-service\/(server\.js|test\/)/.test(file)) scopes.add('ocr')
    else if (/^prototypes\/ai-gateway-prototype\/(server|verify)\.mjs$/.test(file)) scopes.add('gateway')
    else return 'full'
  }
  return scopes.size > 1 ? 'full' : [...scopes][0] || 'docs'
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
export function plan() {
  const sha = git('rev-parse', 'HEAD')
  let base
  try {
    base = git('merge-base', 'HEAD', 'origin/main')
    if (base === sha) base = git('rev-parse', 'HEAD^')
    git('merge-base', '--is-ancestor', base, sha)
    // Only a recorded success permits omitting unchanged components.
    const repo = execFileSync('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'], { encoding: 'utf8', timeout: 10000 }).trim()
    const candidates = git('rev-list', '--first-parent', '--max-count=10', base).split('\n')
    base = candidates.find(candidate => {
      const status = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/commits/${candidate}/status`], { encoding: 'utf8', timeout: 5000 }))
      return status.statuses.find(s => s.context === 'local-ci')?.state === 'success'
    })
    if (!base) throw Error('base has no successful local CI')
  } catch { return { scope: 'full', base: null, reason: '未找到可验证的基准提交，执行全量检查' } }
  // Include all commits since the verified base, both sides of renames, and untracked files.
  const paths = git('diff', '--name-only', '--no-renames', '-z', base).split('\0').filter(Boolean)
  paths.push(...git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean))
  return { scope: classify(paths), base, files: [...new Set(paths)] }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(plan()))
