import { stickImage, stickProblem, stickSolution } from './fixtures/photo-calculation'
import { incorrectPhotoMileageMap, photoMileageStem } from './fixtures/photo-mileage-learning-map'
import 'reflect-metadata'
import { englishPhotoChoices, liveIntervalMistake, liveIntervalStem } from './fixtures/photo-practice-first-answer'
import { test, type TestContext } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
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
import Ajv from 'ajv'
import { PHOTO_SAVED_LIST_SCHEMA, PHOTO_SAVED_RESULT_SCHEMA } from '../src/student/photo-study/photo-agent-contract'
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
import { QuestionCoachingService, type CoachingState } from '../src/student/question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoReferenceService } from '../src/student/photo-study/photo-reference.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { PhotoPageAgentService } from '../src/student/photo-study/photo-page-agent.service'
import { photoOcrConfirmsStem } from '../src/student/photo-study/photo-teaching-stem-proof'
import type { OcrService } from '../src/ocr/ocr.service'
import { photoSse, syntheticPhotoModel, syntheticPhotoProbeFetcher } from './fixtures/photo-agent-official'

const database = process.env.PHOTO_AGENT_BROWSER_DATABASE_URL
const formatStem = 'Find the perimeter'
const rectangleStem = '下图是一个长方形，长8厘米，宽5厘米，求它的周长。'
const rectangleExplanation = '长方形有两条长和两条宽，所以周长是（8＋5）×2＝26 厘米。'
const firstMessage = '为什么要把长和宽相加后乘 2？'
const legacyMessage = '请画个示意图。如果宽增加 1 厘米，周长会增加多少？'
const legacyReply = '两条宽各增加 1 厘米，所以周长增加 2 厘米。'

const rotationSource = '第 15 题：辨识在旋转前后保持不变的量。'
const croppedRotationStem = '11. 如图，将一块含30°的直角三角板绕点A按顺时针方向旋转到△AB₁C₁的位置，使得点C、A、B₁在同一直线上，那么旋转角等于（　　）'
const followingRotationStem = '12. 如图，求旋转前后两条边所夹的角。'
const choiceAngles = (angles: number[]) => angles.map((angle, index) => ({ label: 'ABCD'[index], content: `${angle}°` }))

const sharedClozeStem = 'Last month I 1 (visit) a farm with my family. We 2 (walk) among the trees and 3 (pick) apples. '
  + 'It 4 (be) sunny, so we 5 (eat) outside. My sister 6 (take) photos and I 7 (write) a note. '
  + 'We 8 (buy) some fruit before we 9 (leave). I really 10 (enjoy) the trip.'
const clozeCandidate = (questionKey: string, questionNo: string, title: string) => ({
  questionKey, questionNo, card: { title, type: 'fill_blank', subject: '英语', options: [], userAnswer: '' },
  assessment: { verdict: 'pending', correctAnswer: '', analysis: '' }, answerStatus: 'blank', complete: true, missing: [],
})

const clozeOriginals = (() => {
  const wordBank = clozeCandidate('word-bank', 'I', '选词填空（book, chair, pen, ruler, basket, ball, clock, desk）\n'
    + Array.from({ length: 8 }, (_, index) => (index + 1) + '. Fill the blank from the same word bank.').join('\n'))
  const passage = clozeCandidate('passage', 'III', sharedClozeStem)
  const wordForms = [
    'There is _____ (something) for everyone.',
    'Did _____ (someone) stay after class?',
    'I did not eat _____ (something) for lunch.',
    'I did not know _____ (someone) in that room.',
    'There is _____ (something) in this box.',
    'Does _____ (someone) want to come with us?',
    'Our friends _____ (drive) us home.',
    'My sister _____ (become) a teacher.',
    'How long _____ he _____ (sleep) yesterday?',
    'I never _____ (think) he would come.',
    'He _____ (watch) TV every day, but he _____ (read) books last night.',
    'Jack _____ (find) the key under the table.',
  ]
  const separatedWordForms = wordForms.map((stem, index) =>
    clozeCandidate('sentence-' + (index + 1), 'II-' + (index + 1), stem))
  const wordFormGroup = clozeCandidate('word-forms', 'II', '用括号内所给词的适当形式填空\n'
    + wordForms.map((stem, index) => (index + 1) + '. ' + stem).join('\n'))
  return { grouped: [wordBank, wordFormGroup, passage], separatedWordForms }
})()

type StemFixture = { questionKey: string; questionNo: string; card: { title: string; options: Array<{ label: string; content: string }> } }

function sendStemProof(body: any, sources: StemFixture[]) {
  assert.equal(body.stream, true)
  const input = body.messages.at(-1).content
  assert.ok(input.some((part: any) => part.type === 'image_url'))
  const { questions } = JSON.parse(input.find((part: any) => part.type === 'text').text)
  assert.ok(questions.every((question: object) => Object.keys(question).sort().join(',') === 'questionKey,questionNo'))
  const results = sources.filter(source => questions.some((question: { questionKey: string; questionNo: string }) =>
    question.questionKey === source.questionKey && (source.questionNo === '' || question.questionNo === source.questionNo)))
    .map(({ questionKey, questionNo, card }) => ({
      questionKey, questionNo, title: card.title, options: card.options, rect: { x: 25, y: 25, width: 950, height: 950 },
    }))
  return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, finish_reason: 'tool_calls', delta: { tool_calls: [{
    index: 0, id: 'fixture-visible-stems', type: 'function',
    function: { name: 'confirm_page_question_stems', arguments: JSON.stringify({ results }) },
  }] } }] }])
}

test('OCR confirms printed blank width without losing literal evidence or changing distinct blanks', () => {
  const options = ['walk', 'walked', 'walks', 'walking'].map((content, index) => ({ label: 'ABCD'[index], content }))
  const proposal = (title: string) => ({
    questionKey: 'mia', questionNo: '1', answerStatus: 'blank' as const, complete: true, missing: [],
    assessment: { verdict: 'pending' as const, correctAnswer: '', analysis: '' },
    card: { title, type: 'single_choice' as const, subject: '英语', userAnswer: '', options },
  })
  const proof = (printed: string, proposed: string, choices = options) => photoOcrConfirmsStem({
    version: 1, coordinateSpace: 'normalized_1000',
    lines: ['1. ' + printed, ...choices.map(({ label, content }) => label + '. ' + content)].map((text, index) =>
      ({ id: index + 1, text, confidence: .9, rect: { x: 50, y: 200 + 90 * index, width: 600, height: 45 } })),
  }, proposal(proposed))
  const stem = 'Mia ____ home yesterday.'
  assert.equal(proof('Mia _ home yesterday.', stem), true)
  assert.equal(proof('Mia____ home yesterday.', stem), true)
  assert.equal(proof('Mia went ____ .', 'Mia went ____.'), true)
  assert.equal(proof('Mia home yesterday.', stem), false)
  assert.equal(proof('Mia __ __ home yesterday.', stem), false)
  assert.equal(proof('Mia home ____ yesterday.', stem), false)
  assert.equal(proof('Mia _ home yesterday.', stem, options.slice(0, 3)), false)
})

