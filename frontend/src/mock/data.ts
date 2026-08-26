// ═════════════════════════════════════════════════════════
// 向阳学力 - 学习端 Mock 数据
// ═════════════════════════════════════════════════════════

export interface Chapter {
  id: number; title: string; type: string; duration: string; isFree: number; children?: Chapter[]
}

export interface Course {
  id: number; name: string; subject: string; grade: string; cover: string; progress: number;
  lastStudy: string; totalChapters: number; completedChapters: number; chapters: Chapter[]
}

export interface Question {
  id: number; type: string; title: string; options?: { label: string; content: string }[];
  correctAnswer: string; analysis: string; difficulty: number
}

export interface WrongQ {
  id: number; questionId: number; subject: string; title: string; userAnswer: string;
  correctAnswer: string; errorReason: string; wrongCount: number; isMastered: number; createdAt: string
}

const now = new Date()

export const mockCourses: Course[] = [
  {
    id: 1, name: '数学 · 分数乘除法', subject: '数学', grade: '五年级', cover: '#FF9500',
    progress: 65, lastStudy: '2026-06-21', totalChapters: 8, completedChapters: 5,
    chapters: [
      { id: 101, title: '第1章 分数乘法', type: 'unit', duration: '60min', isFree: 1, children: [
        { id: 1011, title: '分数乘整数', type: 'lesson', duration: '20min', isFree: 1 },
        { id: 1012, title: '分数乘分数', type: 'lesson', duration: '25min', isFree: 1 },
        { id: 1013, title: '分数乘法混合运算', type: 'lesson', duration: '15min', isFree: 1 },
      ]},
      { id: 102, title: '第2章 分数除法', type: 'unit', duration: '45min', isFree: 0, children: [
        { id: 1021, title: '分数除以整数', type: 'lesson', duration: '20min', isFree: 1 },
        { id: 1022, title: '一个数除以分数', type: 'lesson', duration: '25min', isFree: 1 },
      ]},
      { id: 103, title: '第3章 约分与通分', type: 'unit', duration: '50min', isFree: 0, children: [
        { id: 1031, title: '最大公因数与约分', type: 'lesson', duration: '25min', isFree: 1 },
        { id: 1032, title: '最小公倍数与通分', type: 'lesson', duration: '25min', isFree: 1 },
      ]},
    ],
  },
  {
    id: 2, name: '英语 · 语法强化', subject: '英语', grade: '五年级', cover: '#7CB518',
    progress: 40, lastStudy: '2026-06-20', totalChapters: 6, completedChapters: 2,
    chapters: [
      { id: 201, title: 'Unit 1 一般现在时', type: 'unit', duration: '40min', isFree: 1, children: [
        { id: 2011, title: '动词第三人称单数', type: 'lesson', duration: '20min', isFree: 1 },
        { id: 2012, title: '否定句与疑问句', type: 'lesson', duration: '20min', isFree: 1 },
      ]},
      { id: 202, title: 'Unit 2 现在进行时', type: 'unit', duration: '40min', isFree: 1, children: [
        { id: 2021, title: '现在分词的构成', type: 'lesson', duration: '20min', isFree: 1 },
        { id: 2022, title: '进行时的句型转换', type: 'lesson', duration: '20min', isFree: 1 },
      ]},
      { id: 203, title: 'Unit 3 一般过去时', type: 'unit', duration: '45min', isFree: 0, children: [
        { id: 2031, title: '规则动词过去式', type: 'lesson', duration: '20min', isFree: 1 },
        { id: 2032, title: '不规则动词过去式', type: 'lesson', duration: '25min', isFree: 1 },
      ]},
    ],
  },
  {
    id: 3, name: '语文 · 阅读理解', subject: '语文', grade: '五年级', cover: '#1E9BE0',
    progress: 25, lastStudy: '2026-06-18', totalChapters: 8, completedChapters: 2,
    chapters: [
      { id: 301, title: '第1单元 记叙文阅读', type: 'unit', duration: '50min', isFree: 1, children: [
        { id: 3011, title: '记叙文的六要素', type: 'lesson', duration: '20min', isFree: 1 },
        { id: 3012, title: '人物描写方法', type: 'lesson', duration: '15min', isFree: 1 },
        { id: 3013, title: '环境描写的作用', type: 'lesson', duration: '15min', isFree: 1 },
      ]},
      { id: 302, title: '第2单元 说明文阅读', type: 'unit', duration: '45min', isFree: 0, children: [
        { id: 3021, title: '说明方法辨析', type: 'lesson', duration: '20min', isFree: 1 },
        { id: 3022, title: '说明文语言特点', type: 'lesson', duration: '25min', isFree: 1 },
      ]},
    ],
  },
]

