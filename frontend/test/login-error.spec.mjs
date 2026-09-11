import test from 'node:test'
import assert from 'node:assert/strict'
import { loginErrorMessage } from '../src/utils/loginError.ts'

test('login failures distinguish connectivity, credentials, roles and service faults safely', () => {
  const response = (status, message) => ({ response: { status, data: { message } } })
  assert.match(loginErrorMessage({ code: 'ERR_NETWORK' }), /无法连接登录服务/)
  assert.match(loginErrorMessage({ code: 'ECONNABORTED' }), /超时/)
  assert.match(loginErrorMessage(response(503, 'database credentials secret')), /服务暂时不可用/)
  assert.match(loginErrorMessage(response(401, '账号信息需要再确认一下')), /账号或密码不正确/)
  assert.match(loginErrorMessage(response(401, '所选角色不可用，请重新选择')), /管理员登录/)
  assert.match(loginErrorMessage(response(429)), /过于频繁/)
  assert.doesNotMatch(loginErrorMessage(response(400, 'internal SQL details')), /SQL/)
})
