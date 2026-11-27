function normalizeQuestion(question: string): string {
  return question.normalize('NFKC').replace(/\s+/gu, '')
}

export function isTriangleSideRelationQuestion(question: string): boolean {
  const normalized = normalizeQuestion(question)
  if (/三角形(?:的)?三边(?:之间(?:的)?)?关系|三角不等式/u.test(normalized)) return true

  const threePieces = /三(?:条|根|段)(?:边|线段|木条|小棒|棒子|木棒)/u.test(normalized)
  const makesTriangle = /(?:围|拼|摆|搭|组|构)(?:成|出)(?:一个)?三角形/u.test(normalized)
  return threePieces && makesTriangle
}

export function isTriangleSideRelationFollowUp(question: string): boolean {
  const normalized = normalizeQuestion(question)
  if (/^(?:换|改)(?:个|一个|到|学|讲|成)|^(?:我)?(?:想|要)(?:改|换)/u.test(normalized)) return false
  if (/^(?:那|那么|所以|请问)?[,，]?(?:为什么|为啥|怎么判断|能(?:再)?举(?:个|一个)?例子(?:吗)?)(?:呢|呀|啊)?[?。!]*$/u.test(normalized)) return true

  const comparesSides = /两(?:条)?短(?:边|的)|最短(?:的)?两(?:条)?边|最长(?:的)?(?:一条)?边|第三边/u.test(normalized)
  return comparesSides && /相加|加起来|之和|的和|等于|一样长|同样长|[大小]于/u.test(normalized)
}

export function statesTriangleSideRule(answer: string): boolean {
  const normalized = normalizeQuestion(answer).replace(/,|\*{1,3}|_{1,3}/gu, '')
  const sums = /(?:任意两条|两(?:条)?(?:较短的?)?(?:边|线段)|两根(?:木条|小棒)?|短边)(?:的?长度|长)?(?:的和|之和|和|相加|加起来)(?:都|要|应当|应|需要|需|须|必须|是否|严格|一定)*/gu
  for (const sum of normalized.matchAll(sums)) {
    const comparison = /^(大于|超过|>|比)(?:第三|最长(?:的)?|另一)(?:一?(?:条|根)|边)(?:边|线段|木条|小棒)?(?:的?长度)?(长)?/u
      .exec(normalized.slice(sum.index + sum[0].length))
    if (comparison && (comparison[1] !== '比' || comparison[2])) return true
  }
  return false
}