export const mockQuestions: Record<string, Question[]> = {
  math: [
    { id: 1, type: 'single_choice', title: '2/3 × 3/4 = ？', options: [{ label: 'A', content: '1/2' }, { label: 'B', content: '1/3' }, { label: 'C', content: '3/5' }, { label: 'D', content: '6/7' }], correctAnswer: 'A', analysis: '分子乘分子得6，分母乘分母得12，约分后为1/2', difficulty: 1 },
    { id: 2, type: 'single_choice', title: '5/6 ÷ 5/3 = ？', options: [{ label: 'A', content: '1/2' }, { label: 'B', content: '1/3' }, { label: 'C', content: '1' }, { label: 'D', content: '5/3' }], correctAnswer: 'A', analysis: '除以一个数等于乘以它的倒数，5/6×3/5=15/30=1/2', difficulty: 2 },
    { id: 3, type: 'single_choice', title: '约分 12/18 = ？', options: [{ label: 'A', content: '2/3' }, { label: 'B', content: '3/4' }, { label: 'C', content: '4/6' }, { label: 'D', content: '6/9' }], correctAnswer: 'A', analysis: '分子分母同时除以最大公因数6，得2/3', difficulty: 1 },
    { id: 4, type: 'single_choice', title: '通分后 2/3 和 3/4 的分母是？', options: [{ label: 'A', content: '7' }, { label: 'B', content: '12' }, { label: 'C', content: '10' }, { label: 'D', content: '14' }], correctAnswer: 'B', analysis: '3和4的最小公倍数是12', difficulty: 2 },
    { id: 5, type: 'single_choice', title: '(1/2 + 1/3) × 6 = ？', options: [{ label: 'A', content: '5' }, { label: 'B', content: '6' }, { label: 'C', content: '3' }, { label: 'D', content: '4' }], correctAnswer: 'A', analysis: '1/2+1/3=5/6，5/6×6=5', difficulty: 3 },
    { id: 6, type: 'single_choice', title: '3/8 的倒数是？', options: [{ label: 'A', content: '8/3' }, { label: 'B', content: '3/8' }, { label: 'C', content: '-3/8' }, { label: 'D', content: '1' }], correctAnswer: 'A', analysis: '倒数是分子分母颠倒位置', difficulty: 1 },
  ],
  english: [
    { id: 7, type: 'single_choice', title: 'She ___ to school every day.', options: [{ label: 'A', content: 'go' }, { label: 'B', content: 'goes' }, { label: 'C', content: 'going' }, { label: 'D', content: 'went' }], correctAnswer: 'B', analysis: '主语she是第三人称单数，谓语动词用goes', difficulty: 1 },
    { id: 8, type: 'single_choice', title: 'They ___ playing football now.', options: [{ label: 'A', content: 'is' }, { label: 'B', content: 'are' }, { label: 'C', content: 'am' }, { label: 'D', content: 'be' }], correctAnswer: 'B', analysis: '主语they是复数，现在进行时用are', difficulty: 1 },
    { id: 9, type: 'single_choice', title: 'He ___ his homework yesterday.', options: [{ label: 'A', content: 'finish' }, { label: 'B', content: 'finishes' }, { label: 'C', content: 'finished' }, { label: 'D', content: 'finishing' }], correctAnswer: 'C', analysis: 'yesterday表示过去，用过去式finished', difficulty: 2 },
  ],
  math_adv: [
    { id: 21, type: 'single_choice', title: '解方程：2x + 3 = 11，x = ？', options: [{ label: 'A', content: '4' }, { label: 'B', content: '5' }, { label: 'C', content: '3' }, { label: 'D', content: '6' }], correctAnswer: 'A', analysis: '2x=8，x=4', difficulty: 2 },
    { id: 22, type: 'single_choice', title: '一个三角形的三个角分别是 50°、60°、？', options: [{ label: 'A', content: '70°' }, { label: 'B', content: '60°' }, { label: 'C', content: '80°' }, { label: 'D', content: '90°' }], correctAnswer: 'A', analysis: '三角形内角和180°，180-50-60=70', difficulty: 1 },
  ],
}

