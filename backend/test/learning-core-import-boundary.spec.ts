import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * #474 依赖边界棘轮（验收标准：阻止角色层重新 import 学习核心内部路径）。
 *
 * 规则：learning-core 的具体实现只允许被两类位置消费——
 * 1. learning-core 自身；
 * 2. 组合根：learning-runtime 组合层与 *.nest-module.ts 模块组合文件。
 * 其余 backend/src 文件不得 import 其 implementation / adapters /
 * compatibility 深路径；角色层应经 learning-core/public/v1 等公共
 * Interface 消费，或由 LearningRuntime 组合后注入。
 *
 * 快照只许减不许增：出现快照之外的新增 import 直接失败；存量修复后
 * 必须同步删除快照条目，保持棘轮单向收紧。存量按 #474 轮次消化，
 * 不在本测试内一次性清零。
 *
 * 口径：扫描 ESM 静态导入的 `from '<path>'`，匹配 learning-core 下任意深度的 implementation/adapters/compatibility 目录（含 round/journey/content/correction/intervention/five-step/tutor-quality 等子目录）；learning-core 下非深路径
 * 目录（如 learning-asset、public、round、journey 等领域子目录自身结构）
 * 不在本边界内。
 */

const SNAPSHOT: Record<string, string[]> = {
  'src/courses-admin/course-generation-ai.service.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
  ],
  'src/courses-admin/courses-admin.module.ts': [
    'learning-core/content/adapters/prisma-question-authoring-scope-guard',
  ],
  'src/courses-admin/curriculum-question-bank-import.service.ts': [
    'learning-core/content/implementation/reviewed-question-content',
  ],
  'src/courses-admin/lesson-fixed-question-bank.service.ts': [
    'learning-core/content/adapters/prisma-question-authoring-scope-guard',
    'learning-core/content/implementation/reviewed-question-content',
    'learning-core/content/implementation/written-response-content',
  ],
  'src/courses-admin/prisma-versioned-lesson-knowledge-point-candidate-evidence-reader.ts': [
    'learning-core/implementation/canonical-learning-ref',
  ],
  'src/home-coach/home-coach.service.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
  ],
  'src/rag/llm.service.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
  ],
  'src/rag/rag.module.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
    'learning-core/adapters/ai-gateway/gateway-runtime-config',
    'learning-core/adapters/ai-gateway/http-chat-completion.adapter',
    'learning-core/adapters/ai-gateway/http-embedding.adapter',
    'learning-core/adapters/ai-gateway/http-speech-synthesis.adapter',
  ],
  'src/student/student-chat-session.service.ts': [
    'learning-core/round/implementation/learning-round-stream-participant',
    'learning-core/tutor-quality/implementation/tutor-quality-feedback-deletion-participant',
  ],
  'src/student/student-course-coach.controller.ts': [
    'learning-core/journey/adapters/prisma-learner-course-journey-reader',
    'learning-core/journey/implementation/learner-course-journey-reader',
  ],
  'src/student/student-learning-assessment-question-bootstrap.service.ts': [
    'learning-core/content/implementation/reviewed-question-content',
  ],
  'src/student/student-learning-assessment.controller.ts': [
    'learning-core/assessment/implementation/learning-assessment-handler',
    'learning-core/correction/adapters/prisma/post-class-wrong-questions',
  ],
  'src/student/student-lesson-five-step-guided.service.ts': [
    'learning-core/assessment/implementation/learning-assessment-handler',
    'learning-core/five-step/implementation/five-step-reflection-answers',
    'learning-core/five-step/implementation/lesson-five-step-progress-handler',
  ],
  'src/student/student-lesson-five-step.controller.ts': [
    'learning-core/five-step/implementation/lesson-five-step-progress-handler',
  ],
  'src/student/student-lesson-five-step.tokens.ts': [
    'learning-core/five-step/adapters/prisma-lesson-five-step-store',
    'learning-core/five-step/implementation/lesson-five-step-progress-handler',
  ],
  'src/student/student-paper-assessment.controller.ts': [
    'learning-core/adapters/http/paper-assessment-candidate-review.dto',
    'learning-core/adapters/http/paper-assessment-confirm.dto',
    'learning-core/adapters/http/paper-assessment-reviewed-selection.dto',
    'learning-core/adapters/http/paper-assessment-upload',
  ],
  'src/student/student-paper-upload.guard.ts': [
    'learning-core/adapters/prisma/prisma-paper-assessment-access',
  ],
  'src/student/student-uploaded-wrong-question.service.ts': [
    'learning-core/correction/adapters/prisma/uploaded-wrong-question-state',
  ],
  'src/student/student-wrong-question-ai-analysis.service.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
  ],
  'src/student/student-wrong-question-legacy-book.ts': [
    'learning-core/correction/adapters/prisma-wrong-question-book-reader',
    'learning-core/correction/implementation/wrong-question-book-handler',
    'learning-core/correction/implementation/wrong-question-book-legacy',
  ],
  'src/student/student.controller.ts': [
    'learning-core/adapters/http/v1-legacy-response',
  ],
  'src/student/student.service.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
    'learning-core/adapters/legacy/content-supply-compatibility',
    'learning-core/compatibility/learning-unit-evidence-context',
    'learning-core/implementation/tutor-answer-identity-transaction-participant',
  ],
  'src/student/wrong-question-ai-request.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
  ],
  'src/student/wrong-question-conversation.ts': [
    'learning-core/correction/adapters/prisma/uploaded-wrong-question-state',
  ],
  'src/student-v2/content-supply-compatibility.ts': [
    'learning-core/adapters/legacy/content-supply-compatibility',
  ],
  'src/student-v2/student-v2.controller.ts': [
    'learning-core/tutor-quality/adapters/tutor-quality-feedback-v2-compatibility',
  ],
  'src/student-v2/student-v2.service.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
    'learning-core/compatibility/learning-unit-evidence-context',
    'learning-core/implementation/tutor-answer-identity-transaction-participant',
    'learning-core/tutor-quality/implementation/tutor-quality-feedback-deletion-participant',
  ],
  'src/teacher/teacher-paper-assessment.controller.ts': [
    'learning-core/adapters/http/paper-assessment-candidate-review.dto',
    'learning-core/adapters/http/paper-assessment-confirm.dto',
    'learning-core/adapters/http/paper-assessment-reviewed-selection.dto',
    'learning-core/adapters/http/paper-assessment-upload',
    'learning-core/implementation/reviewed-whole-paper-authorized-reader',
    'learning-core/implementation/reviewed-whole-paper-batch-authorized-reader',
    'learning-core/implementation/reviewed-whole-paper-batch-coordinator',
    'learning-core/implementation/reviewed-whole-paper-handler',
    'learning-core/implementation/reviewed-whole-paper-workflow',
    'learning-core/implementation/teacher-whole-paper-batch-mode',
  ],
  'src/teacher/teacher-paper-upload.guard.ts': [
    'learning-core/adapters/prisma/prisma-paper-assessment-access',
  ],
  'src/teacher/teacher-question-authoring.controller.ts': [
    'learning-core/content/implementation/question-authoring-owner',
  ],
  'src/teacher/teacher-whole-paper-batch-ingress.ts': [
    'learning-core/adapters/http/paper-assessment-upload',
  ],
  'src/teacher/teacher-whole-paper-batch-upload.guard.ts': [
    'learning-core/implementation/reviewed-whole-paper-batch-coordinator',
    'learning-core/implementation/teacher-whole-paper-batch-mode',
  ],
  'src/test-center/test-center.ai.ts': [
    'learning-core/adapters/ai-gateway/chat-gateway-routing',
  ],
  'src/test-center/test-center.service.ts': [
    'learning-core/correction/adapters/test-center-teacher-reviewed-wrong-question-recorder',
  ],
}

