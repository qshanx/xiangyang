import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Controller, Get, Module, Req } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { randomUUID } from 'node:crypto'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp = require('sharp')
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { encrypt } from '../src/common/crypto.util'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { QuestionCoachingService } from '../src/student/question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner, createPrismaWrongQuestionCoachingOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY, PrismaStudentWrongQuestionLegacyMastery, createPrismaLegacyMasteryStore } from '../src/student/student-wrong-question-legacy-mastery'

const database = process.env.NOTEBOOK_TEST_DATABASE_URL
test('collected photo session opens from the actual notebook and keeps its existing transcript', { skip: !database || process.env.PHOTO_COACH_ENTRY_BROWSER !== '1', timeout: 120000 }, async t => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  process.env.JWT_SECRET ||= 'synthetic-coach-entry-secret'
  process.env.ENCRYPTION_KEY ||= 'synthetic-coach-entry-encryption-key'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const requests: any[] = []
  let choiceCard=false
  t.mock.method(Math, 'random', () => choiceCard ? 0.1 : 0.9)
  let holdStream=false, failPractice=false, holdPractice=false, releasePractice:(()=>void)|undefined
  // Only the model HTTP destination is substituted; all application services,
  // ownership checks, persistence and browser calls run unchanged.
  const coach = new StudentWrongQuestionAiAnalysisService(prisma, new AdapterRegistry(), {} as any, { enabled: false, resolve: () => null } as any, async (url, options) => {
    assert.ok(url.startsWith('https://open.bigmodel.cn/'))
    const body = JSON.parse(String(options?.body)); requests.push(body)
    if(body.stream && holdStream)return new Response(new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({choices:[{delta:{content:'正在核对停止测试'}}]})}\n\n`));const abortSignal=options?.signal;abortSignal?.addEventListener('abort',()=>controller.error(abortSignal.reason),{once:true})}}),{headers:{'Content-Type':'text/event-stream'}})
    if(body.stream && body.messages[0].content.includes('一次讲完整道原题')) return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: '## 最终答案\n5\n\n## 完整解题\n2+3=5，逐项相加得到结果。\n\n## 易错点\n把 2+3 写成 4 时漏加了 1。' } }] })}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } })
    if (body.stream) return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: '保留你的推理，请解释第二步。' } }] })}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } })
    if(body.messages[0].content.includes('【错题对话中的自适应练习】')){
      if(failPractice)return new Response('',{status:503})
      if(holdPractice)await new Promise<void>(resolve=>{releasePractice=resolve})
      const context=JSON.parse(body.messages.find((item:any)=>item.role==='user').content)
      const answer=context.intent==='submit_answer'?JSON.parse(body.messages.at(-1).content).studentAnswer:null
      const turn={hintProvided:false,target:'加法',reply:'请继续独立作答。',reason:'检查计算',decision:answer?'explain':'ask',assessment:answer?{verdict:answer==='A'?'correct':'incorrect',quote:answer,feedback:'这次还需要检查计算。'}:null,question:answer?null:{prompt:`合成变式 ${context.practice.rounds.length+1}：3+4=（ ）`,answer:choiceCard?'A':'7',rubric:'3+4=7',questionType:choiceCard?'single_choice':'fill_blank',responseMode:choiceCard?'choice':'open',options:choiceCard?[{label:'A',content:'7'},{label:'B',content:'8'}]:[],multiple:false}}
      return Response.json({choices:[{message:{content:JSON.stringify(turn)}}]})
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify({ reply: '请解释第二步。', transcription: '合成演算过程' }) } }] })
  })
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const common = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma), new WrongQuestionConversationSession(prisma, coach)), coach)
  const legacy = new StudentUploadedWrongQuestionService(prisma, coach, common)
  @Controller('auth') class TestAuthController {
    @Get('me') me(@Req() req: any) { return { id: req.user.id, activeRole: 'student', availableRoles: ['student'], permissions: [] } }
  }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [TestAuthController, StudentUploadedWrongQuestionController, StudentNotebooksController, StudentWrongQuestionBookController, PhotoCoachingController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, { provide: StudentUploadedWrongQuestionService, useValue: legacy },
    { provide: StudentNotebooksService, useValue: notebooks }, { provide: PhotoStudyService, useValue: new PhotoStudyService(prisma, notebooks, createPrismaPhotoCollectionOwner(prisma)) }, { provide: QuestionCoachingService, useValue: common },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(prisma)) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class TestModule {}
  const app = await NestFactory.create(TestModule, { logger: false })
  let vite: ReturnType<typeof spawn> | undefined, browser: any
  try {
    await prisma.aiModel.create({ data: { name: 'synthetic-entry', provider: 'zhipu', modelCode: 'glm-5.3-flash', encryptedApiKey: encrypt('synthetic-only'), connectionStatus: 1, allowStudentSelect: 1, maxTokensLimit: 8192 } })
    const role = await prisma.role.upsert({ where: { name: 'student' }, create: { name: 'student', displayName: '学生' }, update: {} })
    const user = await prisma.user.create({ data: { username: `photo-entry-${Date.now()}`, name: '合成学生', password: 'unused', roles: { create: { roleId: role.id } } } })
    const token = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: user.id, type: 'access', activeRole: 'student', tver: user.tokenVersion })
    app.setGlobalPrefix('api'); await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).status, 200)
    const read = async (path: string) => { const response = await fetch(`${base}/api/student/${path}`, { headers: { Authorization: `Bearer ${token}` } }); assert.equal(response.status, 200); return response.json() as Promise<any> }
    const book = (await read('wrong-question-notebooks'))[0]
    const bank = await prisma.questionBank.create({ data: { name: 'synthetic-private', createdById: user.id } })
    const question = await prisma.question.create({ data: { questionBankId: bank.id, createdById: user.id, title: '合成原题 2+3=?', type: 'short_answer', correctAnswer: '5', content: {} } })
    const wrong = await prisma.wrongQuestion.create({ data: { userId: user.id, questionId: question.id, notebookId: book.id, sourceType: 'student_upload', userAnswer: '4', correctAnswer: '5', correctionStatus: 'pending', stateVersion: 1, errorOccurrenceCount: 1 } })
    const batch = await prisma.photoStudyBatch.create({ data: { userId: user.id, mode: 'collect', targetNotebookId: book.id } })
    const image = await sharp({ create: { width: 80, height: 60, channels: 3, background: 'white' } }).png().toBuffer()
    const savedPage = await prisma.photoStudyPage.create({ data: { batchId: batch.id, uploadKey: 'synthetic-page', order: 0, mimeType: 'image/png', data: image, width: 80, height: 60, sha256: 'synthetic' } })
    const card = { title: question.title, type: 'short_answer', options: [], userAnswer: '4', correctAnswer: '5', analysis: '2+3=5', knowledgePoints: [], stepHints: [], pitfalls: [], variants: [] }
    const candidate = await prisma.photoStudyCandidate.create({ data: { batchId: batch.id, wrongQuestionId: wrong.id, status: 'collected', card, regions: [{ pageId: savedPage.id, rect: { x: 0, y: 0, width: 80, height: 60 } }] } })
    const session = await prisma.photoStudySession.create({ data: { userId: user.id, candidateId: candidate.id, coachingState: { version: 0, phase: 'guide', viewPhase: 'explain', messages: [{ role: 'user', content: '原拍题会话历史' }, { role: 'assistant', content: '请继续你的解释。' }] } } })
    const initial = await read(`wrong-questions/${wrong.id}/coaching`)
    assert.equal(initial.sessionId, session.id); assert.equal(initial.conversation, null); assert.equal(requests.length, 0, 'reading must not generate paid content')
    const vitePort = await new Promise<number>(resolve => { const server = createServer(); server.listen(0, '127.0.0.1', () => { const address = server.address(); server.close(() => resolve(typeof address === 'object' && address ? address.port : 0)) }) })
    const frontendBase = `http://127.0.0.1:${vitePort}`
    vite = spawn('./node_modules/.bin/vite', ['--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], { cwd: '../frontend', env: { ...process.env, VITE_API_PROXY_TARGET: base }, stdio: 'ignore' })
    for (let attempt = 0; attempt < 100; attempt++) { try { if ((await fetch(`${frontendBase}/`)).ok) break } catch {}; await new Promise(resolve => setTimeout(resolve, 200)) }
    const puppeteer = require('../../frontend/node_modules/puppeteer-core')
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 }); page.setDefaultTimeout(8000)
    await page.evaluateOnNewDocument((value: string) => { localStorage.setItem('xy-token', value); localStorage.setItem('xy-role', 'student') }, token)
    await page.goto(`${frontendBase}/student/wrong-book?notebook=${book.id}`)
    await page.waitForSelector('.question-row'); await page.click('.question-row')
    await page.waitForSelector('[data-testid="learn-question"]'); await page.click('[data-testid="learn-question"]')
    await page.waitForFunction(() => location.pathname.includes('/ai-teacher/wrong-question/'))
    await page.waitForSelector('textarea[aria-label="给教练的消息"]')
    assert.ok(await page.evaluate(() => document.body.textContent?.includes('原拍题会话历史')))
    await page.type('textarea[aria-label="给教练的消息"]', '我先计算两数之和')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('.conversation')?.textContent?.includes('保留你的推理'))
    const after = await read(`wrong-questions/${wrong.id}/coaching`)
    assert.equal(after.sessionId, session.id); assert.equal(after.conversation, null)
    assert.equal(after.messages.filter((item: any) => item.content === '我先计算两数之和').length, 1)
    let photoMetrics: Array<{ operation: string; traceId: string; outcome: string; elapsedMs: number; firstContentMs: number | null; details: Record<string, unknown> }> = []
    for (let attempt = 0; attempt < 30; attempt++) {
      photoMetrics = await prisma.$queryRaw<typeof photoMetrics>`SELECT operation, details->>'traceId' AS "traceId", outcome, elapsed_ms AS "elapsedMs", first_content_ms AS "firstContentMs", details FROM ai_call_metrics WHERE (operation IN ('photo_client_chat', 'photo_server_chat') AND details->>'sessionId' = ${session.id}) OR (operation = 'teachback' AND details->>'traceId' IN (SELECT details->>'traceId' FROM ai_call_metrics WHERE operation = 'photo_client_chat' AND details->>'sessionId' = ${session.id}))`
      if (['photo_client_chat', 'photo_server_chat', 'teachback'].every(operation => photoMetrics.some(row => row.operation === operation))) break
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    assert.deepEqual(new Set(photoMetrics.map(row => row.operation)), new Set(['photo_client_chat', 'photo_server_chat', 'teachback']))
    assert.equal(new Set(photoMetrics.map(row => row.traceId)).size, 1, 'browser, server and model share one trace')
    assert.ok(photoMetrics.every(row => row.outcome === 'success' && row.elapsedMs >= 0 && row.firstContentMs !== null && row.firstContentMs >= 0))
    console.log('PHOTO_CHAT_METRICS', JSON.stringify(photoMetrics.map(({ operation, traceId, outcome, elapsedMs, firstContentMs }) => ({ operation, traceId, outcome, elapsedMs, firstContentMs }))))
    assert.ok(photoMetrics.some(row => row.operation === 'photo_client_chat' && typeof row.details.headersMs === 'number'))
    const privateDetails = await prisma.$queryRaw<Array<{ details: unknown }>>`SELECT details FROM ai_call_metrics WHERE details->>'traceId' = ${photoMetrics[0].traceId}`
    assert.doesNotMatch(JSON.stringify(privateDetails), /我先计算两数之和|合成原题|保留你的推理/)
    const duplicate = await fetch(`${base}/api/student/photo-study/sessions/${session.id}/coaching/action/latency`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ traceId: photoMetrics[0].traceId, stage: 'explain', messageKind: 'long_message', outcome: 'success', prepareMs: 0, headersMs: 0, acceptedMs: null, firstContentMs: 0, elapsedMs: 1 }) })
    assert.equal(duplicate.status, 201)
    const invalidLatency = await fetch(`${base}/api/student/photo-study/sessions/${session.id}/coaching/action/latency`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ traceId: randomUUID(), stage: 'explain', messageKind: 'long_message', outcome: 'success', prepareMs: 0, headersMs: 0, acceptedMs: null, firstContentMs: 0, elapsedMs: -1 }) })
    assert.equal(invalidLatency.status, 400)
    await new Promise(resolve => setTimeout(resolve, 100))
    assert.equal((await prisma.$queryRaw<Array<{ count: bigint }>>`SELECT count(*)::bigint AS count FROM ai_call_metrics WHERE operation = 'photo_client_chat' AND details->>'traceId' = ${photoMetrics[0].traceId}`)[0].count, 1n)
    console.log('PHOTO_REPORT_VALIDATION', JSON.stringify({ duplicateStatus: duplicate.status, invalidStatus: invalidLatency.status, duplicateRows: 1 }))
    let failedReports = 0
    const failLatencyReport = (request: any) => {
      if (request.url().endsWith('/coaching/action/latency')) { failedReports++; void request.respond({ status: 503, body: 'synthetic metric outage' }) }
      else void request.continue()
    }
    await page.setRequestInterception(true); page.on('request', failLatencyReport)
    await page.type('textarea[aria-label="给教练的消息"]', '埋点失败仍完成回复'); await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('.conversation')?.textContent?.includes('埋点失败仍完成回复') && !Array.from(document.querySelectorAll('.composer button')).some(button => button.textContent?.trim() === '停止'))
    for (let attempt = 0; attempt < 20 && !failedReports; attempt++) await new Promise(resolve => setTimeout(resolve, 100))
    assert.equal(failedReports, 1)
    const afterMetricFailure = await read(`wrong-questions/${wrong.id}/coaching`)
    const savedTurn = afterMetricFailure.messages.findIndex((item: any) => item.content === '埋点失败仍完成回复')
    assert.ok(savedTurn >= 0)
    assert.equal(afterMetricFailure.messages[savedTurn + 1]?.role, 'assistant')
    assert.match(afterMetricFailure.messages[savedTurn + 1].content, /保留你的推理/)
    page.off('request', failLatencyReport); await page.setRequestInterception(false)
    await page.reload(); await page.waitForSelector('textarea[aria-label="给教练的消息"]')
    assert.ok(await page.evaluate(() => document.body.textContent?.includes('我先计算两数之和')))
    // Other actual notebook sources must retain their own protocol as well.
    for (const source of ['exercise', 'legacy-upload', 'collected-without-session']) {
      let targetId:number
      if(source === 'legacy-upload') {
        const form=new FormData();form.set('mode','conversation');form.set('requestId','photo-entry-legacy');form.set('userAnswer','');form.set('file',new Blob([Uint8Array.from(image)],{type:'image/png'}),'synthetic.png')
        const response=await fetch(`${base}/api/student/wrong-question-uploads`,{method:'POST',headers:{Authorization:`Bearer ${token}`},body:form})
        assert.equal(response.status,201);targetId=(await response.json() as any).wrongQuestionId
      } else {
        const sourceQuestion=await prisma.question.create({data:{questionBankId:bank.id,createdById:user.id,title:question.title,type:'short_answer',correctAnswer:'5',content:{}}})
        const row=await prisma.wrongQuestion.create({data:{userId:user.id,questionId:sourceQuestion.id,notebookId:book.id,sourceType:source==='exercise'?'quiz':'student_upload',userAnswer:'4',correctAnswer:'5',correctionStatus:'pending',stateVersion:1,errorOccurrenceCount:1,uploadCoachCard:card}})
        targetId=row.id
        if(source==='collected-without-session')await prisma.photoStudyCandidate.create({data:{batchId:batch.id,wrongQuestionId:targetId,status:'collected',card,regions:[{pageId:savedPage.id,rect:{x:0,y:0,width:80,height:60}}]}})
      }
      await page.goto(`${frontendBase}/student/wrong-book?detail=${targetId}`)
      await page.waitForSelector('[data-testid="learn-question"]');await page.click('[data-testid="learn-question"]')
      await page.waitForSelector('textarea[aria-label="给教练的消息"]')
      await page.waitForFunction(()=>!Array.from(document.querySelectorAll('.composer button')).some(button=>button.textContent?.trim()==='停止'))
      const message=`${source}：我先计算两数之和`
      await page.type('textarea[aria-label="给教练的消息"]',message);await page.keyboard.press('Enter')
      await page.waitForFunction((text:string)=>document.querySelector('.conversation')?.textContent?.includes(text),{},message)
      await page.waitForFunction(()=>!Array.from(document.querySelectorAll('.composer button')).some(button=>button.textContent?.trim()==='停止'))
      const saved=await read(`wrong-questions/${targetId}/coaching`)
      assert.equal(saved.wrongQuestionId,targetId);assert.ok(saved.conversation)
      assert.equal(saved.conversation.messages.filter((item:any)=>item.role==='user'&&item.content===message).length,1,source)
    }
    // A committed image whose response is lost must survive refresh with the
    // exact original receipt, not become a second upload/conversation.
    await page.setViewport({width:390,height:844})
    const coachUrl=`${frontendBase}/student/ai-teacher/wrong-question/${wrong.id}?returnTo=${encodeURIComponent(`/student/wrong-book?notebook=${book.id}&detail=${wrong.id}`)}`
    await page.goto(coachUrl);await page.waitForSelector('textarea[aria-label="给教练的消息"]')
    await page.evaluate((bytes:number[])=>{
      const transfer=new DataTransfer();transfer.items.add(new File([new Uint8Array(bytes)],'steps.png',{type:'image/png'}))
      const input=document.querySelector('input[type="file"]') as HTMLInputElement
      input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))
    },Array.from(image))
    await page.type('textarea[aria-label="给教练的消息"]','这是我的演算图片')
    const cdp=await page.createCDPSession()
    await cdp.send('Fetch.enable',{patterns:[{urlPattern:'*coaching/image',requestStage:'Response'}]})
    cdp.once('Fetch.requestPaused',async(event:any)=>{await cdp.send('Fetch.failRequest',{requestId:event.requestId,errorReason:'Failed'});await cdp.send('Fetch.disable')})
    await page.click('.photo-session-coach button[type="submit"]');await page.waitForSelector('[role="alert"]')
    await page.reload();await page.waitForSelector('textarea[aria-label="给教练的消息"]')
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(button=>button.textContent==='重试原请求'))
    await page.evaluate(()=>Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(button=>button.textContent==='重试原请求')!.click())
    await page.waitForFunction(()=>!document.querySelector('[role="alert"]'))
    const imageSaved=await read(`wrong-questions/${wrong.id}/coaching`)
    assert.equal(imageSaved.messages.filter((item:any)=>item.content.includes('这是我的演算图片')).length,1)
    assert.equal(imageSaved.sessionId,session.id)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    await cdp.detach()
    const clickText=async(text:string)=>{await page.waitForFunction((label:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>('button')).some(button=>(button.textContent?.trim()===label || button.closest('.phase-steps') && button.textContent?.trim().endsWith(label))&&!button.disabled),{},text);await page.evaluate((label:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(button=>button.textContent?.trim()===label || button.closest('.phase-steps') && button.textContent?.trim().endsWith(label))!.click(),text)}
    const idle=()=>page.waitForFunction(()=>!Array.from(document.querySelectorAll('.composer button')).some(button=>button.textContent?.trim()==='停止'))
    await clickText('变式练习');await page.waitForSelector('[aria-label="练习题卡"]');await idle()
    assert.equal((await read(`wrong-questions/${wrong.id}/coaching`)).viewPhase,'practice')
    await page.type('textarea[aria-label="给教练的消息"]','这道题哪里需要检查？');await page.keyboard.press('Enter');await idle()
    const practiceChat = await read(`wrong-questions/${wrong.id}/coaching`)
    assert.ok(practiceChat.messages.some((item:any)=>item.content==='这道题哪里需要检查？'))
    let practiceMetrics: Array<{ operation:string; traceId:string; streaming:boolean; outcome:string; elapsedMs:number; firstContentMs:number|null; details:Record<string,unknown> }> = []
    for(let attempt=0;attempt<30;attempt++) {
      practiceMetrics=await prisma.$queryRaw<typeof practiceMetrics>`SELECT operation, details->>'traceId' AS "traceId", streaming, outcome, elapsed_ms AS "elapsedMs", first_content_ms AS "firstContentMs", details FROM ai_call_metrics WHERE operation IN ('photo_client_chat','photo_server_chat','dialogue_practice') AND details->>'traceId'=(SELECT details->>'traceId' FROM ai_call_metrics WHERE operation='photo_client_chat' AND streaming=false AND details->>'sessionId'=${session.id} ORDER BY id DESC LIMIT 1)`
      if(['photo_client_chat','photo_server_chat','dialogue_practice'].every(operation=>practiceMetrics.some(row=>row.operation===operation)))break
      await new Promise(resolve=>setTimeout(resolve,100))
    }
    assert.deepEqual(new Set(practiceMetrics.map(row=>row.operation)),new Set(['photo_client_chat','photo_server_chat','dialogue_practice']))
    assert.equal(new Set(practiceMetrics.map(row=>row.traceId)).size,1)
    assert.ok(practiceMetrics.every(row=>!row.streaming&&row.outcome==='success'&&row.elapsedMs>=0))
    assert.ok(practiceMetrics.filter(row=>row.operation!=='dialogue_practice').every(row=>row.firstContentMs!==null))
    const practiceClient = practiceMetrics.find(row=>row.operation==='photo_client_chat')!
    assert.equal(typeof practiceClient.details.headersMs,'number')
    assert.ok((practiceClient.details.headersMs as number) >= 0 && (practiceClient.details.headersMs as number) <= practiceClient.firstContentMs!)
    console.log('PHOTO_PRACTICE_METRICS',JSON.stringify(practiceMetrics.map(({operation,traceId,streaming,outcome,elapsedMs,firstContentMs,details})=>({operation,traceId,streaming,outcome,elapsedMs,firstContentMs,headersMs:details.headersMs ?? null}))))
    holdPractice=true
    await page.type('textarea[aria-label="给教练的消息"]','停止中的练习追问');await page.keyboard.press('Enter')
    for(let attempt=0;attempt<30&&!releasePractice;attempt++)await new Promise(resolve=>setTimeout(resolve,100))
    assert.ok(releasePractice,'练习模型必须已接收请求')
    await clickText('停止')
    assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',(input:HTMLTextAreaElement)=>input.value),'停止中的练习追问')
    holdPractice=false;releasePractice();releasePractice=undefined
    let stoppedPractice: Array<{ operation:string; outcome:string; traceId:string }> = []
    for(let attempt=0;attempt<30;attempt++){
      stoppedPractice=await prisma.$queryRaw<typeof stoppedPractice>`SELECT operation, outcome, details->>'traceId' AS "traceId" FROM ai_call_metrics WHERE operation IN ('photo_client_chat','photo_server_chat','dialogue_practice') AND details->>'traceId'=(SELECT details->>'traceId' FROM ai_call_metrics WHERE operation='photo_client_chat' AND streaming=false AND outcome='cancelled' AND details->>'sessionId'=${session.id} ORDER BY id DESC LIMIT 1)`
      if(['photo_client_chat','photo_server_chat','dialogue_practice'].every(operation=>stoppedPractice.some(row=>row.operation===operation)))break
      await new Promise(resolve=>setTimeout(resolve,100))
    }
    assert.deepEqual(Object.fromEntries(stoppedPractice.map(row=>[row.operation,row.outcome])),{photo_client_chat:'cancelled',photo_server_chat:'success',dialogue_practice:'success'})
    assert.equal(new Set(stoppedPractice.map(row=>row.traceId)).size,1)
    console.log('PHOTO_PRACTICE_STOP_METRICS',JSON.stringify(stoppedPractice))
    await clickText('同步进度')
    await page.waitForFunction(()=>!(document.querySelector('textarea[aria-label="给教练的消息"]') as HTMLTextAreaElement)?.readOnly)
    assert.equal((await read(`wrong-questions/${wrong.id}/coaching`)).messages.filter((item:any)=>item.content==='停止中的练习追问').length,1)
    await page.type('.question-card input[aria-label="题卡答案"]','8')
    await page.reload();await page.waitForSelector('.question-card input[aria-label="题卡答案"]');await idle()
    assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]',(input:HTMLTextAreaElement)=>input.value),'8')
    await clickText('提交答案');await idle()
    const savedFill=await read(`wrong-questions/${wrong.id}/coaching`)
    assert.equal(savedFill.dialoguePractice.rounds[0].responses[0].answer,'8')
    await page.reload();await page.waitForSelector('.question-card input[aria-label="题卡答案"]:disabled');await idle()
    assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]',(input:HTMLTextAreaElement)=>input.value),'8')
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(button=>button.textContent?.trim()==='继续练习'&&!button.disabled))
    await clickText('继续练习');await idle()
    await page.waitForFunction(()=>document.querySelectorAll('[aria-label="练习题卡"]').length===2)
    await clickText('暂停');await idle();await clickText('继续练习');await idle()
    assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('button')).some(button=>button.textContent?.trim()==='反思回顾')),false,'错题辅导沿主干三阶段，不恢复强制反思')
    const incomplete=await read(`wrong-questions/${wrong.id}/coaching`)
    assert.equal(incomplete.canComplete,false,'错答不能解锁完成本题')
    await page.click('[aria-label="返回错题本"]');await page.waitForFunction(()=>location.pathname==='/student/wrong-book')
    assert.equal(new URL(page.url()).searchParams.get('notebook'),String(book.id));assert.equal(new URL(page.url()).searchParams.get('detail'),String(wrong.id))
    // A second tab advances the version; sync must unlock the unchanged draft.
    await page.goto(coachUrl);await page.waitForSelector('textarea[aria-label="给教练的消息"]')
    const beforeConcurrent=await read(`wrong-questions/${wrong.id}/coaching`)
    const concurrent=await fetch(`${base}/api/student/photo-study/sessions/${session.id}/coaching/action`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({action:'navigate',viewPhase:'guide',message:'',version:beforeConcurrent.version,requestId:'other-tab-stage'})})
    assert.equal(concurrent.status,201)
    await page.type('textarea[aria-label="给教练的消息"]','并发后保留的草稿')
    await page.keyboard.press('Enter');await page.waitForSelector('[role="alert"]')
    await clickText('同步进度')
    await page.waitForFunction(()=>!(document.querySelector('textarea[aria-label="给教练的消息"]') as HTMLTextAreaElement)?.readOnly)
    assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',(input:HTMLTextAreaElement)=>input.value),'并发后保留的草稿')
    await page.click('.photo-session-coach button[type="submit"]');await idle()
    assert.equal((await read(`wrong-questions/${wrong.id}/coaching`)).messages.filter((item:any)=>item.content==='并发后保留的草稿').length,1)
    holdStream=true
    await page.type('textarea[aria-label="给教练的消息"]','停止后恢复的消息');await page.keyboard.press('Enter')
    await page.waitForFunction(()=>document.body.textContent?.includes('正在核对停止测试'))
    await clickText('停止');holdStream=false
    let stoppedMetrics: Array<{ operation: string; outcome: string; traceId: string }> = []
    for (let attempt = 0; attempt < 30; attempt++) {
      stoppedMetrics = await prisma.$queryRaw<typeof stoppedMetrics>`SELECT operation, outcome, details->>'traceId' AS "traceId" FROM ai_call_metrics WHERE operation IN ('photo_client_chat', 'photo_server_chat', 'guidance') AND details->>'traceId' = (SELECT details->>'traceId' FROM ai_call_metrics WHERE operation = 'photo_client_chat' AND outcome = 'cancelled' AND details->>'sessionId' = ${session.id} ORDER BY id DESC LIMIT 1)`
      if (['photo_client_chat', 'photo_server_chat', 'guidance'].every(operation => stoppedMetrics.some(row => row.operation === operation))) break
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    assert.deepEqual(new Set(stoppedMetrics.map(row => row.operation)), new Set(['photo_client_chat', 'photo_server_chat', 'guidance']))
    assert.equal(new Set(stoppedMetrics.map(row => row.traceId)).size, 1)
    assert.ok(stoppedMetrics.every(row => row.outcome === 'cancelled'), JSON.stringify(stoppedMetrics))
    console.log('PHOTO_STOP_METRICS',JSON.stringify(stoppedMetrics))
    assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',(input:HTMLTextAreaElement)=>input.value),'停止后恢复的消息')
    await page.reload();await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(button=>button.textContent==='重试原请求'))
    await clickText('重试原请求');await idle()
    assert.equal((await read(`wrong-questions/${wrong.id}/coaching`)).messages.filter((item:any)=>item.content==='停止后恢复的消息').length,1)
    await page.click('aside summary');await page.waitForFunction(()=>Array.from(document.querySelectorAll<HTMLImageElement>('aside img')).some(image=>image.naturalWidth>0))
    const evidence=await mkdtemp(join(tmpdir(),'photo-coach-entry-'))
    await page.screenshot({path:join(evidence,'mobile.png'),fullPage:true})
    await page.setViewport({width:1440,height:900});await page.reload();await page.waitForSelector('.photo-session-coach')
    await page.screenshot({path:join(evidence,'desktop.png'),fullPage:true});console.log(`Browser evidence: ${evidence}`)
    const other=await prisma.user.create({data:{username:`other-${Date.now()}`,name:'另一位合成学生',password:'unused',roles:{create:{roleId:role.id}}}})
    const otherToken=new JwtService({secret:process.env.JWT_SECRET}).sign({sub:other.id,type:'access',activeRole:'student',tver:other.tokenVersion})
    const imageId=imageSaved.messages.find((item:any)=>item.imageId).imageId
    for(const path of [`wrong-questions/${wrong.id}/coaching`,`wrong-questions/${wrong.id}/source-image`,`wrong-questions/${wrong.id}/coaching/images/${imageId}`,`photo-study/sessions/${session.id}/coaching`,`photo-study/sessions/${session.id}/coaching/history`,`photo-study/sessions/${session.id}/source-image`,`photo-study/sessions/${session.id}/coaching/images/${imageId}`]){
      const response=await fetch(`${base}/api/student/${path}`,{headers:{Authorization:`Bearer ${otherToken}`}});assert.equal(response.status,404,path)
    }
    const foreignLatency = await fetch(`${base}/api/student/photo-study/sessions/${session.id}/coaching/action/latency`, { method: 'POST', headers: { Authorization: `Bearer ${otherToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ traceId: randomUUID(), stage: 'guide', messageKind: 'other', outcome: 'success', prepareMs: 0, headersMs: 0, acceptedMs: null, firstContentMs: null, elapsedMs: 1 }) })
    assert.equal(foreignLatency.status, 404)
    console.log('PHOTO_FOREIGN_REPORT',JSON.stringify({status:foreignLatency.status}))
    const foreignCandidate=await fetch(`${base}/api/student/photo-study/candidates/${candidate.id}/teacher`,{method:'POST',headers:{Authorization:`Bearer ${otherToken}`,'Content-Type':'application/json'},body:JSON.stringify({requestId:'foreign-candidate'})});assert.equal(foreignCandidate.status,404)
    const bookAfter=await read('wrong-questions')
    assert.equal(bookAfter.find((item:any)=>item.id===wrong.id).resolved,false,'browsing steps and wrong answers must not manufacture a passed correction')
    await page.evaluate(()=>{
      const transfer=new DataTransfer();transfer.items.add(new File(['not an image'],'invalid.png',{type:'image/png'}))
      const input=document.querySelector('input[type="file"]') as HTMLInputElement;input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))
    })
    await page.type('textarea[aria-label="给教练的消息"]','无效图片的说明应保留')
    await page.waitForSelector('[role="alert"]')
    assert.equal(await page.$eval('.photo-session-coach button[type="submit"]',(button:HTMLButtonElement)=>button.disabled),true,'损坏图在端侧优化明确拒绝，不发送文字替代')
    await clickText('移除')
    assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',(input:HTMLTextAreaElement)=>input.value),'无效图片的说明应保留')
    await clickText('变式练习');await idle()
    await page.$eval('textarea[aria-label="给教练的消息"]',(input:HTMLTextAreaElement)=>{input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))})
    await page.waitForSelector('.question-card:last-of-type [aria-label="题卡答案"]:not(:disabled)')
    await page.$eval('.question-card:last-of-type [aria-label="题卡答案"]',(input:HTMLInputElement)=>{input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))})
    await page.type('.question-card:last-of-type [aria-label="题卡答案"]','模型失败时的未评估答案')
    failPractice=true;await clickText('提交答案');await page.waitForSelector('[role="alert"]');await idle()
    await clickText('同步进度');await page.waitForFunction(()=>document.body.textContent?.includes('上次练习尚未完成'))
    await clickText('暂停练习')
    await page.waitForFunction(()=>!(document.querySelector('textarea[aria-label="给教练的消息"]') as HTMLTextAreaElement)?.readOnly)
    const paused=await read(`wrong-questions/${wrong.id}/coaching`)
    assert.equal(paused.dialoguePending,undefined);assert.equal(paused.dialoguePractice.status,'paused')
    assert.equal(paused.dialoguePractice.draftAnswer,'模型失败时的未评估答案')
    assert.equal(paused.dialoguePractice.rounds.at(-1).responses.length,0)
    assert.equal(paused.messages.filter((item:any)=>item.content==='模型失败时的未评估答案').length,1)
    await clickText('学习地图');await idle()
    assert.equal((await read(`wrong-questions/${wrong.id}/coaching`)).viewPhase,'guide')
    failPractice=false
    const startMap = await page.$('.learning-map button:not(:disabled)')
    if (startMap) await startMap.click()
    await page.waitForFunction(() => document.querySelector('.learning-map')?.textContent?.includes('2+3=5'))
    let mapMetrics: Array<{ operation: string; traceId: string; outcome: string; elapsedMs: number; firstContentMs: number | null; details: Record<string, unknown> }> = []
    for (let attempt = 0; attempt < 30; attempt++) {
      mapMetrics = await prisma.$queryRaw<typeof mapMetrics>`SELECT operation, details->>'traceId' AS "traceId", outcome, elapsed_ms AS "elapsedMs", first_content_ms AS "firstContentMs", details FROM ai_call_metrics WHERE operation IN ('photo_client_map', 'photo_server_map', 'learning_map') AND details->>'traceId' = (SELECT details->>'traceId' FROM ai_call_metrics WHERE operation = 'photo_client_map' AND details->>'sessionId' = ${session.id} ORDER BY id DESC LIMIT 1)`
      if (['photo_client_map', 'photo_server_map', 'learning_map'].every(operation => mapMetrics.some(row => row.operation === operation))) break
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    assert.deepEqual(new Set(mapMetrics.map(row => row.operation)), new Set(['photo_client_map', 'photo_server_map', 'learning_map']))
    assert.equal(new Set(mapMetrics.map(row => row.traceId)).size, 1)
    assert.ok(mapMetrics.every(row => row.outcome === 'success' && row.elapsedMs >= 0 && row.firstContentMs !== null && row.firstContentMs >= 0))
    console.log('PHOTO_MAP_METRICS', JSON.stringify(mapMetrics.map(({ operation, traceId, outcome, elapsedMs, firstContentMs }) => ({ operation, traceId, outcome, elapsedMs, firstContentMs }))))
    assert.ok(mapMetrics.some(row => row.operation === 'photo_client_map' && typeof row.details.headersMs === 'number'))
    const mapState: any = structuredClone((await prisma.photoStudySession.findUniqueOrThrow({ where: { id: session.id } })).coachingState)
    delete mapState.learningMap
    mapState.version++
    await prisma.photoStudySession.update({ where: { id: session.id }, data: { coachingState: mapState, revision: { increment: 1 } } })
    let failedMapReports = 0
    const failMapLatency = (request: any) => {
      if (request.url().endsWith('/coaching/map/latency')) { failedMapReports++; void request.respond({ status: 503, body: 'synthetic metric outage' }) }
      else void request.continue()
    }
    await page.setRequestInterception(true); page.on('request', failMapLatency)
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.learning-map')?.textContent?.includes('2+3=5'))
    for (let attempt = 0; attempt < 20 && !failedMapReports; attempt++) await new Promise(resolve => setTimeout(resolve, 100))
    assert.equal(failedMapReports, 1)
    assert.match((await read(`wrong-questions/${wrong.id}/coaching`)).learningMap.content, /2\+3=5/)
    page.off('request', failMapLatency); await page.setRequestInterception(false)
    // The same collected-photo owner must persist clickable choice cards as well.
    choiceCard=true
    await clickText('变式练习');await idle()
    if((await read(`wrong-questions/${wrong.id}/coaching`)).dialoguePractice.status==='paused'){await clickText('继续练习');await idle()}
    await clickText('再练一道');await idle()
    await page.waitForSelector('.question-card:last-of-type input[type="radio"]')
    await page.click('.question-card:last-of-type input[type="radio"]')
    await page.reload();await page.waitForSelector('.question-card:last-of-type input:checked');await idle()
    await page.$eval('.question-card:last-of-type button.primary',(button:HTMLButtonElement)=>button.click());await idle()
    const savedChoice=await read(`wrong-questions/${wrong.id}/coaching`)
    assert.equal(savedChoice.dialoguePractice.rounds.at(-1).responses[0].answer,'A')
    await page.reload();await page.waitForSelector('.question-card:last-of-type fieldset:disabled input:checked')
    console.log('PHOTO_CARD_PERSISTENCE',JSON.stringify({fill:savedFill.dialoguePractice.rounds[0].responses[0].answer,choice:savedChoice.dialoguePractice.rounds.at(-1).responses[0].answer,owner:savedChoice.sessionId===session.id}))
    assert.equal(savedChoice.canComplete,true)
    await clickText('完成本题');await page.waitForFunction(()=>location.pathname==='/student/wrong-book')
    await page.waitForSelector('.coaching-completion-feedback')
    const completionFeedback=await page.$eval('.coaching-completion-feedback',(element:Element)=>element.textContent||'')
    assert.match(completionFeedback,/做得好/);assert.match(completionFeedback,/下次/);assert.doesNotMatch(completionFeedback,/已经掌握|长期掌握/)
    const completed=await read(`wrong-questions/${wrong.id}/coaching`)
    assert.ok(completed.completion);assert.equal(completed.sessionId,session.id)
    assert.equal((await read('wrong-questions')).find((item:any)=>item.id===wrong.id).resolved,false,'本次辅导结束不写正式订正')
    await page.goto(coachUrl);await page.waitForSelector('.coaching-completed')
    assert.ok((await read(`wrong-questions/${wrong.id}/coaching`)).completion,'重进保留本次辅导完成事实')
    await page.type('textarea[aria-label="给教练的消息"]','退出时的私有草稿')
    await page.evaluate("(async()=>{const auth=await import('/src/modules/auth-session.ts');localStorage.removeItem('xy-token');auth.invalidateSessionEpoch()})()")
    assert.equal(await page.evaluate((id:string)=>sessionStorage.getItem(`photo-coach-draft:${id}`),session.id),null)
    assert.equal(await page.$('.photo-session-coach textarea'),null)
  } finally {
    if (browser) await browser.close()
    if (vite && vite.exitCode === null) { vite.kill('SIGTERM'); await new Promise(resolve => vite!.once('exit', resolve)) }
    await app.close(); await prisma.$disconnect()
  }
})