export const mockWrongQuestions: WrongQ[] = [
  { id: 1, questionId: 2, subject: '数学', title: '5/6 ÷ 5/3 = ？', userAnswer: 'C: 1', correctAnswer: 'A: 1/2', errorReason: '概念不清', wrongCount: 2, isMastered: 0, createdAt: '2026-06-20' },
  { id: 2, questionId: 9, subject: '英语', title: 'He ___ his homework yesterday.', userAnswer: 'B: finishes', correctAnswer: 'C: finished', errorReason: '时态混淆', wrongCount: 1, isMastered: 0, createdAt: '2026-06-19' },
  { id: 3, questionId: 5, subject: '数学', title: '(1/2 + 1/3) × 6 = ？', userAnswer: 'B: 6', correctAnswer: 'A: 5', errorReason: '计算失误', wrongCount: 3, isMastered: 0, createdAt: '2026-06-18' },
  { id: 4, questionId: 8, subject: '英语', title: 'They ___ playing football now.', userAnswer: 'A: is', correctAnswer: 'B: are', errorReason: '主谓一致', wrongCount: 1, isMastered: 1, createdAt: '2026-06-17' },
]

export const mockLessonContent: Record<number, { title: string; content: string; example: string; tip: string }> = {
  1011: {
    title: '分数乘整数',
    content: '分数乘整数的计算法则：用分数的分子和整数相乘的积作分子，分母不变。能约分的可以先约分，再计算。',
    example: '例：2/5 × 3 = (2×3)/5 = 6/5 = 1 1/5',
    tip: '💡 小窍门：先约分再计算，可以避免大数运算！',
  },
  1012: {
    title: '分数乘分数',
    content: '分数乘分数的计算法则：用分子相乘的积作分子，分母相乘的积作分母。计算前可以先交叉约分。',
    example: '例：2/3 × 4/5 = (2×4)/(3×5) = 8/15',
    tip: '💡 小窍门：交叉约分可以让计算更简便！',
  },
  2011: {
    title: '动词第三人称单数',
    content: '在一般现在时中，当主语是 he/she/it 等第三人称单数时，谓语动词要加 -s 或 -es。一般情况下直接加 -s；以 s/x/ch/sh/o 结尾加 -es；以辅音字母+y结尾，变y为i加 -es。',
    example: '例：He reads books every day. ／ She goes to school by bus.',
    tip: '💡 小窍门：记住 "三单" 口诀 — he/she/it 作主语，动词后面加 s！',
  },
  3011: {
    title: '记叙文的六要素',
    content: '记叙文六要素：时间、地点、人物、事件的起因、经过、结果。阅读记叙文时，首先要找出这六要素，理清文章的脉络。',
    example: '例：《背影》一文中，时间是"那年冬天"，地点是"南京车站"，人物是"父亲和我"，起因是"父亲送我去北京"，经过是"父亲爬月台买橘子"，结果是"我感受到父爱的伟大"。',
    tip: '💡 小窍门：阅读时用笔圈出六要素，可以帮助快速理解文章！',
  },
}

export const subjects = ['数学', '英语', '语文', '生物', '地理', '化学', '物理']
export const practiceModes = [
  { id: 'sync', name: '同步练习', desc: '紧跟教材进度，巩固课堂所学' },
  { id: 'special', name: '专项突破', desc: '针对薄弱知识点集中训练' },
  { id: 'smart', name: '智能练习', desc: 'AI 推荐适合你水平的题目' },
]
