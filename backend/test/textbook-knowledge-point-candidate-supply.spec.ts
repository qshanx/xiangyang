import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  TextbookKnowledgePointCandidateSupply,
  type LessonKnowledgePointCandidateEvidence,
} from '../src/courses-admin/textbook-knowledge-point-candidate-supply'

const evidence: LessonKnowledgePointCandidateEvidence = {
  status: 'ready',
  lessonRef: 'lesson:31',
  sections: [{
    sectionVersionRef: 'document-section-version:document-outline-version:document-version:459:1:3:1',
    sourceRefs: [
      'document-version:459:1',
      'document-outline-version:document-version:459:1:3',
      'document-section-version:document-outline-version:document-version:459:1:3:1',
      'document-content-version:document-version:459:1:74',
    ],
    excerpts: [{ excerptRef: 'document-content-version:document-version:459:1:74', text: '在直角三角形中，两条直角边的平方和等于斜边的平方。', pageNumber: 74 }],
  }],
}

function harness(source: LessonKnowledgePointCandidateEvidence = evidence, generated: unknown = {
  items: [{ sectionIndex: 0, name: '勾股定理及其表达式', description: '在直角三角形中，两条直角边的平方和等于斜边的平方。', difficulty: 1 }],
}) {
  let calls = 0
  const service = new TextbookKnowledgePointCandidateSupply(
    { read: async () => source },
    { generate: async () => { calls += 1; return generated } },
  )
  return { service, calls: () => calls }
}

test('grounded model candidates become a pending human-review manifest with server-attached textbook evidence', async () => {
  const f = harness()
  const result = await f.service.generate({ lessonRef: 'lesson:31' })

  assert.deepEqual(result, {
    status: 'ready',
    manifest: {
      schemaVersion: 1,
      reviewStatus: 'pending_human_review',
      lessonRef: 'lesson:31',
      source: 'textbook_grounded_ai.v1',
      entries: [{
        sectionVersionRef: 'document-section-version:document-outline-version:document-version:459:1:3:1',
        name: '勾股定理及其表达式',
        description: '在直角三角形中，两条直角边的平方和等于斜边的平方。',
        difficulty: 1,
        sortOrder: 0,
        sourceRefs: evidence.sections[0].sourceRefs,
      }],
    },
  })
  assert.equal(f.calls(), 1)
})

test('unavailable or unscoped textbook evidence cannot trigger model identification', async () => {
  const f = harness({ status: 'scope_invalid' })

  assert.deepEqual(await f.service.generate({ lessonRef: 'lesson:31' }), {
    status: 'unavailable', code: 'TEXTBOOK_KNOWLEDGE_POINT_SCOPE_INVALID',
  })
  assert.equal(f.calls(), 0)
})

test('a model candidate that claims a nonexistent source section is rejected instead of becoming review work', async () => {
  const f = harness(evidence, {
    items: [{ sectionIndex: 8, name: '勾股定理', description: '直角三角形边长关系。', difficulty: 1 }],
  })

  assert.deepEqual(await f.service.generate({ lessonRef: 'lesson:31' }), {
    status: 'unavailable', code: 'TEXTBOOK_KNOWLEDGE_POINT_GENERATED_INVALID',
  })
})
