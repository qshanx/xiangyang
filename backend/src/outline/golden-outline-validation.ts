export interface GoldenOutlineSection {
  sectionNo: string
  sectionTitle: string
  sectionCode: string
  pageNumber: number
}

export interface GoldenOutlineEntry {
  chapterLabel: string
  chapterTitle: string
  pageStart: number
  pageEnd: number
  sections: GoldenOutlineSection[]
}

export type GoldenOutlineValidationIssueCode =
  | 'GOLDEN_PARENT_COUNT_MISMATCH'
  | 'GOLDEN_PARENT_ORDER_MISMATCH'
  | 'GOLDEN_PARENT_LABEL_MISMATCH'
  | 'GOLDEN_PARENT_TITLE_MISMATCH'
  | 'GOLDEN_PARENT_PAGE_START_MISMATCH'
  | 'GOLDEN_PARENT_PAGE_END_MISMATCH'
  | 'GOLDEN_SECTION_COUNT_MISMATCH'
  | 'GOLDEN_SECTION_ORDER_MISMATCH'
  | 'GOLDEN_SECTION_NUMBER_MISMATCH'
  | 'GOLDEN_SECTION_TITLE_MISMATCH'
  | 'GOLDEN_SECTION_CODE_MISMATCH'
  | 'GOLDEN_SECTION_PAGE_MISMATCH'

export interface GoldenOutlineValidationIssue {
  code: GoldenOutlineValidationIssueCode
  message: string
  parentIndex?: number
  sectionIndex?: number
  expected?: unknown
  actual?: unknown
}

export interface GoldenOutlineValidationResult {
  ok: boolean
  issues: GoldenOutlineValidationIssue[]
}

function text(value: unknown): string {
  return String(value ?? '').trim()
}

function parentIdentity(entry: GoldenOutlineEntry): string {
  return `${text(entry.chapterLabel)}\u0000${text(entry.chapterTitle)}`
}

function sectionIdentity(section: GoldenOutlineSection): string {
  return [
    text(section.sectionNo),
    text(section.sectionTitle),
    text(section.sectionCode),
  ].join('\u0000')
}

function sameMultiset(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false
  const counts = new Map<string, number>()
  for (const value of left) counts.set(value, (counts.get(value) || 0) + 1)
  for (const value of right) {
    const count = counts.get(value) || 0
    if (count === 0) return false
    if (count === 1) counts.delete(value)
    else counts.set(value, count - 1)
  }
  return counts.size === 0
}

function isOrderMismatch(left: string[], right: string[]): boolean {
  return sameMultiset(left, right) && left.some((value, index) => value !== right[index])
}

function alignByIdentity<T>(
  actual: T[],
  expected: T[],
  identity: (value: T) => string,
): T[] {
  const remaining = actual.map((value, index) => ({ value, index, used: false }))
  return expected.map(expectedValue => {
    const expectedIdentity = identity(expectedValue)
    const match = remaining.find(item => !item.used && identity(item.value) === expectedIdentity)
    if (!match) return expectedValue
    match.used = true
    return match.value
  })
}

