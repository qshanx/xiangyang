import type { PhotoPageProposal } from './photo-agent-tools'

// A cross-page instruction alone is not an answer.  Preserve answers that also
// contain substantive work; never infer a blank answer from an omitted page.
const answerOnAnotherPage = /^(?:(?:本题|本小题|第\s*[一二三四五六七八九十\d]+\s*题)\s*)?(?:两小问的)?\s*(?:学生)?作答\s*(?:见|详见|在|请见)\s*(?:下|另|后|次)一?页[。.!！\s]*$/
const diagramOnAnotherPage = /(?:如|见|详见|结合|参照|参考|依照).{0,12}(?:下|另|后|次)一?页.{0,8}(?:图|示意)/

export function normalizePhotoPageContinuation(item: PhotoPageProposal): PhotoPageProposal {
  const continuation = answerOnAnotherPage.test(item.card.userAnswer.trim())
  const needsDiagram = diagramOnAnotherPage.test(item.card.title)
  if (!continuation && !needsDiagram) return item
  const missing = needsDiagram && !item.missing.some(value => /(?:配图|图形|图像)/.test(value))
    ? [...item.missing.slice(0, 19), '需要关联下一页配图'] : item.missing
  return {
    ...item,
    card: continuation ? { ...item.card, userAnswer: '' } : item.card,
    answerStatus: continuation ? 'partial' : item.answerStatus,
    complete: needsDiagram ? false : item.complete,
    missing,
    assessment: { ...item.assessment, verdict: 'pending', ...(needsDiagram ? { correctAnswer: '' } : {}) },
  }
}