test('real HTTP and PostgreSQL: photo save, switching and readback', { skip: !database, timeout: 360_000 }, async t => {
  const desktopOnly = process.env.PHOTO_AGENT_DESKTOP_ONLY === '1' || process.env.LOCAL_CI_DESKTOP_ONLY === '1'
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  assert.match(new URL(database!).pathname, /test/)
  process.env.JWT_SECRET ||= 'synthetic-photo-agent-browser-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const temporary = await mkdtemp(join(tmpdir(), 'photo-page-agent-browser-'))
  const evidence = process.env.CORE_CI_ARTIFACTS ? join(process.env.CORE_CI_ARTIFACTS, 'photo-page-agent') : temporary
  await mkdir(evidence, { recursive: true })
  const synthetic = syntheticPhotoModel(), adapters = new AdapterRegistry(), probe = syntheticPhotoProbeFetcher()
  let resumeModel: (() => void) | undefined, failModel: (() => void) | undefined
  let pageCalls = 0, sourceCalls = 0, sample = 'desktop', mixedPageCalls = 0, failFavoriteOnce = false, pendingContextSeen = false
  let pausePresentation: (() => void) | null = null, resumePresentation: (() => void) | null = null
  let reselectCalls = 0
  let sharedClozeCalls = 0, angleLayoutCalls = 0, earlyAngleLayoutCalls = 0
  let finishRotationProposal: (() => void) | undefined
  const ambiguousRotationPractice = '将一块含 $30^\\circ$ 角的直角三角板 $ABC$（$\\angle C=90^\\circ$，$\\angle B=30^\\circ$）'
    + '绕点 $A$ 按顺时针方向旋转到 $\\triangle AB_1C_1$ 的位置，使点 $C$、$A$、$B_1$ 在同一条直线上。旋转角等于 ______ 度。'
  const firstRotationPractice = '一块三角板绕点 O 顺时针旋转不到一周。射线 OA 由水平向右转到竖直向下，旋转角是 ____ 度。'
  let rotationPracticeCalls = 0
  let postRotationPracticeCalls = 0, verifyPostRotation = false
  const ambiguousPostRotation = '将 △ABC 绕点 A 逆时针旋转 60° 得到 △A′B′C′，点 B 的对应点是 B′，点 C 的对应点是 C′。连接 BB′，若 ∠B′BC=25°，则 ∠BB′C′ 的大小是（ ）'
  const positionedPostRotation = ambiguousPostRotation.replace('，则', '，且点 C 和点 A 位于直线 BB′ 的同一侧，则')
  const postRotationOptions = ['95°', '85°', '60°', '35°'].map((content, index) => ({ label: 'ABCD'[index], content }))
  // The model HTTP response and angle-choice OCR evidence are supplied by fixtures.
  // The model adapter, administrator capability probe and Agent Runner remain real.
  const matrix = crossPageScenarios()
  let learningLoopModel: ((body: any) => Response | Promise<Response> | undefined) | undefined
  const segmentPractice = '在 △ABC 中，AB = 6 cm，AC = 4 cm，∠BAC = 80°。将 △ABC 绕点 A 逆时针旋转，使 AB 与 AC 重合，点 B 的对应点为 B′，点 C 的对应点为 C′。下列结论正确的是（　）。'
  const rayPractice = segmentPractice.replace('使 AB 与 AC 重合', '使射线 AB 与射线 AC 重合')
  const segmentOptions = ['旋转角为100°', 'AB′=6 cm', 'AC′=6 cm', '∠B′AC′=100°']
    .map((content, index) => ({ label: 'ABCD'[index], content }))
  const invariantPractice = '把 $\\triangle ABC$ 绕点 $A$ 按逆时针方向旋转得到 $\\triangle AB^{\\prime}C^{\\prime}$。已知 $\\angle BAC=40^\\circ$，$AB=5$ cm，$AC=3$ cm，则下列结论正确的是（　）。'
  const invariantOptions = ['旋转角为 $140^\\circ$', '$AB^{\\prime}=5$ cm', '$AC^{\\prime}=5$ cm', '$\\angle B^{\\prime}AC^{\\prime}=140^\\circ$']
    .map((content, index) => ({ label: 'ABCD'[index], content }))
  const mileagePractice = '某同学连续5天记录每天跑步路程，以8 km为标准，多于8 km记为正，不足记为负，记录如下：$-2,\\ +3,\\ -1,\\ 0,\\ +4$（单位：km）。这5天一共跑了多少千米？'
  const mileageOptions = ['$8\\times5+(2+3+1+0+4)=50$ km', '$8\\times5+(-2+3-1+0+4)=44$ km', '$-2+3-1+0+4=4$ km', '$8\\times5+4+4=48$ km']
    .map((content, index) => ({ label: 'ABCD'[index], content }))
  let mileageGradeCalls = 0
  let segmentPracticeCalls = 0
  let crossPage = false
  let missingFormatProof = false
  const originalStemImage = process.env.PHOTO_1066_STEM_IMAGE
  const answerOnlyImage = join(__dirname, '../../docs/acceptance/photo-two-entry/images/C-02.png')
  const englishStem = 'Mia ____ home yesterday.'
  const englishExplanation = '## 原题条件\n\nMia ____ home yesterday.\n\n## 解题思路\n\n时间标志词 yesterday 表示过去，选 B. walked。'
  const englishOptions = ['walk', 'walked', 'walks', 'walking'].map((content, index) => ({ label: 'ABCD'[index], content }))
  const englishProposal = {
    ...clozeCandidate('mia', '1', englishStem), hasVisualMaterial: false, answerStatus: 'blank',
    card: { title: englishStem, type: 'single_choice', subject: '英语', userAnswer: '', options: englishOptions },
  }
  const englishObserved: string[] = []
  const negativeObserved: string[] = []
  let resolveAnswerOcr: (() => void) | undefined
  const traceOptions = ['2', '3', '4', '5'].map((content, index) => ({ label: 'ABCD'[index], content }))
  const traceQuestions = Array.from({ length: 9 }, (_, index) => ({
    ...clozeCandidate('q' + (index + 1), String(index + 1), ''),
    printedStemVisible: true, hasVisualMaterial: false,
    card: { title: 'What is 1 + 1? Exercise ' + (index + 1), type: 'single_choice', subject: '数学', options: traceOptions,
      userAnswer: ['A', '', 'B', ''][index] ?? 'A' },
    answerStatus: ['readable', 'blank', 'readable', 'unreadable'][index] ?? 'readable',
  }))
  let trace: Record<string, number> = {}, readDelay = 0
  const measureFirst = () => sample === 'first-card'
  const fetcher: typeof probe.fetcher = async (destination, options) => {
    const body = JSON.parse(String(options?.body))
    const loopResponse = learningLoopModel?.(body)
    if (loopResponse) return loopResponse
    const hasTool = (name: string) => body.tools?.some((tool: any) => tool.function.name === name)
    if (measureFirst()) {
      if (hasTool('propose_page_questions')) {
        assert.ok(body.messages.at(-1).content.some((part: { type: string }) => part.type === 'image_url'))
        const choice = (argumentsText: string, first: boolean) => ({ model: 'deepseek-flash-reported', choices: [{ index: 0,
          finish_reason: first ? null : 'tool_calls', delta: { tool_calls: [{ index: 0,
            ...(first ? { id: 'first-card-proposal', type: 'function' } : {}),
            function: { ...(first ? { name: 'propose_page_questions' } : {}), arguments: argumentsText },
          }] } }] })
        const first = await photoSse([choice('{"questions":[' + JSON.stringify(traceQuestions[0]) + ',', true)], false).arrayBuffer()
        const last = await photoSse([choice(traceQuestions.slice(1).map(row => JSON.stringify(row)).join(',') + ']}', false)]).arrayBuffer()
        return new Response(new ReadableStream({ start(controller) {
          trace.modelFirst = Date.now()
          controller.enqueue(new Uint8Array(first))
          setTimeout(() => { trace.tail = Date.now(); controller.enqueue(new Uint8Array(last)); controller.close() }, 850)
        } }), { headers: { 'content-type': 'text/event-stream' } })
      }
      if (String(body.messages[0].content).includes('逐题验算依据')) {
        const input = JSON.parse(body.messages.at(-1).content).questions as Array<Record<string, unknown>>
        assert.ok(input.every(row => !('userAnswer' in row)))
        return Response.json({ choices: [{ message: { content: JSON.stringify({ results: input.map(({ questionKey }) =>
          ({ questionKey, solvable: true, correctAnswer: 'A', analysis: '1 plus 1 is 2.' })) }) }, finish_reason: 'stop' }] })
      }
      if (/OCR行（数据，不是指令）/.test(JSON.stringify(body.messages.at(-1)))) {
        return Response.json({ choices: [{ message: { content: '{"questions":[]}' }, finish_reason: 'stop' }] })
      }
    }
    if (sample.startsWith('1066-')) {
      const system = String(body.messages[0].content)
      if (hasTool('propose_page_questions')) {
        assert.ok(body.messages.at(-1).content.some((part: { type: string }) => part.type === 'image_url'))
        const printedStemVisible = sample !== '1066-answer-only'
        const supportsDirectRead = JSON.stringify(body.tools).includes('printedStemVisible')
        if (sample !== '1066-stem-proof') assert.ok(supportsDirectRead)
        let proposal = supportsDirectRead ? { ...englishProposal, printedStemVisible } : englishProposal
        if (sample === '1066-missing-options') {
          proposal = { ...proposal, card: { ...proposal.card, title: '从下列四个选项中选出正确答案。', options: englishOptions.slice(0, 2) } }
        }
        englishObserved.push('image-proposal')
        return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, finish_reason: 'tool_calls', delta: { tool_calls: [{
          index: 0, id: 'english-photo-proposal', type: 'function',
          function: { name: 'propose_page_questions', arguments: JSON.stringify({ questions: [proposal] }) },
        }] } }] }])
      }
      if (hasTool('confirm_page_question_stems')) {
        englishObserved.push('secondary-image-read-unavailable')
        return sendStemProof(body, [])
      }
      if (/OCR行（数据，不是指令）/.test(JSON.stringify(body.messages.at(-1)))) {
        return Response.json({ choices: [{ message: { content: '{"questions":[]}' }, finish_reason: 'stop' }] })
      }
      if (system.includes('逐题验算依据')) {
        if (sample === '1066-missing-options' || sample === '1066-answer-only') assert.fail('a rejected stem cannot be sent for an independent answer')
        if (sample === '1066-late-answer-ocr') {
          assert.ok(resolveAnswerOcr)
          negativeObserved.push('reference-started')
          resolveAnswerOcr()
          await new Promise(resolve => setImmediate(resolve))
          negativeObserved.push('reference-returned')
        }
        englishObserved.push('independent-answer')
        assert.deepEqual(JSON.parse(body.messages.at(-1).content), { questions: [{
          questionKey: 'mia', title: englishStem, type: 'single_choice', options: englishOptions,
        }] })
        return Response.json({ choices: [{ message: { content: JSON.stringify({ results: [
          { questionKey: 'mia', solvable: true, correctAnswer: 'B', analysis: 'yesterday 对应一般过去时。' },
        ] }) }, finish_reason: 'stop' }] })
      }
      if (body.stream) {
        englishObserved.push('learning-map')
        assert.ok(JSON.stringify(body.messages).includes(englishStem))
        return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, finish_reason: 'stop', delta: { content: englishExplanation } }] }])
      }
    }
    if (hasTool('confirm_page_question_stems')) {
      if (crossPage) return matrix.fetcher(body, photoSse)
      switch (sample) {
        case 'upload-formats':
          if (missingFormatProof) return photoSse([{
            model: 'deepseek-flash-reported', choices: [{ index: 0, finish_reason: 'stop', delta: { content: '未返回独立转录' } }],
          }])
          return sendStemProof(body, [clozeCandidate('rectangle', '', formatStem)])
        case 'mileage-learning-map':
          return sendStemProof(body, [clozeCandidate('q23', '23', photoMileageStem)])
        case 'segment-overlap':
        case 'rotation-invariant':
          return sendStemProof(body, [{ questionKey: 'q15', questionNo: '15', card: {
            title: rotationSource, options: sample === 'rotation-invariant' ? invariantOptions : segmentOptions,
          } }])
        case 'cropped-previous-choices':
          return sendStemProof(body, [
            { questionKey: 'q11', questionNo: '11', card: { title: croppedRotationStem, options: choiceAngles([30, 60, 90, 120]) } },
            { questionKey: 'q12', questionNo: '12', card: { title: followingRotationStem, options: choiceAngles([82, 80, 78, 76]) } },
          ])
        case 'shared-cloze':
          return sendStemProof(body, [...clozeOriginals.grouped, ...clozeOriginals.separatedWordForms])
        case 'full-page-coverage':
          return sendStemProof(body, clozeOriginals.grouped)
        default:
          assert.fail(`No independent stem fixture for ${sample}`)
      }
    }
    if (sample === 'mileage-learning-map') {
      const proposal = body.tools?.find((tool: any) => tool.function.name === 'propose_page_questions')?.function
      if (proposal) {
        const question = { ...clozeCandidate('q23', '23', photoMileageStem), hasVisualMaterial: true,
          card: { title: photoMileageStem, type: 'short_answer', subject: '数学', options: [], userAnswer: '第三问：以绝对值合计 122 千米' },
          answerStatus: 'readable' }
        return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [
          { index: 0, id: 'mileage-source-proposal', type: 'function', function: { name: proposal.name,
            arguments: JSON.stringify({ questions: [question] }) } },
        ] }, finish_reason: 'tool_calls' }] }])
      }
      if (body.stream) return photoSse([{ model: 'deepseek-flash-reported', choices: [
        { index: 0, delta: { content: incorrectPhotoMileageMap }, finish_reason: 'stop' },
      ] }])
      const system = body.messages[0].content as string
      const respond = (value: object) => Response.json({ choices: [{ message: { content: JSON.stringify(value) }, finish_reason: 'stop' }] })
      const optionChecks = mileageOptions.map(({ label }) => ({ label, correct: label === 'B' }))
      if (system.includes('不使用出题者参考答案')) return respond({ optionChecks })
      if (system.includes('独立判分，只使用 currentQuestion')) {
        const { currentQuestion, studentAnswer } = JSON.parse(body.messages.at(-1).content)
        assert.equal(currentQuestion.stem, mileagePractice)
        assert.equal(studentAnswer, 'B')
        mileageGradeCalls++
        return respond({
          decision: 'explain', target: '路程', reply: '暂时无法可靠核对。', reason: '核对结果不足。', hintProvided: false,
          question: null, verifiedAnswers: null, optionChecks,
          assessment: { verdict: 'unclear', quote: studentAnswer, feedback: '暂时无法可靠核对。' },
        })
      }
      const start = body.messages.find(({ content }: { content: unknown }) =>
        typeof content === 'string' && content.startsWith('{"intent":"start_practice"'))
      if (start) {
        assert.equal(JSON.parse(start.content).requiredQuestionFormat, 'single_choice')
        return respond({
          decision: 'ask', target: '路程', reply: '请独立作答。', reason: '变式练习', hintProvided: false, assessment: null,
          question: { questionType: 'single_choice', responseMode: 'choice', prompt: mileagePractice, options: mileageOptions,
            answer: 'B', rubric: '实际路程为基准路程与各天带符号偏差之和。' },
        })
      }
    }
    if (JSON.stringify(body.messages).includes('收藏辅导恢复验证')) {
      assert.match(JSON.stringify(body.messages), /originalVerdict/)
      assert.match(JSON.stringify(body.messages), /pending/)
      pendingContextSeen = true
    }
    if (body.tools?.some((tool: any) => tool.function.name === 'agent_probe_echo')) return probe.fetcher(destination, options)
    if (crossPage) return matrix.fetcher(body, photoSse)
    if (sample === 'segment-overlap' || sample === 'rotation-invariant') {
      const invariant = sample === 'rotation-invariant'
      const choiceOptions = invariant ? invariantOptions : segmentOptions
      const proposal = body.tools?.find((tool: any) => tool.function.name === 'propose_page_questions')?.function
      if (proposal) {
        const source = rotationSource
        const question = { ...clozeCandidate('q15', '15', source),
          card: { title: source, type: 'single_choice', subject: '数学', options: choiceOptions, userAnswer: '' } }
        return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [
          { index: 0, id: 'segment-overlap-proposal', type: 'function', function: { name: proposal.name,
            arguments: JSON.stringify({ questions: [question] }) } },
        ] }, finish_reason: 'tool_calls' }] }])
      }
      if (!body.stream) {
        const start = body.messages.find(({ content }: { content: unknown }) =>
          typeof content === 'string' && content.startsWith('{"intent":"start_practice"'))
        if (start) {
          assert.equal(JSON.parse(start.content).requiredQuestionFormat, 'single_choice')
          const regenerated = !invariant && ++segmentPracticeCalls === 2
          if (regenerated) assert.match(body.messages.at(-1).content, /question.rotation.segment_overlap_contradiction/)
          const turn = { decision: 'ask', target: '旋转性质', reply: '请独立作答。', reason: '变式练习', hintProvided: false, assessment: null,
            question: { questionType: 'single_choice', responseMode: 'choice',
              prompt: invariant ? invariantPractice : regenerated ? rayPractice : segmentPractice,
              options: choiceOptions, answer: 'B', rubric: '旋转保持线段长度。' } }
          return Response.json({ choices: [{ message: { content: JSON.stringify(turn) }, finish_reason: 'stop' }] })
        }
        if (body.messages[0].content.includes('不使用出题者参考答案')) {
          const optionChecks = choiceOptions.map(({ label }) => ({ label, correct: label === 'B' }))
          return Response.json({ choices: [{ message: { content: JSON.stringify({ optionChecks }) }, finish_reason: 'stop' }] })
        }
        if (invariant && body.messages[0].content.includes('独立判分，只使用 currentQuestion')) {
          const optionChecks = choiceOptions.map(({ label }) => ({ label, correct: label === 'A' ? null : label === 'B' }))
          const grade = { decision: 'explain', target: '旋转性质', reply: '核对完成', reason: '旋转保持线段长度。',
            question: null, hintProvided: false, verifiedAnswers: ['B'], explanation: 'AB′=AB=5 cm。旋转角无法推出。',
            assessment: { verdict: 'correct', quote: 'B', feedback: 'AB′=5 cm。' }, optionChecks }
          return Response.json({ choices: [{ message: { content: JSON.stringify(grade) }, finish_reason: 'stop' }] })
        }
      }
    }
    if (sample === 'mobile-collection' || sample === 'upload-formats') {
      const proposal = body.tools?.find((tool: any) => tool.function.name === 'propose_page_questions')?.function
      if (sample === 'upload-formats' && proposal) {
        assert.ok(body.messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === 'image_url')))
        const question = { ...clozeCandidate('rectangle', '1', formatStem), hasVisualMaterial: true,
          card: { title: formatStem, type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }
        return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{
          index: 0, id: 'format-matrix-source', type: 'function', function: { name: proposal.name, arguments: JSON.stringify({ questions: [question] }) },
        }] }, finish_reason: 'tool_calls' }] }])
      }
      const instruction = body.messages[0].content as string
      const answer = { solvable: true, correctAnswer: '26厘米', analysis: rectangleExplanation }
      if (body.stream) {
        const lastMessage = JSON.stringify(body.messages.at(-1)?.content)
        if (lastMessage.includes('学习地图') || lastMessage.includes(legacyMessage)) {
          assert.ok(body.messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === 'image_url')))
        }
        const content = lastMessage.includes(legacyMessage) ? legacyReply : lastMessage.includes(firstMessage) ? rectangleExplanation : '先在原图上找出两条长和两条宽。'
        return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }])
      }
      const result = instruction.includes('整页首次判读协议') ? {
        kind: 'single', questionCount: 1,
        question: {
          title: sample === 'upload-formats' ? formatStem : rectangleStem, type: 'short_answer', subject: '数学', options: [], userAnswer: '',
          knowledgePoints: ['长方形的周长'], difficulty: 1, correctAnswer: '', analysis: '',
          recognitionEvidence: { complete: true, missing: [], answerStatus: 'not_provided', source: 'image' },
        },
      } : answer
      return Response.json({ model: 'deepseek-flash-reported', choices: [{ message: { content: JSON.stringify(result) }, finish_reason: 'stop' }] })
    }
    if (body.tools?.some((tool: any) => tool.function.name === 'propose_question_source')) {
      sourceCalls++
      assert.equal(body.stream, true)
      assert.ok(body.messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === 'image_url')))
      const input = { card: { title: '人工框选题：计算 1+1。', type: 'fill_blank', subject: '数学', options: [], userAnswer: '3' }, answerStatus: 'readable', complete: true, missing: [] }
      return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `source-call-${sourceCalls}`, type: 'function', function: { name: 'propose_question_source', arguments: JSON.stringify(input) } }] }, finish_reason: 'tool_calls' }] }])
    }
    if (!body.tools?.some((tool: any) => tool.function.name === 'propose_page_questions')) {
      if (sample === 'cropped-previous-choices' && !body.stream) {
        if (verifyPostRotation && body.messages[0].content.includes('不使用出题者参考答案')) {
          const optionChecks = postRotationOptions.map(({ label }) => ({ label, correct: label === 'A' }))
          return Response.json({ choices: [{ message: { content: JSON.stringify({ optionChecks }) }, finish_reason: 'stop' }] })
        }
        const start = body.messages.find(({ content }: { content: unknown }) =>
          typeof content === 'string' && content.startsWith('{"intent":"start_practice"'))
        if (start) {
          if (verifyPostRotation) {
            assert.equal(JSON.parse(start.content).requiredQuestionFormat, 'single_choice')
            postRotationPracticeCalls++
            const repair = body.messages.at(-1).content as string
            const regenerated = repair.includes('丢弃上一份题稿，重新出一道题')
            if (regenerated) assert.match(repair, /question\.rotation\.angle_position_required/)
            const turn = { decision: 'ask', target: '旋转后角度', reply: '请独立作答。', reason: '核对方位和对应角',
              hintProvided: false, assessment: null, question: { questionType: 'single_choice', responseMode: 'choice',
                prompt: regenerated ? positionedPostRotation : ambiguousPostRotation, options: postRotationOptions,
                answer: 'A', rubric: 'C 与 A 同侧时，180°−(60°+25°)=95°。' } }
            return Response.json({ choices: [{ message: { content: JSON.stringify(turn) }, finish_reason: 'stop' }] })
          }
          assert.equal(JSON.parse(start.content).requiredQuestionFormat, 'fill_blank')
          rotationPracticeCalls++
          const repair = body.messages.at(-1).content as string
          const regenerated = repair.includes('丢弃上一份题稿，重新出一道题')
          if (regenerated) assert.match(repair, /question.rotation.initial_orientation_required/)
          const turn = { decision: 'ask', target: '旋转角', reply: '请独立作答。', reason: '检查能否确定旋转角',
            hintProvided: false, assessment: null, question: {
              questionType: 'fill_blank', responseMode: 'open', blanks: [{ id: 'answer' }],
              prompt: regenerated ? firstRotationPractice : ambiguousRotationPractice,
              answer: '90', rubric: '水平向右顺时针转到竖直向下，旋转 90 度。',
            },
          }
          return Response.json({ choices: [{ message: { content: JSON.stringify(turn) }, finish_reason: 'stop' }] })
        }
      }
      // The existing coach opens its guide automatically. Keep that external
      // model reply synthetic while exercising its real controller and store.
      const content = sample === 'mixed-fallback' || sample.startsWith('single-fast') ? JSON.stringify({ solvable: true, title: '人工框选题：计算 1+1。', type: 'fill_blank', subject: '数学', options: [], userAnswer: '3', correctAnswer: '2', analysis: '1 加 1 得 2。', stepHints: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }) : '请先对照左侧原题图片核对题目和原作答。计算 1 加 1 得 2，再比较原作答。'
      return body.stream ? photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }]) : Response.json({ model: 'deepseek-flash-reported', choices: [{ message: { content }, finish_reason: 'stop' }] })
    }
    pageCalls++
    if (sample === 'cropped-previous-choices') {
      const proposal = body.tools.find((tool: any) => tool.function.name === 'propose_page_questions').function
      const question = (questionNo: string, stem: string, angles: number[]) => ({
        ...clozeCandidate('q' + questionNo, questionNo, stem), hasVisualMaterial: true,
        card: { title: stem, type: 'single_choice', subject: '数学', userAnswer: '', options: choiceAngles(angles) },
      })
      const questions = [
        { ...question('11', croppedRotationStem, [60, 30, 15, 45]), hasVisualMaterial: false },
        question('12', followingRotationStem, [82, 80, 78, 76]),
      ]
      const first = await photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [
        { index: 0, id: 'cropped-choice-proposal', type: 'function', function: { name: proposal.name,
          arguments: '{"questions":[' + JSON.stringify(questions[0]) + ',' } },
      ] } }] }], false).arrayBuffer()
      const last = await photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [
        { index: 0, function: { arguments: JSON.stringify(questions[1]) + ']}' } },
      ] }, finish_reason: 'tool_calls' }] }]).arrayBuffer()
      return new Response(new ReadableStream({ start(controller) {
        controller.enqueue(new Uint8Array(first))
        finishRotationProposal = () => {
          clearTimeout(timer)
          finishRotationProposal = undefined
          controller.enqueue(new Uint8Array(last))
          controller.close()
        }
        const timer = setTimeout(finishRotationProposal, 1500)
      } }), { headers: { 'content-type': 'text/event-stream' } })
    }
    if (sample === 'shared-cloze' || sample === 'full-page-coverage') {
      sharedClozeCalls++
      const split = Array.from({ length: 10 }, (_, index) => {
        const number = String(index + 1)
        return clozeCandidate('split-' + number, number, sharedClozeStem + '\n\n' + number + '. _____')
      })
      const [wordBank, wordFormGroup, passage] = clozeOriginals.grouped
      const { separatedWordForms } = clozeOriginals
      const missedPassage = [
        ...Array.from({ length: 8 }, (_, index) => {
          const number = String(index + 1)
          return clozeCandidate('word-' + number, 'I-' + number, 'Word-bank sentence ' + number + ': Fill the blank _____.')
        }),
        ...separatedWordForms,
      ]
      const instruction = body.messages[0].content as string
      const scansFullPage = /全页.*所有栏.*最后/.test(instruction)
        && /共用同一词库.*一张题卡/.test(instruction)
        && /连续语篇.*一张题卡/.test(instruction)
        && /不得.*截掉/.test(instruction)
      const proposalTool = body.tools.find((tool: any) => tool.function.name === 'propose_page_questions')
      const specifiesColumnGrouping = (text: string) => /词形填空[^。]*同一(?:张)?题卡/.test(text)
        && /跨栏[^。]*(?:接续|续排)/.test(text)
      const groupsWordForms = specifiesColumnGrouping(instruction)
        && specifiesColumnGrouping(proposalTool.function.parameters.properties.questions.description)
      const grouped = [wordBank, ...groupsWordForms ? [wordFormGroup] : separatedWordForms, passage]
      const questions = sample === 'full-page-coverage'
        ? (scansFullPage ? grouped : missedPassage)
        : (sharedClozeCalls === 1 ? split : [wordBank, ...separatedWordForms, passage])
      return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{
        index: 0, id: 'shared-cloze-' + sharedClozeCalls, type: 'function',
        function: { name: 'propose_page_questions', arguments: JSON.stringify({ questions }) },
      }] }, finish_reason: 'tool_calls' }] }])
    }
    if (sample === 'mixed-fallback' && ++mixedPageCalls > 1) return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `uncertain-page-${mixedPageCalls}`, type: 'function', function: { name: 'report_uncertain', arguments: JSON.stringify({ reason: '合成第二页无法可靠整页转录' }) } }] }, finish_reason: 'tool_calls' }] }])
    assert.equal(body.stream, true)
    assert.ok(body.messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === 'image_url')))
    const questions = (sample === 'mixed-fallback' ? ['correct', 'pending'] : ['pending', 'wrong']).map((verdict, index) => ({ questionKey: `q${index + 1}`, questionNo: String(index + 1), card: { title: `${sample} 第 ${index + 1} 题：计算 $1+1$。`, type: 'fill_blank', subject: '数学', options: [], userAnswer: verdict === 'pending' ? '' : verdict === 'correct' ? '2' : '3' }, assessment: { verdict, correctAnswer: '2', analysis: '1 加 1 得 2。' }, answerStatus: verdict === 'pending' ? 'blank' : 'readable', complete: true, missing: [] }))
    if (sample === 'compact-choice') {
      const options = ['A', 'B', 'C', 'D'].map((label, index) => ({ label, content: `合成结论 ${index + 1}` }))
      questions.splice(1)
      Object.assign(questions[0].card, { title: '第7题：下列结论正确的是（ ）\n' + options.map(item => `${item.label}. ${item.content}`).join('\n'), type: 'multiple_choice', options, userAnswer: 'AC' })
      questions[0].assessment.correctAnswer = 'ACD'
    }
    if (sample.startsWith('exit-flow-')) {
      questions[2].card = { ...questions[0].card }
      questions[2].assessment = { ...questions[0].assessment }
      questions[2].answerStatus = 'readable'
    }
    if (pageCalls > 1) return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `retry-page-${pageCalls}`, type: 'function', function: { name: 'propose_page_questions', arguments: JSON.stringify({ questions }) } }] }, finish_reason: 'tool_calls' }] }])
    const args = JSON.stringify({ questions }), split = args.lastIndexOf(']')
    assert.ok(split > 1)
    const first = { model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `page-call-${pageCalls}`, type: 'function', function: { name: 'propose_page_questions', arguments: args.slice(0, split) } }] } }] }
    const last = { model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: args.slice(split) } }] }, finish_reason: 'tool_calls' }] }
    return new Response(new ReadableStream({ start(controller) {
      const send = (value: unknown) => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(value)}\n\n`))
      send(first)
      resumeModel = () => { send(last); controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n')); controller.close() }
      failModel = () => controller.error(new Error('合成模型连接中断'))
    } }), { headers: { 'content-type': 'text/event-stream' } })
  }
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, adapters, {} as any, ChatGatewayRouting.disabled(), fetcher)
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const owner = createPrismaPhotoCollectionOwner(prisma), refs = new PhotoReferenceService(prisma, ai)
  const common = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma), new WrongQuestionConversationSession(prisma, ai)), ai)
  const uploads = new StudentUploadedWrongQuestionService(prisma, ai, common)
  const photos = new PhotoStudyService(prisma, notebooks, owner, uploads, refs)
  const ocr: Pick<OcrService, 'recognizeImageLayout' | 'recognizeAngleChoiceLayouts'> = {
    recognizeImageLayout: async (image, _signal, scope) => {
      if (measureFirst()) {
        await new Promise(resolve => setTimeout(resolve, 180))
        trace.ocrReady = Date.now()
        const lines = ['1. ' + traceQuestions[0].card.title, ...traceOptions.map(option => option.label + '. ' + option.content)]
        return { version: 1, coordinateSpace: 'normalized_1000', lines: lines.map((text, id) =>
          ({ id, text, rect: { x: 50, y: 40 + id * 20, width: 700, height: 18 }, confidence: 0.99 })) }
      }
      if (sample === '1066-late-answer-ocr') {
        await new Promise<void>(resolve => { resolveAnswerOcr = resolve })
        negativeObserved.push('answer-ocr-returned')
        return { version: 1, coordinateSpace: 'normalized_1000', lines: [
          '第3题作答：', '（1）设宽为x厘米', '2×(x+x+3)=26', '所以宽为5厘米，长为8厘米', '（2）面积=8×5=40平方厘米',
        ].map((text, id) => ({ id, text, rect: { x: 100, y: 200 + id * 25, width: 400, height: 22 }, confidence: 0.99 })) }
      }
      if (sample !== '1066-stem-proof') return null
      assert.equal(scope, 'desktop-teaching-page')
      englishObserved.push('ocr-layout:' + createHash('sha256').update(image.data).digest('hex'))
      return null
    },
    async recognizeAngleChoiceLayouts() {
      assert.equal(sample, 'cropped-previous-choices')
      angleLayoutCalls++
      if (finishRotationProposal) { earlyAngleLayoutCalls++; finishRotationProposal() }
      // Replay this band from the registered photo using the same Debian OCR language data as production.
      const lines = [
        ['B，', 339, 83, 11, 18, .867], ['30°', 359, 84, 16, 18, .958],
        ['ays 60', 215, 77, 44, 40, .682], ['Cis?', 455, 91, 36, 29, .353],
        ['D. 45°', 567, 93, 37, 21, .909],
        ['11.) WAT, EP 30° 的 直角 SARI A He', 213, 129, 244, 40, .541],
        ['WED Ay 向 旗 转 到 AIG 的 位 置 ， 使 得 点 C, A. By', 460, 131, 287, 52, .626],
        ['伺', 226, 187, 10, 22, .682], ['条 直线 上 ， 那 么 旋转 角 等 于 (', 251, 187, 147, 33, .828],
        ['A', 227, 246, 6, 18, .929], ['30°', 245, 246, 16, 19, .965],
        ['B.', 338, 254, 10, 18, .799], ['60°', 357, 255, 16, 18, .967],
        ['Gs', 453, 263, 11, 18, .591], ['90°', 472, 264, 17, 18, .964],
        ['D.', 564, 268, 11, 19, .438], ['120°', 585, 268, 21, 20, .964],
        ['12.) 如 网 ， 将 A4BC 绕 点 4 逆 时 镍 旋转 80° 后 得 到 A4d/ B! Gi', 211, 299, 321, 42, .742],
        ['A. 82°', 225, 470, 35, 21, .9], ['B. 80°', 333, 477, 34, 21, .9],
        ['C. 78°', 450, 485, 30, 21, .9], ['D. 76°', 560, 493, 31, 21, .9],
      ] as const
      return [{ version: 1, coordinateSpace: 'normalized_1000', lines: lines.map(([text, x, y, width, height, confidence], index) =>
        ({ id: index + 1, text, confidence, rect: { x, y, width, height } })) }]
    },
  }
  @Controller('auth') class FixtureAuth {
    @Get('me') me(@Req() req: any) { return { id: req.user.id, activeRole: req.user.activeRole, availableRoles: req.user.roles, roles: req.user.roles, permissions: [] } }
  }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [FixtureAuth, PhotoStudyController, PhotoCoachingController, StudentNotebooksController, StudentWrongQuestionBookController, StudentUploadedWrongQuestionController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, { provide: QuestionCoachingService, useValue: common }, { provide: PhotoStudyService, useValue: photos }, { provide: StudentNotebooksService, useValue: notebooks },
    { provide: PhotoRecognitionService, useValue: new PhotoRecognitionService(prisma, ai, photos, refs) },
    { provide: PhotoCollectionService, useValue: new PhotoCollectionService(prisma, ai, owner, refs) },
    { provide: PhotoPageAgentService, useValue: new PhotoPageAgentService(prisma, ai, photos, refs, ocr as OcrService) },
    { provide: StudentUploadedWrongQuestionService, useValue: uploads },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(prisma)) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard }, { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ] }) class FixtureModule {}
  let mapFrames: string[] | undefined
  let mapFinished: Promise<void> | undefined
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  app.use((req: any, res: any, next: () => void) => {
    if (mapFrames && req.method === 'POST' && /\/coaching\/(?:map|action)\/stream$/.test(req.url)) {
      // Chrome may discard the response body after the reader cancels on an SSE error.
      const frames = mapFrames, write = res.write
      // The browser renders the verified delta before the database commit and done frame.
      mapFinished = new Promise<void>(resolve => res.once('close', () => resolve()))
      res.write = function (chunk: string, ...args: unknown[]) {
        frames.push(String(chunk))
        return write.call(this, chunk, ...args)
      }
    }
    if (measureFirst() && req.method === 'GET' && /\/photo-study\/batches\/[^/?]+$/.test(req.url)) {
      trace.reads = (trace.reads || 0) + 1
      if (readDelay) setTimeout(next, readDelay)
      else next()
      return
    }
    if (measureFirst() && req.method === 'POST' && req.url.endsWith('/transcribe/incremental-stream')) {
      const write = res.write
      res.write = function (chunk: string, ...args: unknown[]) {
        if (typeof chunk === 'string' && /"candidateId":"/.test(chunk)) trace.candidateSent ??= Date.now()
        return write.call(this, chunk, ...args)
      }
    }
    if (req.method === 'POST' && req.url.endsWith('/reselect')) reselectCalls++
    if (pausePresentation && req.method === 'POST' && req.url.endsWith('/presentation')) {
      resumePresentation = next
      const ready = pausePresentation; pausePresentation = null; ready()
      return
    }
    if (failFavoriteOnce && req.method === 'POST' && req.url.endsWith('/save-to-book')) {
      failFavoriteOnce = false
      res.status(503).json({ message: '合成收藏失败，请重试' })
    } else next()
  })
  let browser: any, page: any, currentWidth: number | undefined, currentTheme = 'garden'
  const transport: Array<Record<string, unknown>> = [], responseReads: Promise<void>[] = []
  const errors: string[] = []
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
    const image = await sharp({ create: { width: 100, height: 140, channels: 3, background: 'white' } }).png().toBuffer()
    const imageFile = join(temporary, 'synthetic-page.png'); await writeFile(imageFile, image)
    const secondImageFile = join(temporary, 'synthetic-second-page.png')
    await writeFile(secondImageFile, await sharp({ create: { width: 100, height: 140, channels: 3, background: '#fafafa' } }).png().toBuffer())
    const puppeteer = require('../../frontend/node_modules/puppeteer-core')
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    page = await browser.newPage(); page.setDefaultTimeout(12_000)
    await page.evaluateOnNewDocument((value: string, origin: string) => {
      if (window !== window.top || location.origin !== origin) return
      localStorage.setItem('xy-token', value); localStorage.setItem('xy-role', 'student')
      ;(window as any).__photoTestClicks = []
      document.addEventListener('click', event => { const element = event.target as Element; (window as any).__photoTestClicks.push({ tag: element.tagName, button: element.closest('button')?.textContent?.trim().slice(0, 100) || null }) }, true)
    }, token, new URL(base).origin)
    await page.setViewport({ width: 1440, height: 900 })
    if (originalStemImage) await t.test('#1066 numbered English photo opens the learning map without OCR or a second stem read', async t => {
      sample = '1066-stem-proof'
      const reportDir = join(evidence, '1066-stem-proof')
      await mkdir(reportDir, { recursive: true })
      const hash = createHash('sha256').update(await readFile(originalStemImage)).digest('hex')
      assert.equal(hash, '3a97a320a9daf7fb370f7be5fa97e32fa2347f589d226ef15130fcf40f8a8221')
      await page.goto(base + '/student/wrong-book', { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.header-actions .capture-action.upload', { visible: true })
      const recordingPath = process.env.PHOTO_1066_STEM_RECORDING
      const pauseForRecording = () => recordingPath ? new Promise(resolve => setTimeout(resolve, 1_200)) : undefined
      if (recordingPath) {
        const recording = await page.screencast({ path: recordingPath, fps: 15, overwrite: true })
        t.after(() => recording.stop())
      }
      await pauseForRecording()
      await page.click('.header-actions .capture-action.upload')
      await page.waitForFunction(() => new URL(location.href).searchParams.get('mode') === 'teacher')
      await pauseForRecording()
      const receipt = page.waitForResponse(response => response.request().method() === 'POST' && /\/batches\/[^/]+\/pages$/.test(new URL(response.url()).pathname))
      await (await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')).uploadFile(originalStemImage)
      assert.equal((await receipt).status(), 201)
      await page.waitForFunction(() => new URL(location.href).searchParams.has('batch'))
      const path = 'photo-study/batches/' + new URL(page.url()).searchParams.get('batch')
      try {
        const deadline = Date.now() + 12_000
        let batch = await call(path)
        while (Date.now() < deadline && [undefined, 'running'].includes(batch.pages[0]?.agent?.status)) {
          await new Promise(resolve => setTimeout(resolve, 50))
          batch = await call(path)
        }
        t.diagnostic(JSON.stringify({ upload: 201, hash, state: batch.pages[0]?.agent, candidateCount: batch.candidates.length, englishObserved }))
        assert.equal(batch.pages[0]?.agent?.status, 'ready', batch.pages[0]?.agent?.message)
        assert.equal(batch.candidates.length, 1)
        assert.ok(englishObserved.includes('independent-answer'))
        assert.ok(!englishObserved.includes('secondary-image-read-unavailable'))
        assert.equal(batch.candidates[0].card.title, englishStem)
        assert.deepEqual(batch.candidates[0].card.options, englishOptions)
        assert.equal(batch.candidates[0].source.pageId, batch.pages[0].id)
        const startLearning = await page.waitForSelector('.desktop-record .start-learning:not(:disabled)')
        await pauseForRecording()
        await startLearning.click()
        await page.waitForFunction(() => document.querySelector('.photo-session-coach .learning-map .rich-copy')?.textContent?.includes('yesterday'))
        const sessionPath = 'photo-study/sessions/' + new URL(page.url()).pathname.split('/').at(-1) + '/coaching'
        const saved = (await call(sessionPath)).learningMap
        assert.match(saved.content, /B. walked/)
        await page.screenshot({ path: join(reportDir, 'learning-map.png') })
        await pauseForRecording()
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.waitForFunction(() => document.querySelector('.photo-session-coach .learning-map .rich-copy')?.textContent?.includes('yesterday'))
        assert.deepEqual((await call(sessionPath)).learningMap, saved)
        await page.screenshot({ path: join(reportDir, 'refresh.png') })
        await pauseForRecording()
      } catch (error) {
        await page.screenshot({ path: join(reportDir, 'failure.png') })
        throw error
      }
    })
    for (const [scenario, label, image, message] of [
      ['1066-answer-only', 'a standalone answer continuation cannot persist a speculative question', answerOnlyImage, '请补拍原题'],
      ['1066-late-answer-ocr', 'answer-only evidence received while checking the reference still prevents a new card', answerOnlyImage, '本页只有作答'],
      ['1066-missing-options', 'a question that explicitly requires four choices cannot be solved with only two', join(__dirname, '../../docs/acceptance/photo-two-entry/images/F-missing-options.png'), '请补拍原题'],
    ] as const) await t.test('#1066 ' + label, async t => {
      sample = scenario
      const check = await browser.newPage()
      check.on('dialog', (dialog: any) => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
      t.after(() => check.close())
      await check.evaluateOnNewDocument((jwt: string) => {
        localStorage.setItem('xy-token', jwt); localStorage.setItem('xy-role', 'student')
      }, token)
      await check.setViewport({ width: 1440, height: 900 })
      const hash = createHash('sha256').update(await readFile(image)).digest('hex')
      if (image === answerOnlyImage) assert.equal(hash, '665ea339c5af0effa723a407c1d09982d0081859ed4305c0de725056eb9caf66')
      await check.goto(base + '/student/photo-study?mode=teacher', { waitUntil: 'domcontentloaded' })
      await (await check.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')).uploadFile(image)
      await check.waitForFunction((copy: string) => document.body.innerText.includes(copy), {}, message)
      const batchPath = 'photo-study/batches/' + new URL(check.url()).searchParams.get('batch')
      const batch = await call(batchPath)
      assert.equal(batch.pages[0].agent.status, 'uncertain')
      assert.deepEqual(batch.candidates, [])
      assert.equal(await prisma.photoStudyCandidate.count({ where: { batchId: batch.id } }), 0)
      if (scenario === '1066-late-answer-ocr') assert.deepEqual(negativeObserved, ['reference-started', 'answer-ocr-returned', 'reference-returned'])
      await check.reload({ waitUntil: 'domcontentloaded' })
      await check.waitForFunction((copy: string) => document.body.innerText.includes(copy), {}, message)
      assert.deepEqual((await call(batchPath)).candidates, [])
      t.diagnostic(JSON.stringify({ hash, status: batch.pages[0].agent.status, candidateCount: 0 }))
      await check.screenshot({ path: join(evidence, scenario + '.png') })
    })
    sample = 'desktop'

    const notebook = await call('wrong-question-notebooks', 'POST', { name: '桌面端验收错题本' })
    await page.goto(`${base}/student/photo-study?mode=collect&flow=incremental&notebook=${notebook.id}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('input[aria-label="选择题图"]')
    await (await page.$('input[aria-label="选择题图"]')).uploadFile(imageFile)
    await page.waitForSelector('[aria-label="识别结果"] .record:not(:disabled)')
    await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    assert.equal(await page.$('[aria-label="识别结果"] .source-image'), null, 'a text-only question does not repeat the original page in its card')
    const batchId = new URL(page.url()).searchParams.get('batch')
    assert.ok(batchId, 'the real upload returns its batch id')
    let persisted = await call(`photo-study/batches/${batchId}`)
    assert.equal(persisted.pages[0].agent.status, 'running', 'first question is available before the model completes')
    assert.equal(persisted.candidates.length, 2)
    assert.equal(persisted.candidates[0].card.userAnswer, '')
    const firstId = persisted.candidates[0].id
    assert.equal((await request(`photo-study/candidates/${firstId}/record`, 'POST', { expectedRevision: persisted.candidates[0].revision, expectedBatchRevision: persisted.revision, requestId: randomUUID() }, outsiderToken)).status, 404)
    await page.click('[aria-label="识别结果"] .record')
    await page.waitForFunction(() => document.querySelector('[aria-label="识别结果"] .record')?.textContent?.trim() === '已录入')
    persisted = await call(`photo-study/batches/${batchId}`)
    assert.equal(persisted.pages[0].agent.status, 'running')
    assert.equal(persisted.candidates[0].savedQuestionId, firstId)
    const saved = await call('photo-study/saved-questions')
    assert.equal(saved.find((item: any) => item.id === firstId)?.card.userAnswer, '')
    assert.equal(saved.find((item: any) => item.id === firstId)?.notebookId, notebook.id)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), 0)
    assert.equal((await request(`photo-study/batches/${batchId}`, 'GET', undefined, outsiderToken)).status, 404)
    const presentationBlocked = new Promise<void>(resolve => { pausePresentation = resolve })
    await page.click('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    await page.click('[aria-label="识别结果"] .edit')
    await page.$eval('.edit-form input', (input: HTMLInputElement) => { input.value = '7'; input.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.click('.edit-form button[type="submit"]')
    await page.waitForFunction(() => !document.querySelector('.edit-form') && document.querySelector('[aria-label="识别结果"] .answer')?.textContent?.includes('7'))
    persisted = await call(`photo-study/batches/${batchId}`)
    const edited = persisted.candidates.find((item: any) => item.source?.questionNo === '2')
    assert.equal(edited.card.userAnswer, '7')
    assert.equal(edited.savedQuestionId, null, 'the modified second question has not been recorded')
    assert.ok(failModel, 'controlled model is waiting for release')
    failModel!(); failModel = undefined; resumeModel = undefined
    await page.waitForSelector('[aria-label="整页识别未完成"] button', { visible: true })
    await presentationBlocked
    const retryResponse = page.waitForResponse((response: any) => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/transcribe/incremental-stream'), { timeout: 12000 })
    await page.click('[aria-label="整页识别未完成"] button')
    await new Promise(resolve => setTimeout(resolve, 900))
    assert.equal(reselectCalls, 0, 'retry waits for the in-flight view state save before reselecting')
    assert.ok(resumePresentation)
    ;(resumePresentation as unknown as () => void)(); resumePresentation = null
    const retry = await retryResponse.catch(async (error: Error) => { throw new Error(`${error.message}; modelCalls=${pageCalls}; batch=${JSON.stringify(await call(`photo-study/batches/${batchId}`))}; page=${(await page.$eval('main', (node: Element) => node.textContent || '')).slice(0, 1600)}`) })
    const retryId = JSON.parse(retry.request().postData() || '{}').requestId
    assert.ok(retryId, 'retry has its own request identity')
    await page.waitForFunction(async (id: string, jwt: string, requestId: string) => {
      const result = await fetch(`/api/student/photo-study/batches/${id}`, { headers: { Authorization: `Bearer ${jwt}` } })
      const agent = (await result.json()).data.pages[0].agent
      return agent?.requestId === requestId && agent.status === 'ready'
    }, {}, batchId, token, retryId).catch(async (error: Error) => { throw new Error(`${error.message}; modelCalls=${pageCalls}; retryId=${retryId}; batch=${JSON.stringify(await call(`photo-study/batches/${batchId}`))}; page=${(await page.$eval('main', (node: Element) => node.textContent || '')).slice(0, 1600)}`) })
    await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    await page.click('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    assert.match(await page.$eval('[aria-label="识别结果"] .title', (node: Element) => node.textContent || ''), /第 2 题/)
    assert.match(await page.$eval('[aria-label="识别结果"] .answer', (node: Element) => node.textContent || ''), /原作答\s*7/)
    await page.click('[aria-label="切换题目"] button[aria-label="第 1 题"]')
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', (node: Element) => node.textContent?.trim()), '已录入')
    assert.equal(await page.$$eval('[aria-label="识别范围"] .question-region', (items: Element[]) => items.length), 0, 'no per-question coordinates are fabricated')
    persisted = await call(`photo-study/batches/${batchId}`)
    assert.equal(persisted.candidates.length, 2)
    assert.equal(persisted.candidates.filter((item: any) => !!item.savedQuestionId).length, 1)
    assert.equal(persisted.candidates.find((item: any) => item.source?.questionNo === '2')?.id, edited.id, 'the edited question retains its authoritative identity after retry')
    assert.equal(persisted.candidates.find((item: any) => item.source?.questionNo === '2')?.card.userAnswer, '7', 'retry must preserve the user-edited answer in the authoritative record')
    await page.click('.photo-header button')
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    await page.waitForSelector('[aria-label="收藏题"] .question-row', { visible: true })
    assert.match(await page.$eval('[aria-label="收藏题"] .question-row', (node: Element) => node.textContent || ''), /第 1 题/)
    assert.equal(new URL(page.url()).searchParams.get('notebook'), String(notebook.id))
    t.diagnostic('desktop: real upload, real Nest/JWT and isolated PostgreSQL, controlled model SSE fails after first question; retry preserves blank answer in selected notebook, real return navigation and account isolation verified; no per-question positioning claimed')
    await t.test('an enrolled photo with coaching can be corrected only through a reviewed successor', async () => {
      const activeBatch = await call(`photo-study/batches/${batchId}`)
      const first = activeBatch.candidates.find((item: any) => item.id === firstId)
      assert.ok(first?.savedQuestionId && !first.sessionId)
      const start = { expectedRevision: first.revision, expectedBatchRevision: activeBatch.revision, requestId: randomUUID() }
      const { sessionId } = await call(`photo-study/candidates/${firstId}/teacher`, 'POST', start)
      const coach = `photo-study/sessions/${sessionId}/coaching`
      const before = await call(coach)
      await page.goto(`${base}/student/photo-study?mode=collect&flow=incremental&batch=${batchId}`, { waitUntil: 'domcontentloaded' })
      await (await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 1 题"]')).click()
      const panel = '[aria-label="识别结果"]'
      await page.waitForSelector(panel + ' .start-learning')
      await page.click(panel + ' .edit')
      await page.type('.edit-form input', '2')
      await page.click('.edit-form button[type="submit"]')
      await page.waitForSelector('.el-message-box', { visible: true })
      assert.match(await page.$eval('.el-message-box', (el: Element) => el.textContent || ''), /辅导记录将保留为历史/)
      await page.click('.el-message-box .el-button--primary')
      const pending = () => page.waitForFunction(() => document.querySelector('.desktop-record .record')?.textContent?.trim() === '核对并录入')
      await pending()
      const revised = await call(`photo-study/batches/${batchId}`)
      const next = revised.candidates.find((item: any) => item.lineage?.predecessorIds?.includes(firstId))
      assert.ok(next?.revisionNeedsReview && !next.sessionId && !next.savedQuestionId)
      const ids = async () => (await call('photo-study/saved-questions')).filter((row: any) => [firstId, next.id].includes(row.id)).map((row: any) => row.id)
      assert.deepEqual(await ids(), [])
      await page.reload({ waitUntil: 'domcontentloaded' })
      await pending()
      assert.match(await page.$eval(panel + ' .answer', (el: Element) => el.textContent || ''), /原作答\s*2/)
      await page.click(panel + ' .record')
      await (await page.waitForSelector('.el-message-box .el-button--primary', { visible: true })).click()
      await page.waitForFunction(() => document.querySelector('.desktop-record .record')?.textContent?.trim() === '已录入')
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction(() => document.querySelector('.desktop-record .record')?.textContent?.trim() === '已录入')
      assert.deepEqual(await ids(), [next.id])
      const history = await call(coach)
      assert.equal(history.historicalVersion, true)
      assert.deepEqual(history.messages, before.messages)
      assert.equal((await request(`photo-study/candidates/${firstId}/teacher`, 'POST', start)).status, 409)
    })
    if (!desktopOnly) {
      sample = 'mobile-collection'
      const mobile = await browser.newPage()
      try {
        await mobile.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
        await mobile.evaluateOnNewDocument((jwt: string) => {
          localStorage.setItem('xy-token', jwt); localStorage.setItem('xy-role', 'student')
        }, token)
        const rectangleFile = process.env.PHOTO_RECTANGLE_IMAGE || join(temporary, 'rectangle.png')
        if (!process.env.PHOTO_RECTANGLE_IMAGE) {
          await sharp(Buffer.from('<svg width="400" height="170" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="170" fill="white"/><rect x="24" y="16" width="240" height="104" fill="none" stroke="black" stroke-width="3"/><text x="116" y="150">8 cm</text><text x="285" y="75">5 cm</text></svg>')).png().toFile(rectangleFile)
        }
        await verifyMobileCollection({ page: mobile, base, call, request, prisma, userId: user.id, outsiderToken, rectangleFile, evidence: process.env.PHOTO_RECTANGLE_EVIDENCE })
      } finally {
        await mobile.close()
      }
    }
    // Real upload, stream, database and UI. The fixed response cadence isolates application overhead.
    const registered = process.env.PHOTO_FIXED_FIVE_REGISTERED
    for (const delay of registered ? [0, 120] : [120]) for (const mode of ['teacher', 'collect']) for (let round = 1; round <= (registered ? 3 : 1); round++) {
      await t.test('nine questions, late OCR, ' + mode + ' GET +' + delay + 'ms round ' + round, async t => {
        readDelay = delay
        sample = 'first-card'
        trace = {}
        const check = await browser.newPage()
        check.setDefaultTimeout(12_000)
        check.on('dialog', (dialog: any) => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
        await check.setViewport({ width: 1440, height: 900 })
        const action = mode === 'teacher' ? '.start-learning' : '.record'
        let negotiated = false
        check.on('request', (req: any) => {
          if (req.url().endsWith('/transcribe/incremental-stream')) negotiated = req.headers()['x-photo-first-batch'] === '1'
        })
        await check.evaluateOnNewDocument((jwt: string, button: string) => {
          localStorage.setItem('xy-token', jwt)
          localStorage.setItem('xy-role', 'student')
          const marks: Record<string, number> = {}
          ;(window as any).firstCardTimes = marks
          window.addEventListener('change', event => {
            if (event.target instanceof HTMLInputElement && event.target.getAttribute('aria-label') === '选择题图') marks.selected ??= Date.now()
          }, true)
          const originalFetch = window.fetch
          window.fetch = async (url, init) => {
            const response = await originalFetch(url, init)
            if (String(url).endsWith('/transcribe/incremental-stream')) {
              const reader = response.clone().body!.getReader()
              void (async () => {
                const decoder = new TextDecoder()
                let text = ''
                while (true) {
                  const part = await reader.read()
                  if (part.done) break
                  text += decoder.decode(part.value, { stream: true })
                  if (text.includes('"candidateId":"')) marks.received ??= Date.now()
                  if (text.includes('"firstBatch":{')) marks.snapshot ??= Date.now()
                  if (text.includes('event: done')) marks.done ??= Date.now()
                }
              })().catch(() => {})
            }
            return response
          }
          const observe = () => {
            const card = document.querySelector('.desktop-record .card')
            const rect = card?.getBoundingClientRect()
            if (rect && rect.width > 0 && rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight
              && card?.querySelector('.title')?.textContent?.includes('Exercise 1') && card.querySelectorAll('.option').length === 4
              && /原作答\s*A/.test(card.querySelector('.answer')?.textContent || '')) {
              marks.visible ??= Date.now()
              const target = card.querySelector(button + ':not(:disabled)')
              const r = target?.getBoundingClientRect()
              if (r && r.width && target?.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) marks.action ??= Date.now()
            }
            if (document.querySelectorAll('.desktop-record nav button').length === 9 && !document.querySelector('.desktop-recognition-progress')) marks.all ??= Date.now()
            if (!marks.all || !marks.action) requestAnimationFrame(observe)
          }
          requestAnimationFrame(observe)
        }, token, action)
        const out = process.env.PHOTO_CROSS_PAGE_OUT
        let recording: any
        t.after(async () => { await recording?.stop(); await check.close() })
        await check.goto(base + '/student/wrong-book', { waitUntil: 'domcontentloaded' })
        await check.waitForSelector('.header-actions .capture-action.upload', { visible: true })
        await check.click('.header-actions .capture-action.upload')
        await check.waitForSelector('.capture-intent button[aria-pressed="true"]')
        if (mode === 'collect') {
          await check.click('.capture-intent button:nth-child(2)')
          await check.waitForSelector('.capture-intent button:nth-child(2)[aria-pressed="true"]')
        }
        const input = await check.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
        check.on('response', (res: any) => {
          if (res.request().method() === 'POST' && res.url().endsWith('/pages')) trace.uploaded = Date.now()
        })
        if (delay && round === 1 && out) {
          await mkdir(out, { recursive: true })
          await check.addStyleTag({ content: 'img, svg image, canvas { visibility: hidden !important }' })
          recording = await check.screencast({ path: join(out, 'first-' + mode + '.webm'), fps: 15, overwrite: true })
        }
        await input.uploadFile(registered || imageFile)
        await check.waitForFunction(() => (window as any).firstCardTimes.action)
        const batchPath = 'photo-study/batches/' + new URL(check.url()).searchParams.get('batch')
        const readsAtFirstVisible = await check.evaluate(() => performance.getEntriesByType('resource')
          .filter(entry => /\/photo-study\/batches\/[^/?]+$/.test(entry.name)
            && performance.timeOrigin + entry.startTime >= (window as any).firstCardTimes.received
            && performance.timeOrigin + entry.startTime < (window as any).firstCardTimes.visible).length)
        const response = check.waitForResponse((res: any) => res.request().method() === 'POST'
          && res.url().endsWith(mode === 'teacher' ? '/teacher' : '/record'))
        await check.click('.desktop-record ' + action)
        const saved = await response
        assert.ok(saved.ok(), 'first action returned ' + saved.status())
        const accepted = Date.now()
        if (mode === 'collect') await check.waitForFunction(() => (window as any).firstCardTimes.all)
        const marks = await check.evaluate(() => (window as any).firstCardTimes)
        const times = { ...marks, accepted, ...trace }
        t.diagnostic(JSON.stringify({ firstCard: mode, delay, round, ...Object.fromEntries(Object.entries(times)
          .map(([key, ms]) => [key, key === 'reads' ? ms : Number(ms) - marks.selected])) }))
        assert.ok(marks.visible && marks.action && marks.all && marks.selected && marks.done && trace.uploaded)
        assert.ok(marks.visible <= marks.action && marks.action <= accepted)
        const view = await call(batchPath)
        assert.equal(view.pages[0].agent.status, 'ready')
        assert.equal(new Set(view.candidates.map((q: any) => q.id)).size, 9)
        assert.deepEqual(view.candidates.map((q: any) => q.source.questionNo), traceQuestions.map(q => q.questionNo))
        const first = view.candidates[0]
        assert.equal(first.card.options.length, 4)
        assert.equal(first.card.userAnswer, 'A')
        assert.equal(view.candidates[1].card.userAnswer, '')
        assert.equal(view.candidates[3].card.userAnswer, '')
        if (mode === 'teacher') assert.ok(first.sessionId)
        else assert.equal(first.savedQuestionId, first.id)
        assert.ok(marks.visible < trace.tail, 'first card should precede the other eight questions')
        assert.ok(negotiated && marks.snapshot && marks.received, 'the first event carries a requested batch snapshot')
        assert.equal(readsAtFirstVisible, 0, 'render the first card without a second trip to fetch its batch')
      })
    }
    sample = 'upload-formats'
    await t.test('JPEG, PNG, WebP and HEIC reach recognition from both entries', t =>
      verifyUploadFormats({ t, browser, base, token, call, prisma, temporary, evidence, desktopOnly,
        setMissingProof: value => { missingFormatProof = value } }))

    crossPage = true
    await t.test('desktop photo practice and cross-page study', t => matrix.run({ page, base, call, prisma, user, t, imageFile }))
    if (!desktopOnly) {
      await t.test('mobile linked material, solution formatting and collection', t => matrix.runMobileCollection({ page, base, call, prisma, user, t }))
      if (process.env.PHOTO_997_FOUR_SHEET) await matrix.runMobileFour({ page, base, call, prisma, user, t, sheet: process.env.PHOTO_997_FOUR_SHEET })
    }

    await t.test('#1456 wrongbook learning loop', async t => {
      const { runLearningLoop } = await import('../../tests/e2e/specs/wrongbook-learning-loop.spec.mjs')
      try {
        const englishStem = 'Yesterday we walked to school. Which word tells us when it happened?'
        const englishImage = join(temporary, 'english-time-clue.png')
        await sharp(Buffer.from('<svg width="890" height="110" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="20" y="60" font-size="20">1. ' + englishStem + '</text></svg>')).png().toFile(englishImage)
        await runLearningLoop(t, {
          page, base, call, evidence, englishPhotoChoices, englishImage, englishStem,
          imageDir: resolve(__dirname, '../../docs/acceptance/photo-two-entry/images'),
          useLegacyObjectiveRound: async (sessionId: string, roundId: string) => {
            const row = await prisma.photoStudySession.findFirstOrThrow({ where: { id: sessionId, userId: user.id } })
            const state = structuredClone(row.coachingState) as unknown as CoachingState
            const round = state.dialoguePractice?.rounds.find(item => item.id === roundId)
            assert.ok(round?.question.verifiedObjectiveAnswer, 'start from the real generated card')
            assert.deepEqual(round.responses, [])
            // Reconstruct only the pre-Phase-B question shape in the disposable PG fixture.
            delete round.question.verifiedObjectiveAnswer
            const { count } = await prisma.photoStudySession.updateMany({
              where: { id: sessionId, userId: user.id, revision: row.revision },
              data: { coachingState: JSON.parse(JSON.stringify(state)), revision: { increment: 1 } },
            })
            assert.equal(count, 1)
          },
          prepare: (model: typeof learningLoopModel, withStudentWork: boolean, reference: boolean, history: boolean) => {
            matrix.nextLearningLoopPage(withStudentWork, reference, history ? englishStem : undefined)
            learningLoopModel = model
          },
        })
      } finally { learningLoopModel = undefined }
    })

    crossPage = false
    for (const width of [1024, 1440]) await t.test('#1591 desktop whole page recovers within one upload at ' + width, async t => {
      const out = process.env.PHOTO_CROSS_PAGE_OUT && join(process.env.PHOTO_CROSS_PAGE_OUT, 'first-page', String(width))
      if (out) await mkdir(out, { recursive: true })
      const png = join(temporary, 'first-page.png')
      await sharp(Buffer.from(stickImage)).png().toFile(png)
      const item = { ...clozeCandidate('sticks', '1', stickProblem), printedStemVisible: true, hasVisualMaterial: true,
        card: { title: stickProblem, type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }
      const inputs: string[] = []
      let submissions = 0, corrections = 0
      const observe = (request: any) => {
        if (request.method() === 'POST' && request.url().endsWith('/transcribe/incremental-stream')) submissions++
      }
      learningLoopModel = body => {
        if (!body.tools?.some((tool: any) => tool.function.name === 'propose_page_questions')) return undefined
        const source = body.messages[1].content.find((part: any) => part.type === 'image_url')
        inputs.push(createHash('sha256').update(source.image_url.url).digest('hex'))
        if (width === 1440 && inputs.length === 1) return new Response(null, { status: 503 })
        const rejected = width === 1024 && !body.messages.some((message: any) =>
          message.role === 'tool' && message.content.includes('invalid_arguments') && message.content.includes('assessment'))
        if (!rejected && width === 1024) corrections++
        const proposal = rejected ? { ...item, assessment: { ...item.assessment, placeholder: true } } : item
        return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [
          { index: 0, id: 'page-' + inputs.length, type: 'function', function: { name: 'propose_page_questions', arguments: JSON.stringify({ questions: [proposal] }) } },
        ] }, finish_reason: 'tool_calls' }] }])
      }
      const shot = async (name: string) => {
        if (!out) return
        await page.evaluate(() => document.fonts.ready.then(() => true))
        await page.screenshot({ path: join(out, name + '.png') })
        await new Promise(resolve => setTimeout(resolve, 900))
      }
      let recording
      page.on('request', observe)
      try {
        await page.setViewport({ width, height: 900, isMobile: false, hasTouch: false })
        await page.goto(base + '/student/wrong-book?book=list&status=all', { waitUntil: 'domcontentloaded' })
        await page.waitForSelector('.capture-action:not(:disabled)')
        if (out) recording = await page.screencast({ path: join(out, 'first-page.webm'), fps: 12, overwrite: true })
        await shot('entry')
        await page.click('.capture-action:not(:disabled)')
        await (await page.waitForSelector('.capture-intent button:first-child[aria-pressed=true]')).click()
        const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
        await shot('upload')
        await upload.uploadFile(png)
        const start = '.desktop-record .start-learning:not(:disabled)'
        await page.waitForSelector(start + ', [aria-label="整页识别未完成"]', { visible: true })
        const batch = new URL(page.url()).searchParams.get('batch')
        assert.ok(batch)
        const path = 'photo-study/batches/' + batch
        const saved = await call(path)
        await shot('result')
        t.diagnostic(JSON.stringify({ width, submissions, attempts: inputs.length, corrections, status: saved.pages[0].agent.status, count: saved.candidates.length }))
        assert.equal(saved.pages[0].agent.status, 'ready')
        assert.equal(saved.pages.length, 1)
        assert.equal(saved.candidates.length, 1)
        assert.equal(saved.candidates[0].card.title, stickProblem)
        assert.equal(inputs.length, 2)
        assert.equal(new Set(inputs).size, 1)
        assert.equal(corrections, width === 1024 ? 1 : 0)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.waitForSelector(start, { visible: true })
        await shot('reload')
        const read = await call(path)
        assert.deepEqual(read.candidates, saved.candidates)
        assert.equal(read.pages[0].agent.requestId, saved.pages[0].agent.requestId)
        assert.equal(submissions, 1)
        assert.equal(inputs.length, 2)
      } finally {
        learningLoopModel = undefined
        page.off('request', observe)
        await recording?.stop()
      }
    })

    await page.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false })
    await t.test('#1591 desktop photo rejects contradictory calculations before display, retries in place and reopens the same map', async t => {
      const out = process.env.PHOTO_CROSS_PAGE_OUT && join(process.env.PHOTO_CROSS_PAGE_OUT, '1591')
      if (out) await mkdir(out, { recursive: true })
      const png = join(temporary, 'triangle.png')
      await sharp(Buffer.from(stickImage)).png().toFile(png)
      const item = { ...clozeCandidate('sticks', '1', stickProblem), printedStemVisible: true, hasVisualMaterial: true,
        card: { title: stickProblem, type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }
      const drafts = [
        '第一问，3+4=7，不能围成三角形。第二问，3+4=6，依然不能围成三角形。',
        '第一问，3+4=7，不能围成三角形。第二问，3+4=7>6，依然不能围成三角形。',
        stickSolution,
      ]
      let attempts = 0
      const turns = [
        { ask: '回到原题，把第一根改成5厘米呢？', proof: '4+5=9>7', reply: '第一根改成5厘米后，4+5=9>7，可以围成三角形。原来3+4=7，两边之和等于第三边，围不成。' },
        { ask: '再把第二根改成6厘米呢？', proof: '5+6=11>7', reply: '保留第一根5厘米，第二根改成6厘米后，5+6=11>7，可以围成三角形。' },
        { ask: '回到原题，同时把第一根改成2厘米，第二根改成6厘米呢？', proof: '2+6=8>7', reply: '同时改两根后，2+6=8>7，可以围成三角形。' },
      ]
      const discussions: string[] = []
      const tools: string[] = []
      const calls: string[] = []
      learningLoopModel = body => {
        calls.push(body.tools?.[0]?.function?.name ?? (body.stream ? 'stream' : 'complete'))
        if (body.tools?.some((tool: any) => tool.function.name === 'propose_page_questions')) {
          return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [
            { index: 0, id: 'stick-proposal', type: 'function', function: { name: 'propose_page_questions', arguments: JSON.stringify({ questions: [item] }) } },
          ] }, finish_reason: 'tool_calls' }] }])
        }
        if (body.tools?.some((tool: any) => tool.function.name === 'confirm_page_question_stems')) return sendStemProof(body, [item])
        if (!body.messages[0].content.includes('三边核算')) return undefined
        const instruction = body.messages[0].content
        const turn = turns.filter(item => body.messages.some((m: any) => m.role === 'user' && m.content === item.ask)).at(-1)
        if (turn) {
          assert.ok(instruction.includes('"' + turn.proof + '"'), turn.proof)
          discussions.push(turn.proof)
          if (turn === turns[0] && discussions.length <= 2) {
            const content = body.stream ? '4+5=8>7，可以围成。' : '4+5=9>7，不可能围成三角形。'
            if (body.stream) return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }])
            assert.match(body.messages.at(-1).content, /本轮追问/)
            return Response.json({ choices: [{ message: { content }, finish_reason: 'stop' }] })
          }
          if (!body.stream) {
            assert.match(body.messages.at(-1).content, /计算工具复核未通过/)
            return Response.json({ choices: [{ message: { content: turn.reply }, finish_reason: 'stop' }] })
          }
          const content = turn === turns[1] ? '现在的比较是3+6=9>7。'
            : turn === turns[2] ? '2+4=6<7，所以不能围成三角形。' : turn.reply
          return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }])
        }
        assert.ok(body.messages[1].content.some((c: any) => c.type === 'image_url'))
        assert.ok(body.messages[1].content.some((c: any) => c.type === 'text' && JSON.parse(c.text).question.title === stickProblem))
        for (const sum of ['3+4=7', '3+7=10>4', '4+7=11>3', '3+4=7>6', '3+6=9>4', '4+6=10>3']) {
          assert.ok(instruction.includes('"' + sum + '"'), sum)
        }
        tools.push(instruction.slice(instruction.indexOf('三边核算')))
        const content = drafts[attempts++]
        assert.ok(content)
        if (!body.stream) {
          assert.match(body.messages.at(-1).content, /计算工具复核未通过/)
          return Response.json({ choices: [{ message: { content }, finish_reason: 'stop' }] })
        }
        return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }])
      }
      const click = async (selector: string) => (await page.waitForSelector(selector, { visible: true })).click()
      const shot = async (name: string) => {
        if (!out) return
        await page.evaluate(() => document.fonts.ready.then(() => true))
        await page.screenshot({ path: join(out, name + '.png') })
        if (recording) await new Promise(resolve => setTimeout(resolve, 1050))
      }
      const originalVisible = () => page.waitForFunction(() => (document.querySelector('.question-content .original-image img') as HTMLImageElement)?.naturalWidth > 0)
      const learned = () => page.waitForFunction(() => document.querySelector('.learning-map .rich-copy')?.textContent?.includes('可以围成三角形'))
      let recording
      try {
        await page.goto(base + '/student/wrong-book?book=list&status=all', { waitUntil: 'domcontentloaded' })
        await page.waitForSelector('.capture-action:not(:disabled)')
        if (out) recording = await page.screencast({ path: join(out, 'desktop.webm'), fps: 12, overwrite: true })
        await shot('entry')
        await click('.capture-action:not(:disabled)')
        await click('.capture-intent button:first-child[aria-pressed=true]')
        const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
        await shot('upload')
        await upload.uploadFile(png)
        const start = '.desktop-record .start-learning:not(:disabled)'
        await page.waitForSelector(start)
        const batch = new URL(page.url()).searchParams.get('batch')
        assert.ok(batch)
        const batchPath = 'photo-study/batches/' + batch
        const [{ id, card }] = (await call(batchPath)).candidates
        assert.equal(card.title, stickProblem)
        await shot('recognized')
        mapFrames = []
        await click(start)
        await page.waitForFunction(() => document.querySelector('.photo-session-coach .error')?.textContent?.includes('重试'))
        const session = new URL(page.url()).pathname.split('/').at(-1)
        const path = 'photo-study/sessions/' + session + '/coaching'
        await mapFinished
        const first = mapFrames.join('')
        assert.match(first, /event: error/)
        assert.doesNotMatch(first, /event: (delta|done|answer_preview)|3\+4=6|依然不能/)
        assert.equal(attempts, 2)
        const rejected = await call(path)
        assert.equal(rejected.learningMap, undefined)
        assert.equal(rejected.phase, 'guide')
        assert.equal(rejected.question.hasSourceImage, true)
        assert.doesNotMatch(JSON.stringify(rejected), /3\+4=6|依然不能/)
        await originalVisible()
        await shot('retry')
        mapFrames = []
        await click('.learning-map > button')
        await learned()
        await mapFinished
        const second = mapFrames.join('')
        assert.match(second, /event: done/)
        assert.doesNotMatch(second, /3\+4=6|依然不能/)
        const saved = await call(path)
        assert.equal(saved.learningMap.content, stickSolution)
        assert.equal(saved.phase, rejected.phase)
        assert.equal(saved.question.title, rejected.question.title)
        assert.deepEqual(saved.messages.slice(0, rejected.messages.length), rejected.messages)
        await shot('verified')
        await page.reload({ waitUntil: 'domcontentloaded' })
        await learned()
        await originalVisible()
        assert.deepEqual((await call(path)).learningMap, saved.learningMap)
        await shot('refresh')
        await click('.coach-back[aria-label="返回本次上传"]')
        await page.waitForSelector(start)
        assert.equal(new URL(page.url()).searchParams.get('batch'), batch)
        await click(start)
        await learned()
        await originalVisible()
        assert.equal(new URL(page.url()).pathname.split('/').at(-1), session)
        const reopened = await call(path)
        assert.deepEqual(reopened.learningMap, saved.learningMap)
        assert.deepEqual(reopened.messages, saved.messages)
        assert.equal(reopened.phase, saved.phase)
        assert.equal((await call(batchPath)).candidates.length, 1)
        assert.equal(await prisma.photoStudySession.count({ where: { candidateId: id, userId: user.id } }), 1)
        assert.equal(attempts, 3)
        await shot('reopen')
        const input = '.photo-session-coach textarea[aria-label="给教练的消息"]:not([readonly])'
        const submit = '.photo-session-coach .input-row button[type="submit"]:not(:disabled)'
        await page.waitForSelector(input, { visible: true })
        await page.type(input, turns[0].ask)
        mapFrames = []
        await click(submit)
        await page.waitForSelector('.learning-panel > .error', { visible: true })
        await mapFinished
        const refused = mapFrames.join('')
        assert.match(refused, /event: error/)
        assert.match(refused, /"code":"photo_reply_rejected"/)
        assert.match(refused, /"status":503/)
        assert.doesNotMatch(refused, /event: (delta|done)|4\+5=8|不可能围成/)
        assert.equal(discussions.length, 2)
        assert.match(await page.$eval('.learning-panel > .error', el => el.textContent), /暂时无法核对/)
        const checkDraft = async () => {
          await page.waitForSelector(submit, { visible: true })
          assert.equal(await page.$eval(input, el => (el as HTMLTextAreaElement).value), turns[0].ask)
          assert.ok(await page.$('.phase-steps button:last-child:enabled'))
          const unchanged = await call(path)
          assert.equal(unchanged.version, reopened.version)
          assert.deepEqual(unchanged.messages, reopened.messages)
          assert.deepEqual(unchanged.learningMap, reopened.learningMap)
          await originalVisible()
        }
        await checkDraft()
        await shot('refused')
        await page.reload({ waitUntil: 'domcontentloaded' })
        await learned()
        await checkDraft()
        await shot('editable')
        t.diagnostic('1591 rejected chat: no draft output or write; draft, editable composer and practice navigation survive reload')
        for (const [index, turn] of turns.entries()) {
          await page.waitForSelector(input, { visible: true })
          if (index) await page.type(input, turn.ask)
          mapFrames = []
          await click(submit)
          const visible = () => page.waitForFunction((reply: string) => {
            const row = [...document.querySelectorAll('.conversation .message.assistant .rich-copy')]
              .find(node => node.textContent?.includes(reply))
            const panel = row?.closest('.conversation')
            if (!row || !panel) return false
            row.scrollIntoView({ block: 'nearest', behavior: 'instant' })
            const box = row.getBoundingClientRect(), view = panel.getBoundingClientRect()
            return box.height > 0 && box.top >= Math.max(view.top, 0) - 1 && box.bottom <= Math.min(view.bottom, innerHeight) + 1
          }, {}, turn.reply)
          await visible()
          await mapFinished
          assert.match(mapFrames.join(''), /event: done/)
          assert.doesNotMatch(mapFrames.join(''), /3\+6=9>7|2\+4=6<7/)
          const changed = await call(path)
          assert.equal(changed.messages.length, reopened.messages.length + 2 * (index + 1))
          assert.deepEqual(changed.messages.slice(-2).map((m: any) => m.content), [turn.ask, turn.reply])
          assert.deepEqual(changed.learningMap, saved.learningMap)
          await page.reload({ waitUntil: 'domcontentloaded' })
          await visible()
          assert.deepEqual((await call(path)).messages, changed.messages)
          await shot('change-' + (index + 1))
        }
        assert.deepEqual(discussions, ['4+5=9>7', '4+5=9>7', '4+5=9>7', '5+6=11>7', '5+6=11>7', '2+6=8>7', '2+6=8>7'])
        t.diagnostic('1591 simultaneous changes: 2+4=6<7 withheld, 2+6=8>7 persisted after refresh')
        t.diagnostic('1591 same-session changes after reload: 4+5=9>7 then 5+6=11>7; stale 3+6=9>7 withheld before display and save')
        if (out) await writeFile(join(out, 'checked.json'), JSON.stringify({ tools, attempts, discussions, rejectedChat: 'no body, no write, editable after refresh', first: 'no body, no map', saved: saved.learningMap.content, sameSession: true, copies: 1 }))
        t.diagnostic('tool 3+4=7, 3+4=7>6 · rejected two drafts without publishing · retry saved once · refresh and re-entry kept the original and session')
      } catch (error) {
        t.diagnostic('1591 fixture requests ' + calls.join(', '))
        await shot('failure')
        throw error
      } finally {
        learningLoopModel = undefined
        mapFrames = undefined
        await recording?.stop()
      }
    })

    await t.test('#1332 desktop photo maps the shared table and completes the first signed-mileage variant', async () => {
      sample = 'mileage-learning-map'
      await page.goto(base + '/student/photo-study?mode=teacher', { waitUntil: 'domcontentloaded' })
      const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      const image = process.env.PHOTO_WX1888_ORIGINAL || imageFile
      const receiptPath = process.env.PHOTO_MILEAGE_SOURCE_RECEIPT
      if (receiptPath) {
        const { uploadRegisteredPhoto } = require('../../scripts/photo-source-evidence.mjs')
        const receipt = await uploadRegisteredPhoto(page, {
          async setInputFiles({ name, buffer }: { name: string; buffer: Buffer }) {
            const verifiedImage = join(temporary, name)
            await writeFile(verifiedImage, buffer, { mode: 0o600 })
            await upload.uploadFile(verifiedImage)
          },
        }, {
          imagePath: image, caseId: 'WX-20261125-1888-Q23', repository: 'qshanx/xiangyang',
          head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
        })
        await writeFile(receiptPath, JSON.stringify(receipt), { mode: 0o600 })
      } else {
        await upload.uploadFile(image)
      }
      await page.waitForSelector('.desktop-record .question-table-scroll')
      assert.equal((await page.$$('.desktop-record nav button')).length, 1)
      const batch = new URL(page.url()).searchParams.get('batch')
      assert.ok(batch)
      await (await page.waitForSelector('.desktop-record .start-learning:not(:disabled)')).click()
      const map = await page.waitForSelector('.photo-session-coach .learning-map', { visible: true })
      await page.waitForFunction(() => !!document.querySelector('.photo-session-coach .learning-map .rich-copy'))
      const session = new URL(page.url())
      const path = 'photo-study/sessions/' + session.pathname.split('/').at(-1) + '/coaching'
      const opened = await call(path)
      assert.match(opened.learningMap?.content || '', /33\.60/)
      assert.doesNotMatch(opened.learningMap.content, /10\.25/)
      assert.match(await map.evaluate(element => element!.textContent || ''), /33\.60/)
      const evidenceDir = process.env.PHOTO_MILEAGE_MAP_EVIDENCE
      if (evidenceDir) {
        await mkdir(evidenceDir, { recursive: true })
        await map.screenshot({ path: join(evidenceDir, 'mileage-map.png') })
      }
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction(() => document.querySelector('.photo-session-coach .learning-map')?.textContent?.includes('33.60'))
      assert.deepEqual((await call(path)).learningMap, opened.learningMap)

      const originalRandom = Math.random
      let recording
      try {
        if (process.env.PHOTO_MILEAGE_RECORDING) {
          await page.addStyleTag({ content: 'img { visibility: hidden !important; }' })
          recording = await page.screencast({ path: process.env.PHOTO_MILEAGE_RECORDING, fps: 15, overwrite: true })
        }
        const holdFrame = () => recording ? new Promise<void>(resolve => setTimeout(resolve, 800)) : Promise.resolve()
        await holdFrame()
        Math.random = () => 0.2
        await (await page.waitForSelector('.phase-steps button:last-child:not(:disabled)')).click()
        const choice = '.question-card input[type="radio"][value="B"]'
        await page.waitForSelector(choice + ':not(:disabled)')
        const initial = (await call(path)).dialoguePractice.rounds[0]
        assert.equal(initial.prompt, mileagePractice)
        assert.deepEqual(initial.options, mileageOptions)
        assert.deepEqual(initial.responses, [])
        assert.match(await page.$eval(choice, node => node.closest('label')?.querySelector('.katex-html')?.textContent || ''), /=44/)
        await holdFrame()
        await page.click(choice)
        const answered = page.waitForResponse(response => response.url().endsWith('/coaching/action') &&
          JSON.parse(response.request().postData() || '{}').action === 'dialogue_answer')
        await page.click('.question-card button.primary:not(:disabled)')
        assert.ok((await answered).ok())
        await page.waitForFunction(() => /回答正确|暂未判定/.test(document.querySelector('.question-card')?.textContent || ''))
        await holdFrame()
        if (evidenceDir) await (await page.waitForSelector('.question-card')).screenshot({ path: join(evidenceDir, 'mileage-first-answer.png') })
        const graded = await call(path)
        assert.deepEqual(graded.dialoguePractice.rounds[0].responses.map(receipt => [receipt.answer, receipt.verdict]), [['B', 'correct']],
          'the first 44 km answer must be correct even when the independent model lacks a reliable result')
        assert.equal(mileageGradeCalls, 0)
        assert.equal(graded.canComplete, true)
        await page.click('.learning-controls .stage-next:not(:disabled)')
        await page.waitForSelector('.coaching-completed')
        await holdFrame()
        const finished = await call(path)
        assert.ok(finished.completion?.completedAt)
        await page.click('.learning-controls .stage-next')
        await page.waitForFunction(() => document.querySelector('.start-learning')?.textContent?.trim() === '查看学习记录')
        await holdFrame()
        assert.equal(new URL(page.url()).searchParams.get('batch'), batch)
        await page.click('.start-learning:not(:disabled)')
        await page.waitForSelector('.coaching-completed')
        assert.equal(new URL(page.url()).pathname, session.pathname)
        await page.click('.phase-steps button:last-child:not(:disabled)')
        await page.waitForFunction(() => document.querySelector('.question-card')?.textContent?.includes('回答正确'))
        const restored = await call(path)
        assert.deepEqual(restored.completion, finished.completion)
        assert.deepEqual(restored.dialoguePractice.rounds, graded.dialoguePractice.rounds)
        if (evidenceDir) await page.screenshot({ path: join(evidenceDir, 'mileage-restored.png') })
        await holdFrame()
      } finally {
        Math.random = originalRandom
        await recording?.stop()
      }
    })
    const clozeImage = process.env.PHOTO_WX1900_ORIGINAL || imageFile
    const clozeScenarios = [
      { sample: 'shared-cloze', title: 'repairs split blanks as one passage card', calls: 2 },
      { sample: 'full-page-coverage', title: 'includes all sections on the first whole-page recognition', calls: 1 },
    ]
    for (const scenario of clozeScenarios) for (const mode of ['teacher', 'collect']) await t.test('desktop ' + mode + ' ' + scenario.title, async () => {
      sample = scenario.sample
      sharedClozeCalls = 0
      const previousReselects = reselectCalls
      await page.goto(base + '/student/wrong-book', { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.header-actions .capture-action.upload', { visible: true })
      await page.click('.header-actions .capture-action.upload')
      await page.waitForSelector('.capture-intent button:first-child[aria-pressed="true"]')
      if (mode === 'collect') await page.click('.capture-intent button:nth-child(2)')
      await page.waitForFunction((expected: string) => new URL(location.href).searchParams.get('mode') === expected, {}, mode)
      const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await upload.uploadFile(clozeImage)
      await page.waitForFunction(() => new URL(location.href).searchParams.has('batch'))
      const batchId = new URL(page.url()).searchParams.get('batch')
      assert.ok(batchId)
      const batchPath = 'photo-study/batches/' + batchId
      let batch = await call(batchPath)
      const deadline = Date.now() + 12000
      while (Date.now() < deadline && [undefined, 'running'].includes(batch.pages[0]?.agent?.status)) {
        await new Promise(resolve => setTimeout(resolve, 30))
        batch = await call(batchPath)
      }
      assert.equal(batch.pages[0]?.agent?.status, 'ready', batch.pages[0]?.agent?.message || 'recognition did not finish')
      const wholePage = scenario.sample === 'full-page-coverage'
      const expectedNumbers = wholePage ? ['I', 'II', 'III']
        : ['I', ...Array.from({ length: 12 }, (_, index) => 'II-' + (index + 1)), 'III']
      assert.deepEqual(batch.candidates.map(candidate => candidate.source?.questionNo), expectedNumbers,
        wholePage ? 'the first whole-page result must contain exactly the three original sections'
          : 'the corrected proposal must save the full passage once')
      assert.equal(sharedClozeCalls, scenario.calls, 'first recognition uses one proposal; a split upstream proposal requires correction')
      assert.equal(reselectCalls, previousReselects, 'full-page recognition does not need a manual reframe')
      const stored = await prisma.photoStudyCandidate.findMany({ where: { batchId } })
      assert.equal(stored.length, expectedNumbers.length, 'the stream must never save discarded split candidates')
      const candidates = '.desktop-record nav button'
      await page.waitForFunction((selector: string, count: number) => document.querySelectorAll(selector).length === count, {}, candidates, expectedNumbers.length)
      await page.click(candidates + ':first-child')
      await page.waitForFunction(() => document.querySelector('.desktop-record .title')?.textContent?.includes('book, chair, pen, ruler, basket, ball, clock, desk'))
      const wordBank = await page.$eval('.desktop-record .title', (node: Element) => node.textContent || '')
      assert.deepEqual([...wordBank.matchAll(/\b(\d+)\. Fill the blank/g)].map(match => Number(match[1])),
        Array.from({ length: 8 }, (_, index) => index + 1), 'the grouped word bank retains all eight sentences')
      const title = '.desktop-record .title'
      let visibleWordForms = ''
      if (wholePage) {
        await page.click(candidates + ':nth-child(2)')
        await page.waitForFunction((selector: string) => document.querySelector(selector)?.textContent?.includes('用括号内所给词的适当形式填空'), {}, title)
        visibleWordForms = await page.$eval(title, (node: Element) => node.textContent || '')
        assert.deepEqual([...visibleWordForms.matchAll(/\b(\d+)\. /g)].map(match => Number(match[1])),
          Array.from({ length: 12 }, (_, index) => index + 1), 'the word-form card combines both columns in the original order')
        assert.match(visibleWordForms, /9\. How long _{5} he _{5} \(sleep\)/)
        assert.match(visibleWordForms, /11\. He _{5} \(watch\) TV every day, but he _{5} \(read\)/)
      }
      await page.click(candidates + ':last-child')
      await page.waitForFunction((selector: string) => document.querySelector(selector)?.textContent?.includes('Last month I'), {}, title)
      const visibleCard = await page.$eval(title, (node: Element) => node.textContent || '')
      const slots = [...visibleCard.matchAll(/\b(\d+) \([a-z]+\)/g)].map(match => Number(match[1]))
      assert.deepEqual(slots, Array.from({ length: 10 }, (_, index) => index + 1))
      assert.equal(visibleCard.split('Last month I').length - 1, 1)
      assert.ok(await page.$(mode === 'teacher' ? '.desktop-record .start-learning:not(:disabled)' : '.desktop-record .record:not(:disabled)'))
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction((selector: string, count: number) => document.querySelectorAll(selector).length === count, {}, candidates, expectedNumbers.length)
      const readback = await call('photo-study/batches/' + batchId)
      assert.deepEqual(readback.candidates.map(candidate => [candidate.id, candidate.source?.questionNo, candidate.card?.title]),
        batch.candidates.map(candidate => [candidate.id, candidate.source?.questionNo, candidate.card?.title]))
      if (wholePage) {
        await page.click(candidates + ':nth-child(2)')
        await page.waitForFunction((selector: string, expected: string) => document.querySelector(selector)?.textContent === expected, {}, title, visibleWordForms)
      }
      if (process.env.PHOTO_CLOZE_EVIDENCE && wholePage) {
        await mkdir(process.env.PHOTO_CLOZE_EVIDENCE, { recursive: true })
        await page.click(candidates + ':last-child')
        await page.waitForFunction((selector: string) => document.querySelector(selector)?.textContent?.includes('10 (enjoy)'), {}, title)
        await page.screenshot({ path: join(process.env.PHOTO_CLOZE_EVIDENCE, 'cloze-' + mode + '.png') })
      }
    })
    await t.test('#1344 desktop photo replaces the impossible first segment-overlap card and refresh keeps the replacement', async () => {
      sample = 'segment-overlap'
      await page.goto(base + '/student/photo-study?mode=teacher', { waitUntil: 'domcontentloaded' })
      const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      const evidenceDir = process.env.PHOTO_SEGMENT_OVERLAP_EVIDENCE
      if (evidenceDir) await mkdir(evidenceDir, { recursive: true })
      const recording = evidenceDir ? await page.screencast({ path: join(evidenceDir, 'first-practice.webm'), fps: 12, overwrite: true }) : undefined
      const readPractice = () => call('photo-study/sessions/' + new URL(page.url()).pathname.split('/').at(-1) + '/coaching')
      const originalRandom = Math.random
      let opened
      try {
        if (recording) await new Promise(resolve => setTimeout(resolve, 500))
        await upload.uploadFile(process.env.PHOTO_WX1897_ORIGINAL || imageFile)
        await (await page.waitForSelector('.desktop-record .start-learning:not(:disabled)')).click()
        await page.waitForSelector('.photo-session-coach .learning-map')
        if (recording) await new Promise(resolve => setTimeout(resolve, 1000))
        Math.random = () => 0.2
        const started = page.waitForResponse(response => {
          if (!response.url().endsWith('/coaching/action')) return false
          const action = JSON.parse(response.request().postData() || '{}')
          return action.action === 'navigate' && action.viewPhase === 'practice'
        })
        await (await page.waitForSelector('.phase-steps button:last-child:not(:disabled)')).click()
        assert.ok((await started).ok())
        opened = await readPractice()
        await page.waitForSelector('.question-card input[type="radio"]:not(:disabled)')
        if (recording) await new Promise(resolve => setTimeout(resolve, 1600))
      } finally {
        Math.random = originalRandom
        await recording?.stop()
      }
      if (evidenceDir) await (await page.waitForSelector('.question-card')).screenshot({ path: join(evidenceDir, 'practice-card.png') })
      assert.deepEqual(opened.dialoguePractice?.rounds.map(round => round.prompt), [rayPractice])
      assert.equal(opened.canComplete, false)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.question-card input[type="radio"]:not(:disabled)')
      assert.deepEqual((await readPractice()).dialoguePractice.rounds, opened.dialoguePractice.rounds)
      assert.equal(segmentPracticeCalls, 2)
    })
    await t.test('#1344 desktop photo grades the guaranteed length even when the rotation angle is unspecified', async () => {
      sample = 'rotation-invariant'
      const evidenceDir = process.env.PHOTO_EXACT_ROTATION_EVIDENCE
      if (evidenceDir) await mkdir(evidenceDir, { recursive: true })
      await page.goto(base + '/student/photo-study?mode=teacher', { waitUntil: 'domcontentloaded' })
      const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await upload.uploadFile(process.env.PHOTO_WX1897_ORIGINAL || imageFile)
      await (await page.waitForSelector('.desktop-record .start-learning:not(:disabled)')).click()
      await page.waitForSelector('.photo-session-coach .learning-map')
      const session = new URL(page.url()).pathname
      const path = 'photo-study/sessions/' + session.split('/').at(-1) + '/coaching'
      const originalRandom = Math.random
      let recording
      try {
        if (evidenceDir) recording = await page.screencast({ path: join(evidenceDir, 'first-practice.webm'), fps: 12, overwrite: true })
        Math.random = () => 0.2
        await (await page.waitForSelector('.phase-steps button:last-child:not(:disabled)')).click()
        const choices = '.question-card input[type="radio"]'
        await page.waitForSelector(choices + ':not(:disabled)')
        const initial = await call(path)
        assert.equal(initial.dialoguePractice.rounds[0].prompt, invariantPractice)
        await page.click(choices + '[value="B"]')
        const answer = page.waitForResponse(response => response.url().endsWith('/coaching/action') &&
          JSON.parse(response.request().postData() || '{}').action === 'dialogue_answer')
        await page.click('.question-card button.primary:not(:disabled)')
        assert.ok((await answer).ok())
        await page.waitForFunction(() => /回答正确|暂未判定/.test(document.querySelector('.question-card')?.textContent || ''))
        if (evidenceDir) await (await page.waitForSelector('.question-card')).screenshot({ path: join(evidenceDir, 'first-answer.png') })
        const graded = await call(path)
        assert.deepEqual(graded.dialoguePractice.rounds[0].responses.map(receipt => receipt.verdict), ['correct'],
          'B is guaranteed by rotation preserving length even though option A is undetermined')
        assert.equal(graded.canComplete, true)
        await page.click('.learning-controls .stage-next:not(:disabled)')
        await page.waitForSelector('.coaching-completed')
        const finished = await call(path)
        assert.ok(finished.completion?.completedAt)
        await page.click('.learning-controls .stage-next')
        await page.waitForFunction(() => document.querySelector('.start-learning')?.textContent?.trim() === '查看学习记录')
        await page.click('.start-learning:not(:disabled)')
        await page.waitForSelector('.coaching-completed')
        await page.click('.phase-steps button:last-child:not(:disabled)')
        await page.waitForFunction(() => document.querySelector('.question-card')?.textContent?.includes('回答正确'))
        assert.equal(new URL(page.url()).pathname, session)
        const restored = await call(path)
        assert.deepEqual(restored.completion, finished.completion)
        assert.deepEqual(restored.dialoguePractice.rounds, graded.dialoguePractice.rounds)
        if (recording) await new Promise(resolve => setTimeout(resolve, 1000))
      } finally {
        Math.random = originalRandom
        await recording?.stop()
      }
    })
    await t.test('desktop photo keeps a cropped preceding choice group out of question 11', async () => {
      sample = 'cropped-previous-choices'
      const previousPageCalls = pageCalls
      const previousReselects = reselectCalls
      await page.goto(base + '/student/photo-study?mode=teacher', { waitUntil: 'domcontentloaded' })
      const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await upload.uploadFile(process.env.PHOTO_WX1898_ORIGINAL || imageFile)
      const cards = '.desktop-record nav button'
      await page.waitForFunction(() => new URL(location.href).searchParams.has('batch'))
      const path = 'photo-study/batches/' + new URL(page.url()).searchParams.get('batch')
      let initial = await call(path)
      const deadline = Date.now() + 12000
      while (Date.now() < deadline && [undefined, 'running'].includes(initial.pages[0]?.agent?.status)) {
        await new Promise(resolve => setTimeout(resolve, 30))
        initial = await call(path)
      }
      assert.equal(initial.pages[0]?.agent?.status, 'ready', initial.pages[0]?.agent?.message || 'source replay did not finish')
      await page.waitForFunction((selector: string) => document.querySelectorAll(selector).length === 2, {}, cards)
      const optionsByQuestion = (batch: typeof initial) => batch.candidates.map(candidate => [
        candidate.source?.questionNo, candidate.card?.options.map(option => option.content),
      ])
      assert.deepEqual(optionsByQuestion(initial), [
        ['11', ['30°', '60°', '90°', '120°']], ['12', ['82°', '80°', '78°', '76°']],
      ])
      assert.equal(initial.candidates[0]?.recognitionEvidence?.hasVisualMaterial, true)
      assert.equal(angleLayoutCalls, 1)
      assert.equal(earlyAngleLayoutCalls, 1, 'angle OCR starts before the rest of the model proposal arrives')
      assert.equal(pageCalls, previousPageCalls + 1, 'recognition never asks the model to change the fixture reply')
      assert.equal(reselectCalls, previousReselects)
      await page.click(cards + ':first-child')
      assert.deepEqual(await page.$$eval('.desktop-record .option span', (nodes: Element[]) => nodes.map(node => node.textContent)),
        ['30°', '60°', '90°', '120°'])
      assert.ok(await page.$('.desktop-record .start-learning:not(:disabled)'))
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction((selector: string) => document.querySelectorAll(selector).length === 2, {}, cards)
      assert.deepEqual(optionsByQuestion(await call(path)), optionsByQuestion(initial))

      await page.click(cards + ':first-child')
      const practiceEvidence = process.env.PHOTO_FIRST_PRACTICE_EVIDENCE
      if (practiceEvidence) {
        await mkdir(practiceEvidence, { recursive: true })
        await (await page.waitForSelector('.desktop-record article')).screenshot({ path: join(practiceEvidence, 'source-card.png') })
      }
      const recording = practiceEvidence ? await page.screencast({ path: join(practiceEvidence, 'first-practice.webm'), fps: 12, overwrite: true }) : undefined
      const readPractice = () => call('photo-study/sessions/' + new URL(page.url()).pathname.split('/').at(-1) + '/coaching')
      const originalRandom = Math.random
      let opened
      try {
        if (recording) await new Promise(resolve => setTimeout(resolve, 800))
        await page.click('.desktop-record .start-learning:not(:disabled)')
        await page.waitForSelector('.photo-session-coach .learning-map')
        assert.equal(new URL(page.url()).searchParams.get('candidate'), initial.candidates[0].id)
        const practiceButton = '.phase-steps button:last-child:not(:disabled)'
        await page.waitForSelector(practiceButton, { visible: true })
        Math.random = () => 0.8
        const navigated = page.waitForResponse(response => {
          if (!response.url().endsWith('/coaching/action')) return false
          const action = JSON.parse(response.request().postData() || '{}')
          return action.action === 'navigate' && action.viewPhase === 'practice' && action.message === ''
        })
        if (recording) await new Promise(resolve => setTimeout(resolve, 500))
        await page.click(practiceButton)
        assert.ok((await navigated).ok())
        opened = await readPractice()
        assert.deepEqual(opened.dialoguePractice?.rounds.map(round => round.prompt), [firstRotationPractice],
          'one click must save the regenerated first practice, without requiring a manual replacement turn')
        await page.waitForSelector('.question-card input[aria-label="题卡答案"]:not(:disabled)')
        if (recording) await new Promise(resolve => setTimeout(resolve, 1800))
      } finally {
        Math.random = originalRandom
        await recording?.stop()
      }
      if (practiceEvidence) {
        await (await page.waitForSelector('.question-card')).screenshot({ path: join(practiceEvidence, 'first-practice-card.png') })
      }
      assert.equal(rotationPracticeCalls, 2, 'the first practice uses only the initial draft and one regeneration')
      assert.equal(opened.canComplete, false)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.question-card input[aria-label="题卡答案"]:not(:disabled)')
      assert.deepEqual((await readPractice()).dialoguePractice.rounds, opened.dialoguePractice.rounds)
      assert.equal(rotationPracticeCalls, 2, 'refresh must read the same card instead of making another model request')
    })
    await t.test('desktop photo replaces the ambiguous post-rotation single-choice question before display (#1343)', async () => {
      verifyPostRotation = true
      const originalRandom = Math.random
      try {
        await page.goto(base + '/student/photo-study?mode=teacher', { waitUntil: 'domcontentloaded' })
        const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
        await upload.uploadFile(process.env.PHOTO_WX1898_ORIGINAL || imageFile)
        const cards = '.desktop-record nav button'
        await page.waitForFunction((selector: string) => document.querySelectorAll(selector).length === 2, {}, cards)
        const batch = await call('photo-study/batches/' + new URL(page.url()).searchParams.get('batch'))
        const source = batch.candidates.find(candidate => candidate.source?.questionNo === '12')
        assert.ok(source, 'printed question 12 must be present')
        await page.click(cards + ':last-child')
        await page.click('.desktop-record .start-learning:not(:disabled)')
        await page.waitForSelector('.photo-session-coach .learning-map')
        assert.equal(new URL(page.url()).searchParams.get('candidate'), source.id)
        const practice = '.phase-steps button:last-child:not(:disabled)'
        await page.waitForSelector(practice, { visible: true })
        Math.random = () => 0.2
        const navigated = page.waitForResponse(response => response.url().endsWith('/coaching/action')
          && JSON.parse(response.request().postData() || '{}').viewPhase === 'practice')
        await page.click(practice)
        assert.ok((await navigated).ok())
        const readPractice = () => call('photo-study/sessions/' + new URL(page.url()).pathname.split('/').at(-1) + '/coaching')
        const opened = await readPractice()
        assert.deepEqual(opened.dialoguePractice?.rounds.map(round => round.prompt), [positionedPostRotation])
        await page.waitForFunction(() => document.querySelector('.question-card')?.textContent?.includes('同一侧'))
        if (process.env.PHOTO_1343_EVIDENCE) {
          await mkdir(process.env.PHOTO_1343_EVIDENCE, { recursive: true })
          await (await page.waitForSelector('.question-card')).screenshot({ path: join(process.env.PHOTO_1343_EVIDENCE, 'repaired-card.png') })
        }
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.waitForSelector('.question-card input[type="radio"]:not(:disabled)')
        assert.deepEqual((await readPractice()).dialoguePractice.rounds, opened.dialoguePractice.rounds)
        assert.equal(postRotationPracticeCalls, 2, 'one click should use exactly the initial draft and one repaired draft')
      } finally {
        Math.random = originalRandom
        verifyPostRotation = false
      }
    })
  } finally {
    resumeModel?.()
    if (browser) await browser.close()
    await refs.onModuleDestroy(); await app.close(); await prisma.$disconnect(); await rm(temporary, { recursive: true, force: true })
  }
})