export function validateOutlineAgainstGolden(
  candidate: GoldenOutlineEntry[],
  golden: GoldenOutlineEntry[],
): GoldenOutlineValidationResult {
  const issues: GoldenOutlineValidationIssue[] = []
  const addIssue = (
    code: GoldenOutlineValidationIssueCode,
    message: string,
    details: Omit<GoldenOutlineValidationIssue, 'code' | 'message'> = {},
  ) => issues.push({ code, message, ...details })

  if (candidate.length !== golden.length) {
    addIssue(
      'GOLDEN_PARENT_COUNT_MISMATCH',
      `父节点数量不一致: expected=${golden.length} actual=${candidate.length}`,
      { expected: golden.length, actual: candidate.length },
    )
  }

  const candidateParentIdentities = candidate.map(parentIdentity)
  const goldenParentIdentities = golden.map(parentIdentity)
  const parentOrderMismatch = isOrderMismatch(candidateParentIdentities, goldenParentIdentities)
  if (parentOrderMismatch) {
    addIssue(
      'GOLDEN_PARENT_ORDER_MISMATCH',
      '父节点顺序与金标准不一致',
      { expected: goldenParentIdentities, actual: candidateParentIdentities },
    )
  }

  const comparableCandidates = parentOrderMismatch
    ? alignByIdentity(candidate, golden, parentIdentity)
    : candidate
  const parentCount = Math.min(comparableCandidates.length, golden.length)

  for (let parentIndex = 0; parentIndex < parentCount; parentIndex++) {
    const actualParent = comparableCandidates[parentIndex]
    const expectedParent = golden[parentIndex]

    if (text(actualParent.chapterLabel) !== text(expectedParent.chapterLabel)) {
      addIssue('GOLDEN_PARENT_LABEL_MISMATCH', `第 ${parentIndex + 1} 个父节点标签不一致`, {
        parentIndex,
        expected: expectedParent.chapterLabel,
        actual: actualParent.chapterLabel,
      })
    }
    if (text(actualParent.chapterTitle) !== text(expectedParent.chapterTitle)) {
      addIssue('GOLDEN_PARENT_TITLE_MISMATCH', `第 ${parentIndex + 1} 个父节点标题不一致`, {
        parentIndex,
        expected: expectedParent.chapterTitle,
        actual: actualParent.chapterTitle,
      })
    }
    if (actualParent.pageStart !== expectedParent.pageStart) {
      addIssue('GOLDEN_PARENT_PAGE_START_MISMATCH', `第 ${parentIndex + 1} 个父节点起始物理页不一致`, {
        parentIndex,
        expected: expectedParent.pageStart,
        actual: actualParent.pageStart,
      })
    }
    if (actualParent.pageEnd !== expectedParent.pageEnd) {
      addIssue('GOLDEN_PARENT_PAGE_END_MISMATCH', `第 ${parentIndex + 1} 个父节点结束物理页不一致`, {
        parentIndex,
        expected: expectedParent.pageEnd,
        actual: actualParent.pageEnd,
      })
    }

    const actualSections = Array.isArray(actualParent.sections) ? actualParent.sections : []
    const expectedSections = Array.isArray(expectedParent.sections) ? expectedParent.sections : []
    if (actualSections.length !== expectedSections.length) {
      addIssue(
        'GOLDEN_SECTION_COUNT_MISMATCH',
        `第 ${parentIndex + 1} 个父节点的子节点数量不一致: expected=${expectedSections.length} actual=${actualSections.length}`,
        {
          parentIndex,
          expected: expectedSections.length,
          actual: actualSections.length,
        },
      )
    }

    const actualSectionIdentities = actualSections.map(sectionIdentity)
    const expectedSectionIdentities = expectedSections.map(sectionIdentity)
    const sectionOrderMismatch = isOrderMismatch(actualSectionIdentities, expectedSectionIdentities)
    if (sectionOrderMismatch) {
      addIssue('GOLDEN_SECTION_ORDER_MISMATCH', `第 ${parentIndex + 1} 个父节点的子节点顺序与金标准不一致`, {
        parentIndex,
        expected: expectedSectionIdentities,
        actual: actualSectionIdentities,
      })
    }

    const comparableSections = sectionOrderMismatch
      ? alignByIdentity(actualSections, expectedSections, sectionIdentity)
      : actualSections
    const sectionCount = Math.min(comparableSections.length, expectedSections.length)
    for (let sectionIndex = 0; sectionIndex < sectionCount; sectionIndex++) {
      const actualSection = comparableSections[sectionIndex]
      const expectedSection = expectedSections[sectionIndex]
      const details = { parentIndex, sectionIndex }

      if (text(actualSection.sectionNo) !== text(expectedSection.sectionNo)) {
        addIssue('GOLDEN_SECTION_NUMBER_MISMATCH', `子节点 ${parentIndex + 1}-${sectionIndex + 1} 编号不一致`, {
          ...details,
          expected: expectedSection.sectionNo,
          actual: actualSection.sectionNo,
        })
      }
      if (text(actualSection.sectionTitle) !== text(expectedSection.sectionTitle)) {
        addIssue('GOLDEN_SECTION_TITLE_MISMATCH', `子节点 ${parentIndex + 1}-${sectionIndex + 1} 标题不一致`, {
          ...details,
          expected: expectedSection.sectionTitle,
          actual: actualSection.sectionTitle,
        })
      }
      if (text(actualSection.sectionCode) !== text(expectedSection.sectionCode)) {
        addIssue('GOLDEN_SECTION_CODE_MISMATCH', `子节点 ${parentIndex + 1}-${sectionIndex + 1} section code 不一致`, {
          ...details,
          expected: expectedSection.sectionCode,
          actual: actualSection.sectionCode,
        })
      }
      if (actualSection.pageNumber !== expectedSection.pageNumber) {
        addIssue('GOLDEN_SECTION_PAGE_MISMATCH', `子节点 ${parentIndex + 1}-${sectionIndex + 1} 物理页不一致`, {
          ...details,
          expected: expectedSection.pageNumber,
          actual: actualSection.pageNumber,
        })
      }
    }
  }

  return { ok: issues.length === 0, issues }
}
