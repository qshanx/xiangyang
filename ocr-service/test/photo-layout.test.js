const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createRequire } = require('node:module')

test('the Docker runtime includes the photo layout module and its contract', () => {
  const service = path.resolve(__dirname, '..')
  const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'xiangyang-ocr-image-assets-'))
  try {
    const dockerfile = fs.readFileSync(path.join(service, 'Dockerfile'), 'utf8')
    for (const line of dockerfile.split('\n')) {
      const copy = /^COPY\s+(.+)\s+\.\/$/.exec(line.trim())
      if (!copy) continue
      for (const source of copy[1].trim().split(/\s+/)) {
        fs.copyFileSync(path.join(service, source), path.join(runtime, source))
      }
    }
    const runtimeRequire = createRequire(path.join(runtime, 'server.js'))
    const { photoLayout } = runtimeRequire('./photo-layout')
    assert.deepEqual(photoLayout([]), { version: 1, coordinateSpace: 'normalized_1000', lines: [] })
  } finally {
    fs.rmSync(runtime, { recursive: true, force: true })
  }
})

test('photo layout keeps physical line positions and rejects corrupt rectangles instead of guessing them', () => {
  const { photoLayout } = require('../photo-layout')
  const result = photoLayout([
    { text: '(1) expression', confidence: 0.98, rect: { x: 0.1, y: 0.15, width: 0.3, height: 0.04 } },
    { text: 'student work', confidence: 0.8, rect: { x: 0.1, y: 0.2, width: 0.35, height: 0.06 } },
  ])
  assert.deepEqual(result, { version: 1, coordinateSpace: 'normalized_1000', lines: [
    { id: 1, text: '(1) expression', confidence: 0.98, rect: { x: 100, y: 150, width: 300, height: 40 } },
    { id: 2, text: 'student work', confidence: 0.8, rect: { x: 100, y: 200, width: 350, height: 60 } },
  ] })
  assert.throws(() => photoLayout([{ text: 'bad', confidence: 1, rect: { x: 0.9, y: 0, width: 0.2, height: 0.1 } }]))
})

test('Linux and unavailable Apple Vision return the same line-coordinate contract and terminate the OCR worker', async () => {
  const { recognizePhotoLayout } = require('../photo-layout')
  for (const platform of ['linux', 'darwin']) {
    let terminated = 0
    const result = await recognizePhotoLayout('synthetic.png', {
      platform,
      runAppleVisionBatch: async () => { throw new Error('unavailable') },
      loadImage: async () => ({ width: 2000, height: 1000 }),
      createWorker: async () => ({
        recognize: async () => ({ data: { lines: [{ text: '(2) test', confidence: 88, bbox: { x0: 1000, y0: 200, x1: 1800, y1: 260 } }] } }),
        terminate: async () => { terminated++ },
      }),
    })
    assert.deepEqual(result.lines, [{ id: 1, text: '(2) test', confidence: 0.88, rect: { x: 500, y: 200, width: 400, height: 60 } }])
    assert.equal(terminated, 1)
  }
})

test('automatic page segmentation stays in desktop teaching and retries an empty result with the original layout', async () => {
  const { recognizePhotoLayout } = require('../photo-layout')
  for (const desktopTeachingPage of [false, true]) {
    const modes = []
    let mode = '6'
    const result = await recognizePhotoLayout('synthetic.png', {
      platform: 'linux', desktopTeachingPage,
      loadImage: async () => ({ width: 1100, height: 140 }),
      createWorker: async () => ({
        setParameters: async ({ tessedit_pageseg_mode }) => { mode = tessedit_pageseg_mode; modes.push(mode) },
        recognize: async () => ({ data: { lines: mode === '3' ? [] : [
          { text: 'A. 11', confidence: 89, bbox: { x0: 70, y0: 58, x1: 140, y1: 75 } },
        ] } }),
        terminate: async () => {},
      }),
    })
    assert.deepEqual(result.lines.map(line => line.text), ['A. 11'])
    assert.deepEqual(modes, desktopTeachingPage ? ['3', '6'] : [])
  }
})

test('the photo budget covers worker initialization and closes a worker that finishes after timeout', async () => {
  const { recognizePhotoLayout } = require('../photo-layout')
  let release, terminated = 0
  const initializing = new Promise(resolve => { release = resolve })
  const work = recognizePhotoLayout('synthetic.png', {
    platform: 'linux', timeoutMs: 15,
    loadImage: async () => ({ width: 100, height: 100 }),
    createWorker: () => initializing,
  })
  let watchdog
  try {
    await assert.rejects(Promise.race([work, new Promise((_, reject) => {
      watchdog = setTimeout(() => reject(new Error('initialization escaped the photo budget')), 150)
    })]), /PHOTO_LAYOUT_TIMEOUT/)
  } finally {
    clearTimeout(watchdog)
    release({ recognize: async () => ({ data: { lines: [] } }), terminate: async () => { terminated++ } })
    await work.catch(() => {})
  }
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(terminated, 1)
})

test('a stuck production subprocess is killed, not just abandoned after the HTTP budget', async t => {
  const childProcess = require('node:child_process')
  const actualExecFile = childProcess.execFile
  let child, exited
  t.mock.method(childProcess, 'execFile', (_bin, _args, options, callback) => {
    child = actualExecFile(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], options, callback)
    exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })))
    return child
  })
  let watchdog
  try {
    await assert.rejects(require('../photo-layout').recognizePhotoLayout('synthetic.png', { platform: 'linux', timeoutMs: 100 }), /PHOTO_LAYOUT_TIMEOUT/)
    const result = await Promise.race([exited, new Promise((_, reject) => { watchdog = setTimeout(() => reject(new Error('OCR subprocess leaked')), 1000) })])
    assert.equal(result.signal, 'SIGKILL')
  } finally {
    clearTimeout(watchdog)
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
  }
})

test('two independent columns on one OCR line remain separate positional units', async () => {
  const result = await require('../photo-layout').recognizePhotoLayout('synthetic.png', {
    platform: 'linux', loadImage: async () => ({ width: 1000, height: 1000 }),
    createWorker: async () => ({ terminate: async () => {}, recognize: async () => ({ data: { lines: [{
      text: '(1) 2+3 (2) 7-4', confidence: 90, bbox: {x0:100,y0:200,x1:850,y1:240},
      words: [
        {text:'(1)',confidence:95,bbox:{x0:100,y0:200,x1:140,y1:240}},
        {text:'2+3',confidence:90,bbox:{x0:160,y0:200,x1:250,y1:240}},
        {text:'(2)',confidence:95,bbox:{x0:600,y0:200,x1:640,y1:240}},
        {text:'7-4',confidence:90,bbox:{x0:660,y0:200,x1:850,y1:240}},
      ],
    }] } }) }),
  })
  assert.deepEqual(result.lines.map(line => ({text:line.text,rect:line.rect})), [
    {text:'(1) 2+3',rect:{x:100,y:200,width:150,height:40}},
    {text:'(2) 7-4',rect:{x:600,y:200,width:250,height:40}},
  ])
})
