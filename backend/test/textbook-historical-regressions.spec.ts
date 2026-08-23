import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const fixture = JSON.parse(readFileSync(
  join(__dirname, 'fixtures/textbook-historical-regressions.json'),
  'utf8',
))

test('历史教材问答回归集固定为 10 组 36 轮且每轮都有预期意图', () => {
  assert.equal(fixture.cases.length, 10)
  assert.equal(
    fixture.cases.reduce((total: number, item: any) => total + item.questions.length, 0),
    36,
  )
  for (const item of fixture.cases) {
    assert.equal(item.questions.length, item.expectedIntent.length, item.id)
    assert.ok(item.assertions.structure.length > 0, item.id)
    assert.ok(item.assertions.sources.length > 0, item.id)
    assert.ok(item.assertions.forbiddenContent.length > 0, item.id)
    for (let turn = 1; turn <= item.questions.length; turn += 1) {
      const coversTurn = (rule: any) => rule.turn === turn || rule.turns?.includes(turn)
      assert.ok(item.assertions.structure.some(coversTurn), `${item.id}: turn ${turn} structure`)
      assert.ok(item.assertions.sources.some(coversTurn), `${item.id}: turn ${turn} source`)
      assert.ok(item.assertions.forbiddenContent.some(coversTurn), `${item.id}: turn ${turn} forbidden`)
    }
    for (const rule of item.assertions.structure) {
      if (Array.isArray(rule.orderedEquals)) {
        assert.ok(rule.orderedEquals.every((value: string) => value.trim()), item.id)
        assert.equal(new Set(rule.orderedEquals).size, rule.orderedEquals.length, item.id)
      }
      if (rule.goldenEvidenceTextRequiredBeforeAcceptance) {
        assert.ok(Array.isArray(rule.goldenEvidenceText) && rule.goldenEvidenceText.length > 0, item.id)
      }
    }
  }
})

