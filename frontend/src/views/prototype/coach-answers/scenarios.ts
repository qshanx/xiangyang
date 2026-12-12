import { Coin, Collection, DataAnalysis, Grid, List, Picture, Reading } from '@element-plus/icons-vue'

export const scenarios = [
  {
    id: 'measures', name: '数据表格', icon: Grid, coach: '学习教练',
    question: '甲、乙两组的平均值相差多少？帮我整理成表格。',
    focus: '先看差值，再沿着最后一列核对两组平均值。',
    layout: '保留七列和两位小数。数字按位对齐，只强调平均值。',
  },
  {
    id: 'concepts', name: '概念对比', icon: Picture, coach: '错题本教练',
    question: '我总把面积和周长弄混，能用桌面举个例子吗？',
    focus: '用同一张桌面的内部和边线，对照公式、单位和图形。',
    layout: '共同说明回到正文，只给需要对照的两个概念留卡片。',
  },
  {
    id: 'hint', name: '分步提示', icon: List, coach: '错题本教练',
    question: '两个面积的单位不同，怎么比较？给我提示就好。',
    focus: '先提醒检查单位。需要时再看下一步，具体换算留给学生。',
    layout: '保留两级列表。先扫一遍编号，再看缩进的细节。',
  },
  {
    id: 'formula', name: '数学公式', icon: Collection, coach: '错题本教练',
    question: '正方形和长方形的面积怎么算？六块长方形拼起来呢？',
    focus: '先找单个图形的面积公式，再看总面积。窄栏在加号处换行，保留六项。',
    layout: '常用公式放进表格，长式单独排，不用一个大框包住所有信息。',
  },
  {
    id: 'words', name: '英语词汇', icon: Reading, coach: '学习教练',
    question: '能把这六个测量相关的单词、词性和意思整理一下吗？',
    focus: '先看词表，再辨清 length 和 width。短表不用占满整行。',
    layout: '保留六个词的顺序、词性和释义，用字重和列间距帮助对行。',
  },
  {
    id: 'metrics', name: '学习进度', icon: Coin, coach: '学习教练',
    question: '看这周的自测记录，我应该先做什么？',
    focus: '先看还剩几道订正。练习和订正用同一尺度，阅读只显示时长。',
    layout: '保留三项记录与状态，不给阅读时长补造百分比。',
  },
  {
    id: 'trend', name: '阅读趋势', icon: DataAnalysis, coach: '学习教练',
    question: '2026 年各月读了多少篇？哪个月最多？',
    focus: '把月份按日历排开。3 月没有记录，留下缺口，避免把未知当成零。',
    layout: '保留四条原始记录，在数据点旁写篇数。缺少记录的月份不连线。',
  },
] as const

export type Scene = typeof scenarios[number]['id']
