export type TextbookContentBlock = { key: string; role: string }
export type TextbookSolutionLink = { exampleBlockKey: string; solutionBlockKey: string }
export type TextbookContentModuleId = 'explanation' | 'activity' | 'example' | 'exercise' | 'unclassified' | 'original'

export const textbookContentModuleLabels: Record<TextbookContentModuleId, string> = {
  explanation: '知识讲解', activity: '探究活动', example: '例题与解答',
  exercise: '练习', unclassified: '待分类内容', original: '原书顺序',
}

/** Group only declared content roles; a question mark or heading never invents a role. */
export function textbookContentModules<T extends TextbookContentBlock>(blocks: T[], links: TextbookSolutionLink[]) {
  const byKey = new Map(blocks.map(block => [block.key, block]))
  const solutions = new Map<string, T[]>()
  const paired = new Set<string>()
  for (const link of links) {
    const parent = byKey.get(link.exampleBlockKey)
    const solution = byKey.get(link.solutionBlockKey)
    if (!parent || !solution || parent.role === 'solution' || solution.role !== 'solution') continue
    const attached = solutions.get(parent.key) || []
    if (!attached.some(block => block.key === solution.key)) attached.push(solution)
    solutions.set(parent.key, attached)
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
  return ids.map(id => ({
    id, label: textbookContentModuleLabels[id],
    blocks: blocks.filter(block => id === 'original' || (!paired.has(block.key) && roleModule(block.role) === id)),
    solutions: id === 'original' ? new Map<string, T[]>() : solutions,
  }))
}

export function isWholePageTextbookFigure(figure: { caption: string }) {
  return /整页|非精裁|whole[_ -]?page/i.test(figure.caption)
}
