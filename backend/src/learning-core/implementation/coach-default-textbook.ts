import type { AvailableLearningMaterial } from '../content/public/v1/content-catalog.interface'

const topics: Record<string, RegExp> = {
  数学: /三角形|斜边|多边形|平移|全等|勾股|方程|因式分解|一次函数|分式|二次根式|概率/,
  英语: /比较级|最高级|一般过去时|一般现在时|现在进行时|过去分词|不规则动词|\b(unit\s*\d+|section\s+[ab]|past tense|comparative)\b/i,
  语文: /古诗|文言文|修辞手法|说明文|议论文/,
  物理: /牛顿定律|欧姆定律|串联电路|电功率|浮力/,
  化学: /化学式|化合价|化学方程式|酸碱盐/,
  生物: /光合作用|食物链|细胞分裂|细胞膜|呼吸作用/,
  地理: /经纬度|季风气候|等高线|地形图/,
  历史: /历史朝代|辛亥革命|春秋战国/,
}

// Book data uses both “八年级上册” and “八上”. The profile is the authority for grade.
function gradeKey(text: string): string | undefined {
  const match = /(十二|十一|十|[一二三四五六七八九]|\d{1,2})\s*(?:年级|[上下]册?)/.exec(text)
  if (!match) return undefined
  const numerals = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']
  return String(Number(match[1]) || numerals.indexOf(match[1]) + 1)
}

function term(text: string): string | undefined {
  return /([上下])(?:册|学期)/.exec(text)?.[1]
    ?? /(?:[一二三四五六七八九1-9](?:年级)?)([上下])/.exec(text)?.[1]
}

export function asksForTextbook(question: string): boolean {
  return /(?:我[们的]*|这[本册]|按|依据|根据|用|从|看|选).{0,8}(?:教材|课本)|(?:教材|课本)(?:里|中|上|的)|[一二三四五六七八九十\d](?:年级)?[上下](?:册|数学|英语|语文)/u.test(question)
}

export function coachTextbookCandidates(
  materials: AvailableLearningMaterial[], grade: string, question: string, selectedSubject: string,
): AvailableLearningMaterial[] {
  const profileGrade = gradeKey(grade)
  const requestedGrade = gradeKey(question)
  if (!grade || (requestedGrade && profileGrade && requestedGrade !== profileGrade)) return []
  const published = materials.filter(book => book.isTextbook && book.isPublished)
  const subjectNames = [...new Set(published.map(book => book.subject).filter(Boolean))]
  const explicit = subjectNames.filter(subject => question.includes(subject))
  const inferred = explicit.length ? explicit : Object.keys(topics).filter(subject => topics[subject].test(question))
  const subjects = inferred.length ? inferred : subjectNames.filter(subject => subject === selectedSubject)
  if (subjects.length !== 1) return []
  const requestedTerm = term(question) || term(grade)
  const publisher = /人教版|鲁教版|北师大版|苏教版|沪教版|浙教版|外研版|冀教版|湘教版|粤教版|华师大版|沪科版/.exec(question)?.[0]
  return published.filter(book => {
    if (book.subject !== subjects[0] || !book.grade) return false
    if (book.grade !== grade && (!profileGrade || gradeKey(book.grade) !== profileGrade)) return false
    const description = [book.title, book.textbook, book.grade, book.version].filter(Boolean).join(' ')
    if (requestedGrade && !profileGrade && gradeKey(description) !== requestedGrade) return false
    return (!requestedTerm || term(description) === requestedTerm) && (!publisher || description.includes(publisher))
  })
}