test('历史回归覆盖连续目录追问、章节计数、正文章节定位、串库、自然对话和不存在章节', () => {
  const byId = new Map<string, any>(fixture.cases.map((item: any) => [item.id, item]))

  assert.deepEqual(byId.get('grade9_chinese_toc_followups').questions, [
    '九年级下册有哪些章节目录',
    '输出完整的',
    '一共有多少节课',
    '《梅岭三章》属于第几单元、第几个小节？请给出章节编号和 PDF 物理页。',
    '它表达了什么？请只根据教材回答，并告诉我出处。',
  ])
  assert.deepEqual(byId.get('grade9_chinese_toc_followups').expectedIntent, [
    'toc',
    'toc_followup',
    'toc_count',
    'content_chapter_location',
    'contextual_content_followup',
  ])
  assert.equal(byId.get('grade9_chinese_toc_followups').assertions.structure[2].sectionCode, '1-2')
  assert.equal(byId.get('grade9_chinese_toc_followups').assertions.structure[2].turn, 4)
  assert.equal(byId.get('grade9_chinese_toc_followups').assertions.structure[3].turn, 5)
  assert.equal(byId.get('grade9_chinese_toc_followups').assertions.structure[3].expectedPhysicalPdfPage, 13)
  assert.deepEqual(
    byId.get('grade9_chinese_toc_followups').assertions.structure[3].goldenEvidenceText,
    [
      '革命者在生死关头的告白',
      '表达了对牺牲者的缅怀',
      '表达了不屈的战斗意志和对革命必胜的信念',
    ],
  )
  const turnFiveSource = byId.get('grade9_chinese_toc_followups').assertions.sources
    .find((source: any) => source.turn === 5)
  assert.equal(turnFiveSource.expectedOpenPhysicalPdfPage, 13)
  assert.equal(turnFiveSource.requireClickableSource, true)
  const pageFollowup = byId.get('grade9_chinese_count_list_and_page_followups')
  assert.deepEqual(pageFollowup.questions, [
    '九年级下册有哪些章节目录',
    '一共有多少节课',
    '具体的章节是什么',
    '梅岭三章属于哪个章节？',
    '请告诉我原文在哪一页',
  ])
  assert.deepEqual(pageFollowup.expectedIntent, [
    'toc',
    'toc_count_followup',
    'toc_followup',
    'content_chapter_location',
    'source_page_followup',
  ])
  assert.equal(pageFollowup.assertions.structure[3].mustPreservePreviousSubstantiveQuestion, true)
  assert.deepEqual(pageFollowup.assertions.structure[3].expectedPhysicalPdfPages, [12, 13])
  assert.equal(pageFollowup.assertions.sources.find((source: any) => source.turn === 4).expectedOpenPhysicalPdfPage, 12)
  assert.equal(pageFollowup.assertions.sources.find((source: any) => source.turn === 5).expectedOpenPhysicalPdfPage, 13)
  assert.deepEqual(byId.get('grade6_math_toc_and_chapter8').expectedIntent, [
    'toc',
    'toc_followup',
    'chapter_section_count',
    'chapter_section_list',
  ])
  assert.equal(byId.get('grade6_chinese_context_switch').setup.switchFromKbId, 62)
  assert.equal(byId.get('grade6_chinese_context_switch').kbId, 73)
  assert.deepEqual(byId.get('grade6_math_content_chapter_location').questions, [
    '用关系式表示变量之间的关系讲了什么？',
    '它属于第几章第几小节？',
    '请告诉我原文在哪一页',
  ])
  assert.equal(
    byId.get('grade6_math_content_chapter_location').assertions.structure[0].sectionCode,
    '9-2',
  )
  assert.equal(
    byId.get('grade6_math_content_chapter_location').assertions.sources[1].requireClickableSource,
    true,
  )
  assert.equal(
    byId.get('grade6_math_content_chapter_location').assertions.structure[1].expectedPrintedPage,
    141,
  )
  assert.equal(
    byId.get('grade6_math_content_chapter_location').assertions.structure[1].physicalPdfPageMustMatchCanonicalOutline,
    true,
  )
  assert.equal(
    byId.get('grade6_math_content_chapter_location').assertions.structure[1].expectedPhysicalPdfPage,
    148,
  )
  assert.equal(
    byId.get('grade6_math_content_chapter_location').assertions.sources[1].expectedOpenPhysicalPdfPage,
    148,
  )
  assert.equal(
    byId.get('grade6_math_content_chapter_location').assertions.structure[0].goldenEvidenceText.length,
    3,
  )
  assert.equal(
    byId.get('grade6_math_content_chapter_location').assertions.structure[0].requireAnswerCitationOverlap,
    true,
  )
  const geography = byId.get('grade7_geography_complete_outline_without_semantic_index')
  assert.deepEqual(geography.questions, [
    '这本书一共有多少章？请完整列出每章和所有小节。',
  ])
  assert.equal(geography.assertions.structure[0].expectedChapterCount, 6)
  assert.equal(geography.assertions.structure[0].expectedAllOutlineItemCount, 18)
  assert.equal(geography.assertions.structure[0].mustBypassSemanticReadinessCheck, true)
  assert.equal(geography.assertions.structure[0].mustNotInvokeLlm, true)
  assert.deepEqual(geography.assertions.sources[0].expectedPhysicalPdfPages, [4, 5])
  assert.equal(geography.assertions.sources[0].requireSourceFileIntegrity, true)
  const missingSection = byId.get('grade9_chinese_missing_1_3_followups')
  assert.deepEqual(missingSection.questions, [
    '九年级下册第一单元有哪些课文？请按章节编号完整列出。',
    '你少了 1-3。1-3 是什么？',
    '请告诉我 1-3 原文在哪一页，并给出可点击来源。',
  ])
  assert.deepEqual(missingSection.assertions.structure[0].orderedEquals, [
    '1-1 祖国啊，我亲爱的祖国',
    '1-2 梅岭三章',
    '1-3 短诗五首',
    '1-4 海燕',
    '1-5 学习扩写',
  ])
  assert.equal(missingSection.assertions.structure[0].requireContinuousSectionCodes, true)
  assert.equal(missingSection.assertions.structure[1].sectionCode, '1-3')
  assert.equal(missingSection.assertions.structure[2].expectedPhysicalPdfPage, 14)
  assert.equal(missingSection.assertions.sources[2].expectedOpenPhysicalPdfPage, 14)
  const chapter8Location = byId.get('grade6_math_chapter8_content_location_followups')
  assert.deepEqual(chapter8Location.questions, [
    '这本数学教材一共有几个大章节？请按顺序完整列出。',
    '第8章有几个小章节？请按教材顺序完整列出。',
    '其中“整式的乘法”属于8-几？',
    '请告诉我原文在哪一页，并给出可点击来源。',
  ])
  assert.equal(chapter8Location.assertions.structure[0].expectedNumberedChapterCount, 9)
  assert.equal(chapter8Location.assertions.structure[1].expectedFormalSectionCount, 4)
  assert.equal(chapter8Location.assertions.structure[1].expectedAllOutlineItemCount, 6)
  assert.deepEqual(chapter8Location.assertions.structure[2].turns, [3, 4])
  assert.equal(chapter8Location.assertions.structure[2].sectionCode, '8-2')
  assert.equal(chapter8Location.assertions.structure[2].expectedPhysicalPdfPage, 115)
  const chapter8Source = chapter8Location.assertions.sources.find(
    (source: any) => source.turns?.includes(4),
  )
  assert.deepEqual(chapter8Source.allDocumentIds, [450])
  assert.equal(chapter8Source.requireClickableSource, true)
  assert.equal(chapter8Source.expectedOpenPhysicalPdfPage, 115)
  assert.deepEqual(byId.get('natural_dialogue_and_missing_chapter').questions, [
    '你好',
    '好',
    '我准备好了',
    '教材中不存在的第99章讲什么',
  ])
})

