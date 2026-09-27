import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeNotebooks } from '../src/modules/wrong-question-notebooks.ts'
import { decodeWrongQuestionList } from '../src/modules/wrong-question-correction.ts'

test('本目录保留真实本 ID，不把本名或学科当作关联键', () => {
  assert.deepEqual(decodeNotebooks([{id:7,name:'分数专项',count:2}]), [{id:7,name:'分数专项',count:2}])
  for (const invalid of [null, {}, [{id:0,name:'数学',count:0}], [{id:1,name:'数学',count:-1}], [{id:1,name:'',count:0}], [{id:1,name:'数学',count:0},{id:1,name:'英语',count:0}]]) assert.throws(() => decodeNotebooks(invalid))
  const original = {id:9,questionId:11,title:'测试题',subject:'数学',resolved:false,wrongCount:1}
  assert.equal(decodeWrongQuestionList([{...original,notebookId:7}])[0].notebookId, 7)
  assert.equal(decodeWrongQuestionList([original])[0].notebookId, null)
  assert.throws(() => decodeWrongQuestionList([{...original,notebookId:'7'}]))
})
