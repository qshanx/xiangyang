/** Opt-in real-model regression for varied synthetic materials; local fixture server only. */
import * as assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

async function main() {
  assert.equal(process.env.TEST_CENTER_REAL_AI_ACCEPTANCE, '1')
  const root = process.argv[2]
  assert.ok(root, 'synthetic fixture directory required')
  const base = process.env.TEST_CENTER_REAL_HTTP_URL || 'http://127.0.0.1:55440'
  assert.equal(new URL(base).hostname, '127.0.0.1')
  async function api(path: string, method = 'GET', body?: any) {
    const form = body instanceof FormData
    const response = await fetch(`${base}/api/teacher/test-center${path}`, { method, headers: { Authorization: 'Bearer teacher-fixture', ...(!form && body ? { 'content-type': 'application/json' } : {}) }, body: body ? form ? body : JSON.stringify(body) : undefined })
    const result: any = await response.json()
    assert.ok(response.ok, `${method} ${path}: ${response.status} ${result.message}`)
    return result.data
  }
  async function upload(paperId: string, names: string[], kind: string) {
    const form = new FormData(); form.set('kind', kind)
    for (const name of names) form.append('files', new Blob([await readFile(join(root, name))], { type: name.endsWith('.pdf') ? 'application/pdf' : name.endsWith('.jpg') ? 'image/jpeg' : 'image/png' }), name)
    return api(`/papers/${paperId}/assets`, 'POST', form)
  }
  const cases = [
    { name: '英语JPEG混合题', subject: '英语', files: ['english.jpg'], answers: 'english-answers.png', types: ['single','blank','boolean','written'], markers: ['school','child','teacher','animal'], keys: [/^B$/, /children/i, /^(F|False|错|错误)$/i, /cat/i] },
    { name: '语文PNG共用阅读材料', subject: '语文', files: ['chinese.png'], answers: 'chinese-answers.png', types: ['single','written'], markers: ['发现','怎么做'], keys: [/^B$/, /门卫/] },
    { name: '数学两张图片几何多选', subject: '数学', files: ['math-page1.png','math-page2.png'], answers: 'math-answers.png', types: ['written','multiple','written','boolean'], markers: ['18','等式','80','负数'], keys: [/6/, /A.*C|C.*A/, /40/, /^(T|True|对|正确)$/i] },
    { name: '数学两页PDF几何多选', subject: '数学', files: ['math-two-pages.pdf'], answers: 'math-answers.png', types: ['written','multiple','written','boolean'], markers: ['18','等式','80','负数'], keys: [/6/, /A.*C|C.*A/, /40/, /^(T|True|对|正确)$/i] },
  ]
  let failed = 0
  for (const scenario of cases) {
    try {
      const paper = await api('/papers', 'POST', { title: `真实材料联测-${scenario.name}`, subject: scenario.subject })
      const files = await upload(paper.id, scenario.files, 'questions')
      const recognized = await api(`/papers/${paper.id}/recognize`, 'POST', { revision: paper.revision, assetIds: files.map((a: any) => a.id), mode: 'continuous' })
      const questions = recognized.draft.questions
      assert.deepEqual(questions.map((q: any) => q.type), scenario.types)
      questions.forEach((q: any, i: number) => {
        assert.ok(q.stem.trim(), `empty visible stem at ${i + 1}`)
        assert.ok(`${q.material}\n${q.stem}`.includes(scenario.markers[i]), `missing content at ${i + 1}`)
        assert.equal(q.answer, '', 'no answer sheet must leave answer blank')
        assert.ok(files.some((a: any) => a.id === q.source.assetId))
      })
      if (scenario.subject === '语文') assert.match(questions.map((q: any) => `${q.material}${q.stem}`).join('\n'), /门卫/)
      if (scenario.files[0].endsWith('.pdf')) assert.equal(questions[2].source.page, 2)
      const answerFiles = await upload(paper.id, [scenario.answers], 'answers')
      const matched = await api(`/papers/${paper.id}/recognize`, 'POST', { revision: recognized.revision, assetIds: answerFiles.map((a: any) => a.id), mode: 'answers' })
      assert.deepEqual(matched.draft.questions.map((q: any) => q.id), questions.map((q: any) => q.id))
      matched.draft.questions.forEach((q: any, i: number) => {
        assert.match(q.answer.trim().replace(/^\$(.*)\$$/, '$1'), scenario.keys[i], `answer mismatch at ${i + 1}`)
        assert.equal(q.answerSource.assetId, answerFiles[0].id)
      })
      const persisted = await api(`/papers/${paper.id}`)
      assert.deepEqual(persisted.draft.questions, matched.draft.questions)
      console.log(JSON.stringify({ case: scenario.name, success: true, questions: questions.length, answerMatching: true, reload: true }))
    } catch (error: any) {
      failed++
      console.log(JSON.stringify({ case: scenario.name, success: false, failure: error.message }))
    }
  }
  if (failed) process.exitCode = 1
}
void main().catch(error => { console.error(error.message); process.exitCode = 1 })
