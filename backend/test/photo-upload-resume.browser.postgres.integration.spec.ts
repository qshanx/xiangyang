import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { Controller, Get, Module, Req } from '@nestjs/common'
import { APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import express = require('express')
import sharp = require('sharp')
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner, createPrismaWrongQuestionCoachingOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY, PrismaStudentWrongQuestionLegacyMastery, createPrismaLegacyMasteryStore } from '../src/student/student-wrong-question-legacy-mastery'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'
import { QuestionCoachingService } from '../src/student/question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoReferenceService } from '../src/student/photo-study/photo-reference.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { PhotoPageAgentService } from '../src/student/photo-study/photo-page-agent.service'
import { photoSse, syntheticPhotoModel, syntheticPhotoProbeFetcher } from './fixtures/photo-agent-official'

const database = process.env.PHOTO_AGENT_BROWSER_DATABASE_URL
test('#1000 real desktop upload history, study, recording, replay and ownership', { skip: !database, timeout: 240_000 }, async t => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  assert.match(new URL(database!).pathname, /test/)
  process.env.JWT_SECRET ||= 'synthetic-photo-agent-browser-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const temporary = await mkdtemp(join(tmpdir(), 'photo-page-agent-browser-'))
  const evidence = process.env.PHOTO_UPLOAD_RESUME_EVIDENCE || (process.env.CORE_CI_ARTIFACTS ? join(process.env.CORE_CI_ARTIFACTS, 'photo-page-agent') : temporary)
  await mkdir(evidence, { recursive: true })
  const synthetic = syntheticPhotoModel(), adapters = new AdapterRegistry(), probe = syntheticPhotoProbeFetcher()
  let pageCalls = 0
  // The only synthetic dependency is the remote model HTTP response. Its official
  // adapter, administrator capability probe and Agent Runner remain real.
  const fetcher: typeof probe.fetcher = async (destination, options) => {
    const body = JSON.parse(String(options?.body))
    if (body.tools?.some((tool: any) => tool.function.name === 'agent_probe_echo')) return probe.fetcher(destination, options)
    if (!body.tools?.some((tool: any) => tool.function.name === 'propose_page_questions')) {
      // The existing coach opens its guide automatically. Keep that external
      // model reply synthetic while exercising its real controller and store.
      const content = '请先对照左侧原题图片核对当前题和原作答，再逐步计算。'
      return body.stream ? photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }]) : Response.json({ model: 'deepseek-flash-reported', choices: [{ message: { content }, finish_reason: 'stop' }] })
    }
    pageCalls++
    const questions = [1,2,3].map(n=>({questionKey:'q'+n,questionNo:String(n),card:{title:'收录样本第 '+n+' 题：计算 '+n+'+1。',type:'fill_blank',subject:'数学',options:[],userAnswer:n===1?'':String(n+2)},assessment:{verdict:n===1?'pending':'wrong',correctAnswer:String(n+1),analysis:n+' 加 1 得 '+(n+1)+'。'},answerStatus:n===1?'blank':'readable',complete:true,missing:[]}))
    return photoSse([{model:'deepseek-flash-reported',choices:[{index:0,delta:{tool_calls:[{index:0,id:'batch-'+pageCalls,type:'function',function:{name:'propose_page_questions',arguments:JSON.stringify({questions})}}]},finish_reason:'tool_calls'}]}])
  }

  const ai = new StudentWrongQuestionAiAnalysisService(prisma, adapters, {} as any, ChatGatewayRouting.disabled(), fetcher)
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const owner = createPrismaPhotoCollectionOwner(prisma), refs = new PhotoReferenceService(prisma, ai)
  const common = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma), new WrongQuestionConversationSession(prisma, ai)), ai)
  const uploads = new StudentUploadedWrongQuestionService(prisma, ai, common)
  const photos = new PhotoStudyService(prisma, notebooks, owner, uploads, refs)
  @Controller('auth') class FixtureAuth {
    @Get('me') me(@Req() req: any) { return { id: req.user.id, activeRole: req.user.activeRole, availableRoles: req.user.roles, roles: req.user.roles, permissions: [] } }
  }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [FixtureAuth, PhotoStudyController, PhotoCoachingController, StudentNotebooksController, StudentWrongQuestionBookController, StudentUploadedWrongQuestionController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, { provide: QuestionCoachingService, useValue: common }, { provide: PhotoStudyService, useValue: photos }, { provide: StudentNotebooksService, useValue: notebooks },
    { provide: PhotoRecognitionService, useValue: new PhotoRecognitionService(prisma, ai, photos, refs) },
    { provide: PhotoCollectionService, useValue: new PhotoCollectionService(prisma, ai, owner, refs) },
    { provide: PhotoPageAgentService, useValue: new PhotoPageAgentService(prisma, ai, photos, refs) },
    { provide: StudentUploadedWrongQuestionService, useValue: uploads },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(prisma)) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard }, { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  let browser: any, page: any, recorder: { stop(): Promise<void> } | undefined
  try {
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    const user = await prisma.user.create({ data: { username: `photo-browser-${randomUUID()}`, password: 'synthetic-unused', name: '拍题合成学生', roles: { create: { roleId: role.id } } } })
    const outsider = await prisma.user.create({ data: { username: `outsider-${randomUUID()}`, password: 'synthetic-unused', name: '另一位合成学生', roles: { create: { roleId: role.id } } } })
    const outsiderToken = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: outsider.id, username: outsider.username, type: 'access', activeRole: 'student', tver: outsider.tokenVersion })
    const model = await prisma.aiModel.create({ data: { name: `photo-browser-model-${randomUUID()}`, provider: synthetic.provider, modelCode: synthetic.modelCode, encryptedApiKey: synthetic.encryptedApiKey, maxTokensLimit: 8192, timeoutMs: 45000, connectionStatus: 1, isDefault: 1, allowStudentSelect: 1, sortOrder: -2_000_000_000 } })
    const modelOwner = new AiModelsService(prisma, adapters, undefined, undefined, fetcher)
    assert.equal((await modelOwner.testAgentCapability(model.id, true, user.id, '127.0.0.1', 'photo')).success, true)
    const token = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: user.id, username: user.username, type: 'access', activeRole: 'student', tver: user.tokenVersion })
    const dist = resolve(__dirname, '../../frontend/dist')
    await access(join(dist, 'index.html'))
    app.use(express.static(dist))
    app.use((req: express.Request, res: express.Response, next: express.NextFunction) => req.path.startsWith('/api/') ? next() : res.sendFile(join(dist, 'index.html')))
    app.setGlobalPrefix('api'); await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const request = (path: string, method = 'GET', body?: unknown, actor = token) => fetch(`${base}/api/student/${path}`, { method, headers: { Authorization: `Bearer ${actor}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) })
    const call = async (path: string, method = 'GET', body?: unknown) => { const response = await request(path, method, body); assert.ok(response.ok, `${path}: ${response.status} ${await response.clone().text()}`); return (await response.json() as any).data }
    const puppeteer = require('../../frontend/node_modules/puppeteer-core')
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    page = await browser.newPage(); page.setDefaultTimeout(12_000)
    page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
    await page.evaluateOnNewDocument((value: string, origin: string) => {
      if (window !== window.top || location.origin !== origin) return
      localStorage.setItem('xy-token', value); localStorage.setItem('xy-role', 'student')
    }, token, new URL(base).origin)
    await page.setViewport({ width: 1440, height: 900 })
    const notebook = await call('wrong-question-notebooks', 'POST', { name: '桌面端验收错题本' })
    const report: Record<string, unknown> = {}
    const receipts: Array<{path: string; method: string; status: number; requestId?: string}> = []
    page.on('response', response => {
      const endpoint = new URL(response.url()).pathname
      if (!endpoint.startsWith('/api/student/photo-study/')) return
      const wire = response.request()
      const value = /\/(record|teacher)$/.test(endpoint) ? JSON.parse(wire.postData() || '{}') : {}
      receipts.push({path: endpoint, method: wire.method(), status: response.status(), requestId: value.requestId})
    })
    const shot = async (name: string) => page.screenshot({path:join(evidence,name+'.png')})
    const save = async () => {
      await writeFile(join(evidence,'result.json'),JSON.stringify(report,null,2))
      await writeFile(join(evidence,'http.json'),JSON.stringify(receipts,null,2))
    }
    const visible = (sel: string) => page.waitForSelector(sel,{visible:true})
    const click = async (sel: string) => (await visible(sel)).click()
    const until = async (fn: () => Promise<any>, reason: string) => {
      for(let i=0;i<100;i++){const value=await fn();if(value)return value;await new Promise(r=>setTimeout(r,90))}
      throw new Error(reason)
    }
    const current = () => new URL(page.url())
    const batchView = (id: string) => call('photo-study/batches/'+id)
    const allBooks = base+'/student/wrong-book'
    const targetBookUrl = allBooks+'?notebook='+notebook.id
    const initialWrong = await prisma.wrongQuestion.count({where:{userId:user.id}})
    const sourceHistory = async () => {
      await click('.header-actions .capture-action.upload')
      await visible('.photo-header .source-history-toggle:not(:disabled)')
      if(await page.$eval('.photo-header .source-history-toggle',el=>el.getAttribute('aria-expanded'))!=='true') await click('.photo-header .source-history-toggle')
      await visible('#upload-source-list .source-group')
      return page.$$eval('#upload-source-list .source-group',els=>els.map(el=>({name:el.querySelector('strong')?.textContent?.trim(),summary:el.querySelector('span')?.textContent?.trim(),mode:el.querySelector('small')?.textContent?.trim()})))
    }
    const openSource = async (label: string) => {
      const button = await page.evaluateHandle(label=>[...document.querySelectorAll('#upload-source-list .source-group')].find(el=>el.querySelector('small')?.textContent.trim()===label),label)
      assert.ok(button.asElement(),label);await button.asElement()!.click()
      await visible('.desktop-record')
    }
    const uploadThreeQuestionPage = async (sampleName: string) => {
      const path = join(temporary,sampleName+'.png')
      const svg = '<svg width="500" height="600" xmlns="http://www.w3.org/2000/svg"><rect width="500" height="600" fill="white"/><g font-family="sans-serif" font-size="34"><text x="60" y="110">1. 1+1 =</text><text x="60" y="270">2. 2+1 = 4</text><text x="60" y="430">3. 3+1 = 5</text></g></svg>'
      await sharp(Buffer.from(svg)).png().toFile(path)
      await (await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')).uploadFile(path)
      return until(async()=>{const id=current().searchParams.get('batch');if(!id)return;const b=await batchView(id);return b.candidates.length===3&&b.pages[0].agent?.status==='ready'&&b},'current public upload did not reach 3 settled candidates')
    }
    const coaching = (sid: string) => call('photo-study/sessions/'+sid+'/coaching')
    try {
      await page.goto(targetBookUrl,{waitUntil:'domcontentloaded'})
      await page.waitForFunction(name=>document.querySelector('.notebook-picker')?.textContent.includes(name),{},notebook.name)
      await click('.header-actions .capture-action.upload')
      await visible('.capture-intent')
      await click('.capture-intent button:nth-child(2)')
      await page.waitForFunction(()=>document.querySelector('.capture-intent button:nth-child(2)')?.getAttribute('aria-pressed')==='true')
      const collection=await uploadThreeQuestionPage('collection-3')
      const collectionId=collection.id
      assert.equal(collection.mode,'collect');assert.equal(collection.contractVersion,3);assert.equal(collection.targetNotebookId,notebook.id)
      const [one,two,three]=collection.candidates
      await click('.desktop-record nav button:nth-child(1)')
      const firstWrite=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/'+one.id+'/record')&&r.status()===200)
      await click('.desktop-record .record:not(:disabled)')
      const originalFirst=await firstWrite
      await page.waitForFunction(()=>document.querySelector('.desktop-record .record')?.textContent.trim()==='已录入')
      const partial=await batchView(collectionId)
      assert.equal(partial.status,'draft');assert.equal(partial.candidates.filter(x=>x.savedQuestionId).length,1)
      const dbOne=await prisma.photoSavedQuestion.findUniqueOrThrow({where:{candidateId:one.id}})
      assert.equal(dbOne.notebookId,notebook.id)
      const originalBody=JSON.parse(originalFirst.request().postData())
      const repeat=await call('photo-study/candidates/'+one.id+'/record','POST',originalBody)
      assert.equal(repeat.savedQuestionId,one.id)
      assert.equal(await prisma.photoSavedQuestion.count({where:{candidateId:one.id}}),1)
      await click('.desktop-record nav button:nth-child(2)')
      const retryWrite=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/'+two.id+'/record')&&r.status()===200)
      await click('.desktop-record .record:not(:disabled)');await retryWrite
      await page.waitForFunction(()=>document.querySelector('.desktop-record .record')?.textContent.trim()==='已录入')
      const collected=await batchView(collectionId)
      assert.deepEqual(collected.candidates.map(x=>!!x.savedQuestionId),[true,true,false]);assert.equal(collected.status,'draft')
      assert.equal(await prisma.photoSavedQuestion.count({where:{candidateId:{in:[one.id,two.id,three.id]}}}),2)
      assert.equal(await prisma.wrongQuestion.count({where:{userId:user.id}}),initialWrong)

      await page.waitForFunction(() => document.querySelector('.desktop-record .record')?.textContent?.trim() === '已录入')
      assert.equal(await page.$('.start-learning'), null, 'a recorded item without a session must not start learning here')
      await shot('02-无会话已录入无续学入口')

      await click('.photo-header button')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      await click('.statuses button:nth-child(3)')
      await visible('[aria-label="收藏题"] .question-row')
      const favorite = await page.evaluateHandle(()=>[...document.querySelectorAll('[aria-label="收藏题"] .question-row')].find(el=>el.textContent.includes('收录样本第 1 题')))
      assert.ok(favorite.asElement());await favorite.asElement()!.click()
      await click('[data-testid="learn-question"]:not(:disabled)')
      await visible('.photo-session-coach .learning-map .map-reading')
      assert.equal(current().searchParams.get('candidate'),one.id)
      const favoriteSid=current().pathname.split('/').at(-1)!
      const favoriteSnapshot=await coaching(favoriteSid)
      assert.ok(favoriteSnapshot.learningMap?.content, 'snapshot must include the completed learning map')
      assert.equal(favoriteSnapshot.wrongQuestionId,null)
      assert.equal(await prisma.photoStudySession.count({where:{candidateId:one.id}}),1)
      assert.equal((await batchView(collectionId)).candidates[0].sessionId,favoriteSid)
      await shot('08-收藏题收录后进入同一候选辅导')
      await page.reload({waitUntil:'domcontentloaded'});await visible('.photo-session-coach .learning-map .map-reading')
      assert.equal(current().pathname.split('/').at(-1),favoriteSid)
      await click('.coach-back')
      await page.waitForFunction(()=>location.pathname==='/student/wrong-book')
      assert.equal(current().searchParams.get('notebook'),String(notebook.id))
      await page.goto(targetBookUrl,{waitUntil:'domcontentloaded'})
      await page.waitForFunction(()=>Boolean(document.querySelector('.list-empty h3')?.textContent.includes('没有符合条件的题目')||document.querySelector('[aria-label="收藏题"] .question-row')))

      if (process.env.PHOTO_UPLOAD_RESUME_RECORDING) {
        recorder = await page.screencast({ path: process.env.PHOTO_UPLOAD_RESUME_RECORDING, format: 'webm', fps: 24 })
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
      const history = await sourceHistory()
      assert.ok(history.some(group => group.mode === '识别题目' && group.summary.includes('已收录 2 道')))
      await openSource('识别题目')
      assert.equal(current().searchParams.get('batch'),collectionId)
      await click('.desktop-record nav button:first-child')
      await page.waitForFunction(() => document.querySelector('.desktop-record .record')?.textContent?.trim() === '已录入' &&
        document.querySelector('.desktop-record nav button:first-child')?.getAttribute('aria-pressed') === 'true')
      const originalCandidate = (await batchView(collectionId)).candidates.find(item=>item.id===one.id)
      assert.equal(originalCandidate.sessionId,favoriteSid)
      assert.equal(originalCandidate.savedQuestionId,one.id)
      report.current = { batchId: collectionId, candidateId: one.id, sessionId: favoriteSid, savedQuestionId: one.id, history }
      await shot('09-已录入同题上传记录')
      if (recorder) await new Promise(resolve => setTimeout(resolve, 1600))
      assert.ok(await page.$('.start-learning:not(:disabled)'), 'upload history hides continue action for an already recorded question with an existing session')
      assert.equal(await page.$eval('.start-learning', (button: Element) => button.textContent?.trim()), '继续学习')
      await shot('resume')
      await click('.start-learning:not(:disabled)')
      await visible('.photo-session-coach .learning-map .map-reading')
      assert.equal(current().pathname.split('/').at(-1),favoriteSid)
      assert.equal(current().searchParams.get('candidate'),one.id)
      assert.equal(await prisma.photoStudySession.count({where:{candidateId:one.id}}),1)
      const resumed = await coaching(favoriteSid)
      assert.equal(resumed.wrongQuestionId,null)
      assert.deepEqual(resumed.messages,favoriteSnapshot.messages)
      assert.deepEqual(resumed.learningMap,favoriteSnapshot.learningMap)
      await shot('10-打开原会话')
      if (recorder) await new Promise(resolve => setTimeout(resolve, 1400))
      await page.reload({waitUntil:'domcontentloaded'})
      await visible('.photo-session-coach .learning-map .map-reading')
      assert.equal(current().pathname.split('/').at(-1),favoriteSid)
      await click('.coach-back')
      await page.waitForFunction(()=>location.pathname==='/student/photo-study')
      assert.equal(current().searchParams.get('batch'),collectionId)
      assert.equal(current().searchParams.get('candidate'),one.id)
      await visible('.start-learning:not(:disabled)')
      await shot('11-刷新和返回仍为同题')
      if (recorder) await new Promise(resolve => setTimeout(resolve, 1400))
      const finalCandidate = (await batchView(collectionId)).candidates.find(item=>item.id===one.id)
      assert.equal(finalCandidate.card.userAnswer,originalCandidate.card.userAnswer)
      assert.equal(finalCandidate.review.current.correctAnswer,originalCandidate.review.current.correctAnswer)

      // Use a completed fixture state to exercise the same session's read-only action.
      const sessionRow = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: favoriteSid } })
      const completedAt = new Date().toISOString()
      await prisma.photoStudySession.update({ where: { id: favoriteSid }, data: { coachingState: { ...(sessionRow.coachingState as Record<string, any>), completion: { completedAt } } } })
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction(() => document.querySelector('.start-learning')?.textContent?.trim() === '查看学习记录')
      assert.match(await page.$eval('.learning-completed', (node: Element) => node.textContent || ''), /本题已完成/)
      const completedBatch = await batchView(collectionId)
      assert.equal(completedBatch.candidates.find(item=>item.id===one.id).coachingCompleted, true)
      assert.equal(completedBatch.candidates.find(item=>item.id===two.id).coachingCompleted, undefined)
      await shot('12-已完成显示查看学习记录')
      if (recorder) await new Promise(resolve => setTimeout(resolve, 1400))
      await click('.start-learning:not(:disabled)')
      await visible('.photo-session-coach .coaching-completed')
      assert.equal(current().pathname.split('/').at(-1),favoriteSid)
      assert.equal(current().searchParams.get('candidate'),one.id)
      assert.equal((await coaching(favoriteSid)).completion.completedAt, completedAt)
      assert.equal(await prisma.photoStudySession.count({where:{candidateId:one.id}}),1)
      await shot('13-回看原会话完成记录')
      if (recorder) await new Promise(resolve => setTimeout(resolve, 1700))
      if (recorder) { await recorder.stop(); recorder = undefined }

      const badUrls = [
        'photo-study/batches/'+collectionId,
        'photo-study/pages/'+collected.pages[0].id+'/image',
        'photo-study/sessions/'+favoriteSid+'/coaching',
      ]
      const protectedReads: Record<string,number> = {}
      for(const path of badUrls){const result=await request(path,'GET',undefined,outsiderToken);assert.equal(result.status,404);protectedReads[path]=result.status}
      const badWrite=await request('photo-study/candidates/'+one.id+'/record','POST',{...originalBody,requestId:randomUUID()},outsiderToken)
      assert.equal(badWrite.status,404)
      const outsiderList=await request('photo-study/batches','GET',undefined,outsiderToken)
      assert.equal(outsiderList.status,200);assert.deepEqual((await outsiderList.json()).data.items,[])

      report.resumed = { candidateId: one.id, sessionId: favoriteSid, sessions: 1, saved: 1, sameMessagesAndMap: true, sameAnswerAndReference: true, sameBatchAfterReturn: true, completedAt, completedLabel: '查看学习记录', protectedReads, recordStatus: badWrite.status }
      await save()
      t.diagnostic(JSON.stringify(report))
    }catch(error){report.failure=String(error);report.at=page.url();report.dom=await page.evaluate(()=>document.body.innerText).catch(()=>null);await shot('failure').catch(()=>null);await save();throw error}
  } finally {
    await recorder?.stop()
    if (browser) await browser.close()
    await refs.onModuleDestroy(); await app.close(); await prisma.$disconnect(); await rm(temporary, { recursive: true, force: true })
  }
})
