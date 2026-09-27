import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { localProofs, revokedScope } from './local-ci-proof.mjs'

const ciFiles = new Set([
  'scripts/issue-closure-gate.mjs', 'scripts/issue-map-gate.mjs', 'scripts/test/issue-map-gate.spec.mjs', 'scripts/test/issue-closure-gate.spec.mjs', '.github/issue-closure-policy.json',
  'scripts/local-ci.sh', 'scripts/local-ci-config.sh', 'scripts/local-ci-env.sh', 'scripts/local-ci-plan.mjs',
  'scripts/local-ci-contract.test.mjs', 'scripts/setup-local-ci.sh',
  'scripts/publish-local-ci.sh', 'scripts/require-successful-ci.sh', 'scripts/local-ci-attestation.mjs',
  'scripts/audit-release-protection.sh', 'scripts/verified-pr.sh',
  'scripts/local-ci-serial.mjs', 'scripts/local-ci-proof.mjs', 'scripts/local-ci-coverage.mjs',
  'scripts/local-ci-install.mjs', 'scripts/test/local-ci-plan.spec.mjs',
  'backend/test/production-ci-gate.spec.ts',
  // Authorized release probe configuration, covered by local-ci-config.sh.
  'deploy/scripts/ai-gateway-release-lib.sh', 'deploy/scripts/ai-gateway-release-lib.spec.sh',
  'deploy/scripts/deploy-ai-gateway-release.sh', 'deploy/scripts/verify-ai-gateway-model.sh',
  'deploy/scripts/speech-probe-failure.mjs', 'deploy/scripts/speech-probe-failure.spec.mjs',
  'prototypes/ai-gateway-prototype/.env.example',
  'prototypes/ai-gateway-prototype/runtime.domestic.env',
])
const readAloudService = 'backend/src/student/student-read-aloud.service.ts'
const readAloudTests = new Set([
  'backend/test/read-aloud-audio-store.spec.ts',
  'backend/test/student-read-aloud.service.spec.ts',
  'backend/test/student-wrongbook-read-aloud.spec.ts',
  'backend/test/student-read-aloud-http.spec.ts',
  'backend/test/chat-completion-port.spec.ts',
])
export function isReadAloudVersionOnly(before, after) {
  const version = /^const PREPROCESSING_VERSION = '[a-zA-Z0-9:._-]{1,120}'(?= *(?:\/\/[^\r\n]*)?$)/gm
  return [before, after].every(text => [...text.matchAll(version)].length === 1)
    && before.replace(version, 'const PREPROCESSING_VERSION = VERSION')
      === after.replace(version, 'const PREPROCESSING_VERSION = VERSION')
}
const diagramConstants = {
  'backend/src/rag/llm.service.ts': ['MATH_DIAGRAM_OUTPUT_RULES'],
  'backend/src/student/wrong-question-coach-instructions.ts': ['WRONG_QUESTION_CHAT_DIAGRAM_PROMPT', 'WRONG_QUESTION_GEOMETRY_DIAGRAM_SCHEMA'],
}
export function isDiagramPromptOnly(file, before, after) {
  const names = diagramConstants[file]
  if (!names || !before || !after) return false
  const mask = source => {
    for (const name of names) {
      // Match complete non-interpolated template literals, including escaped backticks.
      // Leave declaration, delimiters and all code outside the literal unchanged.
      const pattern = new RegExp('(^' + '(?:export )?const ' + name + ' = `)(?:\\\\[\\s\\S]|[^\\\\`$]|\\$(?!\\{))*(`;?(?=\\r?$))', 'gm')
      if ([...source.matchAll(pattern)].length !== 1) return null
      source = source.replace(pattern, '$1PROMPT$2')
    }
    return source
  }
  const masked = mask(before)
  return masked !== null && masked === mask(after)
}
const coachPromptFiles = new Set([
  'backend/test/llm-stream-empty-response.spec.ts',
  'backend/test/wrong-question-learning-map-ai.spec.ts',
])
export function isCritical(file) {
  return /^(backend\/prisma\/|backend\/src\/(auth|identity-self-account|roles|users|permissions)\/|backend\/src\/common\/(guards\/|decorators\/|crypto\.util\.ts$)|backend\/src\/learning-core\/(?:.*\/)?(public|ports|access)\/|frontend\/src\/(modules\/auth-session|stores\/auth)\.ts$)/.test(file)
    || /(^|\/)(package(-lock)?\.json|tsconfig[^/]*|vite\.config\.[^/]+)$/.test(file)
}
export function classify(files, readAloudVersionOnly = false, diagramOnlyFiles = new Set()) {
  const scopes = new Set()
  for (const file of files) {
    if (/^(docs\/.*\.md|README\.md|AGENTS\.md)$/.test(file)) continue
    if (ciFiles.has(file) || file === '.github/local-ci-trusted-signers.json' || /^scripts\/test\/local-ci-.*\.spec\.mjs$/.test(file) || file.startsWith('.githooks/') || /^\.github\/(workflows\/[^/]+\.yml|actions\/[^/]+\/action\.yml)$/.test(file)) { scopes.add('config'); continue }
    // The service path alone is never sufficient to narrow its tests.
    if (diagramOnlyFiles.has(file) || coachPromptFiles.has(file)) { scopes.add('coach-prompts'); continue }
    // Never exempt the whole student service: only a verified literal-only diff.
    if (readAloudTests.has(file) || (file === readAloudService && readAloudVersionOnly)) { scopes.add('read-aloud'); continue }
    if (isCritical(file)) return 'full'
    if (/^frontend\/(src\/|test\/)/.test(file)) scopes.add('frontend')
    else if (/^backend\/(src\/|test\/)/.test(file)) scopes.add('backend')
    else if (/^ocr-service\/(server\.js|test\/)/.test(file)) scopes.add('ocr')
    else if (/^prototypes\/ai-gateway-prototype\/(server|verify)\.mjs$/.test(file)) scopes.add('gateway')
    else return 'full'
  }
  return scopes.size > 1 ? 'partial' : [...scopes][0] || 'docs'
}
function components(files, readAloudVersionOnly, diagramOnlyFiles) {
  const scopes = new Set()
  for (const file of files) {
    const scope = classify([file], readAloudVersionOnly, diagramOnlyFiles)
    if (scope !== 'docs') scopes.add(scope)
  }
  return [...scopes].sort()
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
export function changes(base, source) {
  // Compare complete trees (including dirty and untracked files), not just HEAD~1.
  // A tested worktree/rebased commit need not have the same history to be a baseline.
  const paths = git('diff', '--name-only', '--no-renames', '-z', base).split('\0').filter(Boolean)
  paths.push(...git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean))
  const files = [...new Set(paths)]
  let readAloudVersionOnly = false
  if (files.includes(readAloudService)) {
    try {
      const before = execFileSync('git', ['show', `${base}:${readAloudService}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      readAloudVersionOnly = isReadAloudVersionOnly(before, readFileSync(readAloudService, 'utf8'))
    } catch { /* Missing/deleted sources cannot narrow the gate. */ }
  }
  const diagramOnlyFiles = new Set()
  for (const file of files.filter(file => Object.hasOwn(diagramConstants, file))) {
    try {
      const before = execFileSync('git', ['show', `${base}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      if (isDiagramPromptOnly(file, before, readFileSync(file, 'utf8'))) diagramOnlyFiles.add(file)
    } catch { /* New/deleted/unreadable files cannot use the prompt exception. */ }
  }
  const scope = classify(files, readAloudVersionOnly, diagramOnlyFiles)
  return { scope, components: scope === 'partial' ? components(files, readAloudVersionOnly, diagramOnlyFiles) : [scope], base, source, files }
}
export function plan() {
  const requireExplicitFull = candidate => {
    if (candidate.scope !== 'full') return candidate
    const criticalFiles = candidate.files.filter(isCritical)
    const unknownFiles = candidate.files.filter(file => classify([file]) === 'full' && !isCritical(file))
    if (criticalFiles.length && !unknownFiles.length) {
      return { ...candidate, criticalFiles, reason: '数据库、认证权限、公共接口契约或依赖/编译配置变更，执行全量 CI。' }
    }
    return { ...candidate, blocked: true, unknownFiles, reason: '未知变更范围或未完成的全量检查：请明确影响范围；仅在阿磊明确要求时运行 --full --reason。' }
  }
  // A failed/aborted run cannot be bypassed using another equal-tree receipt.
  const failedScope = revokedScope()
  const requireFailedScope = candidate => {
    if (!failedScope || candidate.scope === failedScope || failedScope === 'docs') return candidate
    if (failedScope === 'full') return { ...candidate, scope: 'full', components: ['full'] }
    const required = new Set(candidate.components)
    required.delete('docs')
    required.add(failedScope)
    const scopes = [...required].sort()
    return { ...candidate, scope: scopes.length > 1 ? 'partial' : scopes[0], components: scopes }
  }
  const taskPartial = () => {
    let reference = git('merge-base', 'HEAD', 'origin/main')
    if (reference === git('rev-parse', 'HEAD')) reference = git('rev-parse', 'HEAD^')
    const candidate = requireFailedScope(changes(reference, 'unverified'))
    if (candidate.scope === 'full') return requireExplicitFull(candidate)
    // Standing user policy: known task changes may certify only their components.
    // This does not turn an unverified upstream tree into a successful full baseline.
    return { ...candidate, scope: candidate.scope === 'docs' ? 'docs' : 'partial', baselineVerified: false,
      reason: '一般修改按实际影响执行部分 CI；缺少可信基线，仅证明列出的组件，不覆盖未检查范围。' }
  }
  const select = candidate => {
    try {
      const partial = taskPartial()
      if (partial.scope !== 'full' && (candidate.scope === 'full'
        || candidate.files.some(file => !partial.files.includes(file)))) return partial
    } catch { /* An unknown task diff cannot narrow full CI. */ }
    return requireExplicitFull(candidate)
  }
  let local
  try {
    const candidates = localProofs().map(proof => requireFailedScope(changes(proof.sha, 'local')))
    candidates.sort((a, b) => Number(a.scope === 'full') - Number(b.scope === 'full') || a.files.length - b.files.length)
    local = candidates[0]
    if (local) return select(local)
  } catch { /* Unavailable local evidence must never narrow the gate. */ }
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
  } catch {
    if (local) return select(local)
    try { return taskPartial() } catch { /* Unknown task impact still requires full CI. */ }
    return { scope: 'full', components: ['full'], base: null, blocked: true, reason: '无法确定变更范围；仅在阿磊明确要求时运行 --full --reason。' }
  }
  return select(requireFailedScope(changes(base, 'remote')))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(plan()))
