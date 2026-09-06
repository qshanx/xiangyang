import assert from 'node:assert/strict'
import test from 'node:test'
import { createAuthorizedTeachingClassListResource } from '../src/modules/learning-insight.ts'

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

test('教师授权班级接口返回 403 时，工作台明确显示暂无授权班级', async () => {
  const resource = createAuthorizedTeachingClassListResource(async () => {
    throw { response: { status: 403 } }
  })

  resource.refresh()
  await flush()

  assert.equal(resource.state.value.status, 'empty')
})

test('教师授权班级接口返回服务错误时，工作台仍显示读取失败', async () => {
  const resource = createAuthorizedTeachingClassListResource(async () => {
    throw { response: { status: 503 } }
  })

  resource.refresh()
  await flush()

  assert.equal(resource.state.value.status, 'failed')
})
