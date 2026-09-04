import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStudentPaperAssessmentUploadResource } from '../src/modules/student-paper-assessment-upload.ts'

test('学生上传试卷后展示安全识别候选', async () => {
  const upload = createStudentPaperAssessmentUploadResource(41, async (lessonId, file, requestId) => {
    assert.equal(lessonId, 41)
    assert.equal(file.name, 'paper.pdf')
    assert.equal(typeof requestId, 'string')
    return {
      attemptRef: 'paper-assessment:11', learnerRef: 'student:8', unitRef: 'lesson:41', source: 'student_self_upload', authorizationScope: 'self',
      ocr: { status: 'completed', confirmationRequired: true, candidates: [{ candidateRef: 'ocr-candidate:1', text: '1. 计算 2 + 2', clarity: 'clear', page: 1 }] },
    }
  })
  upload.upload({ name: 'paper.pdf', type: 'application/pdf', size: 1024 } )
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(upload.state.value, {
    status: 'prepared',
    preparation: { attemptRef: 'paper-assessment:11', ocr: { status: 'completed', candidates: [{ text: '1. 计算 2 + 2', clarity: 'clear', page: 1 }] } },
  })
  upload.dispose()
})
