import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildMarkdownCorpusCatalog } from '../src/knowledge-admin/staged-textbook-markdown-catalog'

test('catalog preserves source class and explicit textbook metadata', () => {
  const catalog = buildMarkdownCorpusCatalog([
    '初中_六、七、八、九年级/七年级/语文/【教材】七年级上册语文人教统编版（五·四学制）.md',
    '小学_一、二、三、四、五年级/旧版教材/青岛版5年级数学上册.md',
    '高中_高一、二、三年级/数学/【大纲】高考数学全国统一考试大纲.md',
    '高中_高一、二、三年级/数学/【真题】衡水中学一本通数学_1-198.md',
    '高中_高一、二、三年级/小语种---先不解析/泰语.md',
  ])

  assert.deepEqual(catalog, [
    {
      relativePath: '初中_六、七、八、九年级/七年级/语文/【教材】七年级上册语文人教统编版（五·四学制）.md',
      sourceFileName: '【教材】七年级上册语文人教统编版（五·四学制）.md',
      knowledgeBaseName: '【教材】七年级上册语文人教统编版（五·四学制）',
      studentCourseName: '七年级上册语文人教统编版（五·四学制）',
      subjectName: '语文', gradeName: '七年级', stageLabel: '初中', kind: 'textbook',
    },
    {
      relativePath: '高中_高一、二、三年级/数学/【大纲】高考数学全国统一考试大纲.md',
      sourceFileName: '【大纲】高考数学全国统一考试大纲.md', knowledgeBaseName: '【大纲】高考数学全国统一考试大纲',
      studentCourseName: '【大纲】高考数学全国统一考试大纲',
      subjectName: '数学', gradeName: null, stageLabel: '高中', kind: 'outline',
    },
    {
      relativePath: '高中_高一、二、三年级/数学/【真题】衡水中学一本通数学_1-198.md',
      sourceFileName: '【真题】衡水中学一本通数学_1-198.md', knowledgeBaseName: '【真题】衡水中学一本通数学_1-198',
      studentCourseName: '【真题】衡水中学一本通数学_1-198',
      subjectName: '数学', gradeName: null, stageLabel: '高中', kind: 'exam',
    },
    {
      relativePath: '小学_一、二、三、四、五年级/旧版教材/青岛版5年级数学上册.md',
      sourceFileName: '青岛版5年级数学上册.md', knowledgeBaseName: '青岛版5年级数学上册',
      studentCourseName: '青岛版5年级数学上册',
      subjectName: '数学', gradeName: '五年级', stageLabel: '小学', kind: 'textbook',
    },
  ])
})

test('catalog removes OCR suffix from the display name without losing the source file name', () => {
  const [entry] = buildMarkdownCorpusCatalog([
    '初中_六、七、八、九年级/八年级/数学/【教材】八年级上册数学鲁教版（五·四学制）(OCR).md',
  ])
  assert.equal(entry.sourceFileName, '【教材】八年级上册数学鲁教版（五·四学制）(OCR).md')
  assert.equal(entry.knowledgeBaseName, '【教材】八年级上册数学鲁教版（五·四学制）')
})

test('catalog maps the combined high-school folder to 高中 without guessing a concrete grade', () => {
  const [entry] = buildMarkdownCorpusCatalog([
    '高中_高一、二、三年级/数学/【教材】人教A版数学选择性必修 第一册.md',
  ])
  assert.equal(entry.stageLabel, '高中')
  assert.equal(entry.gradeName, '高中')
  assert.equal(entry.studentCourseName, '高中数学·选择性必修第一册（人教A版）')
})

test('catalog gives high-school compulsory course cards their explicit volume names', () => {
  const [entry] = buildMarkdownCorpusCatalog([
    '高中_高一、二、三年级/化学/【教材】人教版·化学必修第二册.md',
  ])
  assert.equal(entry.studentCourseName, '高中化学·必修第二册（人教版）')
})

test('catalog keeps 生物学 source titles under the 生物 student subject', () => {
  const [entry] = buildMarkdownCorpusCatalog([
    '高中_高一、二、三年级/生物/【教材】人教版·生物学必修1 分子与细胞.md',
  ])
  assert.equal(entry.studentCourseName, '高中生物·必修1 分子与细胞（人教版）')
})
