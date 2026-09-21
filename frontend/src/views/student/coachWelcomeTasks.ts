import { Document, Reading, EditPen, ChatDotRound } from '@element-plus/icons-vue'
export const welcomeTasks = [
  { title: '讲懂一道题', icon: Document, description: '上传题目，说说卡在哪一步', prompt: '请帮我讲懂这道题，先给提示。\n题目（也可以上传图片）：\n我卡在：' },
  { title: '词汇学习', icon: Reading, description: '背教材单词，听英音复习', prompt: '', to: '/student/ai-teacher/vocabulary' },
  { title: '修改作文', icon: EditPen, description: '贴上作文，一起改进表达', prompt: '请帮我修改作文，指出可以改进的地方并解释原因。\n作文题目：\n我的作文：' },
  { title: '练习英语', icon: ChatDotRound, description: '带着文章或问题开始练习', prompt: '我想练习英语。\n想练的内容（阅读、词汇或写作）：\n文章或问题：' },
]
