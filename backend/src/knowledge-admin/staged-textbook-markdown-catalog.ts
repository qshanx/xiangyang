export type MarkdownCorpusKind = 'textbook' | 'outline' | 'exam'

export type MarkdownCorpusEntry = {
  relativePath: string
  knowledgeBaseName: string
  studentCourseName: string
  sourceFileName: string
  subjectName: string | null
  gradeName: string | null
  stageLabel: '小学' | '初中' | '高中' | null
  kind: MarkdownCorpusKind
}

const SUBJECTS = ['语文', '数学', '英语', '物理', '化学', '生物', '地理'] as const

/**
 * Derives only metadata that is explicit in the source path/name.  In
 * particular, the combined high-school folder is mapped only to the explicit
 * 高中学段. It never guesses 高一/高二/高三 from a textbook module.
 */
export function buildMarkdownCorpusCatalog(relativePaths: string[]): MarkdownCorpusEntry[] {
  return relativePaths
    .map(relativePath => relativePath.replaceAll('\\', '/').replace(/^\.\//, ''))
    .filter(relativePath => relativePath.endsWith('.md') && !relativePath.includes('/小语种---先不解析/'))
    .sort((left, right) => left.localeCompare(right, 'zh-Hans-CN'))
    .map(relativePath => {
      const sourceFileName = relativePath.split('/').at(-1)!
      const stem = sourceFileName.replace(/\.md$/i, '').replace(/\s*\(OCR\)\s*/gi, ' ').trim()
      const kind: MarkdownCorpusKind = stem.includes('【大纲】')
        ? 'outline'
        : stem.includes('【真题】')
          ? 'exam'
          : 'textbook'
      const stageLabel = inferStage(relativePath)
      return {
        relativePath,
        sourceFileName,
        knowledgeBaseName: stem,
        studentCourseName: inferStudentCourseName(stem, stageLabel, inferSubject(relativePath)),
        subjectName: inferSubject(relativePath),
        gradeName: inferGrade(relativePath) ?? (kind === 'textbook' && stageLabel === '高中' ? '高中' : null),
        stageLabel,
        kind,
      }
    })
}

/**
 * High-school textbooks are catalogued as one stage instead of guessing a
 * concrete year.  Their student-facing names therefore use the explicit
 * compulsory/elective volume printed in the textbook title.
 */
function inferStudentCourseName(stem: string, stageLabel: MarkdownCorpusEntry['stageLabel'], subjectName: string | null): string {
  const title = stem.replace(/^【教材】\s*/, '').replace(/\s+/g, ' ').trim()
  if (stageLabel !== '高中' || !subjectName) return title

  const sourceSubjectName = subjectName === '生物' && title.includes('生物学') ? '生物学' : subjectName
  const subjectIndex = title.indexOf(sourceSubjectName)
  if (subjectIndex < 0) return title
  const publisher = title.slice(0, subjectIndex).replace(/[·\s]+$/g, '').trim()
  const volume = title.slice(subjectIndex + sourceSubjectName.length).trim().replace(/^(必修|选择性必修|选修)\s+/, '$1')
  if (!/^(?:必修|选择性必修|选修)/.test(volume)) return title
  return `高中${subjectName}·${volume}${publisher ? `（${publisher}）` : ''}`
}

function inferSubject(relativePath: string): string | null {
  const segments = relativePath.split('/')
  const exact = segments.find(segment => (SUBJECTS as readonly string[]).includes(segment))
  if (exact) return exact
  const whole = relativePath.replaceAll(' ', '')
  return SUBJECTS.find(subject => whole.includes(subject)) ?? null
}

function inferStage(relativePath: string): MarkdownCorpusEntry['stageLabel'] {
  if (relativePath.startsWith('小学_')) return '小学'
  if (relativePath.startsWith('初中_')) return '初中'
  if (relativePath.startsWith('高中_')) return '高中'
  return null
}

function inferGrade(relativePath: string): string | null {
  const match = relativePath.match(/(?:^|\/)([一二三四五六七八九]|[1-9])年级(?:\/|$)/)
  if (match) return `${toChineseGrade(match[1])}年级`
  const legacy = relativePath.match(/青岛版([1-9])年级/)
  return legacy ? `${toChineseGrade(legacy[1])}年级` : null
}

function toChineseGrade(value: string): string {
  const valueMap: Record<string, string> = {
    '1': '一', '2': '二', '3': '三', '4': '四', '5': '五', '6': '六', '7': '七', '8': '八', '9': '九',
  }
  return valueMap[value] ?? value
}