const SOURCE_ROOT = join(__dirname, '..', 'src')

function collectSourceFiles(dir: string): string[] {
  const files: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) files.push(...collectSourceFiles(path))
    else if (name.endsWith('.ts')) files.push(path)
  }
  return files
}

function isExempt(normalizedPath: string): boolean {
  return normalizedPath.startsWith('src/learning-core/')
    || normalizedPath.startsWith('src/learning-runtime/')
    || normalizedPath.endsWith('.nest-module.ts')
}

function currentViolations(): Record<string, string[]> {
  const violations: Record<string, string[]> = {}
  const pattern = /(?:from|import)\s+['"]([^'"]*learning-core\/(?:[a-z0-9-]+\/)*(?:implementation|adapters|compatibility)\/[^'"]*)['"]/g
  for (const file of collectSourceFiles(SOURCE_ROOT)) {
    const normalized = relative(join(__dirname, '..'), file.split('\\').join('/'))
    if (isExempt(normalized)) continue
    const source = readFileSync(file, 'utf8')
    const hits = new Set<string>()
    let match: RegExpExecArray | null
    while ((match = pattern.exec(source))) {
      hits.add(match[1].replace(/^(\.\.\/)+/, ''))
    }
    if (hits.size) violations[normalized] = [...hits].sort()
  }
  return violations
}

test('learning-core 深路径 import 只减不增（#474 依赖边界棘轮）', () => {
  const violations = currentViolations()

  const added: string[] = []
  for (const [file, modules] of Object.entries(violations)) {
    const known = SNAPSHOT[file] ?? []
    for (const module of modules) {
      if (!known.includes(module)) added.push(`${file} -> ${module}`)
    }
  }
  assert.deepEqual(
    added,
    [],
    `发现快照之外的新增 learning-core 深路径 import（应改走公共 Interface 或交由组合根装配）：\n${added.join('\n')}`,
  )

  const resolved: string[] = []
  for (const [file, modules] of Object.entries(SNAPSHOT)) {
    const now = violations[file] ?? []
    for (const module of modules) {
      if (!now.includes(module)) resolved.push(`${file} -> ${module}`)
    }
  }
  assert.deepEqual(
    resolved,
    [],
    `以下存量违规已修复，请同步从 SNAPSHOT 删除条目以收紧棘轮：\n${resolved.join('\n')}`,
  )
})
