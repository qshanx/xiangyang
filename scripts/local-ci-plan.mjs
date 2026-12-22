import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { moduleBrowserTests, moduleComponent, moduleComponents, normalizeComponents } from './local-ci-modules.mjs'
import { localProofs, revokedComponents } from './local-ci-proof.mjs'

const ciFiles = new Set([
  'deploy/scripts/release-deps-cache.cjs', 'deploy/scripts/release-version.cjs', 'scripts/test/release-deps-cache.spec.mjs',
  'scripts/local-ci-backend-selection.mjs',
  'scripts/prepare-release-ci.sh', 'scripts/local-ci-chrome-startup.mjs',
  'scripts/publish-ci-terminal.sh', 'scripts/read-ci-terminal.sh',
  'scripts/pr-agent-review.mjs', 'scripts/install-pr-review-hook.mjs', 'scripts/hooks/pr-review-guard.py',
  'scripts/test/pr-agent-review.spec.mjs', 'scripts/test/pr-agent-review-runtime.spec.mjs', 'scripts/test/pr-review-hook.spec.mjs',
  'scripts/local-staging-lease.mjs', 'scripts/test/local-staging-lease.spec.mjs',
  'scripts/product-usage-review.mjs', 'scripts/test/product-usage-review.spec.mjs',
  'scripts/wrongbook-eval/teaching-replay.mjs', 'scripts/wrongbook-eval/teaching-replay.test.mjs',
  'scripts/wrongbook-eval/teaching-replay-cli.mjs', 'scripts/wrongbook-eval/teaching-replay-cli.test.mjs',
  'scripts/wrongbook-eval/teaching-cases.json',
  'scripts/local-staging-provenance.mjs', 'scripts/test/local-staging-provenance.spec.mjs',
  'scripts/local-ci-modules.mjs', 'scripts/run-core-learning-tests.mjs', 'scripts/run-core-learning-ci.sh', 'scripts/core-learning-suites.json',
  'scripts/local-ci-stage-cache.mjs', 'scripts/local-ci-frontend-suites.json',
  'scripts/test/core-learning-runner.spec.mjs',
  'scripts/watch-photo-upload-resume.py',
  'backend/scripts/run-ci-tests.js', 'frontend/scripts/run-ci-tests.js',
  'scripts/hooks/local-ci-guard.py',
  '.gitignore', 'deploy/scripts/pi-report-release.spec.mjs',
  'scripts/issue-closure-gate.mjs', 'scripts/issue-map-gate.mjs', 'scripts/test/issue-map-gate.spec.mjs', 'scripts/test/issue-closure-gate.spec.mjs', '.github/issue-closure-policy.json',
  'scripts/repository-safety-check.sh',
  'scripts/local-ci.sh', 'scripts/local-ci-config.sh', 'scripts/local-ci-env.sh', 'scripts/local-ci-plan.mjs',
  'scripts/local-ci-build.mjs', 'scripts/local-release.sh', 'scripts/release-artifact.mjs',
  'deploy/server-bootstrap/domestic-release.sh', 'deploy/scripts/send-domestic-artifact.sh',
  'scripts/health-check.sh', 'scripts/health-check.bat', 'scripts/test/local-staging.spec.mjs', 'scripts/test/local-staging-snapshot.spec.mjs',
  'scripts/local-ci-contract.test.mjs', 'scripts/setup-local-ci.sh',
  'scripts/publish-local-ci.sh', 'scripts/require-successful-ci.sh', 'scripts/local-ci-attestation.mjs',
  'scripts/audit-release-protection.sh', 'scripts/verified-pr.sh', 'scripts/pr-ui-evidence.mjs', 'scripts/photo-source-evidence.mjs', '.github/photo-acceptance-sources.json',
  'scripts/local-ci-serial.mjs', 'scripts/local-ci-proof.mjs', 'scripts/local-ci-coverage.mjs', 'scripts/local-ci-tree-reuse.mjs',
  'scripts/textbook-deployment-verify.mjs', 'scripts/test/textbook-deployment-verify.spec.mjs',
  'scripts/textbook-deployment-benchmark.mjs',
  'scripts/textbook-upload.mjs', 'scripts/textbook-upload-contract.cjs',
  'scripts/textbook-upload-server.cjs', 'scripts/textbook-upload-askpass.cjs',
  'scripts/test/textbook-upload.spec.mjs', 'scripts/test/textbook-upload.postgres.spec.mjs',
  'scripts/import-verified-textbook-from-source-bundle.mjs',
  'scripts/test/import-verified-textbook-from-source-bundle.spec.mjs',
  'docs/textbook-deployment-grade8-math.example.json',
  'scripts/local-ci-install.mjs', 'scripts/test/local-ci-plan.spec.mjs',
  'backend/test/production-ci-gate.spec.ts',
  // Authorized release probe configuration, covered by local-ci-config.sh.
  'deploy/scripts/deploy-domestic-frontend.sh', 'deploy/scripts/frontend-build-context.spec.mjs',
  'deploy/scripts/ai-gateway-release-lib.sh', 'deploy/scripts/ai-gateway-release-lib.spec.sh',
  'deploy/scripts/deploy-ai-gateway-release.sh', 'deploy/scripts/verify-ai-gateway-model.sh',
  'deploy/scripts/speech-probe-failure.mjs', 'deploy/scripts/speech-probe-failure.spec.mjs',
  'deploy/scripts/gateway-build-context.spec.mjs', 'deploy/scripts/configure-domestic-coach-agent.spec.mjs', 'scripts/pre-release-check.sh',
  'ai-gateway/.env.example', 'ai-gateway/runtime.domestic.env',
  'prototypes/ai-gateway-prototype/.env.example',
  'prototypes/ai-gateway-prototype/runtime.domestic.env',
])
// 阿磊对 #650 的一次性部分 CI 授权。仅这些已审查内容可映射到受影响组件；
// 任一文件内容变化或出现其他未知/关键文件，仍回到全量门禁。
const vocabulary650Reviewed = {
  'backend/prisma/migrations/20260927190000_vocabulary_evidence_demo/migration.sql': 'b6013800d5aa9c4c26ce4c2694a4597c6f2aff1e5a1a8b31f735ded03c4efe0f',
  'backend/prisma/schema.prisma': '6dd6f1105ee44fb409e3dc0a591c729f9beba3febd381c234c71810aae73b1c7',
  'backend/prisma/seed-vocabulary-admin-demo.ts': 'cc0a69056031f06bfad7081d3dfbba8d01c325d0654f46b23ebf0a53d0ce2084',
  'backend/prisma/publish-vocabulary-study-content.ts': '2a7d995feb064ffcd580766e6bb41f671cb5da958403f0e03f517148ca06c2b5',
  'deploy/requests/vocabulary-admin-demo-v1.json': '0bde219287333a074e17ffcd057708f44d7229f584ebd8e72ad759ec99843662',
  'deploy/requests/vocabulary-grade7-study-content-v1.json': '8f33200bd8798143152fcc35efeff3d99ee3fc6b9cc6a9353fbf73f273ce7535',
  'deploy/scripts/deploy-domestic.sh': 'b443b7ddefb506bde374d3bb54b26c4d1d7256d555f0bfc5ba91bf7a3245fa26',
  'design.md': 'cfe6ace0196943deb526c0384d9a8c7ac46a8adee7edd8bf8082c6be36f7defb',
}
const vocabulary650Files = new Set(Object.keys(vocabulary650Reviewed))
export function reviewedVocabulary650Partial(files, read = path => readFileSync(path)) {
  const exceptional = files.filter(file => vocabulary650Files.has(file))
  if (!exceptional.length || files.some(file => !vocabulary650Files.has(file) && (isCritical(file) || classify([file]) === 'full'))) return false
  return exceptional.every(file => createHash('sha256').update(read(file)).digest('hex') === vocabulary650Reviewed[file])
}
// 教材入库不改变应用公共契约时，只需覆盖后端教材回归和发布脚本配置校验；
// 迁移、权限、前端、依赖和其他未知文件仍由 classify/isCritical 升级到全量。
const issue1117LocalProcessingEvidenceFiles = new Set([
  ...['knowledge', 'practice', 'grade8-entry'].flatMap(name => [320, 390, 430, 1024, 1440].map(width => `docs/acceptance/issue1117-grade8-processing/${name}-${width}.png`)),
  'docs/acceptance/issue1117-grade8-processing/after.tap.txt',
  'docs/acceptance/issue1117-grade8-processing/before.tap.txt',
  'docs/acceptance/issue1117-grade8-processing/browser-result.json',
  'docs/acceptance/issue1117-grade8-processing/browser-runner.mjs.txt',
  'docs/acceptance/issue1117-grade8-processing/guarded-execution.json',
  'docs/acceptance/issue1117-grade8-processing/run-receipt.json',
  'docs/acceptance/issue1117-grade8-processing/scope.tap.txt',
  'docs/acceptance/issue1117-grade8-processing/source-fingerprints.json',
])
const textbookCiPolicyFiles = new Set([
  'scripts/local-ci-modules.mjs',
  'scripts/local-ci-plan.mjs',
  'scripts/test/local-ci-modules.spec.mjs',
  'scripts/test/local-ci-plan.spec.mjs',
  'deploy/scripts/verify-grade7-math-review-ingress.cjs',
])
const textbookModuleRunnerFiles = new Set([
  // The shared isolated DB runner only changes test selection behavior here.
  'backend/scripts/test-with-isolated-postgres.sh',
])
const textbookImportPath = /^(?:backend\/(?:scripts|test)\/.*(?:textbook|rag|curriculum|grade[0-9]).*|backend\/src\/(?:courses-admin\/grade8-math-course-bootstrap|knowledge-admin\/(?:structured-textbook-package-v[23]|verified-textbook-import\.(?:service|cli)))\.ts|deploy\/requests\/(?:textbook|grade[0-9]).*\.(?:json|md))$/
export function textbookIngestionPartial(files) {
  return files.some(file => textbookImportPath.test(file))
    && files.every(file => textbookImportPath.test(file)
      || textbookCiPolicyFiles.has(file)
      || textbookModuleRunnerFiles.has(file)
      || file === 'deploy/scripts/deploy-domestic.sh'
      || issue1074VersionedPreviewEvidenceFiles.has(file)
      || issue1117LocalProcessingEvidenceFiles.has(file)
      || /^(docs\/.*\.md|README\.md|AGENTS\.md|ARCHITECTURE\.md|PROJECT_LOG\.md)$/.test(file))
}
// 阿磊对 #905 / PR #911 的独立授权：只允许已复核的四份精确差异。
// 同时固定迁移前后的内容，不能把相同终态用于不同的迁移起点。
const manual911Reviewed = {
  'backend/prisma/schema.prisma': ['6dd6f1105ee44fb409e3dc0a591c729f9beba3febd381c234c71810aae73b1c7', '2786618623160f03891199da6719109cbb7cf58a15ea1148049ec5bdb2176ef7'],
  'backend/prisma/migrations/20260927000000_manual_photo_collection/migration.sql': [null, '0747b89c20076106ec1ee626f15ec3142c2bcec3fa0e73e25d95766905fb7414'],
  'backend/scripts/test-photo-study-postgres.sh': ['893737bd4f8d448ef9f5c57a33482e497234a42e11add3140c48c014d780ef33', '68b94f02997e26287ff57443e85d28cbb6d2f7fe83d8326a116fd63dfdd1d489'],
  'design.md': ['cfe6ace0196943deb526c0384d9a8c7ac46a8adee7edd8bf8082c6be36f7defb', 'b8531d33a4eaf0aca95f1b87a767d553bf04dd90e33fc71ccf24a950f91c7cd4'],
}
const manual911Files = new Set(Object.keys(manual911Reviewed))
function reviewedManual911Partial(files, base) {
  if (![...manual911Files].every(file => files.includes(file))
    || files.some(file => !manual911Files.has(file) && (isCritical(file) || classify([file]) === 'full'))) return false
  try {
    return Object.entries(manual911Reviewed).every(([file, [before, after]]) => {
      const existed = git('ls-tree', base, '--', file) !== ''
      const original = existed ? createHash('sha256').update(execFileSync('git', ['show', `${base}:${file}`])).digest('hex') : null
      return original === before && createHash('sha256').update(readFileSync(file)).digest('hex') === after
    })
  } catch { return false } // 删除、不可读或无法确认原树时均拒绝例外。
}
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
// Fixed synthetic logs/screenshots inspected for #1055; adjacent files stay unknown.
const photoPracticeEvidenceFiles = new Set([
  'docs/acceptance/issue1055/before.log',
  'docs/acceptance/issue1055/dialogue.log',
  'docs/acceptance/issue1055/browser.log',
  'docs/acceptance/issue1055/pg-browser.log',
  'docs/acceptance/issue1055/cards-390.png',
  'docs/acceptance/issue1055/cards-1440.png',
  'docs/acceptance/issue1055/manifest.json',
])
// #1082 fixed synthetic screenshots and raw receipts; neighbouring files stay unknown.
const coachGroupEvidenceFiles = new Set([
  ...['ordinary', 'wrong'].flatMap(surface => ['garden', 'smart-blue'].flatMap(theme =>
    [320, 390, 430, 1024, 1440].map(width => `docs/acceptance/issue1082-group-cards/images/agent-group-${surface}-${theme}-${width}.png`))),
  ...['ordinary', 'wrong', 'map-390', 'map-1440'].map(name => `docs/acceptance/issue1082-group-cards/images/agent-real-owner-${name}.png`),
  ...['screenshots.json', 'raw/first-run-backend-compile-failure.txt', 'raw/first-run-browser.json',
    'raw/first-run-formula-capture-failures.tap', 'raw/first-run-owner-browser.tap',
    'raw/first-run-selected-browser.tap', 'raw/first-run-summary.txt'].map(name => `docs/acceptance/issue1082-group-cards/${name}`),
])
// Fixed redacted #1082/#1109 results; adjacent and executable files stay unknown.
const coachDiagramPhotoEvidenceFiles = new Set([
  'coach-agent-backend.tap', 'diagram-natural-real-model.json', 'diagram-real-model.json',
  'diagram-render.png', 'old-record-browser-postgres.tap', 'old-record-identity.browser.tap', 'photo-real-redacted.json',
  'diagram-with-feedback.json', 'photo-283-redacted.json', 'shared-before.tap', 'shared-after.tap',
  'geometry-compat.tap', 'geometry-legacy.browser.tap', 'photo-283-question-comparison.json',
  ...[320, 390, 430, 1024, 1440].map(width => `wrongbook-split-garden-${width}.png`),
  ...[390, 1440].map(width => `wrongbook-split-smart-blue-${width}.png`),
].map(name => `docs/acceptance/2026-10-30-coach-diagram-photo-split/${name}`))
// #984 的教材复核证据仅限于下列脱敏读回和截图。不要把整个目录视为文档，
// 以免未复核的教材内容或可执行文件绕过完整 CI。
const issue984TextbookReviewEvidenceFiles = new Set([
  'docs/acceptance/issue984-grade9-structured-code-evidence/visuals/course-78-structured-320.png',
  'docs/acceptance/issue984-grade9-structured-code-evidence/visuals/course-78-structured-390.png',
  'docs/acceptance/issue984-grade9-structured-code-evidence/visuals/course-78-structured-430.png',
  'docs/acceptance/issue984-grade9-structured-code-evidence/visuals/course-78-structured-1024.png',
  'docs/acceptance/issue984-grade9-structured-code-evidence/visuals/course-78-structured-1440.png',
  'docs/acceptance/issue984-grade9-code-evidence/README.md',
  'docs/acceptance/issue984-grade9-code-evidence/artifact-index.json',
  'docs/acceptance/issue984-grade9-code-evidence/logs/backend-summary-1-2091.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/backend-summary-2-2091.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/browser-summary-1-2091.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/ci-plan-2091.json',
  'docs/acceptance/issue984-grade9-code-evidence/logs/ci-summary-2091.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/ci-summary-9202.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/frontend-summary-1-2091.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/postgres-grade9-2091.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/postgres-stale-ready-replay-2091-plus-patch.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/vue-grade9-2091.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/vue-grade9-9202.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/logs/vue-grade9-standalone-2091.tap.txt',
  'docs/acceptance/issue984-grade9-code-evidence/patch-source-identity.json',
  'docs/acceptance/issue984-grade9-code-evidence/provenance.json',
  'docs/acceptance/issue984-grade9-code-evidence/ui-checks-2091.json',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-1024.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-1440.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-320.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-390.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-78-430.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-1024.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-1440.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-320.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-390.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/course-81-430.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-1024.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-1440.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-320.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-390.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-70-430.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-1024.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-1440.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-320.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-390.png',
  'docs/acceptance/issue984-grade9-code-evidence/visuals/kb-73-430.png',
  'docs/acceptance/issue984-textbook-review-evidence/readback.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/readback-coverage.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/recovery-readback.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/recovery-steps.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/shared-asset-recovery-steps.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/triangle-recovery-steps.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/visual-capture-manifest.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/current-browser-matrix-readback.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/screenshot-manifest.redacted.json',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/review-candidate-320.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/review-candidate-430.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/review-candidate-1024.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/review-structure-1440.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/candidate-1-6-initial.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/candidate-1-6-ocr-expanded.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/candidate-1-6-refreshed.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/candidate-2-5-next-node.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/candidate-3-4-refreshed.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/candidate-5-4-reloaded.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/triangle-p9-focused.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/triangle-p9-whole.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/triangle-p10-selected.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e/triangle-p10-pdf-open.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-320-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-320-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-390-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-390-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-430-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-430-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-1024-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-1024-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-1440-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/matrix-1440-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/candidate-1-6-ocr-source-visible-1024.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-3dfec66e-pixel-mask/candidate-1-6-ocr-source-visible-1440.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/candidate-1-6-initial.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/candidate-1-6-ocr-expanded.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/candidate-1-6-refreshed.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/candidate-2-5-next-node.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/candidate-3-4-refreshed.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/candidate-5-4-reloaded.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/triangle-p9-focused.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/triangle-p9-whole.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/triangle-p10-selected.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/final-013857bb-pixel-mask/triangle-p10-pdf-open.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-320-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-320-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-390-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-390-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-430-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-430-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-1024-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-1024-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-1440-switch.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-1440-refresh.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-1024-ocr-source.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/matrix-1440-ocr-source.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/triangle-p9-focused.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/triangle-p9-whole.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/triangle-p10-selected.png',
  'docs/acceptance/issue984-textbook-review-evidence/visuals/current-matrix-pixel-mask/triangle-p10-pdf-open.png',
])
// #1074 版本化预览与 V18 合成路径的五档截图/固定记录，只作为验收材料；
// 新文件或其他格式仍必须由 CI 规划器显式分类，不能借此放宽范围。
const issue1074VersionedPreviewEvidenceFiles = new Set([
  ...['knowledge-base', 'knowledge-base-source', 'knowledge-base-activity', 'knowledge-base-example', 'knowledge-base-practice', 'knowledge-base-image-zoom', 'coach-source-before', 'coach-source-open', 'coach-source-return', 'review-native-knowledge', 'review-native-thinking', 'review-native-practice'].flatMap(name =>
    [320, 390, 430, 1024, 1440].map(width => `docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/${name}-${width}.png`)),
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-isolated-postgres-http-readback.redacted.json',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-image-equivalence.redacted.json',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/component-image-zoom-320.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/component-image-zoom-1440.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/component-activity-1024.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/component-activity-1440.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/component-activity-320.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/component-activity-390.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/component-activity-430.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-1024.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-1440.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-320.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-390.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-430.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-source-1440.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-source-320.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/original-text-before-after.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/results.json',
  'docs/acceptance/issue1074-grade7-math-structured-rag/versioned-preview-browser-evidence.json',
  'docs/acceptance/issue1074-grade7-math-structured-rag/versioned-preview-browser.tap',
  'docs/acceptance/issue1074-grade7-math-structured-rag/isolated-postgres-http-readback.redacted.json',
  'docs/acceptance/issue1074-grade7-math-structured-rag/isolated-postgres-http.tap',
  'docs/acceptance/issue1074-grade7-math-structured-rag/source-snapshot-fingerprints.json',
  'docs/acceptance/issue1074-grade7-math-structured-rag/structured-textbook-package-v2.tap',
  'docs/acceptance/issue1074-grade7-math-structured-rag/versioned-preview-screenshots/versioned-preview-320.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/versioned-preview-screenshots/versioned-preview-390.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/versioned-preview-screenshots/versioned-preview-430.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/versioned-preview-screenshots/versioned-preview-1024.png',
  'docs/acceptance/issue1074-grade7-math-structured-rag/versioned-preview-screenshots/versioned-preview-1440.png',
])
// These exact entrypoints execute the backend regression suite, including the
// disposable report DB. Do not infer a scope for arbitrary backend scripts.
const backendTestRunners = new Set([
  'backend/scripts/test-with-isolated-postgres.sh',
  'backend/scripts/test-learning-report-postgres.sh',
  'backend/scripts/test-test-center-postgres.sh',
  'backend/scripts/test-photo-study-postgres.sh',
  'backend/scripts/lib/textbook-rag-quality.js',
])
export function isCritical(file) {
  return ['backend/.env.example', 'docker-compose.yml', 'deploy/pi-report/compose.yml', 'scripts/local-pi-report.sh', 'scripts/local-staging.sh', 'services/pi-report/Dockerfile', 'services/pi-report/Dockerfile.dockerignore', 'deploy/scripts/deploy-pi-report.sh', 'deploy/scripts/configure-pi-report.cjs', 'deploy/scripts/verify-pi-report.cjs', 'deploy/scripts/deploy-domestic.sh'].includes(file)
    || /^(backend\/prisma\/|backend\/src\/(auth|identity-self-account|roles|users|permissions)\/|backend\/src\/common\/(guards\/|decorators\/|crypto\.util\.ts$)|backend\/src\/learning-core\/(?:.*\/)?(public|ports|access)\/|frontend\/src\/(modules\/auth-session|stores\/auth)\.ts$)/.test(file)
    || /(^|\/)(package(-lock)?\.json|tsconfig[^/]*|vite\.config\.[^/]+)$/.test(file)
}
// Only these exact photo-task integration edits can narrow shared entrypoints.
// Any other registration, admin behavior or migration-runner edit keeps its broad gate.
export function photoIntegrationComponent(file, before, after) {
  const additions = {
    'backend/src/student/student.module.ts': ["import { PhotoReferenceService } from './photo-study/photo-reference.service'\n", '    PhotoReferenceService,\n'],
    'frontend/src/views/admin/Tokens.vue': ["photo_page_intake:'拍题整页判读', "],
    'backend/scripts/test-photo-study-postgres.sh': ['node --test --require ts-node/register test/photo-source-first.postgres.integration.spec.ts\n'],
  }[file]
  if (!before || !after || !additions) return null
  for (const addition of additions) {
    if (before.includes(addition) || after.split(addition).length !== 2) return null
    after = after.replace(addition, '')
  }
  return before === after ? `${file.startsWith('backend/') ? 'backend' : 'frontend'}-student-learning` : null
}
function fileComponents(file, readAloudVersionOnly, diagramOnlyFiles, integrationComponents = new Map()) {
  if (issue1117LocalProcessingEvidenceFiles.has(file)) return []
  if (coachGroupEvidenceFiles.has(file)) return []
  if (coachDiagramPhotoEvidenceFiles.has(file)) return []
  if (integrationComponents.has(file)) return [integrationComponents.get(file)]
  if (/^docs\/verification\/(?:coach-composer-spacing|photo-composer-compact)\/(?:desktop|mobile)\.png$/.test(file)) return []

  if (['docs/product/product-function-map.json', 'docs/analytics/reports/2026-10-02/usage-review.json', 'docs/analytics/reports/2026-10-02/snapshot-source.json', 'docs/agents/reports/2026-10-02/teaching-before.json', 'docs/agents/reports/2026-10-02/teaching-after.json', 'scripts/wrongbook-eval/README.md', 'scripts/wrongbook-eval/TEACHING_REPLAY.md'].includes(file)) return []
  if (/^skills\/xiangyang-textbook-rag-ingestion\/(?:SKILL\.md|references\/(?:acceptance-and-promotion|artifacts-and-mapping|content-roles-and-questions|project-entrypoints|agent-recognition)\.md)$/.test(file)) return []
  if ([
    'skills/xiangyang-photo-learning-verification/SKILL.md',
    'skills/xiangyang-photo-learning-verification/references/cases.md',
    '.agents/skills/xiangyang-photo-learning-verification',
  ].includes(file)) return []
  if (['docs/acceptance/photo-two-entry/run-real-acceptance.mjs', 'docs/acceptance/photo-two-entry/extended-scenarios.mjs'].includes(file)) return ['backend', 'frontend']
  if (file === 'docs/acceptance/photo-two-entry/quality-evaluation.mjs') return ['config']
  if (file === 'docs/acceptance/photo-two-entry/generate_samples.py' || /^docs\/acceptance\/photo-two-entry\/results\/[^/]+\/sample-snapshot-v1-before-bias-removal\/generate_samples\.py$/.test(file)) return ['config']
  if (/^docs\/acceptance\/photo-two-entry\/.*\.(?:json|png|jpe?g|webp)$/.test(file) || file === 'docs/research/2026-10-02-photo-multi-question-baseline.json' || /^docs\/research\/photo-question-samples-2026-10-02\/.*\.(?:json|png)$/.test(file)) return []
  if (/^docs\/acceptance\/issue1066-synthetic-evidence\/(?:(?:structured-output|structured-content-review|long-geometry)\.json|(?:long-full-map-(?:1440|390)|long-last-step-390|long-source-diagram-1440)\.png)$/.test(file)) return []
  if (/^docs\/acceptance\/issue1082-local-agent\/(?:ordinary-choice-390|wrong-flow-390|ordinary-saved|wrong-saved)\.png$/.test(file)) return []
  if (/^docs\/acceptance\/issue1082-box-plot\/(?:(?:ordinary|wrong|reading-top|reading-bottom)\.png|(?:boundaries|owner-backend|owner-browser|legacy-service|reading|existing-diagrams)\.tap|legacy-replay\.txt)$/.test(file)) return []
  // Fixed synthetic UI evidence for #1109 single capture; adjacent files stay unknown.
  if (/^docs\/acceptance\/issue1109-photo-agent\/single-fast-path-20261029\/(?:(?:320|390|430|1024|1440)-(?:crop|review)\.png|(?:acquisition-response-loss-before|coordinates|final-boundaries|first-browser|first-http-postgres|old-build-boundary-run)\.log|source-sha256\.json)$/.test(file)) return []
  if (/^docs\/acceptance\/issue1109-photo-agent\/(?:review-garden-(?:320|390|430|1024|1440)|review-smart-blue-(?:390|1440)|edit-focus-(?:garden|smart-blue)-(?:390|1440))\.png$/.test(file)) return []
  if (/^docs\/acceptance\/english-ordered-vocabulary-visuals-20261006\/(?:(?:manifest|recovery-(?:fixed|merged)-(?:manifest|result|before-learning-facts|after-learning-facts))\.json|(?:student-(?:baseline|invalid|continued|recovery-(?:fixed|merged))-(?:320|390|430|1024|1440)-(?:garden|smart-blue)|admin-search-(?:320|390|430|1024|1440))\.png)$/.test(file)) return []
  if (issue984TextbookReviewEvidenceFiles.has(file) || issue1074VersionedPreviewEvidenceFiles.has(file) || photoPracticeEvidenceFiles.has(file)) return []
  if (/^docs\/acceptance\/issue984-grade9-content-tabs\/visuals\/(?:mock|masked)-tabs-(?:320|390|430|1024|1440)(?:-scrolled|-source)?\.png$/.test(file)) return []

  if (/^docs\/acceptance\/photo-study-latency\/[^/]+\.png$/.test(file)) return []
  if (/^(docs\/.*\.md|README\.md|AGENTS\.md|CLAUDE\.md|CLAUDE_MAP\.md|PROJECT_STATUS\.md|ARCHITECTURE\.md|CONTEXT\.md|CONTRACT\.md|PROJECT_LOG\.md|TESTS\.md|REGRESSION\.md|LESSONS\.md)$/.test(file)) return []
  if (file === 'scripts/run-core-learning-browser.sh' || file === 'scripts/run-coach-card-wrongbook.sh') {
    return ['backend', 'config', 'frontend']
  }
  if (ciFiles.has(file) || file === '.github/local-ci-trusted-signers.json' || /^scripts\/test\/local-ci-.*\.spec\.mjs$/.test(file) || file.startsWith('.githooks/') || /^\.github\/(workflows\/[^/]+\.yml|actions\/[^/]+\/action\.yml)$/.test(file)) return ['config']
  if (diagramOnlyFiles.has(file) || coachPromptFiles.has(file)) return ['coach-prompts']
  if (readAloudTests.has(file) || (file === readAloudService && readAloudVersionOnly)) return ['read-aloud']
  // This exact offline regression is invoked by backend/test/wrongbook-eval-runner.spec.ts.
  if (file === 'scripts/wrongbook-eval/eval.test.mjs') return ['backend']
  if (backendTestRunners.has(file) || file === 'backend/scripts/audit-textbook-review-coverage.ts' || file === 'backend/scripts/setup-test-center-database.sh' || /^services\/pi-report\/[^/]+\.mjs$/.test(file)) return ['backend']
  if (file === 'backend/scripts/cleanup-release-test-accounts.cjs') return ['backend', 'config']
  if (file === 'backend/.env.example') return ['backend']
  if (file === 'docker-compose.yml') return ['backend', 'config', 'frontend', 'gateway', 'ocr']
  if (['deploy/pi-report/compose.yml', 'scripts/local-pi-report.sh', 'scripts/local-staging.sh', 'services/pi-report/Dockerfile', 'services/pi-report/Dockerfile.dockerignore', 'deploy/scripts/deploy-pi-report.sh', 'deploy/scripts/configure-pi-report.cjs', 'deploy/scripts/verify-pi-report.cjs'].includes(file)) return ['backend', 'config']
  if (/^deploy\/scripts\/(?:fixed-ingress-immutable-asset-lock|private-textbook-candidate-lock|grade7-math-(?:triangle|recaps)-review-rollback)\.cjs$/.test(file)) return ['backend-textbook', 'config']
  if (file === 'deploy/scripts/deploy-domestic.sh') return ['backend', 'config', 'frontend', 'ocr']
  if (['deploy/scripts/deploy-ocr.cjs', 'deploy/scripts/ocr-release.spec.mjs'].includes(file)) return ['config', 'ocr']
  if (/^backend\/prisma\//.test(file)) return ['backend']
  if (/^backend\/src\/(auth|identity-self-account|roles|users|permissions)\//.test(file)
    || /^backend\/src\/common\/(guards\/|decorators\/|crypto\.util\.ts$)/.test(file)
    || /^backend\/src\/learning-core\/(?:.*\/)?(public|ports|access)\//.test(file)
    || /^frontend\/src\/(modules\/auth-session|stores\/auth)\.ts$/.test(file)) return ['backend', 'frontend']
  if (/^(backend|frontend|ocr-service)\/(package(-lock)?\.json|tsconfig[^/]*|vite\.config\.[^/]+)$/.test(file)) {
    const packageName = file.split('/')[0]
    return [packageName === 'ocr-service' ? 'ocr' : packageName]
  }
  if (/^(?:ai-gateway|prototypes\/ai-gateway-prototype)\/package(-lock)?\.json$/.test(file)) return ['gateway']
  if (/^services\/pi-report\/package(-lock)?\.json$/.test(file)) return ['backend', 'config']
  if (/^deploy-package\/backend\/(package(-lock)?\.json|tsconfig[^/]*|prisma\/tsconfig\.json)$/.test(file)) return ['backend', 'config']
  if (/^tests\/e2e\/package(-lock)?\.json$/.test(file)) return ['backend', 'frontend']
  if (/^tests\/e2e\/(?:README\.md|PRODUCTION-ACCEPTANCE\.md|\.gitignore|(?:helpers|evals|fixtures|specs|reports)\/[^/]+|(?:run|playwright\.config)\.mjs)$/.test(file)) return ['config']
  if (file === 'frontend/test/coach-agent-owner.browser.integration.spec.mjs' || file === 'backend/src/student/photo-study/photo-agent-contract.ts') return ['backend-student-learning', 'frontend-student-learning']
  const businessModule = moduleComponent(file)
  if (businessModule) return [businessModule]
  if (/^frontend\/public\/learning-media\/english-unit1\/v[1-9]\d*\/(?:u1-\d{2}-[a-f0-9]{8}\.(?:mp4|vtt|jpg)|media-manifest\.json)$/.test(file)) return ['frontend']
  if (file === 'frontend/index.html' || /^frontend\/(src\/|test\/)/.test(file)) return ['frontend']
  if (/^backend\/(src\/|test\/)/.test(file)) return ['backend']
  if (file === 'backend/scripts/ocr-page-images.swift') return ['backend', 'ocr']
  if (/^ocr-service\/(Dockerfile|photo-layout\.js|photo-layout\.schema\.json)$/.test(file)) return ['ocr']
  if (/^ocr-service\/(server\.js|test\/)/.test(file)) return ['ocr']
  if (/^(?:ai-gateway|prototypes\/ai-gateway-prototype)\/(server|verify|coach-agent\.spec|transcription\.spec)\.mjs$/.test(file)) return ['gateway']
  return null
}
export function classify(files, readAloudVersionOnly = false, diagramOnlyFiles = new Set(), integrationComponents = new Map()) {
  const scopes = new Set()
  for (const file of files) {
    const selected = fileComponents(file, readAloudVersionOnly, diagramOnlyFiles, integrationComponents)
    if (!selected) return 'full' // Unknown scope blocks the default entry below.
    for (const component of selected) scopes.add(component)
  }
  const selected = normalizeComponents([...scopes])
  return selected.length > 1 ? 'partial' : selected[0] || 'docs'
}
function components(files, readAloudVersionOnly, diagramOnlyFiles, integrationComponents) {
  const scopes = new Set()
  for (const file of files) {
    for (const component of fileComponents(file, readAloudVersionOnly, diagramOnlyFiles, integrationComponents) || []) scopes.add(component)
  }
  return normalizeComponents([...scopes])
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
// Closed set for the release workflow itself. Any other changed file keeps the
// ordinary component checks; this never covers application or schema changes.
const releaseFlowFiles = new Set([
  'deploy/scripts/release-deps-cache.cjs', 'deploy/scripts/release-version.cjs', 'scripts/test/release-deps-cache.spec.mjs',
  'AGENTS.md', 'CLAUDE_MAP.md', 'docs/local-ci.md', 'docs/GitHub-CI-CD发布手册.md', '.githooks/pre-push',
  'scripts/local-ci.sh', 'scripts/local-ci-env.sh', 'scripts/local-ci-serial.mjs',
  'scripts/prepare-release-ci.sh', 'scripts/local-ci-chrome-startup.mjs', 'scripts/test/local-ci-release-batch.spec.mjs',
  'scripts/run-core-learning-tests.mjs',
  'scripts/local-ci-plan.mjs', 'scripts/local-ci-coverage.mjs', 'scripts/local-ci-modules.mjs', 'scripts/local-ci-proof.mjs', 'scripts/local-ci-tree-reuse.mjs', 'scripts/local-ci-build.mjs', 'scripts/publish-local-ci.sh', 'scripts/local-release.sh', 'scripts/verified-pr.sh', 'scripts/pr-ui-evidence.mjs',
  'scripts/test/local-ci-plan.spec.mjs', 'scripts/test/local-ci-coverage.spec.mjs', 'scripts/test/local-ci-pre-push.spec.mjs',
  'scripts/test/local-ci-verified-pr.spec.mjs', 'scripts/test/local-ci-serial.spec.mjs',
  'scripts/test/local-ci-release-artifact.spec.mjs', 'scripts/test/local-ci-build.spec.mjs', 'scripts/test/local-ci-modules.spec.mjs', 'scripts/test/local-ci-tree-reuse.spec.mjs'
])
// Compare the whole script after removing only the exact timing statements and
// cache-preference flags. Any other deploy change keeps the broad safety gate.
export function isReleaseTimingOnly(before, after) {
  if (!before || !after) return false
  const lines = [
    `phase_started=$SECONDS\nphase_mark() { printf '发布耗时 服务器/%s: %ss\\n' "$1" "$((SECONDS - phase_started))"; phase_started=$SECONDS; }\n\n`,
    ...['归档及产物校验', '网关和 OCR 准备', '依赖安装及客户端生成', '应用文件备份', '数据库准备及备份', '数据库处理和配套服务（包含数据库备份）', '启动验收和应用切换', '最终验收'].map(name => `${name === '数据库准备及备份' ? '  ' : ''}phase_mark "${name}"\n`),
  ]
  for (const line of lines) {
    if (after.split(line).length !== 2 || before.includes(line)) return false
    after = after.replace(line, '')
  }
  const flags = '  npm ci --prefer-offline --no-audit --no-fund\n'
  if (after.split(flags).length !== 2 || before.includes(flags)) return false
  return before === after.replace(flags, '  npm ci\n')
}
// Exact reviewed source pairs keep release-specific optimizations from narrowing any later unrelated change.
const reviewedBackupPairs = {
  'deploy/scripts/deploy-domestic.sh': ['850046d6a62fa36b97fbf51440c482c8d56c749dd7b513f3ed3716759424e96f', 'b093b61c8a1e1f0832642815015e0cece91fccb6b05a7aafe8d1f13e6fd91a52'],
  'deploy/scripts/release-retention.sh': ['d3ef2df07f54957e88ec853e7c0a1fbefcc6fdae6d72e22ab9a958cd30d43919', '08d884fba64753d28dfe54ec6fc4a1444dc0b0d39fedab2ba391ef7ce79edf76'],
}
export function isReviewedBackupOptimization(file, before, after, pairs = reviewedBackupPairs) {
  const expected = pairs[file]
  if (!expected || typeof before !== 'string' || typeof after !== 'string') return false
  const hash = value => createHash('sha256').update(value).digest('hex')
  return hash(before) === expected[0] && hash(after) === expected[1]
}
const reviewedDepsPair = { 'deploy/scripts/deploy-domestic.sh': ['b093b61c8a1e1f0832642815015e0cece91fccb6b05a7aafe8d1f13e6fd91a52', '9d81f3d22de181956cdcd062764e063b4902b381bb38549027358198f93bba46'] }
export function isReviewedDepsOptimization(before, after, pairs = reviewedDepsPair) {
  return isReviewedBackupOptimization('deploy/scripts/deploy-domestic.sh', before, after, pairs)
}
const reviewedPrunePair = { 'deploy/scripts/deploy-domestic.sh': ['9d81f3d22de181956cdcd062764e063b4902b381bb38549027358198f93bba46', 'c9a211718b54ddc5a2b989ad6890d2a654086b539f5966064f880d215d305bea'] }
export function isReleaseFlow(files, timingOnly = false, retentionOnly = false) {
  return files.some(file => file.startsWith('scripts/') || file === '.githooks/pre-push')
    && files.every(file => releaseFlowFiles.has(file) || (timingOnly && file === 'deploy/scripts/deploy-domestic.sh') || (retentionOnly && file === 'deploy/scripts/release-retention.sh'))
}
// Only already-registered browser files and documentation: never treat source,
// deleted tests, unregistered fixtures, or shared configuration as this scope.
export function focusedBrowserChanges(files, allowed, exists = file => {
  try { return lstatSync(file).isFile() } catch { return false }
}) {
  const tests = files.filter(file => /^frontend\/test\/[A-Za-z0-9][A-Za-z0-9._-]*\.browser(?:\.integration)?\.spec\.mjs$/.test(file))
  const docs = file => /^(?:docs\/.*\.md|README\.md|PROJECT_STATUS\.md|PROJECT_LOG\.md|TESTS\.md)$/.test(file)
  if (!tests.length || files.some(file => !tests.includes(file) && !docs(file))) return []
  if (tests.some(file => /mobile/i.test(file) || !allowed.has(file.slice('frontend/'.length)) || !exists(file))) return []
  return [...tests].sort()
}
export function previewEnvironmentOnly(before, after) {
  const oldLine = '(cd frontend && exec node node_modules/vite/bin/vite.js preview'
  const newLine = '(cd frontend && unset LOCAL_CI_TEST_FILES LOCAL_CI_BUSINESS_MODULE LOCAL_CI_MODULE_COMPONENTS LOCAL_CI_REUSE_BROWSER_FILE LOCAL_CI_DESKTOP_ONLY LOCAL_CI_DIAGNOSTIC_FILE_REUSE && exec node node_modules/vite/bin/vite.js preview'
  return before.includes(oldLine) && before.replace(oldLine, newLine) === after
}
// A narrow group is valid only when every changed non-document file belongs to it.
const configGroupFiles = {
  review: new Set(['scripts/pr-agent-review.mjs', 'scripts/install-pr-review-hook.mjs', 'scripts/hooks/pr-review-guard.py', 'scripts/test/pr-agent-review.spec.mjs', 'scripts/test/pr-agent-review-runtime.spec.mjs', 'scripts/test/pr-review-hook.spec.mjs']),
  textbook: new Set(['scripts/textbook-deployment-verify.mjs', 'scripts/test/textbook-deployment-verify.spec.mjs', 'scripts/textbook-upload.mjs', 'scripts/textbook-upload-contract.cjs', 'scripts/textbook-upload-server.cjs', 'scripts/textbook-upload-askpass.cjs', 'scripts/test/textbook-upload.spec.mjs', 'scripts/test/textbook-upload.postgres.spec.mjs', 'scripts/import-verified-textbook-from-source-bundle.mjs', 'scripts/test/import-verified-textbook-from-source-bundle.spec.mjs']),
  staging: new Set(['scripts/local-staging-lease.mjs', 'scripts/local-staging-provenance.mjs', 'scripts/test/local-staging.spec.mjs', 'scripts/test/local-staging-snapshot.spec.mjs', 'scripts/test/local-staging-lease.spec.mjs', 'scripts/test/local-staging-provenance.spec.mjs']),
}
export function focusedConfigGroup(files, exists = existsSync) {
  const relevant = files.filter(file => !/^(?:docs\/.*\.md|README\.md|TESTS\.md|PROJECT_STATUS\.md|PROJECT_LOG\.md)$/.test(file))
  if (!relevant.length || relevant.some(file => !exists(file))) return null
  return Object.entries(configGroupFiles).find(([, allowed]) => relevant.every(file => allowed.has(file)))?.[0] || null
}
// Only this exact signal-cleanup addition is a configuration change. Other
// changes to these runners retain their existing backend or unknown scope.
export function postgresSignalCleanupOnly(before, after) {
  const old = 'trap cleanup EXIT\n'
  const added = old + "# CI cancellation must enter EXIT cleanup before the supervisor escalates.\ntrap 'exit 143' TERM\ntrap 'exit 130' INT\n"
  return before.split(old).length === 2 && before.replace(old, added) === after
}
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
  const integrationComponents = new Map()
  const previousGatewayRoot = 'prototypes/ai-gateway-prototype/'
  const gatewayRoot = 'ai-gateway/'
  if (files.includes(previousGatewayRoot + 'server.mjs') && files.includes(gatewayRoot + 'server.mjs')) {
    // A byte- and mode-identical relocation keeps the existing gateway scope.
    // Edits to previously unknown inputs remain subject to the ordinary gate.
    const renames = git('diff', '--raw', '--diff-filter=R', '--find-renames=100%', '-z', base, '--', previousGatewayRoot, gatewayRoot).split('\0')
    for (let i = 0; i + 2 < renames.length; i += 3) {
      const [modeBefore, modeAfter, , , status] = renames[i].slice(1).split(' ')
      const [, previous, current] = renames.slice(i, i + 3)
      if (status !== 'R100' || modeBefore !== modeAfter || !previous.startsWith(previousGatewayRoot)
        || current !== gatewayRoot + previous.slice(previousGatewayRoot.length)) continue
      for (const file of [previous, current]) {
        if (classify([file]) === 'full') integrationComponents.set(file, 'gateway')
      }
    }
  }
  for (const runner of ['backend/scripts/test-with-isolated-postgres.sh', 'backend/scripts/test-photo-study-postgres.sh', 'backend/scripts/test-test-center-postgres.sh', 'backend/scripts/test-learning-report-postgres.sh']) {
    if (!files.includes(runner)) continue
    try {
      const before = execFileSync('git', ['show', `${base}:${runner}`], {encoding:'utf8',stdio:['ignore','pipe','pipe']})
      if (postgresSignalCleanupOnly(before, readFileSync(runner, 'utf8'))) integrationComponents.set(runner, 'config')
    } catch { /* Deleted or unrelated runner changes retain normal scope. */ }
  }
  for (const file of files.filter(file => ['backend/src/student/student.module.ts', 'frontend/src/views/admin/Tokens.vue', 'backend/scripts/test-photo-study-postgres.sh'].includes(file))) {
    try {
      const before = execFileSync('git', ['show', `${base}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      const component = photoIntegrationComponent(file, before, readFileSync(file, 'utf8'))
      if (component) integrationComponents.set(file, component)
    } catch { /* Missing or different shared entrypoints keep their broad gate. */ }
  }
  if (files.some(file => /^frontend\/test\/.*\.browser(?:\.integration)?\.spec\.mjs$/.test(file))) {
    try {
      const registry = JSON.parse(readFileSync('scripts/core-learning-suites.json', 'utf8'))
      const allowedBrowser = new Set([...registry.browser, ...moduleBrowserTests('frontend-student-learning')])
      const browserFiles = focusedBrowserChanges(files, allowedBrowser)
      if (browserFiles.length) return { scope: 'partial', components: ['frontend-browser-files'], base, source, files, browserFiles }
    } catch { /* Missing/incomplete registries retain the existing conservative scope. */ }
  }
  // This exact preview-only environment cleanup does not alter the PostgreSQL runner.
  // Any other change to the shared browser launcher keeps its full impact scope.
  const browserLauncher = 'scripts/run-core-learning-browser.sh'
  if (files.includes(browserLauncher)) {
    try {
      const before = execFileSync('git', ['show', `${base}:${browserLauncher}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      const after = readFileSync(browserLauncher, 'utf8')
      if (previewEnvironmentOnly(before, after)) integrationComponents.set(browserLauncher, 'config')
    } catch { /* Unknown launcher changes keep their broad scope. */ }
  }
  let releaseTimingOnly = false
  if (files.includes('deploy/scripts/deploy-domestic.sh')) {
    try {
      const before = execFileSync('git', ['show', `${base}:deploy/scripts/deploy-domestic.sh`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      const after = readFileSync('deploy/scripts/deploy-domestic.sh', 'utf8')
      releaseTimingOnly = isReleaseTimingOnly(before, after) || isReviewedBackupOptimization('deploy/scripts/deploy-domestic.sh', before, after) || isReviewedDepsOptimization(before, after) || isReviewedBackupOptimization('deploy/scripts/deploy-domestic.sh', before, after, reviewedPrunePair)
      if (releaseTimingOnly) integrationComponents.set('deploy/scripts/deploy-domestic.sh', 'config')
    } catch { /* Missing or different release scripts retain the broad gate. */ }
  }
  // Only this reviewed test-runner diff is config scope. Further edits retain
  // the normal backend gate; the associated targeted PG checks remain required.
  const runner = 'backend/scripts/test-with-isolated-postgres.sh'
  if (files.includes(runner)) {
    try {
      const before = execFileSync('git', ['show', `${base}:${runner}`], { encoding:'utf8', stdio:['ignore','pipe','pipe'] })
      const pairs = { [runner]: ['e61dec387c0f7cedec468297a57e802e6670fcb5e3604655d20956ecae376cef', '7ebb7e6af5e2e3f9ac73ff9583f122b9144093c08a67f6961141849dbd10e5ed'] }
      if (isReviewedBackupOptimization(runner, before, readFileSync(runner, 'utf8'), pairs)) integrationComponents.set(runner, 'config')
    } catch { /* Unknown runner changes keep the backend scope. */ }
  }
  let retentionOnly = false
  if (files.includes('deploy/scripts/release-retention.sh')) {
    try {
      const before = execFileSync('git', ['show', `${base}:deploy/scripts/release-retention.sh`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      retentionOnly = isReviewedBackupOptimization('deploy/scripts/release-retention.sh', before, readFileSync('deploy/scripts/release-retention.sh', 'utf8'))
      if (retentionOnly) integrationComponents.set('deploy/scripts/release-retention.sh', 'config')
    } catch { /* A different retention change keeps the conservative scope. */ }
  }
  const scope = classify(files, readAloudVersionOnly, diagramOnlyFiles, integrationComponents)
  if (scope === 'full' && reviewedManual911Partial(files, base)) {
    const affected = new Set(components(files.filter(file => !manual911Files.has(file)), readAloudVersionOnly, diagramOnlyFiles))
    for (const component of ['backend', 'config', 'frontend']) affected.add(component)
    affected.delete('docs') // 文档通过该例外必跑的 whitespace 检查覆盖。
    return { scope: 'partial', components: [...affected].sort(), base, source, files, reviewedScopeException: 'Issue #905 / PR #911: approved exact-diff partial CI' }
  }
  if (scope === 'full' && reviewedVocabulary650Partial(files)) {
    const affected = new Set(components(files.filter(file => !vocabulary650Files.has(file)), readAloudVersionOnly, diagramOnlyFiles))
    affected.add('backend') // Prisma 迁移及 schema
    affected.add('config') // 发布脚本、请求及设计契约
    return { scope: 'partial', components: [...affected].sort(), base, source, files, reviewedScopeException: 'Issue #650: approved exact-file partial CI' }
  }
  if (textbookIngestionPartial(files)) {
    return { scope: 'partial', components: ['backend-textbook', 'config'], base, source, files,
      reviewedScopeException: 'Textbook ingestion: textbook module + release-config partial CI' }
  }
  const selected = scope === 'partial' ? components(files, readAloudVersionOnly, diagramOnlyFiles, integrationComponents) : [scope]
  const releaseFlow = scope === 'config' && isReleaseFlow(files, releaseTimingOnly, retentionOnly)
  const configGroup = scope === 'config' && !releaseFlow ? focusedConfigGroup(files) : null
  return { scope: releaseFlow || configGroup || moduleComponents.includes(scope) ? 'partial' : scope, components: selected, base, source, files, ...(releaseFlow ? { releaseFlow: true } : {}), ...(configGroup ? { configGroup } : {}) }
}
export function requireFailedComponents(candidate, failedComponents) {
  if (candidate.scope === 'full' || !failedComponents?.length) return candidate
  if (failedComponents.includes('full')) return candidate // A cancelled full run cannot request another full run.
  const required = new Set(candidate.components)
  required.delete('docs')
  for (const component of failedComponents) required.add(component)
  const scopes = normalizeComponents([...required])
  return { ...candidate, scope: scopes.length > 1 || moduleComponents.includes(scopes[0]) ? 'partial' : scopes[0], components: scopes }
}
export function plan() {
  const requireExplicitFull = candidate => {
    if (candidate.scope !== 'full') return candidate
    const criticalFiles = candidate.files.filter(isCritical)
    const unknownFiles = candidate.files.filter(file => classify([file]) === 'full' && !isCritical(file))
    return { ...candidate, blocked: true, criticalFiles, unknownFiles,
      reason: '存在未知变更范围：先确定受影响组件；未经阿磊对本次任务明确同意，不得运行全量 CI。' }
  }
  // A failed/aborted run cannot be bypassed using another equal-tree receipt.
  const requireFailedScope = candidate => {
    const required = requireFailedComponents(candidate, revokedComponents())
    if (required.files.some(file => /^frontend\/test\/mobile[-.]/i.test(file) && existsSync(file))) return { ...required, blocked: true, reason: '手机端测试不属于当前电脑端 CI；请在单独的手机适配任务中配置并验证。' }
    return required
  }
  const releaseBase = process.env.LOCAL_CI_RELEASE_BASE
  if (releaseBase) {
    const sha = git('rev-parse', 'HEAD')
    if (!/^[a-f0-9]{40}$/.test(releaseBase) || releaseBase === sha ||
      !git('rev-list', '--first-parent', sha).split('\n').includes(releaseBase)) {
      throw Error('发布批次基线必须是当前 HEAD 的主线祖先。')
    }
    return requireExplicitFull(requireFailedScope(changes(releaseBase, 'release-batch')))
  }
  const taskPartial = () => {
    // A task branch based on local main should not inherit unrelated, unverified
    // commits merely because origin/main is behind that integration branch.
    let reference
    try {
      if (git('branch', '--show-current') === 'main') throw Error('main uses origin baseline')
      const localMain = git('rev-parse', 'refs/heads/main')
      git('merge-base', '--is-ancestor', 'origin/main', localMain)
      git('merge-base', '--is-ancestor', localMain, 'HEAD')
      reference = localMain
    } catch { reference = git('merge-base', 'HEAD', 'origin/main') }
    if (reference === git('rev-parse', 'HEAD') && !git('status', '--porcelain')) reference = git('rev-parse', 'HEAD^')
    const candidate = requireFailedScope(changes(reference, 'unverified'))
    if (candidate.scope === 'full') return requireExplicitFull(candidate)
    // Standing user policy: known task changes may certify only their components.
    // This does not turn an unverified upstream tree into a successful full baseline.
    return { ...candidate, scope: candidate.scope === 'docs' ? 'docs' : 'partial', baselineVerified: false,
      reason: '已知变更按实际影响执行部分 CI；缺少可信基线，仅证明列出的组件，不覆盖未检查范围。' }
  }
  const select = candidate => {
    // An equal-tree merge may reuse a receipt only through the dedicated guarded
    // promotion path. If that fails, rerun the actual merge impact, not docs-only.
    try {
      const parents = git('rev-list', '--parents', '-n', '1', 'HEAD').split(' ')
      if (!candidate.files.length && parents.length === 3
          && git('rev-parse', `${parents[2]}^{tree}`) === git('rev-parse', 'HEAD^{tree}')) {
        candidate = requireFailedScope(changes(parents[1], 'merge-impact'))
      }
    } catch { /* Retain the original plan if this is not a readable merge. */ }
    try {
      const partial = taskPartial()
      if (partial.scope !== 'full' && (candidate.scope === 'full'
        || candidate.files.some(file => !partial.files.includes(file)))) return partial
    } catch { /* An unknown task diff cannot narrow its component requirements. */ }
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
    try { return taskPartial() } catch { /* Unknown task impact blocks default CI. */ }
    return { scope: 'full', components: ['full'], base: null, blocked: true, reason: '无法确定变更范围；先确定受影响组件，未经阿磊对本次任务明确同意不得运行全量 CI。' }
  }
  return select(requireFailedScope(changes(base, 'remote')))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(plan()))
