import { createHash } from 'node:crypto'

export type VocabularyStarterEntry = {
  unitCode: string
  unitTitle: string
  sortOrder: number
  word: string
  meaning: string
  partOfSpeech: string
  phonetic: string
  example: string
  exampleTranslation: string
  acceptedChinese: string[]
  audioFile: string
}

/**
 * 开发环境开箱可用的初一英语词汇样例。
 * 不是教材全量内容；正式教材仍由管理员导入、生成英音并发布。
 */
export const gradeSevenStarterVocabulary: VocabularyStarterEntry[] = [
  { unitCode: 'U1', unitTitle: '第一课时：认识新同学', sortOrder: 1, word: 'hello', meaning: '你好', partOfSpeech: 'interj.', phonetic: '/həˈləʊ/', example: 'Hello, I am Li Ming.', exampleTranslation: '你好，我是李明。', acceptedChinese: ['您好'], audioFile: 'hello.wav' },
  { unitCode: 'U1', unitTitle: '第一课时：认识新同学', sortOrder: 2, word: 'name', meaning: '名字', partOfSpeech: 'n.', phonetic: '/neɪm/', example: 'My name is Lucy.', exampleTranslation: '我的名字是露西。', acceptedChinese: ['姓名'], audioFile: 'name.wav' },
  { unitCode: 'U1', unitTitle: '第一课时：认识新同学', sortOrder: 3, word: 'friend', meaning: '朋友', partOfSpeech: 'n.', phonetic: '/frend/', example: 'Tom is my friend.', exampleTranslation: '汤姆是我的朋友。', acceptedChinese: ['好友'], audioFile: 'friend.wav' },
  { unitCode: 'U1', unitTitle: '第一课时：认识新同学', sortOrder: 4, word: 'class', meaning: '班级', partOfSpeech: 'n.', phonetic: '/klɑːs/', example: 'This is my class.', exampleTranslation: '这是我的班级。', acceptedChinese: ['课堂'], audioFile: 'class.wav' },
  { unitCode: 'U2', unitTitle: '第二课时：校园生活', sortOrder: 5, word: 'school', meaning: '学校', partOfSpeech: 'n.', phonetic: '/skuːl/', example: 'Our school is big.', exampleTranslation: '我们的学校很大。', acceptedChinese: ['校园'], audioFile: 'school.wav' },
  { unitCode: 'U2', unitTitle: '第二课时：校园生活', sortOrder: 6, word: 'teacher', meaning: '教师', partOfSpeech: 'n.', phonetic: '/ˈtiːtʃə/', example: 'She is our English teacher.', exampleTranslation: '她是我们的英语老师。', acceptedChinese: ['老师'], audioFile: 'teacher.wav' },
  { unitCode: 'U2', unitTitle: '第二课时：校园生活', sortOrder: 7, word: 'library', meaning: '图书馆', partOfSpeech: 'n.', phonetic: '/ˈlaɪbrəri/', example: 'The library is near our classroom.', exampleTranslation: '图书馆在我们教室附近。', acceptedChinese: ['图书室'], audioFile: 'library.wav' },
  { unitCode: 'U2', unitTitle: '第二课时：校园生活', sortOrder: 8, word: 'read', meaning: '阅读', partOfSpeech: 'v.', phonetic: '/riːd/', example: 'I read English every day.', exampleTranslation: '我每天读英语。', acceptedChinese: ['读'], audioFile: 'read.wav' },
]

export function vocabularyStarterContentHash(entry: VocabularyStarterEntry): string {
  return createHash('sha256').update(JSON.stringify({ grade: '七年级', edition: '人教版', volume: '上册', version: 1, ...entry })).digest('hex')
}
