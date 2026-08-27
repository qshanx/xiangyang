const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const net = require('node:net')
const path = require('node:path')
const test = require('node:test')

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

function waitForReady(child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('OCR 服务启动超时')), 10000)
    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('向阳学力 OCR 服务')) {
        clearTimeout(timer)
        resolve()
      }
    })
    child.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`OCR 服务提前退出，code=${code}`))
    })
  })
}

test('GET /health returns OCR service status', async (t) => {
  const port = await reservePort()
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, OCR_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  t.after(() => child.kill())

  await waitForReady(child)
  const response = await fetch(`http://127.0.0.1:${port}/health`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    status: 'ok',
    service: 'xiangyang-ocr',
    version: '1.0.0',
  })

  const invalid = new FormData()
  invalid.set('file', new Blob([Buffer.from('not-a-png')], { type: 'image/png' }), 'paper.png')
  const invalidResponse = await fetch(`http://127.0.0.1:${port}/ocr`, {
    method: 'POST',
    headers: { 'x-xiangyang-paper-assessment': '1' },
    body: invalid,
  })
  assert.equal(invalidResponse.status, 400)
  assert.deepEqual(await invalidResponse.json(), {
    success: false,
    error: '试卷文件类型与内容不一致',
    pages: 0,
    text: '',
  })

  const oversized = new FormData()
  oversized.set('file', new Blob([Buffer.alloc(10 * 1024 * 1024 + 1)], { type: 'image/png' }), 'paper.png')
  const oversizedResponse = await fetch(`http://127.0.0.1:${port}/ocr`, {
    method: 'POST',
    headers: { 'x-xiangyang-paper-assessment': '1' },
    body: oversized,
  })
  assert.equal(oversizedResponse.status, 400)
  assert.deepEqual(await oversizedResponse.json(), {
    success: false,
    error: '上传文件无效或超过大小限制',
    pages: 0,
    text: '',
  })
})