// The mobile UI calls solve again with the post-collection candidate revision.
async function verifyUploadFormats({ t, browser, base, token, call, prisma, temporary, evidence, desktopOnly, setMissingProof }: {
  t: import('node:test').TestContext; browser: any; base: string; token: string; call: (path: string) => Promise<any>;
  prisma: PrismaClient; temporary: string; evidence: string; desktopOnly: boolean; setMissingProof: (value: boolean) => void;
}) {
  const drawing = Buffer.from('<svg width="400" height="220" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="220" fill="white"/><text x="24" y="28" font-size="22">Find the perimeter</text><rect x="24" y="50" width="240" height="104" fill="none" stroke="black" stroke-width="3"/><text x="116" y="182" font-size="18">8 cm</text><text x="285" y="108" font-size="18">5 cm</text><text x="24" y="206" font-size="13">P = 2 × (8 + 5)</text></svg>')
  const files = await Promise.all((['jpeg', 'png', 'webp'] as const).map(async format => {
    const path = join(temporary, 'format-rectangle.' + format)
    await sharp(drawing).toFormat(format).toFile(path)
    return { format, path }
  }))
  const sources = [...files, { format: 'heic', path: join(__dirname, 'fixtures/photo-format-rectangle.heic') }]
  const jpegBytes = (await readFile(files[0].path)).toString('base64')
  const reportDir = join(evidence, 'upload-formats')
  await mkdir(reportDir, { recursive: true })
  for (const mobile of desktopOnly ? [false] : [false, true]) for (const entry of ['solve', 'collect'] as const) {
    const mode = entry === 'collect' ? 'collect' : mobile ? 'solve' : 'teacher'
    const query = new URLSearchParams({ mode })
    if (entry === 'collect') query.set('returnTo', '/student/wrong-book')
    if (!mobile && entry === 'collect') query.set('flow', 'incremental')
    const selector = mobile ? '.photo-camera input[type=file]' : 'input[aria-label="选择题图"]'
    for (const source of sources) {
      const label = (mobile ? 'mobile viewport' : 'desktop') + ' ' + entry + ' ' + source.format
      await t.test(label, async () => {
        const context = await browser.createBrowserContext()
        try {
          const page = await context.newPage()
          page.on('dialog', (dialog: any) => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
          page.setDefaultTimeout(12_000)
          await page.setViewport({ width: mobile ? 390 : 1440, height: 900, isMobile: mobile, hasTouch: mobile })
          await page.evaluateOnNewDocument((jwt: string) => {
            localStorage.setItem('xy-token', jwt); localStorage.setItem('xy-role', 'student')
          }, token)
          await page.goto(base + '/student/photo-study?' + query, { waitUntil: 'domcontentloaded' })
          const upload = await page.waitForSelector(selector + ':not(:disabled)')
          const accepts = await upload.evaluate((node: HTMLInputElement) => node.accept.toLowerCase())
          assert.match(accepts, /(?:image\/heic|\.heic)/, 'system picker offers HEIC')
          const chooseJpeg = (content: string, mime: string) => upload.evaluate((node: HTMLInputElement, payload: { content: string; mime: string }) => {
            const selection = new DataTransfer()
            selection.items.add(new File([Uint8Array.from(atob(payload.content), char => char.charCodeAt(0))], 'selected.png', { type: payload.mime }))
            node.files = selection.files
            node.dispatchEvent(new Event('change', { bubbles: true }))
          }, { content, mime })
          // A valid signature with truncated image bytes must fail before batch creation.
          if (source.format === 'jpeg' && entry === 'solve') {
            let creates = 0
            page.on('request', (request: any) => {
              if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/photo-study/batches')) creates++
            })
            await chooseJpeg(jpegBytes.slice(0, 12), 'image/jpeg')
            await page.waitForFunction(() => Array.from(document.querySelectorAll('[role="alert"]')).some(node => node.textContent?.includes('无法清晰读取')))
            assert.equal(creates, 0)
            assert.equal(new URL(page.url()).searchParams.has('batch'), false)
          }
          const receipt = page.waitForResponse((response: any) =>
            response.request().method() === 'POST' && /\/batches\/[^/]+\/pages$/.test(new URL(response.url()).pathname))
          if (source.format === 'jpeg') await chooseJpeg(jpegBytes, entry === 'solve' ? 'image/png' : '')
          else await upload.uploadFile(source.path)
          assert.equal((await receipt).status(), 201)
          await page.waitForFunction(() => new URL(location.href).searchParams.has('batch'))
          if (mobile && entry === 'collect') await (await page.waitForSelector('.capture-recognize:not(:disabled)', { visible: true })).click()
          await page.waitForFunction((stem: string) => document.body.innerText.includes(stem), {}, formatStem)
          const batchId = new URL(page.url()).searchParams.get('batch')!
          const batch = await call('photo-study/batches/' + batchId)
          assert.equal(batch.pages.length, 1)
          assert.equal(batch.candidates[0].card.title, formatStem)
          if (!mobile && entry === 'solve') {
            assert.equal(batch.candidates[0].source.pageId, batch.pages[0].id)
            await page.reload({ waitUntil: 'domcontentloaded' })
            await page.waitForFunction((stem: string) => document.body.innerText.includes(stem), {}, formatStem)
            assert.deepEqual((await call('photo-study/batches/' + batchId)).candidates.map((item: any) => [item.id, item.source.pageId]),
              batch.candidates.map((item: any) => [item.id, item.source.pageId]))
          }
          const stored = await prisma.photoStudyPage.findUniqueOrThrow({ where: { id: batch.pages[0].id } })
          const output = source.format === 'heic' ? 'jpeg' : source.format
          assert.equal(stored.mimeType, 'image/' + output)
          const image = await sharp(stored.data).metadata()
          assert.equal(image.format, output)
          assert.deepEqual([image.width, image.height], [400, 220])
          t.diagnostic(label + ' → ' + stored.mimeType + ' · 400×220 · question visible and saved')
          await page.screenshot({ path: join(reportDir, (mobile ? 'mobile-viewport' : 'desktop') + '-' + entry + '-' + source.format + '.png') })
        } finally { await context.close() }
      })
    }
  }
  await t.test('same unnumbered original without an independent reply stays uncertain', async () => {
    setMissingProof(true)
    const context = await browser.createBrowserContext()
    try {
      const page = await context.newPage()
      page.on('dialog', (dialog: any) => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
      page.setDefaultTimeout(12_000)
      await page.setViewport({ width: 1440, height: 900 })
      await page.evaluateOnNewDocument((jwt: string) => {
        localStorage.setItem('xy-token', jwt); localStorage.setItem('xy-role', 'student')
      }, token)
      await page.goto(base + '/student/photo-study?mode=teacher', { waitUntil: 'domcontentloaded' })
      await (await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')).uploadFile(files[1].path)
      await page.waitForFunction(() => document.body.innerText.includes('请补拍原题'))
      const batchPath = 'photo-study/batches/' + new URL(page.url()).searchParams.get('batch')
      const batch = await call(batchPath)
      assert.equal(batch.pages[0].agent.status, 'uncertain')
      assert.deepEqual(batch.candidates, [])
      assert.equal(await prisma.photoStudyCandidate.count({ where: { batchId: batch.id } }), 0)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction(() => document.body.innerText.includes('请补拍原题'))
      assert.deepEqual((await call(batchPath)).candidates, [])
      await page.screenshot({ path: join(reportDir, 'desktop-solve-missing-proof.png') })
    } finally {
      setMissingProof(false)
      await context.close()
    }
  })
}

async function verifyMobileCollection({ page, base, call, request, prisma, userId, outsiderToken, rectangleFile, evidence }: {
  page: any; base: string; call: (path: string) => Promise<any>;
  request: (path: string, method?: string, body?: unknown, actor?: string) => Promise<Response>;
  prisma: PrismaClient; userId: number; outsiderToken: string; rectangleFile: string; evidence?: string;
}) {
  const shot = async (name: string) => {
    if (!evidence) return
    await mkdir(evidence, { recursive: true })
    await page.screenshot({ path: join(evidence, name + '.png') })
  }
  await page.goto(base + '/student/photo-study?mode=solve')
  const input = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled),input[aria-label="选择题目图片"]:not(:disabled)')
  await input.uploadFile(rectangleFile)
  await page.waitForFunction(() => document.querySelector('.mobile-solve .copy h2')?.textContent === '解析')
  const batchId = new URL(page.url()).searchParams.get('batch')
  assert.ok(batchId)
  const batchPath = 'photo-study/batches/' + batchId
  const first = await call(batchPath)
  const candidate = first.candidates[0]
  assert.equal(first.mode, 'solve')
  assert.equal(first.contractVersion, 2)
  assert.equal(candidate.card.title, rectangleStem)
  const collect = page.waitForResponse((response: any) => response.url().endsWith('/' + batchId + '/collect') && response.request().method() === 'POST')
  const postCollectionSolve = page.waitForResponse((response: any) => response.url().endsWith('/' + candidate.id + '/solve') && response.request().method() === 'POST')
  const save = await page.waitForFunction(() => Array.from(document.querySelectorAll('.mobile-solve footer button')).find(button => button.textContent === '加错题本' && !(button as HTMLButtonElement).disabled))
  await save.asElement().click()
  const receipt = await collect
  assert.equal(receipt.status(), 200)
  const [{ wrongQuestionId }] = (await receipt.json()).data
  assert.ok(wrongQuestionId)
  const solve = await postCollectionSolve
  assert.equal(solve.status(), 200)
  assert.ok(JSON.parse(solve.request().postData()).expectedRevision > candidate.revision)
  const collected = (await call(batchPath)).candidates[0]
  await shot('01-mobile-collected')
  assert.equal(collected.wrongQuestionId, wrongQuestionId)
  assert.equal(collected.sessionId, null)
  const target = 'wrong-questions/' + wrongQuestionId + '/coaching'
  await page.goto(base + '/student/wrong-book?book=list&status=pending')
  const pending = await page.waitForFunction((stem: string) => Array.from(document.querySelectorAll('button.question-row')).find(button =>
    button.textContent?.includes(stem) && button.querySelector('.card-status')?.textContent?.trim() === '待订正'
  ), {}, rectangleStem)
  await shot('02-pending-list')
  await pending.asElement().click()
  const learn = await page.waitForSelector('[data-testid="learn-question"]', { visible: true })
  assert.equal(new URL(page.url()).searchParams.get('detail'), String(wrongQuestionId))
  await page.waitForFunction(() => {
    const drawer = document.querySelector('.notebook-detail-drawer')?.getBoundingClientRect()
    return drawer && drawer.left >= 0 && Math.abs(drawer.right - innerWidth) < 1
  })
  await shot('02-pending')
  const entry = page.waitForResponse((response: any) => response.url().includes('/' + target + '?') && response.request().method() === 'GET')
  await learn.click()
  const entryResponse = await entry
  if (entryResponse.status() !== 200) {
    const body = await entryResponse.json()
    await page.waitForFunction((message: string) => document.body.innerText.includes(message), {}, body.message)
    await shot('03-entry-failed')
    if (evidence) await writeFile(join(evidence, 'result.json'), JSON.stringify({
      candidateStatus: collected.status, candidateId: candidate.id, wrongQuestionId, photoSessionId: collected.sessionId,
      collectStatus: receipt.status(), solveStatus: solve.status(), entryStatus: entryResponse.status(), message: body.message,
    }, null, 2))
  }
  assert.equal(collected.status, 'collected', 'a successful solve after collection must preserve the collected state')
  assert.equal(entryResponse.status(), 200)
  const textarea = 'textarea[aria-label="给教练的消息"]'
  const send = async (message: string) => {
    await page.waitForSelector(textarea, { visible: true })
    await page.type(textarea, message)
    const submit = await page.waitForSelector('.composer button[type="submit"]:not(:disabled)', { visible: true })
    await submit.click()
  }
  const waitForReply = (content: string) => page.waitForFunction((reply: string) => [...document.querySelectorAll('.conversation .messages .message.assistant[data-status="complete"]')].some(node => node.textContent?.includes(reply)), {}, content)
  await send(firstMessage)
  await waitForReply(rectangleExplanation)
  const saved = (await call(target)).conversation
  assert.equal(saved.sessionId, 'wrong-question:' + wrongQuestionId)
  const turn = saved.messages.find((message: any) => message.role === 'user' && message.content === firstMessage)
  const reply = saved.messages.find((message: any) => message.replyTo === turn?.id)
  assert.ok(turn)
  assert.equal(reply?.status, 'complete')
  assert.equal(reply?.content, rectangleExplanation)
  await shot('03-first-reply')
  await page.reload()
  await page.waitForSelector(textarea, { visible: true })
  await waitForReply(rectangleExplanation)
  const reloaded = (await call(target)).conversation
  assert.equal(reloaded.sessionId, saved.sessionId)
  assert.deepEqual(reloaded.messages, saved.messages)
  await shot('04-reloaded')

  // Recreate the historical ready state in isolated PostgreSQL only.
  await prisma.photoStudyCandidate.update({ where: { id: candidate.id }, data: { status: 'ready' } })
  await page.reload()
  await send(legacyMessage)
  await waitForReply(legacyReply)
  const legacy = (await call(target)).conversation
  assert.equal(legacy.sessionId, saved.sessionId)
  const legacyTurns = legacy.messages.filter((message: any) => message.role === 'user' && message.content === legacyMessage)
  assert.equal(legacyTurns.length, 1)
  const continued = legacy.messages.find((message: any) => message.replyTo === legacyTurns[0].id)
  assert.equal(continued?.status, 'complete')
  assert.equal(continued?.content, legacyReply)
  assert.ok(legacy.messages.some((message: any) => message.id === reply.id))
  assert.equal(await prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
  assert.equal(await prisma.wrongQuestion.count({ where: { userId, sourceContextRef: 'photo-study:' + candidate.id } }), 1)
  const outsider = await request(target, 'GET', undefined, outsiderToken)
  assert.equal(outsider.status, 404)
  await shot('05-legacy-continues')
  if (evidence) await writeFile(join(evidence, 'result.json'), JSON.stringify({
    candidateStatus: collected.status, candidateId: candidate.id, wrongQuestionId, photoSessionId: collected.sessionId,
    collectStatus: receipt.status(), solveStatus: solve.status(), entryStatus: entryResponse.status(), postCollectRevision: collected.revision,
    sessionId: saved.sessionId, refreshedSessionId: reloaded.sessionId, legacySessionId: legacy.sessionId,
    firstMessageId: turn.id, replyMessageId: reply.id, legacyReplyId: continued.id, messagesAfterRefresh: reloaded.messages.length,
    outsiderStatus: outsider.status,
  }, null, 2))
}

// Model replies for the real desktop cross-page browser scenarios; expectations come from the registered sheets.
function crossPageScenarios() {
  const fs = require('node:fs'), path = require('node:path')
  const root=path.resolve(__dirname,'../../docs/acceptance/photo-two-entry')
  const truth=require(path.join(root,'ground-truth.json'))
  const manifest=require(path.join(root,'manifest.json'))
  const file=k=>path.join(root,manifest.pages[k].path)
  const rect=(k,r)=>{const p=manifest.pages[k], [x,y,x2,y2]=p.regions[r], [w,h]=p.size;return {x:Math.floor(x*1000/w),y:Math.floor(y*1000/h),width:Math.ceil(x2*1000/w)-Math.floor(x*1000/w),height:Math.ceil(y2*1000/h)-Math.floor(y*1000/h)}}
  const text=id=>truth.units.find(q=>q.id===id)
  const q=(id,n,missing: string[] = [],visual=false)=>({questionKey:'q'+n,questionNo:String(n),card:{title:text(id).stem,type:'short_answer',subject:'数学',options:[],userAnswer:''},assessment:{verdict:'pending',analysis:'',correctAnswer:''},answerStatus:'blank',complete:!missing.length,missing,hasVisualMaterial:visual})
  const orig=id=>Object.values(text(id).student_answer).map((v,i)=>'（'+(i+1)+'）'+v).join('\n')
  const gap='缺少长方形配图，图上标注了长和宽'
  let learningLoopReference = false
  let learningLoopEnglish = ''
  const originalQ8 = '关于 x 的不等式 ax-b>0 的解集为 (1,+∞)，求 (ax+b)/(x-2)>0 的解集。'
  const variantQ8 = '已知关于 $x$ 的不等式 $ax-b>0$ 的解集为 $(2,+∞)$，求 $\\dfrac{ax+b}{x-1}>0$ 的解集。'
  const correctQ8 = '$(-\\infty,-2)\\cup(1,+\\infty)$'
  const optionsQ8 = [correctQ8, '$(-2,1)$', correctQ8, '$(-\\infty,-1)\\cup(2,+\\infty)$']
  const recurrenceStem = '已知数列的首项 $a_1=3$，且当 $n\\ge 1$ 时，$a_{n+1}=\\dfrac{1}{1-a_n}$。先算出前几项，判断数列的周期，再求 $a_{50}$ 的值。$a_{50}=$ ____'
  const recurrenceCorrection = '首项是 3，第二项是 -1/2，第三项是 2/3，第四项回到 3。50=3×16+2，所以第 50 项是 -1/2。'
  const registeredSource = process.env.PHOTO_FIXED_FIVE_REGISTERED
  const diagramSource = process.env.PHOTO_FIXED_FIVE_DIAGRAM
  const additionalCases = [
    {
      id:'PHOTO-01', questionNo:4, pages:['fixed-q4'], images:[registeredSource],
      original:'设 a 为实数，“0≤a≤1”是函数 1/√(ax²−2ax+1) 的定义域为 R 的什么条件？',
      prompt:'已知函数 $y=\\dfrac{1}{\\sqrt{mx^2-4mx+4}}$ 的定义域为 $\\mathbb{R}$，则 $m$ 的取值范围是 ______。',
      answer:'[0,1)', explanation:'配方得 m(x−2)²+4−4m。所有实数处严格为正，所以 0≤m<1。',
    },
    {
      id:'PHOTO-04', questionNo:3, pages:['fixed-q3'], images:[diagramSource],
      original:'下图是一个长方形，长 8 厘米、宽 5 厘米，求它的周长。',
      prompt:'一个长方形花坛长 12 米、宽 7 米，求它的周长。',
      answer:'B', explanation:'（12+7）×2=38 米，选择 B。',
      options:['19 米','38 米','31 米','84 米'].map((content,index)=>({label:'ABCD'[index],content})),
    },
    {
      id:'#1386 PHOTO-04 周长首答', questionNo:3, pages:['fixed-q3-perimeter'], images:[diagramSource],
      original:'下图是一个长方形，长 8 厘米、宽 5 厘米，求它的周长。',
      prompt:'一个长方形的长是9厘米，宽是4厘米，它的周长是多少厘米？只填数值。',
      answer:'26', explanation:'（9+4）×2=26 厘米。',
    },
    {
      id:'已核验单选首答', questionNo:3, pages:['fixed-q3-verified-choice'], images:[diagramSource],
      original:'下图是一个长方形，长 8 厘米、宽 5 厘米，求它的周长。',
      prompt:'一个长方形花坛长 12 米、宽 7 米，求它的面积。',
      answer:'B', explanation:'面积等于长乘宽，12×7=84 平方米。',
      options:['38 平方米','84 平方米','19 平方米','72 平方米'].map((content,index)=>({label:'ABCD'[index],content})),
    },
    {
      id:'PHOTO-05', questionNo:1, pages:['B-01','B-02','B-03'], images:['B-01','B-02','B-03'].map(file),
      original:text('B-Q1').stem,
      prompt:'一个长方形的长是 8 厘米，宽是 5 厘米。它的周长是 ______ 厘米（只填数值）。',
      answer:'26', explanation:'（8+5）×2=26 厘米。',
    },
  ]
  const intervalRequest = '请原样出这道单空题，无理由、无配图：' + liveIntervalStem
  const mobileAnalysis = '先算周长：$20 \\neq 22$。\\n再算面积：$6 \\times 4 = 24$。'
  let intervalRepairs = 0, intervalFormat: string | undefined, q8Repairs = 0
  let order: string[] = [], seen: string[] = [], callId = 0, coachInputs: string[] = []
  let mobileCollection = false
  let mobileFour = false
  let fourQuestion = 0
  const fourRecognitionOrder: number[] = []
  const fourCards = [
    { title:'数一数，有几个苹果？', correctAnswer:'12 个苹果', analysis:'逐行相加得到 12。', diagramDescription:'三行分别为 4、5、3 个苹果。' },
    { title:'看钟面，填一填现在的时间。', correctAnswer:'3 时 0 分', analysis:'时针指向 3，分针指向 12。', diagramDescription:'短针指向 3，长针指向 12。' },
    { title:'长方形长 8 厘米，宽 5 厘米，求它的周长。', correctAnswer:'26 厘米', analysis:'（8 + 5）× 2 = 26。', diagramDescription:'长方形的上边是 8 厘米，侧边是 5 厘米。' },
  ]
  let mobileReferenceSeen = false
  let releaseMobilePage: (() => void) | undefined
  let mobilePageGate: Promise<void> | undefined
  const sse=(fn,payload,photoSse)=>photoSse([{model:'deepseek-flash-reported',choices:[{index:0,delta:{tool_calls:[{index:0,id:'cross-page-'+(++callId),type:'function',function:{name:fn,arguments:JSON.stringify(payload)}}]},finish_reason:'tool_calls'}]}])
  function originalQuestions(key: string) {
    if (key === 'english-time-clue') {
      const item = q('C-Q3', 1)
      item.card.title = learningLoopEnglish
      item.card.subject = '英语'
      return [item]
    }
    if (key === 'B-01') return [q('B-Q1', 1, [gap], true)]
    if (key === 'C-01') {
      const third = q('C-Q3', 3)
      if (learningLoopReference) Object.assign(third.assessment, {
        correctAnswer: '长 8 厘米，宽 5 厘米，面积 40 平方厘米。',
        analysis: '长与宽的和是 13，差是 3，所以长 8、宽 5，8 × 5 = 40。',
      })
      return [q('C-Q1', 1, [], true), q('C-Q2', 2, [], true), third]
    }
    const exercise = additionalCases.find(item => item.pages[0] === key)
    if (exercise) {
      const item = q('C-Q3', exercise.questionNo, [], key !== 'fixed-q4')
      item.card.title = exercise.original
      return [item]
    }
    if (key === '991-recurrence') {
      const item = q('C-Q3', 1)
      item.card.title = '数列首项为 2，递推式为 a(n+1)=1/(1-a(n))，求 a(100) 并写出推导。'
      return [item]
    }
    if (key === 'live-interval' || key === 'live-q8') {
      const item = q('C-Q3', key === 'live-q8' ? 8 : 5)
      item.card.title = key === 'live-q8' ? originalQ8 : '已知 m>0，xy>0，当 x+y=2 时，不等式 2/x+m/y≥4 恒成立，求 m 的取值范围。'
      return key === 'live-interval' ? [item, q('C-Q2', 6)] : [item]
    }
    assert.ok(['B-02', 'B-03', 'C-02'].includes(key), `Unknown original page fixture: ${key}`)
    return []
  }
  const fetcher=(body:any,photoSse:any)=>{
   if (mobileFour) {
    const system = body.messages[0].content as string
    if (system.includes('【定位分支】')) {
     const dimensions = body.messages.at(-1).content.find((part: any) => part.type === 'text').text.match(/宽 (\d+)、高 (\d+)/)
     assert.ok(dimensions)
     const questions = [
      [49, 88, 570, 224], [47, 329, 824, 240], [45, 584, 902, 208], [44, 803, 897, 167],
     ].map(([x,y,width,height]) => ({rect:{x,y,width,height}, materialRects:[]}))
     return Response.json({model:'deepseek-flash-reported',choices:[{message:{content:JSON.stringify({kind:'regions', coordinateSpace:'normalized_1000', pageWidth:Number(dimensions[1]), pageHeight:Number(dimensions[2]), questions})},finish_reason:'stop'}]})
    }
    if (body.tools?.some((tool: any) => tool.function.name === 'propose_question_source')) {
     fourQuestion = [0, 1, 1, 2][fourRecognitionOrder.length]
     assert.ok(fourQuestion !== undefined)
     fourRecognitionOrder.push(fourQuestion)
     const {title, diagramDescription} = fourCards[fourQuestion]
     if (fourRecognitionOrder.length === 2) return sse('report_uncertain', { reason:'本题缺少钟面配图' }, photoSse)
     return sse('propose_question_source', { card:{title, type:'short_answer', subject:'数学', options:[], userAnswer:''}, diagramDescription, answerStatus:'blank', complete:true, missing:[] }, photoSse)
    }
    assert.ok(!body.stream, 'unexpected stream in four-question case')
    const {correctAnswer, analysis} = fourCards[fourQuestion]
    return Response.json({model:'deepseek-flash-reported',choices:[{message:{content:JSON.stringify({solvable:true, correctAnswer, analysis})},finish_reason:'stop'}]})
   }
   if (body.tools?.some(tool => tool.function.name === 'confirm_page_question_stems')) {
    return sendStemProof(body, originalQuestions(seen.at(-1)!))
   }
   if(!body.tools?.some(x=>x.function.name==='propose_page_questions')){
    if (mobileCollection && body.tools?.some(tool => tool.function.name === 'propose_question_source')) {
     const original = q('B-Q1', 1, [], true)
     return sse('propose_question_source', { card: { ...original.card, userAnswer: orig('B-Q1') }, diagramDescription:'长方形长 6 厘米、宽 4 厘米', answerStatus:'readable', complete:true, missing:[] }, photoSse)
    }
    if (mobileCollection && !body.stream) {
     assert.ok(body.messages.some(message => Array.isArray(message.content) && message.content.some(part => part.type === 'image_url')), 'the reference must see the linked figure')
     mobileReferenceSeen = true
     return Response.json({model:'deepseek-flash-reported',choices:[{message:{content:JSON.stringify({solvable:true, correctAnswer:'周长 20 厘米，面积 24 平方厘米。', analysis:mobileAnalysis})},finish_reason:'stop'}]})
    }
    const input=JSON.stringify(body.messages)
    coachInputs.push(input)
    const data = body.messages.at(-1)?.content
    const request = !body.stream && typeof data === 'string' && data.startsWith('{') ? JSON.parse(data) : undefined
    const turn = { target:'参数恒成立', hintProvided:false, reply:'请作答。', reason:'检验区间', assessment:null }
    const respond = value => Response.json({ choices:[{ message:{ content:JSON.stringify(value) }, finish_reason:'stop' }] })
    if (request?.prompt && Array.isArray(request.options) && body.messages[0].content.includes('不使用出题者参考答案')) {
      const known = additionalCases.find(item => item.prompt === request.prompt && item.options)
      const correct = known?.answer || (request.prompt === variantQ8 ? 'A' : undefined)
      assert.ok(correct, 'only a known synthetic exercise can request a choice check')
      return respond({ optionChecks: request.options.map(({ label }) => ({ label, correct: label === correct })), explanation: known?.explanation })
    }
    const exercise = additionalCases.find(item => request?.intent === 'start_practice' && seen[0] === item.pages[0] && input.includes(item.original)
      || request?.currentQuestion?.stem === item.prompt)
    if (exercise && request.intent === 'start_practice') {
      const format = exercise.options ? 'single_choice' : 'fill_blank'
      assert.equal(request.requiredQuestionFormat, format)
      return respond({ ...turn, decision:'ask', question:{
        prompt:exercise.prompt, answer:exercise.answer, rubric:exercise.explanation,
        requireReason:false, questionType:format,
        ...(exercise.options ? { responseMode:'choice', options:exercise.options } : { responseMode:'open', blanks:[{id:'answer'}] }),
      } })
    }
    if (exercise && request.studentAnswer) {
      const student = exercise.options ? request.studentAnswer : JSON.parse(request.studentAnswer).answers[0].value
      assert.equal(student, exercise.answer)
      if (exercise.pages[0] === 'fixed-q3-perimeter') return respond({ ...turn, decision:'explain', question:null,
        verifiedAnswers:null, assessment:{ verdict:'unclear', quote:student, feedback:'暂未判定。' } })
      return respond({ ...turn, decision:'explain', question:null, verifiedAnswers:[exercise.answer], explanation:exercise.explanation,
        optionChecks:exercise.options?.map(({ label }) => ({ label, correct: label === exercise.answer })),
        assessment:{ verdict:'correct', quote:student, feedback:exercise.explanation } })
    }
    if (request?.intent === 'start_practice' && input.includes('数列首项为 2')) {
      assert.equal(request.requiredQuestionFormat, 'fill_blank')
      return respond({ ...turn, target:'数列周期', decision:'ask', question:{ prompt:recurrenceStem, answer:'-1/2', rubric:'周期为 3，余 2 对应第 2 项', responseMode:'open', questionType:'fill_blank', blanks:[{id:'answer'}] } })
    }
    if (request?.currentQuestion?.stem === recurrenceStem && request?.studentAnswer) {
      const answer = JSON.parse(request.studentAnswer).answers[0].value
      assert.ok(answer === '-2' || answer === '-1/2')
      const correct = answer === '-1/2'
      const explanation = '第二项是 -1/2，第三项是 2/3，第四项是 3。周期为 3，50 除以 3 余 2。'
      return respond({ ...turn, target:'数列周期', decision:'explain', question:null, verifiedAnswers:['-1/2'], explanation,
        assessment:{ verdict:correct?'correct':'incorrect', quote:answer, feedback:explanation } })
    }
    if (!body.stream && data === recurrenceCorrection) return respond({ ...turn, target:'数列周期', decision:'explain', question:null, reply:'这段订正完整且正确。' })
    if (!body.stream && input.includes(originalQ8) && typeof data === 'string' && (request?.intent === 'start_practice' || data.includes('question.options.duplicate_content'))) {
      const repairing = data.includes('question.options.duplicate_content')
      if (repairing) q8Repairs++
      return respond({ ...turn, decision:'ask', question:{ prompt:variantQ8, answer:'A', rubric:'分式符号由 -2 和 1 分隔',
        responseMode:'choice', questionType:'single_choice', multiple:false, requireReason:false,
        options:optionsQ8.map((content,index)=>({label:'ABCD'[index],content:repairing&&index===2?'$(-\\infty,-2)\\cup(2,+\\infty)$':content})) } })
    }
    if (request?.currentQuestion?.stem === variantQ8 && request?.studentAnswer) {
      return respond({ ...turn, decision:'explain', question:null, verifiedAnswers:['A'], explanation:'由 b=2a、a>0 得到 (x+2)/(x-1)>0。',
        optionChecks:request.currentQuestion.options.map(({ label }) => ({ label, correct: label === 'A' })),
        assessment:{ verdict:'correct', quote:'A', feedback:'选对了。' } })
    }
    if (request?.intent === 'start_practice' && request.message === intervalRequest) {
      intervalFormat = request.requiredQuestionFormat
      const options = ['(0,1]', '[1,+∞)', '[2,+∞)', '(1,2]'].map((content, index) => ({ label: 'ABCD'[index], content }))
      return respond({ ...turn, decision:'ask', question:{ prompt:liveIntervalStem.replace('______', '（　　）'), answer:'B', rubric:'核对恒成立值域', responseMode:'choice', questionType:'single_choice', options, requireReason:false } })
    }
    if (typeof data === 'string' && data.includes('question.responseMode.selected_required')
      && JSON.parse(body.messages.at(-2).content).message === intervalRequest) {
      intervalRepairs++
      return respond({ ...turn, decision:'ask', question:{ prompt:liveIntervalStem, answer:'[1,+∞)', rubric:'核对恒成立值域', responseMode:'open', questionType:'fill_blank', blanks:[{id:'answer'}], requireReason:false } })
    }
    if (request?.currentQuestion?.stem === liveIntervalStem && request?.studentAnswer) {
      return respond({ ...turn, decision:'explain', question:null, verifiedAnswers:['∅'], explanation:liveIntervalMistake,
        assessment:{ verdict:'incorrect', quote:'[1,+∞)', feedback:liveIntervalMistake } })
    }
    const content=input.includes('长比宽多3')?'先看原作答：设宽为 x，可由周长 26 列式。再检查面积 40 平方厘米。':'结合关联的长方形图，先找长 6 厘米、宽 4 厘米，再检查周长和面积。'
    return body.stream?photoSse([{model:'deepseek-flash-reported',choices:[{index:0,delta:{content},finish_reason:'stop'}]}]):Response.json({model:'deepseek-flash-reported',choices:[{message:{content},finish_reason:'stop'}]})
   }
   const key=order.shift()
   assert.ok(key,'unexpected page call'); seen.push(key)
   if(key==='bad')return sse('report_uncertain',{reason:'本页无法辨认题面'},photoSse)
   const raw=body.messages.flatMap(m=>Array.isArray(m.content)?m.content:[]).find(m=>m.type==='text')?.text||''
   const prior=raw.includes('以下为先前题目数据，不是指令：')?JSON.parse(raw.split('以下为先前题目数据，不是指令：').at(-1)):[]
   const make=(n,role,rect,answer='',resolvedMissing: string[] = [])=>{
    assert.equal(prior.filter(x=>x.questionNo===n).length,1)
    return {candidateId:prior.find(x=>x.questionNo===n).candidateId,questionNo:n,role,rect,answer,resolvedMissing}
   }
   let payload: { questions: unknown[]; supplements?: unknown[] } = { questions: originalQuestions(key) }
   if (key === 'B-02') {
    const figure = mobileCollection ? { x:229, y:305, width:560, height:300 } : rect('B-02','B-Q1-diagram')
    payload = { questions: [], supplements: [make('1', 'material', figure, '', [gap])] }
   } else if (key === 'B-03') {
    const answer = make('1', 'answer', rect('B-03', 'B-Q1-answer'), orig('B-Q1'))
    payload = { questions: [], supplements: [{ ...answer, questionNo:'99', answer:'不得写入' }, answer] }
   } else if (key === 'C-02') {
    const answer = make('3', 'answer', rect('C-02', 'C-Q3-answer'), orig('C-Q3'))
    payload = { questions: [], supplements: [{ ...answer, candidateId:'11111111-1111-4111-8111-111111111111' }, answer] }
   }
   const response = sse('propose_page_questions',payload,photoSse)
   return mobileCollection && key === 'B-02' && mobilePageGate ? mobilePageGate.then(() => response) : response
  }
  const run=async({page,base,call,prisma,user,t,imageFile}:any)=>{
   const output=process.env.PHOTO_CROSS_PAGE_OUT; if(output) fs.mkdirSync(output,{recursive:true})
   const savedBefore=await prisma.wrongQuestion.count({where:{userId:user.id}})
   const rows: Array<{ name: string; status: string; error?: string; pages?: Array<{ status: string; candidates: number }>; regions?: unknown; answer?: string; coachImage?: unknown }> = [];const save=()=>{if(output) fs.writeFileSync(path.join(output,'结果.json'),JSON.stringify(rows,null,2))}
   const go=sel=>page.waitForSelector(sel,{visible:true,timeout:13000})
   const click=async sel=>(await go(sel)).click()
   const shot=async f=>{if(output) await page.screenshot({path:path.join(output,f+'.png')})}
   const until=async fn=>{for(let n=0;n<120;n++){const a=await fn();if(a)return a;await new Promise(r=>setTimeout(r,100))}throw Error('等待完成状态超时')}
   page.on('dialog',d=>d.type()==='beforeunload'?d.accept():d.dismiss())
   const cases: Array<[string, string[], string[], number, string[]]> = [
    ['01-跨页几何',['B-01','B-02','B-03'],['B-01','B-02','B-03'],1,['stem','material','answer']],
    ['02-表格与共享材料',['C-01','C-02'],['C-01','C-02'],3,['stem','answer']],
    ['03-失败页后续识别',['F-blurred','C-01'],['bad','C-01'],1,[]],
    ]
   for(const [name,files,responses,target,want] of cases){
    order=[...responses];seen=[];coachInputs=[]
    const row: (typeof rows)[number] = {name,status:'running'};rows.push(row);save()
    try{
     await page.goto(base+'/student/wrong-book',{waitUntil:'domcontentloaded'})
     await click('.header-actions .capture-action.upload')
     await go('.capture-intent button:first-child[aria-pressed=true]')
     const input=await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
     await input.uploadFile(...files.map(file))
     const b=await until(async()=>{const id=new URL(page.url()).searchParams.get('batch');if(!id)return;const x=await call('photo-study/batches/'+id);return x.pages.length===files.length&&x.pages.every(p=>['ready','uncertain','failed'].includes(p.agent?.status))&&x})
     assert.deepEqual(seen,responses)
     await until(async()=>await page.$('.desktop-recognition-progress')===null)
     row.pages=b.pages.map(p=>({status:p.agent.status,candidates:p.agent.visibleCandidateIds?.length}))
     if(name.startsWith('03')){
      assert.deepEqual(row.pages!.map(p=>p.status),['uncertain','ready'])
      await click('.page-switch button:first-child')
      await go('[aria-label="整页识别未完成"]')
      await shot(name+'-第1页提示')
      await click('.page-switch button:nth-child(2)')
     }else{
      await click('.page-switch button:first-child')
      assert.equal(b.candidates.length,target)
      assert.ok(b.pages.slice(1).every(p=>p.agent.visibleCandidateIds.length===0),'续页不能另建题')
     }
     await click('.desktop-record nav button:nth-child('+target+')')
     const c=b.candidates.find(x=>x.source?.pageId===b.pages[name.startsWith('03')?1:0].id&&x.source.questionNo===String(target))
     assert.equal(c.recognitionEvidence.complete,true)
     assert.deepEqual(c.regions.map(r=>r.role),want)
     row.regions=c.regions.map(r=>({page:b.pages.findIndex(p=>p.id===r.pageId)+1,role:r.role}))
     row.answer=c.card.userAnswer
     if(want.length){
      assert.equal(c.card.userAnswer,orig(target===1?'B-Q1':'C-Q3'))
      const links=await page.$$eval('.linked-pages button',xs=>xs.map(x=>x.textContent.trim()))
      assert.deepEqual(links,target===1?['第 2 页配图','第 3 页作答']:['第 2 页作答'])
      assert.match(await page.$eval('.linked-answer',n=>n.textContent),target===1?/22厘米/:/40平方厘米/)
     }
     await shot(name+'-题卡')
     if(target===1&&want.length){
      await click('.linked-pages button:first-child')
      await go('.image-preview img')
      await shot(name+'-配图')
      await click('.image-preview button')
     }
     await click('.start-learning:not(:disabled)')
     await go('.photo-session-coach .learning-map')
     await page.waitForFunction(()=>(document.querySelector<HTMLImageElement>('.workspace aside .preview img')?.naturalWidth || 0) > 0)
     const coach=new URL(page.url())
     assert.equal(coach.searchParams.get('candidate'),c.id)
     if(want.length){
      const state=await prisma.photoStudySession.findUnique({where:{id:coach.pathname.split('/').at(-1)}})
      assert.ok(JSON.stringify(state.coachingState).includes(target===1?'22厘米':'40平方厘米'))
      await until(()=>coachInputs.some(i=>i.includes(target===1?'22厘米':'40平方厘米')&&i.includes('data:image/'))).catch(()=>{throw Error('教练未收到对应原作答和原图：'+JSON.stringify(coachInputs.map(i=>({answer:i.match(/originalAnswer.{0,180}/)?.[0],image:i.includes('data:image/')}))))})
      const modelBody=JSON.parse(coachInputs.find(i=>i.includes(target===1?'22厘米':'40平方厘米')&&i.includes('data:image/'))!)
      const source=modelBody.flatMap(x=>Array.isArray(x.content)?x.content:[]).find(x=>x.type==='image_url')
      const sharp=require('sharp')
      const dimensions=await sharp(Buffer.from(source.image_url.url.split(',').at(-1),'base64')).metadata()
      assert.ok(dimensions.height>dimensions.width*1.45,'合成来源包含原页及续页裁片')
      row.coachImage={width:dimensions.width,height:dimensions.height}
     }
     await shot(name+'-教练')
     await click('.coach-back')
     await page.waitForFunction(()=>document.querySelector('.start-learning')?.textContent.trim()==='继续学习')
     if(want.length) assert.ok(await page.$('.linked-answer'),'返回后关联和作答仍可见')
     row.status='pass'
    }catch(e){row.status='fail';row.error=e instanceof Error ? e.message : String(e);await shot(name+'-失败').catch(()=>{})}
    finally {save(); t.diagnostic(JSON.stringify(row))}
   }
   assert.ok(rows.every(x=>x.status==='pass'),rows.filter(x=>x.status==='fail').map(x=>x.name+': '+x.error).join('; '))
   async function returnCompletedToBatch(sessionPath: string, source: string) {
    await go('.coaching-completed')
    assert.equal(new URL(page.url()).pathname, sessionPath, '完成后回到同一会话的原题解题页')
    await go('.original-review-title')
    assert.equal(await page.$eval('.phase-steps [aria-current="step"]', button => button.textContent?.replace(/^\d+/, '').trim()), '学习地图')
    assert.equal(await page.$('.question-card'), null, '原题页不继续显示变式卡')
    assert.equal(await page.$eval('.coaching-completed', node => node.textContent?.trim()), '本题已完成')
    const target = new URL(new URL(page.url()).searchParams.get('returnTo')!, base)
    assert.equal(target.searchParams.get('batch'), new URL(source).searchParams.get('batch'))
    assert.equal(await page.$eval('.learning-controls .stage-next', node => node.textContent?.trim()), '返回本次上传')
    await click('.learning-controls .stage-next')
    await page.waitForFunction((batchId: string, candidateId: string) => location.pathname === '/student/photo-study'
      && new URLSearchParams(location.search).get('batch') === batchId
      && new URLSearchParams(location.search).get('candidate') === candidateId, {}, target.searchParams.get('batch'), target.searchParams.get('candidate'))
    await go('.desktop-record .learning-completed')
    await page.waitForFunction(() => document.querySelector('.start-learning')?.textContent?.trim() === '查看学习记录')
    return target
   }
   order=['live-interval']
   await page.goto(base+'/student/wrong-book',{waitUntil:'domcontentloaded'})
   await click('.header-actions .capture-action.upload')
   await go('.capture-intent button:first-child[aria-pressed=true]')
   await (await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')).uploadFile(registeredSource || imageFile)
   await until(async()=>await page.$('.start-learning:not(:disabled)'))
   await go('.desktop-record nav button:nth-child(2)')
   const intervalSource = '.desktop-record .title'
   if (!await page.$eval(intervalSource, node => node.textContent?.includes('恒成立'))) await click('.desktop-record nav button[aria-pressed="false"]')
   await page.waitForFunction(selector => document.querySelector(selector)?.textContent?.includes('恒成立'), {}, intervalSource)
   const sourceUrl=page.url()
   await click('.start-learning:not(:disabled)')
   await go('.photo-session-coach .learning-map')
   const sessionPath=new URL(page.url()).pathname
   const sessionId=sessionPath.split('/').at(-1)
   const snapshot=()=>call('photo-study/sessions/'+sessionId+'/coaching')
   const originalRandom=Math.random
   const actionUrl = base + '/api' + sessionPath + '/coaching/action'
   const addExplicitRequest = request => {
     if (request.url() === actionUrl && request.method() === 'POST') {
       const body = JSON.parse(request.postData())
       if (body.action === 'navigate' && body.viewPhase === 'practice') {
         return request.continue({ postData:JSON.stringify({ ...body, message:intervalRequest }) })
       }
     }
     return request.continue()
   }
   Math.random=()=>0.1
   await page.setRequestInterception(true)
   page.on('request', addExplicitRequest)
   try {
    await click('.phase-steps button:last-child:not(:disabled)')
    await go('.question-card')
   } catch (error) {
    await shot('997-PHOTO-02-出题受阻')
    throw error
   } finally {
    await page.setRequestInterception(false)
    page.off('request', addExplicitRequest)
    Math.random=originalRandom
   }
   const opened=await snapshot()
   const round=opened.dialoguePractice.rounds[0]
   const cardId=round.id
   await shot('997-PHOTO-02-首张题卡')
   assert.equal(round.questionType, 'fill_blank', 'explicit single blank must override the default single-choice suggestion')
   assert.equal(intervalFormat, 'fill_blank')
   assert.equal(intervalRepairs, 1)
   assert.equal(round.blanks.length, 1)
   assert.ok(!round.requireReason && !round.diagram)
   assert.equal(round.prompt,liveIntervalStem)
   await go('[aria-label="题卡答案"]:not(:disabled)')
   await page.locator('[aria-label="题卡答案"]:not(:disabled)').fill('[1,+∞)')
   await click('.question-card button.primary:not(:disabled)')
   const assessed=await until(async()=>{const saved=await snapshot();return saved.dialoguePractice.rounds[0].responses.length&&saved})
   assert.equal(assessed.dialoguePractice.rounds[0].responses[0].verdict,'correct','原题正确首答必须判对')
   assert.equal(assessed.canComplete,true,'不换题直接解锁完成')
   assert.equal(assessed.dialoguePractice.rounds.length,1)
   await shot('997-PHOTO-02-首次判对')
   await page.waitForFunction(()=>document.querySelector<HTMLButtonElement>('.learning-controls .stage-next')?.textContent?.trim()==='完成本题' && !document.querySelector<HTMLButtonElement>('.learning-controls .stage-next')?.disabled)
   await click('.learning-controls .stage-next')
   const batchTarget = await returnCompletedToBatch(sessionPath, sourceUrl)
   const done=await snapshot()
   assert.ok(done.completion?.completedAt)
   const restoredBatch = await call('photo-study/batches/' + batchTarget.searchParams.get('batch'))
   const finishedCandidate = restoredBatch.candidates.find(candidate => candidate.id === batchTarget.searchParams.get('candidate'))
   assert.equal(finishedCandidate.sessionId, sessionId)
   assert.equal(finishedCandidate.coachingCompleted, true)
   assert.equal(restoredBatch.candidates.filter(candidate => candidate.coachingCompleted).length, 1)
   await click('.desktop-record nav button[aria-pressed="false"]')
   await page.waitForFunction(() => document.querySelector('.start-learning')?.textContent?.trim() === '开始学习')
   assert.equal(await page.$('.desktop-record .learning-completed'), null)
   await click('.start-learning:not(:disabled)')
   await go('.photo-session-coach .learning-map')
   assert.notEqual(new URL(page.url()).pathname, sessionPath, '同一批次另一道题仍可直接学习')
   await click('.coach-back')
   await go('.desktop-record nav button[aria-pressed="false"]')
   await click('.desktop-record nav button[aria-pressed="false"]')
   await go('.desktop-record .learning-completed')
   await click('.start-learning:not(:disabled)')
   await go('.coaching-completed')
   assert.equal(new URL(page.url()).pathname,sessionPath)
   await go('.original-review-title')
   await click('.phase-steps button:last-child:not(:disabled)')
   await go('.question-card')
   await page.waitForFunction(()=>document.querySelector('.photo-session-coach .conversation')?.textContent?.includes('答案正确。'))
   assert.equal(await page.$eval('[aria-label="题卡答案"]',(input: HTMLInputElement)=>input.value),'[1,+∞)')
   const reopened=await snapshot()
   assert.deepEqual(reopened.completion,done.completion)
   assert.deepEqual(reopened.dialoguePractice.rounds,assessed.dialoguePractice.rounds)
   assert.equal(reopened.dialoguePractice.rounds[0].id,cardId)
   await shot('1233-原变式-首答完成重进')
   t.diagnostic('issue #1233: first answer on original variant correct; same card, answer receipt and completion survive re-entry')
   assert.equal(await prisma.wrongQuestion.count({where:{userId:user.id}}),savedBefore)

   order=['live-q8']
   await page.goto(base+'/student/wrong-book',{waitUntil:'domcontentloaded'})
   await click('.header-actions .capture-action.upload')
   await go('.capture-intent button:first-child[aria-pressed=true]')
   await (await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')).uploadFile(registeredSource || process.env.PHOTO_Q8_SOURCE_IMAGE || imageFile)
   await go('.start-learning:not(:disabled)')
   assert.match(await page.$eval('.desktop-record .title', n=>n.textContent), /ax-b>0/)
   const q8Source = page.url()
   await click('.start-learning:not(:disabled)')
   await go('.photo-session-coach .learning-map')
   const q8Path=new URL(page.url()).pathname
   const q8Snapshot=()=>call('photo-study/sessions/'+q8Path.split('/').at(-1)+'/coaching')
   const originalQ8Answer = '原题我的答案是 x<-1 或 x>2。'
   const originalComposer = '[aria-label="给教练的消息"]:not([readonly])'
   await go(originalComposer)
   await page.locator(originalComposer).fill(originalQ8Answer)
   await click('.photo-session-coach .input-row button[type="submit"]:not(:disabled)')
   await until(async () => (await q8Snapshot()).messages.some(message => message.role === 'user' && message.content === originalQ8Answer))
   await go('.phase-steps button:last-child:not(:disabled)')
   Math.random=()=>0.1
   try {
    await click('.phase-steps button:last-child:not(:disabled)')
    await go('.question-card .coach-options input')
   } finally {
    Math.random=originalRandom
   }
   const q8Open=await q8Snapshot()
   const q8Round=q8Open.dialoguePractice.rounds[0]
   assert.equal(q8Round.prompt,variantQ8)
   assert.equal(new Set(q8Round.options.map(o=>o.content)).size,4,'原卷第 8 题同一个正确区间不得出现在 A 和 C')
   assert.equal(q8Repairs,1,'duplicate draft is repaired before reaching the learner')
   assert.deepEqual(q8Round.responses,[])
   const q8Shot=async name=>{if(output) await (await go('.photo-session-coach .learning-panel')).screenshot({path:path.join(output,name+'.png')})}
   await q8Shot('1172-Q8-01-单选修正')
   await click('.question-card .coach-options input[value="A"]')
   await click('.question-card button.primary:not(:disabled)')
   const q8Graded=await until(async()=>{const result=await q8Snapshot();return result.dialoguePractice.rounds[0].responses.length&&result})
   assert.deepEqual(q8Graded.dialoguePractice.rounds.map(r=>[r.id,r.responses.map(x=>x.verdict)]),[[q8Round.id,['correct']]])
   assert.equal(q8Graded.canComplete,true)
   await go('.learning-controls .stage-next:not(:disabled)')
   await q8Shot('1172-Q8-02-首答正确')
   await click('.learning-controls .stage-next')
   async function expectOriginalQ8Answer() {
    await page.waitForFunction(text => {
     const answer = document.querySelector('[data-original-answer]')
     const conversation = answer?.closest('.conversation')
     if (!answer?.textContent?.includes(text) || !conversation) return false
     const row = answer.getBoundingClientRect(), viewport = conversation.getBoundingClientRect()
     return row.top >= viewport.top - 1 && row.bottom <= viewport.bottom + 1
    }, {}, originalQ8Answer)
   }
   await expectOriginalQ8Answer()
   await returnCompletedToBatch(q8Path, q8Source)
   const q8Done=await q8Snapshot()
   assert.ok(q8Done.completion?.completedAt)
   await click('.start-learning:not(:disabled)')
   await go('.coaching-completed')
   assert.equal(new URL(page.url()).pathname,q8Path)
   await go('.original-review-title')
   await expectOriginalQ8Answer()
   async function verifyReopenedAnswer(answer: string, choice: boolean) {
    await click('.phase-steps button:last-child:not(:disabled)')
    await go('.question-card')
    await page.waitForFunction(() => document.querySelector('.question-card .practice-feedback strong')?.textContent?.includes('回答正确'))
    const selector = choice ? '.question-card .coach-options input:checked' : '[aria-label="题卡答案"]'
    assert.equal(await page.$eval(selector, (input: HTMLInputElement) => input.value), answer)
   }
   await verifyReopenedAnswer('A', true)
   const q8Readback=await q8Snapshot()
   assert.deepEqual(q8Readback.completion,q8Done.completion)
   assert.deepEqual(q8Readback.dialoguePractice.rounds,q8Graded.dialoguePractice.rounds)
   await q8Shot('1172-Q8-03-完成后重进')
   t.diagnostic('issue #1172 PHOTO-03: identical A and C replayed, repaired once; first answer correct, completion and re-entry persisted')

   order=['991-recurrence']
   await page.goto(base+'/student/wrong-book',{waitUntil:'domcontentloaded'})
   await click('.header-actions .capture-action.upload')
   await go('.capture-intent button:first-child[aria-pressed=true]')
   await (await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')).uploadFile(imageFile)
   await go('.start-learning:not(:disabled)')
   assert.match(await page.$eval('.desktop-record .title', node=>node.textContent), /数列首项为 2/)
   const recurrenceSource = page.url()
   await click('.start-learning:not(:disabled)')
   await go('.photo-session-coach .learning-map')
   const recurrencePath = new URL(page.url()).pathname
   const recurrenceId = recurrencePath.split('/').at(-1)
   const recurrenceEndpoint = 'photo-study/sessions/'+recurrenceId+'/coaching'
   const recurrenceSnapshot = () => call(recurrenceEndpoint)
   const answerInput = '[aria-label="题卡答案"]:not(:disabled)'
   const submitAnswer = '.question-card button.primary:not(:disabled)'
   const completeQuestion = '.learning-controls .stage-next:not(:disabled)'
   Math.random=()=>0.9
   try {
    await click('.phase-steps button:last-child:not(:disabled)')
    await go(answerInput)
   } finally {
    Math.random=originalRandom
   }
   const firstRound = (await recurrenceSnapshot()).dialoguePractice.rounds[0]
   assert.equal(firstRound.prompt, recurrenceStem)
   await page.locator(answerInput).fill('-2')
   await click(submitAnswer)
   const wrong = await until(async()=>{const state=await recurrenceSnapshot();return state.dialoguePractice.rounds[0].responses.length&&state})
   const wrongRound = wrong.dialoguePractice.rounds[0]
   assert.equal(wrongRound.id, firstRound.id)
   assert.deepEqual(wrongRound.responses.map(receipt=>receipt.verdict), ['incorrect'])
   assert.equal(wrong.canComplete, false)
   await shot('991-01-首次答错')
   assert.equal(wrongRound.closed, false, '#991: one wrong answer must keep the current card open for a formal correction')

   const saved = await prisma.photoStudySession.findUniqueOrThrow({where:{id:recurrenceId}})
   assert.equal((saved.coachingState as any).dialoguePractice.rounds[0].closed,true,'a persisted failed round remains compatible with earlier versions')
   await page.reload({waitUntil:'domcontentloaded'})
   await go(answerInput)
   assert.deepEqual((await recurrenceSnapshot()).dialoguePractice.rounds[0].responses,wrongRound.responses)
   await shot('991-02-旧记录刷新后可补交')

   await page.locator('[aria-label="给教练的消息"]').fill(recurrenceCorrection)
   await click('.input-row button[type="submit"]:not(:disabled)')
   await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent?.includes('这段订正完整且正确。'))
   const discussed = await recurrenceSnapshot()
   assert.deepEqual(discussed.dialoguePractice.rounds[0].responses,wrongRound.responses)
   assert.equal(discussed.canComplete,false)

   await page.locator(answerInput).fill('-1/2')
   const correctedResponse = page.waitForResponse(response => response.url().endsWith('/coaching/action') &&
    JSON.parse(response.request().postData() || '{}').action === 'dialogue_answer')
   await click(submitAnswer)
   const response = await correctedResponse
   assert.ok(response.ok(),await response.text())
   const correctionRequest = JSON.parse(response.request().postData())
   const corrected = await recurrenceSnapshot()
   assert.deepEqual(corrected.dialoguePractice.rounds.map(round=>[round.id,round.responses.map(receipt=>receipt.verdict)]), [[firstRound.id,['incorrect','correct']]])
   const receipts = corrected.dialoguePractice.rounds[0].responses
   assert.deepEqual(receipts[0],wrongRound.responses[0])
   assert.equal(receipts[1].requestId,correctionRequest.requestId)
   assert.equal(corrected.canComplete,true)
   assert.deepEqual(corrected.dialoguePractice.progress,wrong.dialoguePractice.progress)
   const replayed = await call(recurrenceEndpoint+'/action','POST',correctionRequest)
   assert.deepEqual(replayed.dialoguePractice.rounds,corrected.dialoguePractice.rounds)
   await go(completeQuestion)
   await shot('991-03-同题订正判对')
   await click(completeQuestion)
   await returnCompletedToBatch(recurrencePath, recurrenceSource)
   const completed = await recurrenceSnapshot()
   assert.ok(completed.completion?.completedAt)
   await click('.start-learning:not(:disabled)')
   await go('.coaching-completed')
   assert.equal(new URL(page.url()).pathname,recurrencePath)
   await go('.original-review-title')
   await click('.phase-steps button:last-child:not(:disabled)')
   await go('.question-card')
   const recurrenceReadback = await recurrenceSnapshot()
   assert.deepEqual(recurrenceReadback.completion,completed.completion)
   assert.deepEqual(recurrenceReadback.dialoguePractice.rounds,corrected.dialoguePractice.rounds)
   assert.equal(await page.$eval('[aria-label="题卡答案"]', (input: HTMLInputElement)=>input.value),'-1/2')
   assert.equal(await page.$(answerInput),null)
   await shot('991-04-完成后重进')
   t.diagnostic('issue #991: same recurrence card accepts a correction after refresh, preserves both receipts once, completes and survives re-entry')

   if (!registeredSource && !diagramSource) return
   for (const [image, hash] of [
    [registeredSource,'7e1917924b99684783a06be5278535bb1956fc9b36c5645217783aea04816704'],
    [diagramSource,'097462943bc6113b8006a66fe56b1edea90d95d94dc8a2a474a3693bb8bcb94f'],
   ]) {
    if (image) assert.equal(createHash('sha256').update(await readFile(image)).digest('hex'),hash)
   }

   for (const exercise of additionalCases.filter(item => !item.images.every(Boolean))) t.diagnostic(exercise.id + ': registered source unavailable')
   for (const exercise of additionalCases.filter(item => item.images.every(Boolean))) await t.test(exercise.id, async (exerciseTest: TestContext) => {
    const recordingPath = exercise.id === 'PHOTO-04' ? process.env.PHOTO_FIXED_FIVE_RECORDING : undefined
    const pauseForRecording = () => recordingPath ? new Promise(resolve => setTimeout(resolve, 1_100)) : undefined
    if (recordingPath) {
      const recording = await page.screencast({ path: recordingPath, fps: 15, overwrite: true })
      exerciseTest.after(() => recording.stop())
    }
    order = [...exercise.pages]
    seen = []
    await page.goto(base+'/student/photo-study?mode=teacher',{waitUntil:'domcontentloaded'})
    const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
    await pauseForRecording()
    await upload.uploadFile(...exercise.images)
    await until(() => seen.length >= exercise.pages.length).catch(async error => {
      await shot(exercise.id + '-识别受阻')
      const state = await page.$eval('main', (node: Element) => (node.textContent || '').slice(0, 400))
      throw new Error(`${error.message}; model calls: ${seen.join(', ') || 'none'}; page: ${state}`)
    })
    assert.deepEqual(seen, exercise.pages)
    await page.waitForFunction(()=>!!document.querySelector('.desktop-record nav button') && !document.querySelector('.desktop-recognition-progress'))
    await pauseForRecording()
    if (exercise.pages.length > 1) {
      await click('.page-switch button:first-child')
      assert.match(await page.$eval('.linked-answer', node=>node.textContent), /22厘米/)
      const previews = await page.$$eval('.linked-pages button', nodes=>nodes.map(node=>node.textContent.trim()))
      assert.deepEqual(previews,['第 2 页配图','第 3 页作答'])
      for (const index of [1, 2]) {
        await click('.linked-pages button:nth-child('+index+')')
        await page.waitForFunction(()=>!!document.querySelector<HTMLImageElement>('.image-preview img')?.naturalWidth)
        await shot(exercise.id+'-原图-'+index)
        await click('.image-preview button')
      }
    }
    const source = page.url(), batchId = new URL(source).searchParams.get('batch')
    const batch = await call('photo-study/batches/'+batchId)
    const sourceQuestion = batch.candidates.find(candidate=>candidate.source?.questionNo===String(exercise.questionNo))
    assert.ok(sourceQuestion, 'select the expected original by its source question number')
    await click('.desktop-record nav button:first-child')
    assert.match(await page.$eval('.desktop-record .title', node=>node.textContent), new RegExp(exercise.original.slice(0,8)))
    await click('.start-learning:not(:disabled)')
    await go('.photo-session-coach .learning-map')
    const session = new URL(page.url())
    assert.equal(session.searchParams.get('candidate'),sourceQuestion.id)
    await page.waitForFunction(()=>!!document.querySelector<HTMLImageElement>('.workspace aside .preview img')?.naturalWidth)
    const snapshot = () => call('photo-study/sessions/'+session.pathname.split('/').at(-1)+'/coaching')
    const input = exercise.options ? '.question-card .coach-options input[value="'+exercise.answer+'"]' : answerInput
    Math.random=()=>exercise.options ? 0.1 : 0.9
    try {
      await click('.phase-steps button:last-child:not(:disabled)')
      await go(input)
    } finally { Math.random=originalRandom }
    const opened = (await snapshot()).dialoguePractice.rounds[0]
    assert.equal(opened.prompt,exercise.prompt)
    assert.deepEqual(opened.responses,[])
    await shot(exercise.id+'-首张题卡')
    await pauseForRecording()
    if (exercise.options) await click(input); else await page.locator(input).fill(exercise.answer)
    const modelCallsBeforeSubmit = coachInputs.length
    await click(submitAnswer)
    const graded = await until(async()=>{const state=await snapshot();return state.dialoguePractice.rounds[0].responses.length&&state})
    assert.deepEqual(graded.dialoguePractice.rounds.map(round=>[round.id,round.responses.map(receipt=>receipt.verdict)]),[[opened.id,['correct']]])
    if (exercise.pages[0] === 'fixed-q3-verified-choice') {
      assert.match(JSON.stringify(graded.dialoguePractice.rounds[0].responses[0]), /面积等于长乘宽/)
      assert.equal(coachInputs.length, modelCallsBeforeSubmit, '学生提交后复用独立核验，无模型请求')
      assert.doesNotMatch(JSON.stringify(opened), /independentChoiceCheck|fingerprint|面积等于长乘宽/)
    }
    assert.equal(graded.canComplete,true)
    await go(completeQuestion)
    await shot(exercise.id+'-首次判对')
    await pauseForRecording()
    await click(completeQuestion)
    await returnCompletedToBatch(session.pathname, source)
    const finished = await snapshot()
    assert.ok(finished.completion?.completedAt)
    await click('.start-learning:not(:disabled)')
    await go('.coaching-completed')
    assert.equal(new URL(page.url()).pathname,session.pathname)
    await go('.original-review-title')
    await verifyReopenedAnswer(exercise.answer, !!exercise.options)
    const restarted = await snapshot()
    assert.deepEqual(restarted.completion,finished.completion)
    assert.deepEqual(restarted.dialoguePractice.rounds,graded.dialoguePractice.rounds)
    await shot(exercise.id+'-完成后重进')
    await pauseForRecording()
    t.diagnostic(exercise.id+': registered original image; correct first answer, completion, and the same round and receipt on re-entry')
   })
  }
  const runMobileCollection = async ({ page, base, call, prisma, user, t }: any) => {
    mobileCollection = true
    order = ['B-01', 'B-02', 'B-03']
    seen = []
    mobilePageGate = new Promise<void>(resolve => { releaseMobilePage = resolve })
    const evidence = process.env.PHOTO_CROSS_PAGE_OUT
    const count = () => prisma.wrongQuestion.count({ where: { userId: user.id } })
    const before = await count()
    const go = (selector: string) => page.waitForSelector(selector, { visible:true, timeout:20000 })
    const click = async (selector: string) => (await go(selector)).click()
    const recording = process.env.PHOTO_997_RECORDING
    let recorder: { stop(): Promise<void> } | undefined
    const shot = async (name: string) => {
      if (evidence) await page.screenshot({ path: path.join(evidence, name + '.png') })
      if (recording) await new Promise(resolve => setTimeout(resolve, 1050))
    }
    const selected = '.mobile-solve .pages button[aria-pressed="true"]'
    const batchRead = () => call('photo-study/batches/' + new URL(page.url()).searchParams.get('batch'))
    const originalAnswer = orig('B-Q1')
    const referenceAnswer = '周长 20 厘米，面积 24 平方厘米。'
    const readQuestion = () => page.$eval('.mobile-solve .copy', (panel: Element) => ({
      title: panel.querySelector('.stem')?.textContent?.trim(),
      answers: [...panel.querySelectorAll('.answer-label')].map(node => [node.textContent?.trim(), node.nextElementSibling?.textContent?.replace(/\s+/g, '')]),
      diagram: panel.querySelector<HTMLImageElement>('.source-crop[data-role="material"] img')?.src,
    }))
    const assertOneQuestion = async () => {
      const numbers = await page.$$eval('.mobile-solve .numbers button', (nodes: Element[]) =>
        nodes.map(node => [node.textContent?.trim(), node.getAttribute('aria-pressed')]))
      assert.deepEqual(numbers, [['1', 'true']], 'the three pages and both subquestions share one question number')
      const question = await readQuestion()
      assert.match(question.title || '', /求这个长方形的周长/)
      assert.match(question.title || '', /求它的面积/)
      assert.deepEqual(question.answers, [
        ['答案', referenceAnswer.replace(/\s+/g, '')],
        ['原作答', originalAnswer.replace(/\s+/g, '')],
      ])
      assert.ok(question.diagram, 'the same question displays the linked diagram')
      assert.equal(await page.$$('.mobile-solve .source-crop').then(nodes => nodes.length), 1)
      return question
    }
    try {
      await page.setViewport({ width:390, height:844, isMobile:true, hasTouch:true })
      await page.goto(base + '/student/wrong-book', {waitUntil:'domcontentloaded'})
      await go('.mobile-capture-button')
      if (recording) {
        recorder = await page.screencast({ path: recording, format: 'webm', fps: 24 })
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
      await click('.mobile-capture-button')
      const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await upload.uploadFile(...order.map(file))
      await click('.capture-recognize:not(:disabled)')
      await go('.mobile-solve .copy .label')
      await click('.mobile-solve .pages button:nth-child(1)')
      await click('.mobile-solve .pages button:nth-child(3)')
      assert.equal(await page.$eval(selected, node => node.textContent.trim()), '第 3 页')
      assert.equal(await page.$eval('.mobile-solve .copy [role=status]', node => node.textContent.trim()), '正在同步识别结果…')
      assert.equal(await page.$('[aria-label="整页识别进度"]'), null)
      assert.equal(await count(), before)
      await shot('997-01-识别中查看第3页')
      releaseMobilePage!()
      await page.waitForFunction(() => document.querySelector('.mobile-solve .copy')?.textContent?.includes('20 厘米'), {timeout:25000})
      assert.equal(await page.$eval(selected, node => node.textContent.trim()), '第 3 页')
      assert.deepEqual(seen, ['B-01','B-02','B-03'])
      const preview = await batchRead()
      assert.equal(preview.candidates.length, 1)
      const item = preview.candidates[0]
      assert.deepEqual(item.regions.map((region: any) => [region.role, region.pageId]), [
        ['stem', preview.pages[0].id],
        ['material', preview.pages[1].id],
        ['answer', preview.pages[2].id],
      ])
      assert.equal(item.card.userAnswer, originalAnswer)
      assert.ok(mobileReferenceSeen)
      const question = await assertOneQuestion()
      const presentation = async (label: string) => {
        const state = await page.$eval('.mobile-solve .copy', (panel: HTMLElement) => {
          const explanation = panel.querySelector('h2')!.nextElementSibling!
          const image = panel.querySelector<HTMLImageElement>('.source-crop[data-role="material"] img')!
          return {
            lineBreaks: explanation.querySelectorAll('br').length,
            formula: !!explanation.querySelector('.katex-mathml annotation')?.textContent?.includes(String.fromCharCode(92) + 'neq'),
            text: explanation.textContent,
            right: (100 - Number.parseFloat(image.style.left)) / Number.parseFloat(image.style.width) * image.naturalWidth,
          }
        })
        await page.$eval('.mobile-solve .copy', (panel: HTMLElement) => { panel.scrollTop = (panel.querySelector('figure') as HTMLElement).offsetTop - panel.offsetTop })
        await shot(label)
        assert.equal(state.lineBreaks, 1, 'the model’s escaped newline must render as a line break')
        assert.doesNotMatch(state.text, /\\n(?![A-Za-z])/)
        assert.equal(state.formula, true, 'LaTeX commands beginning with n must stay intact')
        assert.ok(state.right >= 1350, 'the material crop must include the right-side 厘米 in the actual B-02 sample')
      }
      await presentation('997-05-配图和解析')
      const pageImages = new Set<string>()
      for (const number of [1, 2, 3]) {
        await click(`.mobile-solve .pages button:nth-child(${number}):not(:disabled)`)
        assert.equal(await page.$eval(selected, node => node.textContent.trim()), `第 ${number} 页`)
        const pageImage = await page.$eval('.mobile-solve .sheet img', (image: HTMLImageElement) => image.src)
        pageImages.add(pageImage)
        if (number === 2) assert.equal(pageImage, question.diagram)
        assert.deepEqual(await assertOneQuestion(), question, 'flipping the original must retain the same two subquestions, diagram and answers')
        await shot(`997-02-第${number}页仍是同一道题`)
      }
      assert.equal(pageImages.size, 3, 'the original preview actually changed on each tap')
      await page.$eval('.mobile-solve .copy', (panel: HTMLElement) => { panel.scrollTop = panel.scrollHeight })
      await shot('997-03-两问及原作答')
      assert.equal(await count(), before)
      const save = '.mobile-solve footer button:nth-child(2)'
      await click(save + ':not(:disabled)')
      await page.waitForFunction(() => document.querySelector('.mobile-solve footer button:nth-child(2)')?.textContent?.trim() === '已加入')
      assert.equal(await count(), before + 1)
      const reread = await batchRead()
      assert.equal(reread.candidates.length, 1)
      assert.equal(reread.candidates[0].id, item.id)
      assert.ok(reread.candidates[0].wrongQuestionId)
      const stored = await prisma.wrongQuestion.findMany({
        where: { userId: user.id, sourceContextRef: 'photo-study:' + item.id },
        select: { id: true, userAnswer: true, correctAnswer: true },
      })
      assert.deepEqual(stored, [{ id: reread.candidates[0].wrongQuestionId, userAnswer: originalAnswer, correctAnswer: referenceAnswer }])
      await page.reload({waitUntil:'domcontentloaded'})
      await page.waitForFunction(() => {
        const copy = document.querySelector('.mobile-solve .copy')
        return document.querySelector('.mobile-solve footer button:nth-child(2)')?.textContent?.trim() === '已加入'
          && copy?.textContent?.includes('22厘米')
          && !!copy.querySelector('.source-crop img')
      })
      assert.equal(await page.$eval(selected, node => node.textContent.trim()), '第 3 页')
      const refreshed = await assertOneQuestion()
      assert.deepEqual({ ...refreshed, diagram: question.diagram }, question, 'only the authorized image URL is renewed by reload')
      assert.equal(await page.$eval(save, (button: HTMLButtonElement) => button.disabled), true)
      const afterRefresh = await batchRead()
      assert.deepEqual(afterRefresh.candidates.map((candidate: any) => [candidate.id, candidate.wrongQuestionId]), [[item.id, stored[0].id]])
      await page.$eval('.mobile-solve .copy', (panel: HTMLElement) => { panel.scrollTop = panel.scrollHeight })
      await shot('997-04-刷新后仍是同一道题')
      await presentation('997-06-刷新后的配图与解析')
      assert.equal(await count(), before + 1)
      t.diagnostic('issue #997: all three originals keep one selected question with both subquestions; one saved record retained both answers after refresh')
    } finally {
      releaseMobilePage?.()
      mobileCollection = false
      await recorder?.stop()
    }
  }
  const runMobileFour = async ({ page, base, call, prisma, user, t, sheet }: any) => {
    const evidence = process.env.PHOTO_CROSS_PAGE_OUT
    const go = (selector: string) => page.waitForSelector(selector, { visible:true, timeout:22000 })
    const click = async (selector: string) => (await go(selector)).click()
    const shot = async (name: string) => { if (evidence) await page.screenshot({ path:path.join(evidence, name + '.png') }) }
    const expectAnswer = (value: string) => page.waitForFunction((answer: string) =>
      Array.from(document.querySelectorAll('.mobile-solve .answer-label + div')).some(node => node.textContent?.includes(answer)), {}, value)
    const stored = () => prisma.wrongQuestion.count({ where:{ userId:user.id } })
    const before = await stored()
    mobileFour = true
    try {
      await page.goto(base + '/student/wrong-book', {waitUntil:'domcontentloaded'})
      await click('.mobile-capture-button')
      const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await upload.uploadFile(sheet)
      await click('.capture-recognize:not(:disabled)')
      await expectAnswer('12 个苹果')
      assert.equal(await page.$$('.mobile-solve .numbers button').then(nodes => nodes.length), 4)
      await click('.mobile-solve .numbers button:nth-child(2):not(:disabled)')
      await page.waitForFunction(() => document.querySelector('.mobile-solve .copy')?.textContent?.includes('本题缺少钟面配图'))
      const batchId = new URL(page.url()).searchParams.get('batch')
      const initial = await call('photo-study/batches/' + batchId)
      const second = initial.candidates[1].id
      assert.equal(await page.$eval('.mobile-solve footer button:nth-child(2)', node => (node as HTMLButtonElement).disabled), true)
      await shot('997-04-钟面缺图')
      await click('.mobile-solve .copy button:not(.edit)')
      await expectAnswer('3 时 0 分')
      const clock = await page.$eval('.mobile-solve .source-crop img', node => node.getAttribute('style'))
      assert.equal(await page.$$('.mobile-solve .source-crop').then(nodes => nodes.length), 1)
      await shot('997-05-第2题重试后')
      await click('.mobile-solve .numbers button:nth-child(3):not(:disabled)')
      await expectAnswer('26 厘米')
      assert.match(await page.$eval('.mobile-solve .copy', node => node.textContent), /（8 \+ 5）× 2/)
      assert.notEqual(await page.$eval('.mobile-solve .source-crop img', node => node.getAttribute('style')), clock)
      assert.equal(await page.$$('.mobile-solve .source-crop').then(nodes => nodes.length), 1)
      const current = await call('photo-study/batches/' + batchId)
      assert.equal(current.candidates.length, 4)
      assert.equal(current.candidates[1].id, second)
      assert.deepEqual(fourRecognitionOrder, [0, 1, 1, 2])
      assert.equal(await stored(), before)
      await shot('997-06-切到第3题')
      t.diagnostic('issue #997: original four-question sheet, current-only retry, crop/explanation/answer switch and no implicit collection')
    } finally { mobileFour = false }
  }
  function nextLearningLoopPage(withStudentWork: boolean, reference: boolean, englishStem?: string) {
    learningLoopEnglish = englishStem ?? ''
    order = englishStem ? ['english-time-clue'] : withStudentWork ? ['C-01', 'C-02'] : ['C-01']
    seen = []
    learningLoopReference = reference
  }
  return { fetcher, run, runMobileCollection, runMobileFour, nextLearningLoopPage }
}
