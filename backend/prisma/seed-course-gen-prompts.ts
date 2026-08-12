// ════════════════════════════════════════════════
// 课程生成 Prompt 模板 Seed 数据
// 运行: npx ts-node prisma/seed-course-gen-prompts.ts
// ════════════════════════════════════════════════
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

const prompts = [
  // ── 课程类型 Prompt ──
  {
    name: '通用单元课程生成规则',
    code: 'unit_course_general',
    templateType: 'unit_course',
    subjectId: null,
    gradeStage: null,
    category: 'course_type',
    version: 'V1.0',
    sortOrder: 1,
    promptContent: `【课程类型约束：单元课程】

你正在生成的是一个「单元课程」—— 对应教材中的某一章、某一单元，而非整册教材。

核心约束：
1. 只围绕课程名称指定的单元/章节生成，不生成整册内容，不跨章节扩展。
2. 按知识递进组织内容，结构建议：基础概念 → 核心方法 → 典型应用 → 综合训练 → 单元总结。
3. 课时规模控制在 4-12 课时。
4. 章节/模块数量控制在 2-5 个（每个章节作为子主题，而非独立单元）。
5. 章节名称不能出现"第一章""第二章"等教材单元编号，应使用子主题名称。
6. 所有教学目标和内容必须紧密围绕课程名称，不能出现明显无关的主题。`,
  },
  {
    name: '通用专题课程生成规则',
    code: 'topic_course_general',
    templateType: 'topic_course',
    subjectId: null,
    gradeStage: null,
    category: 'course_type',
    version: 'V1.0',
    sortOrder: 2,
    promptContent: `【课程类型约束：专题课程】

你正在生成的是一个「专题课程」—— 围绕某个能力或题型训练，跨章节、跨知识点，不按教材目录组织。

核心约束：
1. 不按教材目录机械生成，严禁出现"第一章""第二章"等教材章节编号。
2. 按能力训练、方法模型、题型突破组织课程结构。
3. 模块名称必须体现能力递进，建议使用：核心知识 → 方法模型 → 典型例题 → 综合训练 → 真题突破 → 易错总结。
4. 模块命名应体现进阶关系，如"基础方法→进阶技巧→综合实战"。
5. 总课时控制在 8-20 课时。
6. 模块数量控制在 3-8 个。
7. 至少包含以下方向中的 4 类：核心知识、方法模型、典型例题、综合训练、真题突破、易错总结。
8. 不能全部使用教材章节名作为模块名。`,
  },
  {
    name: '通用整册教材生成规则',
    code: 'whole_book_general',
    templateType: 'whole_book',
    subjectId: null,
    gradeStage: null,
    category: 'course_type',
    version: 'V1.0',
    sortOrder: 3,
    promptContent: `【课程类型约束：整册教材】

你正在生成的是一个「整册教材」—— 覆盖一本完整教材的全部内容。

核心约束：
1. 覆盖整本教材，按教材真实单元/章节组织内容。
2. 章节数量至少 5 个，按教材的单元划分组织（如第一单元、第二单元等）。
3. 总课时至少 24 课时，必须明显大于单元课程的课时数。
4. 不允许只围绕一个单元或章节生成。
5. 学习路径必须体现整册教材的先后顺序。
6. 课程简介、教学目标、教学重点、教学难点必须是整册教材维度。
7. 如果课程名称包含"第一章""第二章"或"第X单元"字样，请按整册教材处理但提示用户确认。`,
  },
  {
    name: '自定义课程生成规则',
    code: 'custom_general',
    templateType: 'custom',
    subjectId: null,
    gradeStage: null,
    category: 'course_type',
    version: 'V1.0',
    sortOrder: 4,
    promptContent: `【课程类型约束：自定义课程】

你正在生成的是一个「自定义课程」—— 根据课程名称和学科特点灵活组织。

核心约束：
1. 根据课程名称和学科特点灵活组织课程结构。
2. 课时规模根据内容复杂度自定。
3. 确保教学目标、内容和课时结构与课程名称匹配。`,
  },

  // ── 学科规则 Prompt ──
  {
    name: '数学课程生成规则',
    code: 'subject_math',
    templateType: null,
    subjectId: 2,
    gradeStage: null,
    category: 'subject_rule',
    version: 'V1.0',
    sortOrder: 10,
    promptContent: `【学科规则：数学】

数学课程设计规范：
1. 数学课程应注重概念理解、公式推导、计算训练和实际应用。
2. 每课时应有明确的知识点清单和对应练习。
3. 知识点之间的逻辑递进关系必须清晰。
4. 涉及公式和定理时，应包含推导过程和应用场景。
5. 数学专题课程应围绕解题方法和模型建构组织，避免按教材章节顺序平铺。`,
  },
  {
    name: '语文课程生成规则',
    code: 'subject_chinese',
    templateType: null,
    subjectId: 1,
    gradeStage: null,
    category: 'subject_rule',
    version: 'V1.0',
    sortOrder: 11,
    promptContent: `【学科规则：语文】

语文课程设计规范：
1. 语文课程应注重阅读理解、写作表达、古文鉴赏和语言运用能力培养。
2. 单元课程围绕特定文体或主题组织，专题课程围绕能力训练点组织。
3. 文言文相关课程需包含字词释义、句式分析、断句技巧和文意理解。
4. 阅读类课程应包含文本分析、主旨概括和答题方法。`,
  },
  {
    name: '英语课程生成规则',
    code: 'subject_english',
    templateType: null,
    subjectId: 3,
    gradeStage: null,
    category: 'subject_rule',
    version: 'V1.0',
    sortOrder: 12,
    promptContent: `【学科规则：英语】

英语课程设计规范：
1. 英语课程应注重词汇积累、语法理解、阅读训练和听说能力。
2. 单元课程围绕教材单元话题组织，专题课程围绕语法点或题型组织。
3. 每课时应有词汇和句型目标。
4. 阅读类课时应包含文章结构分析和答题策略。`,
  },
  {
    name: '理科课程生成规则（物理/化学/生物）',
    code: 'subject_science',
    templateType: null,
    subjectId: null,
    gradeStage: null,
    category: 'subject_rule',
    version: 'V1.0',
    sortOrder: 13,
    promptContent: `【学科规则：理科（物理/化学/生物）】

理科课程设计规范：
1. 理科课程应注重概念理解、实验探究、公式应用和问题解决能力。
2. 每课时应有明确的知识目标和能力目标。
3. 涉及实验的课时应包含实验原理、步骤和结果分析。
4. 专题课程应围绕物理模型、化学思想方法或生物核心概念组织。`,
  },
  {
    name: '文科课程生成规则（历史/地理/政治）',
    code: 'subject_humanities',
    templateType: null,
    subjectId: null,
    gradeStage: null,
    category: 'subject_rule',
    version: 'V1.0',
    sortOrder: 14,
    promptContent: `【学科规则：文科（历史/地理/政治）】

文科课程设计规范：
1. 文科课程应注重知识体系建构、材料分析能力和综合理解能力。
2. 单元课程按教材章节组织，专题课程按能力维度或主题整合。
3. 每课时应有知识梳理和材料分析环节。
4. 综合题型课时应包含答题方法和评分标准分析。`,
  },

  // ── 输出格式 Prompt ──
  {
    name: '课程模板 JSON 输出规范 V1',
    code: 'output_format_v1',
    templateType: null,
    subjectId: null,
    gradeStage: null,
    category: 'output_format',
    version: 'V1.0',
    sortOrder: 100,
    promptContent: `请严格按照以下JSON格式输出，不要附带其他文字：

{
  "basicInfo": {
    "name": "课程名称",
    "description": "100-200字的课程简介",
    "templateType": "unit_course/topic_course/whole_book"
  },
  "aiPlan": {
    "teachingGoals": ["具体目标1", "具体目标2", "具体目标3"],
    "teachingFocus": ["具体重点1", "具体重点2"],
    "teachingDifficulties": ["具体难点1", "具体难点2"],
    "suggestedHours": 24,
    "suggestedWeeks": 12,
    "suggestedLearningPath": ["步骤1", "步骤2"],
    "suggestedPracticeCount": 8,
    "suggestedExamCount": 2,
    "estimatedStudyHours": 32,
    "difficultyLevel": "中等"
  },
  "structure": [
    {
      "title": "模块/章节名称",
      "suggestedHours": 8,
      "lessons": [
        {
          "title": "第1课",
          "suggestedMinutes": 45,
          "learningGoal": "学习目标",
          "knowledgePoints": ["知识点1", "知识点2"]
        }
      ]
    }
  ],
  "practiceStrategy": {
    "perLessonQuestionCount": 5,
    "difficultyRatio": "易3:中5:难2",
    "passRate": 80,
    "wrongQuestionRule": "答错后自动加入错题本"
  },
  "examStrategy": {
    "examNodes": ["每章阶段测试", "期中考试", "期末考试"],
    "questionTypeRatio": "选择题40% 填空题30% 解答题30%",
    "difficultyRatio": "易3:中5:难2",
    "passRate": 60
  },
  "aiConfigSuggestion": {
    "recommendedModel": "",
    "recommendedPrompt": "",
    "reason": ""
  }
}

约束：
1. structure至少2个章节/模块，每章至少2个课时
2. 每课时至少2个知识点
3. 课时名称不能是"基础知识入门""进阶训练"等通用名称
4. teachingGoals/teachingFocus/teachingDifficulties每项不少于10个字
5. 只输出JSON`,
  },
]

async function seed() {
  console.log('开始写入课程生成 Prompt 模板...')
  for (const p of prompts) {
    const existing = await prisma.courseGenerationPrompt.findUnique({ where: { code: p.code } })
    if (existing) {
      console.log(`  更新: ${p.code} (${p.name})`)
      await prisma.courseGenerationPrompt.update({ where: { code: p.code }, data: p })
    } else {
      console.log(`  创建: ${p.code} (${p.name})`)
      await prisma.courseGenerationPrompt.create({ data: p })
    }
  }
  console.log(`完成! 共 ${prompts.length} 条模板`)
  await prisma.$disconnect()
}

seed().catch(e => { console.error(e); process.exit(1) })
