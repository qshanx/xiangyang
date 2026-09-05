import request from './request'

export function importTeacherQuestionMarkdown(input: {
  classId: number
  bindingRef: string
  courseRef: string
  lessonRef: string
  knowledgePointRef: string
  testTitle: string
  testKind: 'unit_test' | 'midterm' | 'final' | 'custom'
  file: File
}, requestId: string) {
  const form = new FormData()
  form.append('file', input.file)
  form.append('bindingRef', input.bindingRef)
  form.append('courseRef', input.courseRef)
  form.append('lessonRef', input.lessonRef)
  form.append('knowledgePointRef', input.knowledgePointRef)
  form.append('testTitle', input.testTitle)
  form.append('testKind', input.testKind)
  return request.post<unknown, { data: unknown }>(`/teacher/classes/${input.classId}/question-markdown-import`, form, {
    headers: { 'Idempotency-Key': requestId, 'X-Request-Id': requestId, 'X-Correlation-Id': requestId, 'Content-Type': 'multipart/form-data' },
  }).then(response => response.data)
}