test('新增九下五轮真实浏览器证据可重算且与 fixture、来源页一致', () => {
  const evidence = JSON.parse(readFileSync(
    join(__dirname, '../reports/evidence/historical-dialogue/2026-07-20-nine-chinese-count-list-page-followup.json'),
    'utf8',
  ))
  const regressionCase = fixture.cases.find(
    (item: any) => item.id === 'grade9_chinese_count_list_and_page_followups',
  )

  assert.equal(evidence.caseId, regressionCase.id)
  assert.ok(Number.isInteger(evidence.conversationId) && evidence.conversationId > 0)
  assert.deepEqual(evidence.turns.map((turn: any) => turn.question), regressionCase.questions)
  assert.equal(evidence.document.id, regressionCase.documentId)

  for (const [artifactName, artifact] of Object.entries(evidence.answerArtifacts) as any) {
    const actualHash = createHash('sha256').update(artifact.text).digest('hex')
    assert.equal(actualHash, artifact.sha256, artifactName)
  }
  for (const turn of evidence.turns) {
    const artifact = evidence.answerArtifacts[turn.answerArtifact]
    assert.ok(artifact, `turn ${turn.turn}: answer artifact`)
    assert.equal(turn.answerSha256, artifact.sha256, `turn ${turn.turn}: answer hash`)
    assert.equal(turn.result, 'PASS')
  }

  const turn4 = evidence.turns.find((turn: any) => turn.turn === 4)
  const turn5 = evidence.turns.find((turn: any) => turn.turn === 5)
  const turn4SourceRule = regressionCase.assertions.sources.find((rule: any) => rule.turn === 4)
  const turn5SourceRule = regressionCase.assertions.sources.find((rule: any) => rule.turn === 5)
  assert.deepEqual([turn4.source.documentId, turn5.source.documentId], [479, 479])
  assert.deepEqual([turn4.source.sectionCode, turn5.source.sectionCode], ['1-2', '1-2'])
  assert.deepEqual(
    [turn4.source.physicalPdfPage, turn5.source.physicalPdfPage],
    [turn4SourceRule.expectedOpenPhysicalPdfPage, turn5SourceRule.expectedOpenPhysicalPdfPage],
  )
  assert.match(turn4.source.sanitizedIframeSrc, /ticket=REDACTED#page=12&view=FitH$/)
  assert.match(turn5.source.sanitizedIframeSrc, /ticket=REDACTED#page=13&view=FitH$/)
  assert.ok(turn4.source.originalTextEvidence.includes('梅岭三章'))
  assert.ok(turn5.source.originalTextEvidence.includes('梅岭三章'))

  const serialized = JSON.stringify(evidence)
  assert.doesNotMatch(serialized, /ticket=(?!REDACTED)[^&#\"]+/)
  assert.equal(evidence.result, 'LOCAL_BROWSER_ACCEPTED')
  assert.equal(evidence.cloudResult, 'PENDING')
})

test('新增1-3断档历史回放保留修复前失败和修复后第14页可点击证据', () => {
  const evidence = JSON.parse(readFileSync(
    join(__dirname, '../reports/evidence/historical-dialogue/2026-07-20-nine-chinese-missing-1-3-followup.json'),
    'utf8',
  ))
  const regressionCase = fixture.cases.find(
    (item: any) => item.id === 'grade9_chinese_missing_1_3_followups',
  )

  assert.equal(evidence.caseId, regressionCase.id)
  assert.equal(evidence.beforeFix.result, 'FAIL_REPRODUCED')
  assert.deepEqual(
    evidence.afterFix.turns.map((turn: any) => turn.question),
    regressionCase.questions,
  )
  assert.deepEqual(
    evidence.afterFix.turns.map((turn: any) => turn.result),
    ['PASS', 'PASS', 'PASS'],
  )
  assert.equal(evidence.afterFix.turns[1].source.sectionCode, '1-3')
  assert.equal(evidence.afterFix.turns[1].source.pageStart, 14)
  assert.equal(evidence.afterFix.turns[2].source.sectionCode, '1-3')
  assert.equal(evidence.afterFix.turns[2].source.pageStart, 14)
  assert.match(evidence.afterFix.turns[2].source.sanitizedIframeSrc, /ticket=REDACTED#page=14&view=FitH$/)
  assert.equal(evidence.afterFix.result, 'LOCAL_BROWSER_PASS')
  assert.equal(evidence.cloudResult, 'PENDING')
  assert.doesNotMatch(JSON.stringify(evidence), /ticket=(?!REDACTED)[^&#\"]+/)
})
