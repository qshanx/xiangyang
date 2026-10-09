export type TextbookContentBlock = { key: string; role: string; figureKeys?: string[] }
export type TextbookSolutionLink = { exampleBlockKey: string; solutionBlockKey: string }
export type TextbookContentQuestion = { key: string; blockKeys: string[]; knowledgePointKeys?: string[]; analysisBlockKeys?: string[]; solutionBlockKeys?: string[]; figureKeys?: string[] }
type FigureOwner = { kind: 'block' | 'question'; key: string }
export type TextbookContentModuleId = 'explanation' | 'activity' | 'example' | 'exercise' | 'unclassified' | 'original'

export const textbookContentModuleLabels: Record<TextbookContentModuleId, string> = {
  explanation: '知识讲解', activity: '探究活动', example: '例题与解答',
  exercise: '练习', unclassified: '待分类内容', original: '原书顺序',
}

/** Group only declared content roles; a question mark or heading never invents a role. */
export function textbookPointBlocks<T extends TextbookContentBlock>(blocks: T[], point: { key: string; blockKeys: string[] } | undefined, questions: TextbookContentQuestion[], links: TextbookSolutionLink[]) {
  if (!point) return []
  const keys = new Set(point.blockKeys)
  let previousSize = -1
  while (previousSize !== keys.size) {
    previousSize = keys.size
    for (const question of questions) {
      const materialKeys = [...question.blockKeys, ...(question.analysisBlockKeys || []), ...(question.solutionBlockKeys || [])]
      if (!question.knowledgePointKeys?.includes(point.key) && !materialKeys.some(key => keys.has(key))) continue
      for (const key of materialKeys) keys.add(key)
    }
    for (const link of links) if (keys.has(link.exampleBlockKey) || keys.has(link.solutionBlockKey)) {
      keys.add(link.exampleBlockKey); keys.add(link.solutionBlockKey)
    }
  }
  return blocks.filter(block => keys.has(block.key))
}

export function textbookContentModules<T extends TextbookContentBlock>(blocks: T[], links: TextbookSolutionLink[], questions: TextbookContentQuestion[] = []) {
  const byKey = new Map(blocks.map(block => [block.key, block]))
  const solutions = new Map<string, T[]>()
  const paired = new Set<string>()
  const order = new Map(blocks.map((block, index) => [block.key, index]))
  const endingParents = new Map<string, string>()
  const questionOwners = new Map<string, string>()
  for (const question of questions) {
    const last = blocks.filter(block => question.blockKeys.includes(block.key)).at(-1)
    if (last) questionOwners.set(question.key, last.key)
  }
  for (const link of links) {
    const parent = byKey.get(link.exampleBlockKey)
    const solution = byKey.get(link.solutionBlockKey)
    if (!parent || !solution || parent.role === 'solution' || solution.role !== 'solution') continue
    const previous = endingParents.get(solution.key)
    // A multi-block original question must finish before its answer appears once.
    if (!previous || order.get(parent.key)! > order.get(previous)!) endingParents.set(solution.key, parent.key)
  }
  for (const solution of blocks) {
    const parent = endingParents.get(solution.key)
    if (!parent) continue
    const attached = solutions.get(parent) || []
    attached.push(solution)
    solutions.set(parent, attached)
    paired.add(solution.key)
  }
  const roleModule = (role: string): TextbookContentModuleId => {
    if (role === 'explanation' || role === 'activity' || role === 'example') return role
    if (role === 'exercise' || role === 'review') return 'exercise'
    // An unpaired solution remains readable, with its original role, in the example module.
    if (role === 'solution') return 'example'
    return 'unclassified'
  }
  const ids: TextbookContentModuleId[] = ['explanation', 'activity', 'example', 'exercise']
  if (blocks.some(block => roleModule(block.role) === 'unclassified')) ids.push('unclassified')
  ids.push('original')
  return ids.map(id => {
    const visible = blocks.filter(block => id === 'original' || (!paired.has(block.key) && roleModule(block.role) === id))
    const attached = new Map<string, T[]>(id === 'original' ? [] : [...solutions].filter(([parent]) => visible.some(block => block.key === parent)))
    const figureOwners = new Map<string, FigureOwner>()
    const register = (keys: string[], owner: FigureOwner) => { for (const key of keys) if (!figureOwners.has(key)) figureOwners.set(key, owner) }
    for (const block of visible) {
      register(block.figureKeys || [], { kind: 'block', key: block.key })
      for (const question of questions) if (questionOwners.get(question.key) === block.key) register(question.figureKeys || [], { kind: 'question', key: question.key })
      for (const solution of attached.get(block.key) || []) register(solution.figureKeys || [], { kind: 'block', key: solution.key })
    }
    return { id, label: textbookContentModuleLabels[id], blocks: visible, solutions: attached, figureOwners, questionOwners }
  })
}

export function isWholePageTextbookFigure(figure: { caption: string; kind?: string }) {
  if (figure.kind === 'page_preview') return true
  if (figure.kind === 'crop') return false
  // Legacy responses may lack kind; explicit type always takes precedence.
  return /整页|非精裁|whole[_ -]?page/i.test(figure.caption)
}
