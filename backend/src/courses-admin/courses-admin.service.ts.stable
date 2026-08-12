import { Injectable, Inject, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { RetrievalService } from '../rag/retrieval.service'
import { CourseGenPromptsService } from '../course-gen-prompts/course-gen-prompts.service'
import { CreateCourseDto, UpdateCourseDto, UpdateCourseAiConfigDto, CreateChapterDto, UpdateChapterDto, UpdateCourseStatusDto, CreateKnowledgePointDto, UpdateKnowledgePointDto, UpdateAiPlanDto, ApplyAiStructureDto, AiGenerateTemplateDto, AiSaveTemplateDto } from './dto/course.dto'

@Injectable()
export class CoursesAdminService {
  private readonly logger = new Logger(CoursesAdminService.name)
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly retrieval: RetrievalService,
    private readonly courseGenPrompts: CourseGenPromptsService,
  ) {}

  async findAll(query: { page?: number; pageSize?: number; keyword?: string; templateType?: string; gradeId?: number; subjectId?: number; textbookId?: number; status?: string }) {
    const page = query.page || 1; const pageSize = query.pageSize || 20; const where: any = {}
    if (query.keyword) where.name = { contains: query.keyword }
    if (query.templateType) where.templateType = query.templateType
    if (query.gradeId) where.gradeId = query.gradeId; if (query.subjectId) where.subjectId = query.subjectId; if (query.textbookId) where.textbookId = query.textbookId
    // 状态筛选: 默认排除已归档(status=2)，只有明确选"已归档"才显示
    if (query.status === 'draft') where.status = 0
    else if (query.status === 'published') where.status = 1
    else if (query.status === 'archived') where.status = 2
    else where.status = { not: 2 } // 默认排除已归档课程
    const [list, total] = await Promise.all([
      this.prisma.course.findMany({ where, include: { grade: { select: { id: true, name: true } }, subject: { select: { id: true, name: true } }, textbook: { select: { id: true, name: true } }, _count: { select: { chapters: { where: { parentId: null } } } } }, orderBy: [{ sortOrder: 'asc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.course.count({ where }),
    ])
    const courseIds = list.map(c => c.id)
    const lessonCounts = courseIds.length > 0 ? await this.prisma.chapter.groupBy({ by: ['courseId'], where: { courseId: { in: courseIds }, type: 'lesson' }, _count: true }) : []
    const lessonCountMap = new Map(lessonCounts.map(l => [l.courseId, l._count]))
    const mapped = list.map(c => ({ id: c.id, name: c.name, templateType: c.templateType, description: c.description, gradeId: c.gradeId, gradeName: c.grade?.name || null, subjectId: c.subjectId, subjectName: c.subject?.name || null, textbookId: c.textbookId, textbookName: c.textbook?.name || null, status: c.status, unitCount: c._count.chapters, lessonCount: lessonCountMap.get(c.id) || 0, sortOrder: c.sortOrder, coverUrl: c.coverUrl, createdAt: c.createdAt, updatedAt: c.updatedAt }))
    return { list: mapped, total, page, pageSize }
  }

  async findOne(id: number) {
    const course = await this.prisma.course.findUnique({
      where: { id },
      include: {
        grade: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true } },
        textbook: { select: { id: true, name: true } },
        courseTypePrompt: { select: { name: true, version: true } },
        subjectPrompt: { select: { name: true, version: true } },
        outputFormatPrompt: { select: { name: true, version: true } },
      },
    })
    if (!course) throw new NotFoundException('课程不存在')
    const units = await this.prisma.chapter.findMany({ where: { courseId: id, parentId: null }, orderBy: { sortOrder: 'asc' } })
    const unitIds = units.map(u => u.id)
    const lessons = unitIds.length > 0 ? await this.prisma.chapter.findMany({ where: { parentId: { in: unitIds } }, orderBy: { sortOrder: 'asc' } }) : []
    const lessonByUnit = new Map<number, typeof lessons>()
    for (const l of lessons) { const list = lessonByUnit.get(l.parentId!) || []; list.push(l); lessonByUnit.set(l.parentId!, list) }
    const allLessonIds = lessons.map(l => l.id)
    const knowledgePoints = allLessonIds.length > 0 ? await this.prisma.knowledgePoint.findMany({ where: { chapterId: { in: allLessonIds } }, orderBy: { sortOrder: 'asc' }, select: { id: true, chapterId: true, name: true, description: true, difficulty: true, sortOrder: true } }) : []
    const kpByLesson = new Map<number, { id: number; name: string; description: string | null; difficulty: number; sortOrder: number }[]>()
    for (const kp of knowledgePoints) { const list = kpByLesson.get(kp.chapterId) || []; list.push({ id: kp.id, name: kp.name, description: kp.description, difficulty: kp.difficulty, sortOrder: kp.sortOrder }); kpByLesson.set(kp.chapterId, list) }
    const chapters = units.map(u => ({ id: u.id, title: u.title, type: u.type, sortOrder: u.sortOrder, durationMinutes: u.durationMinutes, isFree: u.isFree, children: (lessonByUnit.get(u.id) || []).map(l => ({ id: l.id, title: l.title, type: l.type, sortOrder: l.sortOrder, durationMinutes: l.durationMinutes, isFree: l.isFree, content: l.content, lessonContent: l.lessonContent, knowledgePoints: kpByLesson.get(l.id) || [] })) }))
    let defaultKnowledgeBaseName: string | null = null; let defaultPromptName: string | null = null; let defaultAiModelName: string | null = null
    if (course.defaultKnowledgeBaseId) { const kb = await this.prisma.knowledgeBase.findUnique({ where: { id: course.defaultKnowledgeBaseId }, select: { name: true } }); if (kb) defaultKnowledgeBaseName = kb.name }
    if (course.defaultPromptId) { const p = await this.prisma.knowledgePrompt.findUnique({ where: { id: course.defaultPromptId }, select: { name: true } }); if (p) defaultPromptName = p.name }
    if (course.defaultAiModelId) { const m = await this.prisma.aiModel.findUnique({ where: { id: course.defaultAiModelId }, select: { displayName: true, name: true } }); if (m) defaultAiModelName = m.displayName || m.name }
    return {
      id: course.id, name: course.name, templateType: course.templateType, description: course.description, gradeId: course.gradeId, gradeName: course.grade?.name || null,
      subjectId: course.subjectId, subjectName: course.subject?.name || null, textbookId: course.textbookId, textbookName: course.textbook?.name || null,
      status: course.status, coverUrl: course.coverUrl, sortOrder: course.sortOrder, totalLessons: lessons.length, chapters,
      defaultKnowledgeBaseId: course.defaultKnowledgeBaseId, defaultKnowledgeBaseName, defaultPromptId: course.defaultPromptId, defaultPromptName,
      defaultAiModelId: course.defaultAiModelId, defaultAiModelName, defaultPracticeStrategy: course.defaultPracticeStrategy, defaultExamStrategy: course.defaultExamStrategy,
      courseTypePromptId: course.courseTypePromptId, subjectPromptId: course.subjectPromptId, outputFormatPromptId: course.outputFormatPromptId, promptVersion: course.promptVersion,
      courseTypePromptName: course.courseTypePrompt?.name || null, courseTypePromptVersion: course.courseTypePrompt?.version || null,
      subjectPromptName: course.subjectPrompt?.name || null, subjectPromptVersion: course.subjectPrompt?.version || null,
      outputFormatPromptName: course.outputFormatPrompt?.name || null, outputFormatPromptVersion: course.outputFormatPrompt?.version || null,
      teachingGoals: course.teachingGoals, teachingFocus: course.teachingFocus, teachingDifficulties: course.teachingDifficulties,
      suggestedHours: course.suggestedHours, suggestedWeeks: course.suggestedWeeks, suggestedLearningPath: course.suggestedLearningPath,
      suggestedPracticeCount: course.suggestedPracticeCount, suggestedExamCount: course.suggestedExamCount, estimatedStudyHours: course.estimatedStudyHours,
      difficultyLevel: course.difficultyLevel, aiGeneratedPlan: course.aiGeneratedPlan, aiPlanGeneratedAt: course.aiPlanGeneratedAt,
      createdAt: course.createdAt, updatedAt: course.updatedAt,
    }
  }

  async create(dto: CreateCourseDto, operatorId: number) {
    const course = await this.prisma.course.create({ data: { name: dto.name, templateType: dto.templateType || 'whole_book', description: dto.description || null, gradeId: dto.gradeId, subjectId: dto.subjectId, textbookId: dto.textbookId || null, status: dto.status ?? 0, sortOrder: dto.sortOrder ?? 0, defaultKnowledgeBaseId: dto.defaultKnowledgeBaseId ?? null, defaultPromptId: dto.defaultPromptId ?? null, defaultAiModelId: dto.defaultAiModelId ?? null, defaultPracticeStrategy: dto.defaultPracticeStrategy ?? null, defaultExamStrategy: dto.defaultExamStrategy ?? null } })
    this.logger.log(`课程已创建: id=${course.id} name=${course.name} operator=${operatorId}`)
    return course
  }

  async update(id: number, dto: UpdateCourseDto) {
    const course = await this.prisma.course.findUnique({ where: { id } })
    if (!course) throw new NotFoundException('课程不存在')
    return this.prisma.course.update({ where: { id }, data: dto })
  }

  async updateAiConfig(id: number, dto: UpdateCourseAiConfigDto) {
    const course = await this.prisma.course.findUnique({ where: { id } })
    if (!course) throw new NotFoundException('课程不存在')
    const data: any = {}
    if (dto.defaultKnowledgeBaseId !== undefined) data.defaultKnowledgeBaseId = dto.defaultKnowledgeBaseId
    if (dto.defaultPromptId !== undefined) data.defaultPromptId = dto.defaultPromptId
    if (dto.defaultAiModelId !== undefined) data.defaultAiModelId = dto.defaultAiModelId
    if (dto.defaultPracticeStrategy !== undefined) data.defaultPracticeStrategy = dto.defaultPracticeStrategy
    if (dto.defaultExamStrategy !== undefined) data.defaultExamStrategy = dto.defaultExamStrategy
    await this.prisma.course.update({ where: { id }, data })
    return { message: 'AI 配置已更新' }
  }

  async updateStatus(id: number, dto: UpdateCourseStatusDto) {
    const course = await this.prisma.course.findUnique({ where: { id } })
    if (!course) throw new NotFoundException('课程不存在')
    if (![0, 1, 2].includes(dto.status)) throw new BadRequestException('状态值无效')
    return this.prisma.course.update({ where: { id }, data: { status: dto.status } })
  }

  async remove(id: number) {
    const course = await this.prisma.course.findUnique({ where: { id } })
    if (!course) throw new NotFoundException('课程不存在')

    // 检查是否被教学项目引用
    const refCount = await this.prisma.projectCourse.count({ where: { courseId: id } })
    if (refCount > 0) {
      throw new BadRequestException('该课程模板已被 ' + refCount + ' 个教学项目引用，无法删除。请先移除项目中的课程绑定。')
    }

    // 使用事务：解除所有 FK 引用 → 删知识库 → 删章节 → 删课程
    await this.prisma.$transaction(async (tx: any) => {
      // 1. 获取本课程的所有章节 ID
      const chapters = await tx.chapter.findMany({ where: { courseId: id }, select: { id: true } })
      const chapterIds = chapters.map((c: any) => c.id)

      if (chapterIds.length > 0) {
        // 2. 解除 Question 对 Chapter 的 FK 引用（设 null）
        await tx.question.updateMany({ where: { chapterId: { in: chapterIds } }, data: { chapterId: null } })

        // 3. 删除知识点
        await tx.knowledgePoint.deleteMany({ where: { chapterId: { in: chapterIds } } })
      }

      // 4. 删除所有课时（parentId not null）+ 单元章节（parentId null）
      await tx.chapter.deleteMany({ where: { courseId: id } })

      // 5. 最后删除课程本身
      await tx.course.delete({ where: { id } })
    })

    this.logger.log(`课程已彻底删除: id=${id} name=${course.name}`)
    return { id, name: course.name, status: -1, message: '课程已彻底删除' }
  }

  // ─── Sprint 2.1: AI 教学方案 ───

  async generateAiPlan(id: number, forceFail?: boolean) {
    const course = await this.prisma.course.findUnique({ where: { id }, include: { grade: true, subject: true, textbook: true } })
    if (!course) throw new NotFoundException('课程不存在')
    if (forceFail) throw new BadRequestException("AI 生成失败，请检查模型配置或稍后重试。(模拟失败)")

    const units = await this.prisma.chapter.findMany({ where: { courseId: id, parentId: null }, orderBy: { sortOrder: 'asc' } })
    const unitIds = units.map(u => u.id)
    const lessons = unitIds.length > 0 ? await this.prisma.chapter.findMany({ where: { parentId: { in: unitIds } }, orderBy: { sortOrder: 'asc' } }) : []
    const lessonTitles = lessons.map(l => l.title).join('、') || '暂无'
    const unitTitles = units.map(u => u.title).join('、') || '暂无'

    const prompt = `你是一个专业的课程教学设计专家。基于以下课程信息生成AI教学方案。

课程：${course.name} | 年级：${course.grade?.name || '未知'} | 学科：${course.subject?.name || '未知'} | 教材：${course.textbook?.name || '未指定'}
${course.defaultKnowledgeBaseId ? '已绑定知识库' : '当前未绑定知识库'}
已有章节：${unitTitles} | 已有课时：${lessonTitles}

禁止使用"掌握核心知识""培养思维能力""综合应用能力"等通用表述。必须围绕"${course.name}"具体设计。

只输出以下JSON格式：
{
  "teachingGoals": ["具体目标1", "具体目标2", "具体目标3"],
  "teachingFocus": ["具体重点1", "具体重点2"],
  "teachingDifficulties": ["具体难点1", "具体难点2"],
  "suggestedHours": 24, "suggestedWeeks": 12, "suggestedLearningPath": ["步骤1","步骤2","步骤3"],
  "suggestedPracticeCount": 8, "suggestedExamCount": 2, "estimatedStudyHours": 32, "difficultyLevel": "中等",
  "chapters": [{ "title": "具体章节名", "suggestedHours": 6, "lessons": [{ "title": "具体课时名", "suggestedMinutes": 45, "learningGoal": "具体学习目标", "knowledgePoints": ["知识点1","知识点2"] }] }]
}
约束：每个课时至少2个知识点。只输出JSON。`

    this.logger.log(`[generateAiPlan] 开始生成 ${id} "${course.name}"`)
    let planJson: any = null
    try {
      const allModels = await this.prisma.aiModel.findMany({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } })
      const { decrypt } = require('../common/crypto.util')
      let lastError = ''
      for (const aiModel of allModels) {
        try {
          const apiKey = decrypt(aiModel.encryptedApiKey)
          if (!apiKey || apiKey.length < 10 || apiKey.includes('placeholder')) continue
          const endpoint = aiModel.apiEndpoint || 'https://api.deepseek.com/v1/chat/completions'
          const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` }, body: JSON.stringify({ model: aiModel.modelCode, messages: [{ role: 'system', content: '只输出JSON。' }, { role: 'user', content: prompt }], max_tokens: 65536, temperature: 0.7 }) })
          if (!res.ok) { lastError = `API ${res.status}`; continue }
          const data = await res.json()
          const content = data.choices?.[0]?.message?.content || data.content?.[0]?.text || ''
          if (!content) { lastError = '空'; continue }
          planJson = JSON.parse(content.replace(/```json\s*|\s*```/g, '').trim())
          this.logger.log(`[generateAiPlan] ${aiModel.name} 成功`)
          break
        } catch (e: any) { lastError = e.message }
      }
      if (!planJson) throw new Error(lastError || '全部失败')
    } catch (e: any) {
      throw new BadRequestException(`AI 生成失败，请检查模型配置或稍后重试。${e.message ? '(' + e.message.substring(0, 150) + ')' : ''}`)
    }
    if (!Array.isArray(planJson.teachingGoals) || planJson.teachingGoals.length < 2) throw new BadRequestException('AI 结果异常：教学目标不完整')
    if (!Array.isArray(planJson.chapters) || planJson.chapters.length === 0) throw new BadRequestException('AI 结果异常：章节为空')
    for (const ch of planJson.chapters) {
      if (ch.lessons) for (const le of ch.lessons) { /* 知识点校验已移除 */ }
    }
    const upd: any = {
      teachingGoals: Array.isArray(planJson.teachingGoals) ? planJson.teachingGoals.join('\n') : planJson.teachingGoals,
      teachingFocus: Array.isArray(planJson.teachingFocus) ? planJson.teachingFocus.join('\n') : planJson.teachingFocus,
      teachingDifficulties: Array.isArray(planJson.teachingDifficulties) ? planJson.teachingDifficulties.join('\n') : planJson.teachingDifficulties,
      suggestedHours: planJson.suggestedHours || null, suggestedWeeks: planJson.suggestedWeeks || null,
      suggestedLearningPath: Array.isArray(planJson.suggestedLearningPath) ? planJson.suggestedLearningPath.join('\n') : null,
      suggestedPracticeCount: planJson.suggestedPracticeCount || null, suggestedExamCount: planJson.suggestedExamCount || null,
      estimatedStudyHours: planJson.estimatedStudyHours || null, difficultyLevel: planJson.difficultyLevel || '中等',
      aiGeneratedPlan: planJson, aiPlanGeneratedAt: new Date(),
    }
    await this.prisma.course.update({ where: { id }, data: upd })
    return { ...upd, hasKnowledgeBase: !!course.defaultKnowledgeBaseId }
  }

  async updateAiPlan(id: number, dto: UpdateAiPlanDto) {
    const course = await this.prisma.course.findUnique({ where: { id } })
    if (!course) throw new NotFoundException('课程不存在')
    const data: any = {}
    if (dto.teachingGoals !== undefined) data.teachingGoals = dto.teachingGoals; if (dto.teachingFocus !== undefined) data.teachingFocus = dto.teachingFocus; if (dto.teachingDifficulties !== undefined) data.teachingDifficulties = dto.teachingDifficulties
    if (dto.suggestedHours !== undefined) data.suggestedHours = dto.suggestedHours; if (dto.suggestedWeeks !== undefined) data.suggestedWeeks = dto.suggestedWeeks; if (dto.suggestedLearningPath !== undefined) data.suggestedLearningPath = dto.suggestedLearningPath
    if (dto.suggestedPracticeCount !== undefined) data.suggestedPracticeCount = dto.suggestedPracticeCount; if (dto.suggestedExamCount !== undefined) data.suggestedExamCount = dto.suggestedExamCount
    if (dto.estimatedStudyHours !== undefined) data.estimatedStudyHours = dto.estimatedStudyHours; if (dto.difficultyLevel !== undefined) data.difficultyLevel = dto.difficultyLevel
    await this.prisma.course.update({ where: { id }, data }); return { message: 'AI 教学方案已更新' }
  }

  async applyAiStructure(id: number, dto: ApplyAiStructureDto) {
    const course = await this.prisma.course.findUnique({ where: { id } })
    if (!course) throw new NotFoundException('课程不存在')
    if (!course.aiGeneratedPlan) throw new BadRequestException('请先生成 AI 教学方案')
    const plan = course.aiGeneratedPlan as any
    if (!plan.chapters || !Array.isArray(plan.chapters) || plan.chapters.length === 0) throw new BadRequestException('AI 方案中无章节')

    const existingUnits = await this.prisma.chapter.findMany({ where: { courseId: id, parentId: null }, select: { id: true, title: true } })
    const existUnitTitles = new Set(existingUnits.map(u => u.title.replace(/\s/g, '')))
    const existLessons = existingUnits.length > 0 ? await this.prisma.chapter.findMany({ where: { parentId: { in: existingUnits.map(u => u.id) } }, select: { title: true } }) : []
    const existLessonTitles = new Set(existLessons.map(l => l.title.replace(/\s/g, '')))

    if (dto.mode !== 'replace') {
      let dup = ''
      for (const ch of plan.chapters) {
        if (existUnitTitles.has(ch.title.replace(/\s/g, ''))) dup += `章节"${ch.title}" `
        if (ch.lessons) for (const le of ch.lessons) { if (existLessonTitles.has(le.title.replace(/\s/g, ''))) dup += `课时"${le.title}" ` }
      }
      if (dup) throw new BadRequestException(`已有相似内容：${dup}请选择"替换"模式`)
    }
    if (dto.mode === 'replace') {
      for (const u of existingUnits) { await this.prisma.knowledgePoint.deleteMany({ where: { chapter: { courseId: id, parentId: u.id } } }); await this.prisma.chapter.deleteMany({ where: { parentId: u.id } }); await this.prisma.chapter.delete({ where: { id: u.id } }) }
    }
    for (const ch of plan.chapters) { if (ch.lessons) for (const le of ch.lessons) { /* 知识点校验已移除 */ } }
    let so = existingUnits.length + 1
    for (const ch of plan.chapters) {
      const unit = await this.prisma.chapter.create({ data: { courseId: id, title: ch.title, type: 'unit', sortOrder: so++, durationMinutes: ch.suggestedHours ? ch.suggestedHours * 60 : null } })
      let lo = 1
      if (ch.lessons) for (const le of ch.lessons) {
        const lesson = await this.prisma.chapter.create({ data: { courseId: id, parentId: unit.id, title: le.title, type: 'lesson', sortOrder: lo++, durationMinutes: le.suggestedMinutes || 45, content: le.learningGoal || null } })
        if (le.knowledgePoints) { let ko = 1; for (const kp of le.knowledgePoints) { await this.prisma.knowledgePoint.create({ data: { chapterId: lesson.id, name: String(kp), difficulty: 1, sortOrder: ko++ } }) } }
      }
    }
    return { message: dto.mode === 'replace' ? '已替换' : '已追加' }
  }

  // ─── Chapters ───

  async createChapter(dto: CreateChapterDto) {
    const course = await this.prisma.course.findUnique({ where: { id: dto.courseId } })
    if (!course) throw new NotFoundException('课程不存在')
    if (dto.parentId) {
      const parent = await this.prisma.chapter.findUnique({ where: { id: dto.parentId } })
      if (!parent) throw new NotFoundException('父章节不存在')
      if (parent.type !== 'unit') throw new BadRequestException('只能向单元下添加课时')
    }
    return this.prisma.chapter.create({ data: { courseId: dto.courseId, parentId: dto.parentId || null, title: dto.title, content: dto.content || null, type: dto.type, sortOrder: dto.sortOrder ?? 0, durationMinutes: dto.durationMinutes || null } })
  }

  async updateChapter(id: number, dto: UpdateChapterDto) {
    const chapter = await this.prisma.chapter.findUnique({ where: { id } }); if (!chapter) throw new NotFoundException('章节不存在')
    return this.prisma.chapter.update({ where: { id }, data: dto })
  }

  async deleteChapter(id: number) {
    const chapter = await this.prisma.chapter.findUnique({ where: { id } })
    if (!chapter) throw new NotFoundException('章节不存在')
    if (chapter.type === 'unit') { const cnt = await this.prisma.chapter.count({ where: { parentId: id } }); if (cnt > 0) throw new BadRequestException(`该单元下有 ${cnt} 个课时，请先删除课时`) }
    await this.prisma.chapter.delete({ where: { id } }); return { message: '已删除' }
  }

  async getKnowledgePointsByChapter(chapterId: number) { return this.prisma.knowledgePoint.findMany({ where: { chapterId }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, description: true, difficulty: true, sortOrder: true } }) }
  async createKnowledgePoint(dto: CreateKnowledgePointDto) {
    const chapter = await this.prisma.chapter.findUnique({ where: { id: dto.chapterId } }); if (!chapter) throw new NotFoundException('课时不存在')
    return this.prisma.knowledgePoint.create({ data: { chapterId: dto.chapterId, name: dto.name, description: dto.description || null, difficulty: dto.difficulty ?? 1, sortOrder: dto.sortOrder ?? 0 } })
  }
  async updateKnowledgePoint(id: number, dto: UpdateKnowledgePointDto) { const kp = await this.prisma.knowledgePoint.findUnique({ where: { id } }); if (!kp) throw new NotFoundException('知识点不存在'); return this.prisma.knowledgePoint.update({ where: { id }, data: dto }) }
  async deleteKnowledgePoint(id: number) { const kp = await this.prisma.knowledgePoint.findUnique({ where: { id } }); if (!kp) throw new NotFoundException('知识点不存在'); await this.prisma.knowledgePoint.delete({ where: { id } }); return { message: '已删除' } }

  async getGrades() { return this.prisma.grade.findMany({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } }) }
  async getSubjects() { return this.prisma.subject.findMany({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } }) }
  async getTextbooks() { return this.prisma.textbook.findMany({ where: { isActive: 1 }, orderBy: { name: 'asc' } }) }
  async getAvailableKnowledgeBases() { return this.prisma.knowledgeBase.findMany({ where: { isActive: 1 }, select: { id: true, name: true, description: true }, orderBy: { sortOrder: 'asc' } }) }
  async getAvailablePrompts() { return this.prisma.knowledgePrompt.findMany({ where: { status: 1 }, select: { id: true, name: true, description: true }, orderBy: { sortOrder: 'asc' } }) }
  async getAvailableAiModels() { return this.prisma.aiModel.findMany({ where: { isActive: 1 }, select: { id: true, name: true, displayName: true }, orderBy: { sortOrder: 'asc' } }) }

  // ─── Lesson Generator V1（向后兼容）───

  async generateLesson(chapterId: number) {
    const chapter = await this.prisma.chapter.findUnique({
      where: { id: chapterId },
      include: {
        course: { include: { grade: true, subject: true, textbook: true } },
        parent: true,
      },
    })
    if (!chapter) throw new NotFoundException('课时不存在')
    if (chapter.type !== 'lesson') throw new BadRequestException('只能为课时生成内容')
    if (!chapter.parentId) throw new BadRequestException('课时必须属于某个章节')

    const course = chapter.course
    const unitTitle = chapter.parent?.title || ''

    const prompt = [
      '你是一个专业的学科教师。请为以下课时生成完整的教学内容。',
      '',
      '课程：' + course.name,
      '年级：' + (course.grade?.name || '未知'),
      '学科：' + (course.subject?.name || '未知'),
      '教材：' + (course.textbook?.name || '未指定'),
      '所属章节：' + unitTitle,
      '课时名称：' + chapter.title,
      '',
      '请严格按照以下JSON格式输出：',
      '{ "learningGoals": ["目标1", "目标2"],',
      '  "knowledgePoints": [{"title":"知识点1","content":"详细讲解"}],',
      '  "examples": [{"title":"例题1","content":"题目","analysis":"解析"}],',
      '  "practiceQuestions": [{"title":"练习1","content":"题目","answer":"答案"}],',
      '  "summary": "总结" }',
      '约束：至少2知识点，至少1例题，至少2练习，只输出JSON',
    ].join('\n')

    const { decrypt } = require('../common/crypto.util')
    const allModels = await this.prisma.aiModel.findMany({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } })
    if (course.defaultAiModelId) {
      const idx = allModels.findIndex((m: any) => m.id === course.defaultAiModelId)
      if (idx >= 0) { const p = allModels.splice(idx, 1)[0]; allModels.unshift(p) }
    }
    if (!allModels.length) throw new BadRequestException('无可用 AI 模型')

    let result: any = null, lastError = ''
    for (const m of allModels) {
      try {
        const key = decrypt(m.encryptedApiKey)
        if (!key || key.length < 10 || key.includes('placeholder')) { lastError = 'Key无效'; continue }
        const ep = m.apiEndpoint || 'https://api.deepseek.com/v1/chat/completions'
        const ctrl = new AbortController()
        const tid = setTimeout(() => ctrl.abort(), 60000)
        const res = await fetch(ep, {
          method: 'POST', signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
          body: JSON.stringify({ model: m.modelCode, messages: [{ role: 'system', content: '你是一个专业的学科教师。只输出JSON。' }, { role: 'user', content: prompt }], max_tokens: 65536, temperature: 0.7 }),
        })
        clearTimeout(tid)
        if (!res.ok) { lastError = 'HTTP' + res.status; continue }
        const data = await res.json()
        const raw = data.choices?.[0]?.message?.content || data.content?.[0]?.text || ''
        if (!raw) { lastError = '空'; continue }
        result = JSON.parse(raw.replace(/```json\s*|\s*```/g, '').trim())
        break
      } catch (e: any) { lastError = e.message }
    }
    if (!result) throw new BadRequestException('生成失败: ' + lastError)
    if (!result.learningGoals?.length || result.learningGoals.length < 2) throw new BadRequestException('学习目标不足')
    /* 知识点校验已移除 */
    if (!result.examples?.length) throw new BadRequestException('缺少例题')
    if (!result.practiceQuestions?.length || result.practiceQuestions.length < 2) throw new BadRequestException('练习题不足')

    return { chapterId, chapterTitle: chapter.title, unitTitle, content: result }
  }

  async saveLessonContent(chapterId: number, content: any) {
    const chapter = await this.prisma.chapter.findUnique({ where: { id: chapterId } })
    if (!chapter) throw new NotFoundException('课时不存在')
    if (!content.learningGoals || !content.knowledgePoints) throw new BadRequestException('内容不完整')
    await this.prisma.chapter.update({ where: { id: chapterId }, data: { content: JSON.stringify(content) } })
    this.logger.log('[saveLessonContent] 已保存 chapterId=' + chapterId)
    return { message: '课时内容已保存', chapterId }
  }

  // ─── Lesson Generator V2: 完整11板块课时内容生成 ───

  async generateLessonV2(chapterId: number) {
    const chapter = await this.prisma.chapter.findUnique({
      where: { id: chapterId },
      include: {
        course: { include: { grade: true, subject: true, textbook: true } },
        parent: true,
      },
    })
    if (!chapter) throw new NotFoundException('课时不存在')
    if (chapter.type !== 'lesson') throw new BadRequestException('只能为课时生成内容')
    if (!chapter.parentId) throw new BadRequestException('课时必须属于某个章节')

    const course = chapter.course
    const unitTitle = chapter.parent?.title || ''

    const prompt = [
      '你是一个专业的学科教师。请为以下课时生成完整的教学内容（11个板块）。',
      '',
      '课程：' + course.name,
      '年级：' + (course.grade?.name || '未知'),
      '学科：' + (course.subject?.name || '未知'),
      '教材：' + (course.textbook?.name || '未指定'),
      '所属章节：' + unitTitle,
      '课时名称：' + chapter.title,
      '',
      '请严格按照以下JSON格式输出，不要附带其他文字：',
      '{',
      '  "introduction": "课程导入——从生活案例、问题引导或学习情境切入，200-300字",',
      '  "learningGoals": ["目标1", "目标2", "目标3", "目标4"],',
      '  "knowledgePoints": [',
      '    { "title": "知识点1标题", "content": "详细讲解内容，markdown格式，支持标题/加粗/列表，每个知识点300-500字" },',
      '    { "title": "知识点2标题", "content": "详细讲解内容" }',
      '  ],',
      '  "examples": [',
      '    { "title": "示例标题", "content": "示例内容，最好结合真实生活场景", "analysis": "分析说明" }',
      '  ],',
      '  "aiInteraction": {',
      '    "question": "引导学生思考的开放问题",',
      '    "guidance": "引导方向或提示"',
      '  },',
      '  "classExercises": [',
      '    { "id":1, "title":"题目标题", "type":"choice", "content":"题目内容",',
      '      "options":[{"label":"A","content":"选项A"},{"label":"B","content":"选项B"},{"label":"C","content":"选项C"},{"label":"D","content":"选项D"}],',
      '      "answer":"A", "analysis":"详细解析", "difficulty":1 }',
      '  ],',
      '  "homeworkQuestions": [',
      '    { "id":1, "title":"题目标题", "type":"choice", "content":"题目内容",',
      '      "options":[{"label":"A","content":"选项A"},{"label":"B","content":"选项B"},{"label":"C","content":"选项C"},{"label":"D","content":"选项D"}],',
      '      "answer":"A", "analysis":"详细解析", "difficulty":1 }',
      '  ],',
      '  "summary": "本课总结，100-200字",',
      '  "nextLessonGuide": "下一课引导或过渡语，50-100字"',
      '}',
      '',
      '约束：',
      '1. 知识讲解(knowledgePoints)总字数800-1500字，使用markdown格式',
      '2. 示例(example)至少1个真实案例',
      '3. 课堂例题(classExercises) 2-3题',
      '4. 课后练习(homeworkQuestions) 5-10题，至少包含2种题型',
      '5. 选择题必须有options数组（4个选项）',
      '6. 每题必须有正确答案(answer)和详细解析(analysis)',
      '7. 学习目标3-5项',
      '8. 只输出JSON，不要附带其他文字',
    ].join('\n')

    const { decrypt } = require('../common/crypto.util')
    const allModels = await this.prisma.aiModel.findMany({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } })
    if (course.defaultAiModelId) {
      const idx = allModels.findIndex((m: any) => m.id === course.defaultAiModelId)
      if (idx >= 0) { const p = allModels.splice(idx, 1)[0]; allModels.unshift(p) }
    }
    if (!allModels.length) throw new BadRequestException('无可用 AI 模型')

    let result: any = null, lastError = ''
    for (const m of allModels) {
      try {
        const key = decrypt(m.encryptedApiKey)
        if (!key || key.length < 10 || key.includes('placeholder')) { lastError = 'Key无效'; continue }
        const ep = m.apiEndpoint || 'https://api.deepseek.com/v1/chat/completions'
        const ctrl = new AbortController()
        const tid = setTimeout(() => ctrl.abort(), 120000)
        const res = await fetch(ep, {
          method: 'POST', signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
          body: JSON.stringify({ model: m.modelCode, messages: [{ role: 'system', content: '你是一个专业的学科教师。只输出JSON。' }, { role: 'user', content: prompt }], max_tokens: 65536, temperature: 0.7 }),
        })
        clearTimeout(tid)
        if (!res.ok) { lastError = 'HTTP' + res.status; continue }
        const data = await res.json()
        const raw = data.choices?.[0]?.message?.content || data.content?.[0]?.text || ''
        if (!raw) { lastError = '空'; continue }
        result = JSON.parse(raw.replace(/```json\s*|\s*```/g, '').trim())
        break
      } catch (e: any) { lastError = e.message }
    }
    if (!result) throw new BadRequestException('生成失败: ' + lastError)

    // 验证 11 板块
    if (!result.introduction) throw new BadRequestException('缺少课程导入')
    if (!result.learningGoals?.length || result.learningGoals.length < 3) throw new BadRequestException('学习目标不足（需≥3）')
    /* 知识点校验已移除 */
    if (!result.examples?.length) throw new BadRequestException('缺少示例')
    if (!result.classExercises?.length || result.classExercises.length < 2) throw new BadRequestException('课堂例题不足')
    if (!result.homeworkQuestions?.length || result.homeworkQuestions.length < 5) throw new BadRequestException('课后练习不足（需≥5）')
    if (!result.summary) throw new BadRequestException('缺少本课总结')

    return { chapterId, chapterTitle: chapter.title, unitTitle, content: result }
  }

  async saveLessonContentV2(chapterId: number, content: any, userId: number) {
    const chapter = await this.prisma.chapter.findUnique({
      where: { id: chapterId },
      include: { course: { select: { id: true, name: true, gradeId: true, subjectId: true } } },
    })
    if (!chapter) throw new NotFoundException('课时不存在')

    // 1. 保存 lessonContent (完整11板块JSON)
    await this.prisma.chapter.update({
      where: { id: chapterId },
      data: {
        lessonContent: content,
        content: this.buildLessonContentMarkdown(content),
      },
    })
    this.logger.log('[saveLessonContentV2] 已保存 chapterId=' + chapterId)

    // 2. 自动创建/更新 QuestionBank + Question 记录
    if ((content.classExercises?.length > 0 || content.homeworkQuestions?.length > 0) && chapter.course) {
      const course = chapter.course
      const bankName = course.name + ' 课程练习'
      let qb = await this.prisma.questionBank.findFirst({ where: { name: bankName } })
      if (!qb) {
        qb = await this.prisma.questionBank.create({
          data: { name: bankName, subjectId: course.subjectId, gradeId: course.gradeId, status: 1, createdById: userId },
        })
      }

      // 删除该课时下旧题目（重新生成时替换）
      await this.prisma.question.deleteMany({ where: { chapterId } })

      const allQuestions = [...(content.classExercises || []), ...(content.homeworkQuestions || [])]
      for (const q of allQuestions) {
        const created = await this.prisma.question.create({
          data: {
            questionBankId: qb.id,
            chapterId,
            type: q.type || 'choice',
            title: q.content || q.title || '',
            content: { title: q.title, content: q.content },
            analysis: q.analysis || '',
            correctAnswer: q.answer || '',
            difficulty: q.difficulty || 1,
            status: 1,
            gradeId: course.gradeId,
            subjectId: course.subjectId,
            createdById: userId,
          },
        })

        if (q.options && q.options.length > 0) {
          await this.prisma.questionOption.createMany({
            data: q.options.map((opt: any, idx: number) => ({
              questionId: created.id,
              label: opt.label,
              content: opt.content,
              isCorrect: opt.label === q.answer ? 1 : 0,
              sortOrder: idx,
            })),
          })
        }
      }

      // 更新题库总数
      await this.prisma.questionBank.update({
        where: { id: qb.id },
        data: { totalQuestions: await this.prisma.question.count({ where: { questionBankId: qb.id } }) },
      })
      this.logger.log('[saveLessonContentV2] 已创建 ' + allQuestions.length + ' 道题目, chapterId=' + chapterId)
    }

    return { message: '课时内容已保存', chapterId }
  }

  /** 从11板块JSON拼接markdown内容，写入content字段（供学生端读取） */
  private buildLessonContentMarkdown(content: any): string {
    const parts: string[] = []

    if (content.introduction) {
      parts.push('📌 ' + content.introduction)
    }

    if (content.learningGoals?.length) {
      parts.push('\n---\n🎯 学习目标')
      for (const g of content.learningGoals) {
        parts.push('- ' + g)
      }
    }

    if (content.knowledgePoints?.length) {
      parts.push('\n---\n📖 知识讲解')
      for (const kp of content.knowledgePoints) {
        parts.push('\n### ' + kp.title)
        parts.push(kp.content)
      }
    }

    if (content.examples?.length) {
      parts.push('\n---\n💡 示例/案例')
      for (const ex of content.examples) {
        parts.push('\n**' + ex.title + '**')
        parts.push(ex.content)
        if (ex.analysis) parts.push('> 💡 ' + ex.analysis)
      }
    }

    if (content.aiInteraction?.question) {
      parts.push('\n---\n🤔 思考与互动')
      parts.push(content.aiInteraction.question)
    }

    if (content.summary) {
      parts.push('\n---\n📌 本课总结')
      parts.push(content.summary)
    }

    if (content.nextLessonGuide) {
      parts.push('\n---\n👉 下一课预告')
      parts.push(content.nextLessonGuide)
    }

    return parts.join('\n\n')
  }

  // ─── Batch Generate All Lesson Contents ───

  async batchGenerateAllLessons(courseId: number, userId: number) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } })
    if (!course) throw new NotFoundException('课程不存在')

    const lessons = await this.prisma.chapter.findMany({
      where: { courseId, type: 'lesson' },
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
      select: { id: true, title: true },
    })
    if (!lessons.length) throw new BadRequestException('该课程没有课时')

    const results: { lessonId: number; title: string; success: boolean; error?: string }[] = []
    for (const lesson of lessons) {
      try {
        const gen = await this.generateLessonV2(lesson.id)
        await this.saveLessonContentV2(lesson.id, gen.content, userId)
        results.push({ lessonId: lesson.id, title: lesson.title, success: true })
        this.logger.log(`[batchGenerate] ✅ ${lesson.title} (id=${lesson.id})`)
      } catch (e: any) {
        results.push({ lessonId: lesson.id, title: lesson.title, success: false, error: e.message })
        this.logger.warn(`[batchGenerate] ❌ ${lesson.title}: ${e.message}`)
      }
    }

    const succeeded = results.filter(r => r.success).length
    return { total: lessons.length, succeeded, failed: lessons.length - succeeded, results }
  }

  // ─── Regenerate Exercises Only ───

  async regenerateLessonExercises(chapterId: number, userId: number) {
    const chapter = await this.prisma.chapter.findUnique({ where: { id: chapterId } })
    if (!chapter) throw new NotFoundException('课时不存在')
    if (!chapter.lessonContent) throw new BadRequestException('请先生成课时内容')

    const existingContent = chapter.lessonContent as any

    const course = await this.prisma.course.findUnique({
      where: { id: chapter.courseId },
      include: { grade: true, subject: true },
    })

    const prompt = [
      '你是一个专业的学科教师。请为以下课时生成练习题。',
      '',
      '课程：' + (course?.name || ''),
      '课时：' + chapter.title,
      '',
      '请严格按照以下JSON格式输出：',
      '{',
      '  "classExercises": [',
      '    { "id":1, "title":"题目标题", "type":"choice", "content":"题目内容",',
      '      "options":[{"label":"A","content":"选项A"},{"label":"B","content":"选项B"},{"label":"C","content":"选项C"},{"label":"D","content":"选项D"}],',
      '      "answer":"A", "analysis":"详细解析", "difficulty":1 }',
      '  ],',
      '  "homeworkQuestions": [',
      '    { "id":1, "title":"题目标题", "type":"choice", "content":"题目内容",',
      '      "options":[{"label":"A","content":"选项A"},{"label":"B","content":"选项B"},{"label":"C","content":"选项C"},{"label":"D","content":"选项D"}],',
      '      "answer":"A", "analysis":"详细解析", "difficulty":1 }',
      '  ]',
      '}',
      '约束：',
      '1. 课堂例题2-3题',
      '2. 课后练习5-10题',
      '3. 至少包含2种题型（选择、判断、填空）',
      '4. 选择题必须有4个选项',
      '5. 每题必须有正确答案和详细解析',
      '6. 只输出JSON',
    ].join('\n')

    const { decrypt } = require('../common/crypto.util')
    const allModels = await this.prisma.aiModel.findMany({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } })
    let result: any = null, lastError = ''
    for (const m of allModels) {
      try {
        const key = decrypt(m.encryptedApiKey)
        if (!key || key.length < 10 || key.includes('placeholder')) { lastError = 'Key无效'; continue }
        const ep = m.apiEndpoint || 'https://api.deepseek.com/v1/chat/completions'
        const ctrl = new AbortController()
        const tid = setTimeout(() => ctrl.abort(), 120000)
        const res = await fetch(ep, {
          method: 'POST', signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
          body: JSON.stringify({ model: m.modelCode, messages: [{ role: 'system', content: '你是一个专业的学科教师。只输出JSON。' }, { role: 'user', content: prompt }], max_tokens: 65536, temperature: 0.7 }),
        })
        clearTimeout(tid)
        if (!res.ok) { lastError = 'HTTP' + res.status; continue }
        const data = await res.json()
        const raw = data.choices?.[0]?.message?.content || data.content?.[0]?.text || ''
        if (!raw) { lastError = '空'; continue }
        result = JSON.parse(raw.replace(/```json\s*|\s*```/g, '').trim())
        break
      } catch (e: any) { lastError = e.message }
    }
    if (!result) throw new BadRequestException('生成失败: ' + lastError)

    // 合并新练习到现有内容
    existingContent.classExercises = result.classExercises || []
    existingContent.homeworkQuestions = result.homeworkQuestions || []

    await this.saveLessonContentV2(chapterId, existingContent, userId)
    return { message: '练习已重新生成', chapterId }
  }

  // ─── Update Single Lesson Section ───

  async updateLessonContentSection(chapterId: number, section: string, data: any) {
    const chapter = await this.prisma.chapter.findUnique({ where: { id: chapterId } })
    if (!chapter) throw new NotFoundException('课时不存在')
    if (!chapter.lessonContent) throw new BadRequestException('请先生成课时内容')

    const content = { ...(chapter.lessonContent as any) }
    content[section] = data

    await this.prisma.chapter.update({
      where: { id: chapterId },
      data: {
        lessonContent: content,
        content: this.buildLessonContentMarkdown(content),
      },
    })

    return { message: '板块已更新', chapterId }
  }

  // ═══ Sprint 2.2: V2 Prompt Engine ═══
  async aiGenerateTemplate(dto: any, forceFail?: boolean) {
    const requestId = 'GEN_' + Date.now().toString(36).toUpperCase();
    const startTime = Date.now();

    // ═══════════════════════════════════════════════════
    this.logger.log('╔═══════════════════════════════════════════════════╗');
    this.logger.log('║   [EVIDENCE:V2] 课程模板生成引擎                  ║');
    this.logger.log('╚═══════════════════════════════════════════════════╝');
    this.logger.log('[EVIDENCE:req] requestId=' + requestId + ' name=' + dto.name);
    this.logger.log('[EVIDENCE:req] templateType=' + (dto.templateType || 'whole_book') + ' gradeId=' + dto.gradeId + ' subjectId=' + dto.subjectId);
    this.logger.log('[EVIDENCE:req] textbookId=' + (dto.textbookId || '无') + ' kbId=' + (dto.knowledgeBaseId || '无') + ' aiModelId=' + (dto.aiModelId || '默认'));
    if (forceFail) throw new BadRequestException('模拟失败');

    const grade = await this.prisma.grade.findUnique({ where: { id: dto.gradeId } });
    if (!grade) throw new BadRequestException('年级不存在');
    const subject = await this.prisma.subject.findUnique({ where: { id: dto.subjectId } });
    if (!subject) throw new BadRequestException('学科不存在');
    const textbook = dto.textbookId ? await this.prisma.textbook.findUnique({ where: { id: dto.textbookId } }) : null;

    // ═══ PART 1: Prompt 匹配引擎 ═══
    this.logger.log('');
    this.logger.log('╔═══════════════════════════════════════════════════╗');
    this.logger.log('║   [EVIDENCE:V2] Prompt 匹配引擎                   ║');
    this.logger.log('╚═══════════════════════════════════════════════════╝');
    const matched = await this.courseGenPrompts.matchPrompts({ templateType: dto.templateType || 'whole_book', subjectId: dto.subjectId, gradeId: dto.gradeId });
    this.logger.log('[EVIDENCE:match] 学段=' + matched.gradeStage + ' 年级=' + matched.gradeName);
    this.logger.log('[EVIDENCE:match] courseType=' + (matched.courseTypePrompt?.code || '无') + ' v' + (matched.courseTypePrompt?.version || '—'));
    this.logger.log('[EVIDENCE:match] subjectRule=' + (matched.subjectPrompt?.code || '无') + ' v' + (matched.subjectPrompt?.version || '—'));
    this.logger.log('[EVIDENCE:match] outputFormat=' + (matched.outputFormatPrompt?.code || '无') + ' v' + (matched.outputFormatPrompt?.version || '—'));
    if (!matched.courseTypePrompt) this.logger.warn('[EVIDENCE:match] ⚠️ 未匹配到课程类型 Prompt');

    // ═══ PART 2: 知识库 RAG 检索 ═══
    this.logger.log('');
    this.logger.log('╔═══════════════════════════════════════════════════╗');
    this.logger.log('║   [EVIDENCE] 知识库 RAG 检索                      ║');
    this.logger.log('╚═══════════════════════════════════════════════════╝');
    let kbChunks: any[] = [], kbInfo: any = null, kbUsed = false;
    if (dto.knowledgeBaseId) {
      kbInfo = await this.prisma.knowledgeBase.findUnique({ where: { id: dto.knowledgeBaseId }, select: { id: true, name: true, totalChunks: true } });
      const chunkCount = await this.prisma.knowledgeChunk.count({ where: { document: { knowledgeBaseId: dto.knowledgeBaseId } } });
      this.logger.log('[EVIDENCE:kb] id=' + dto.knowledgeBaseId + ' name=' + (kbInfo?.name || '') + ' chunks=' + chunkCount);
      if (chunkCount > 0) {
        try {
          // 课程名称预分析：提取教材范围用于文档过滤
          const nameKeywords = this.extractScopeKeywords(dto.name, dto.textbookId, dto.templateType);
          console.log('[RAG_SCOPE] scope=' + nameKeywords.scopeDesc + ' terms=' + JSON.stringify(nameKeywords.scopeTerms) + ' exclude=' + JSON.stringify(nameKeywords.excludeTerms));
          let docDocIds: number[] | undefined = undefined;
          if (nameKeywords.scopeTerms.length > 0) {
            const nameCond = nameKeywords.scopeTerms.map((t) => ({ fileName: { contains: t } }));
            const excludeCond = nameKeywords.excludeTerms.length > 0 ? { NOT: { OR: nameKeywords.excludeTerms.map((t) => ({ fileName: { contains: t } })) } } : {};
            const docList = await this.prisma.knowledgeDocument.findMany({
              where: { knowledgeBaseId: dto.knowledgeBaseId, OR: nameCond, ...excludeCond },
              select: { id: true, fileName: true },
            });
            console.log('[RAG_SCOPE] 匹配文档: ' + docList.length + ' 个');
            docList.forEach((d) => console.log('[RAG_SCOPE]   ID=' + d.id + ' ' + d.fileName));
            if (docList.length > 0) {
              docDocIds = docList.map((d) => d.id);
              console.log('[RAG_SCOPE] ✅ 文档过滤生效，仅检索 ' + docDocIds.length + ' 个文档');
            } else {
              console.log('[RAG_SCOPE] ⚠️ 未匹配到指定文档，回退全库检索');
            }
          }
          kbChunks = await this.retrieval.retrieve(dto.name + ' ' + (subject?.name || '') + ' 课程设计 教学方案', [dto.knowledgeBaseId], 5, docDocIds);
          if (kbChunks.length > 0) {
            kbUsed = true;
            const seen = new Set<string>();
            const uq: any[] = [];
            for (const c of kbChunks) { const key = c.content.substring(0, 40); if (!seen.has(key)) { seen.add(key); uq.push(c); } }
            kbChunks = uq;
            for (let i = 0; i < kbChunks.length; i++) { this.logger.log('[EVIDENCE:kb:chunk' + (i + 1) + '] file=' + (kbChunks[i].fileName || '') + ' ' + kbChunks[i].content.substring(0, 150).replace(/\n/g, ' ')); }
          }
        } catch (e: any) { this.logger.warn('[EVIDENCE:kb] error: ' + e.message); }
      }
    }
    this.logger.log('[EVIDENCE:kb] kbUsed=' + kbUsed + ' chunks=' + kbChunks.length);

    // ═══ PART 3: 组合 Prompt ═══
    this.logger.log('');
    this.logger.log('╔═══════════════════════════════════════════════════╗');
    this.logger.log('║   [EVIDENCE:V2] Prompt 组合                      ║');
    this.logger.log('╚═══════════════════════════════════════════════════╝');
    const typeLabel = ({ 'whole_book': '整册教材', 'unit_course': '单元课程', 'topic_course': '专题课程', 'custom': '自定义' } as any)[dto.templateType] || '整册教材';
    this.logger.log('[EVIDENCE:type] ' + (dto.templateType || '') + ' → ' + typeLabel);

    let prebuiltStructure: any = null;
    if (kbUsed && kbChunks.length > 0) {
      try {
        const docIds = [...new Set(kbChunks.map(c => (c as any).documentId).filter(Boolean))];
        if (docIds.length > 0) {
          prebuiltStructure = await this.buildStructureJson(docIds);
          if (prebuiltStructure) this.logger.log('[EVIDENCE:structure] 预构建骨架: ' + prebuiltStructure.length + ' 章');
        }
      } catch (e: any) { this.logger.warn('[EVIDENCE:structure] build failed: ' + e.message); }
    }

    const sysParts: string[] = ['你是一个专业的课程设计师。'];
    if (matched.courseTypePrompt?.promptContent) sysParts.push('\n' + matched.courseTypePrompt.promptContent);
    if (matched.subjectPrompt?.promptContent) sysParts.push('\n' + matched.subjectPrompt.promptContent);
    sysParts.push('\n遵守以上所有约束。只输出JSON。');
    const systemPrompt = sysParts.join('\n');

    const userParts: string[] = ['请生成课程模板。', '', '课程名称：' + dto.name, '年级：' + (grade?.name || ''), '学科：' + (subject?.name || ''), '教材：' + (textbook?.name || '未指定'), '课程类型：' + typeLabel, ''];
    if (kbUsed && kbChunks.length > 0) {
      userParts.push('【参考资料】');
      kbChunks.forEach((c, i) => userParts.push('资料' + (i + 1) + '(' + (c.fileName || '') + '): ' + c.content.substring(0, 500)));
      userParts.push('');
    }
    if (matched.outputFormatPrompt?.promptContent) {
      userParts.push(matched.outputFormatPrompt.promptContent);
    } else {
      userParts.push('按JSON格式输出：{basicInfo:{name,description,templateType}, aiPlan:{teachingGoals,teachingFocus,teachingDifficulties,suggestedHours}, structure:[{title,lessons:[{title,knowledgePoints}]}]}');
      userParts.push('约束：至少2章节，每章至少2课时，每课时至少2知识点，只输出JSON');
    }
    const userPrompt = userParts.join('\n');

    // 写入文件
    const fs = require('fs');
    const path = require('path');
    const promptDir = path.resolve(__dirname, '../../prompt_logs');
    try { if (!fs.existsSync(promptDir)) fs.mkdirSync(promptDir, { recursive: true }); } catch (e: any) {}
    const promptFile = path.join(promptDir, requestId + '_prompt.txt');
    try { fs.writeFileSync(promptFile, '==== System ====\n' + systemPrompt + '\n\n==== User ====\n' + userPrompt, 'utf-8'); } catch (e: any) {}
    this.logger.log('[EVIDENCE:prompt_file] ' + promptFile + ' length=' + (systemPrompt.length + userPrompt.length));

    const requestBody = { model: '', messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }], max_tokens: 65536, temperature: 0.7 };

    // ═══ PART 5: 调用 AI ═══
    this.logger.log('');
    this.logger.log('╔═══════════════════════════════════════════════════╗');
    this.logger.log('║   [EVIDENCE] AI 调用                             ║');
    this.logger.log('╚═══════════════════════════════════════════════════╝');
    let planJson: any = null, aiModelName = '', rawResponse = '';
    try {
      let allModels = await this.prisma.aiModel.findMany({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } });
      if (dto.aiModelId) { const sel = allModels.find((m: any) => m.id === dto.aiModelId); if (sel) allModels = [sel].concat(allModels.filter((m: any) => m.id !== dto.aiModelId)); }
      if (!allModels.length) throw new Error('无可用 AI 模型');
      const { decrypt } = require('../common/crypto.util');
      let lastErr = '';
      for (const m of allModels) {
        try {
          const key = decrypt(m.encryptedApiKey);
          if (!key || key.length < 10 || key.includes('placeholder')) { lastErr = m.name + ' 无有效 Key'; continue; }
          aiModelName = m.name;
          requestBody.model = m.modelCode;
          const ep = m.apiEndpoint || 'https://api.deepseek.com/v1/chat/completions';
          const ctrl = new AbortController();
          const tid = setTimeout(() => ctrl.abort(), 60000);
          const res = await fetch(ep, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key }, body: JSON.stringify(requestBody) });
          clearTimeout(tid);
          if (!res.ok) { lastErr = m.name + ' HTTP ' + res.status; continue; }
          const data = await res.json();
          rawResponse = data.choices?.[0]?.message?.content || data.content?.[0]?.text || '';
          if (!rawResponse) { lastErr = m.name + ' 空响应'; continue; }
          const respFile = path.join(promptDir, requestId + '_response.txt');
          try { fs.writeFileSync(respFile, rawResponse, 'utf-8'); } catch (e: any) {}
          this.logger.log('[EVIDENCE:raw] ' + rawResponse.substring(0, 2000));
          planJson = JSON.parse(rawResponse.replace(/\```json\s*|\s*\```/g, '').trim());
          break;
        } catch (e: any) { lastErr = (e.name === 'AbortError') ? '超时' : e.message; }
      }
      if (!planJson) throw new Error(lastErr || '全部失败');
    } catch (e: any) { throw new BadRequestException('生成失败: ' + e.message); }

    // ═══ PART 7: 校验 ═══
    let chapters2 = planJson.structure || [];
    let totalLessons2 = 0;

    // 如果预构建骨架存在，用骨架标题覆盖 AI 生成
    if (prebuiltStructure && prebuiltStructure.length > 0) {
      // 合并：骨架提供标题，AI 提供知识点
      chapters2 = prebuiltStructure.map((pc, ci) => {
        const aiCh = (planJson.structure || [])[ci];
        return {
          title: pc.title,
          lessons: pc.lessons.map(pl => {
            const aiLesson = (aiCh?.lessons || []).find(l => l.title === pl.title);
            return { title: pl.title, knowledgePoints: (aiLesson?.knowledgePoints || []).filter(Boolean) };
          }),
        };
      });
      console.log('[EVIDENCE:merge] 使用预构建骨架，AI贡献知识点');
    }
    for (const ch of chapters2) totalLessons2 += (ch.lessons || []).length;
    if (!planJson.basicInfo?.name) throw new BadRequestException('缺少课程名称');
    if (!planJson.aiPlan?.teachingGoals?.length || planJson.aiPlan.teachingGoals.length < 2) throw new BadRequestException('教学目标不完整');
    if (!chapters2.length || chapters2.length < 2) throw new BadRequestException('章节不足 2 个');
    for (const ch of chapters2) {
      if (!ch.lessons || ch.lessons.length < 1) throw new BadRequestException('"' + ch.title + '"课时不足');
      for (const le of ch.lessons) { /* 知识点校验已移除 */; }
    }
    // 名称一致性校验：AI生成的课程名称必须与用户输入一致
    if (planJson.basicInfo?.name && dto.name) {
      const reqBase = dto.name.replace(/（.*）/, '').replace(/[\(].*[\)]/, '').trim();
      const genBase = planJson.basicInfo.name.replace(/（.*）/, '').replace(/[\(].*[\)]/, '').trim();
      if (!genBase.includes(reqBase.substring(0, Math.min(4, reqBase.length))) && !reqBase.includes(genBase.substring(0, Math.min(4, genBase.length)))) {
        this.logger.warn('[EVIDENCE:validate] 教材跑偏: 请求="' + dto.name + '" 生成="' + planJson.basicInfo.name + '"');
        throw new BadRequestException('生成教材名称与请求不一致: 请求"' + dto.name + '"，生成"' + planJson.basicInfo.name + '"，请重新生成');
      }
    }
    if (dto.templateType === 'unit_course' && (totalLessons2 < 4 || totalLessons2 > 12)) throw new BadRequestException('单元课程课时=' + totalLessons2 + '，需要在 4-12 之间，请重新生成');
    if (dto.templateType === 'topic_course' && (totalLessons2 < 8 || totalLessons2 > 20)) throw new BadRequestException('专题课程课时=' + totalLessons2 + '，需要在 8-20 之间，请重新生成');
    if (dto.templateType === 'whole_book' && chapters2.length < 2) throw new BadRequestException('整册教材章节数=' + chapters2.length + '，至少需要 2 章');
    if (dto.templateType === 'whole_book' && totalLessons2 < 8) throw new BadRequestException('整册教材课时=' + totalLessons2 + '，至少需要 8 课时');

    this.logger.log('');
    this.logger.log('╔═══════════════════════════════════════════════════╗');
    this.logger.log('║   [EVIDENCE:V2] 摘要                             ║');
    this.logger.log('╚═══════════════════════════════════════════════════╝');
    this.logger.log('[EVIDENCE:summary] model=' + aiModelName + ' elapsed=' + (Date.now() - startTime) + 'ms');
    this.logger.log('[EVIDENCE:summary] type=' + typeLabel + ' chapters=' + chapters2.length + ' lessons=' + totalLessons2 + ' KB=' + kbUsed);
    this.logger.log('[EVIDENCE:summary] prompt=' + (matched.courseTypePrompt?.code || 'none') + ' subject=' + (matched.subjectPrompt?.code || 'none'));

    return {
      basicInfo: { ...planJson.basicInfo, gradeId: dto.gradeId, subjectId: dto.subjectId, textbookId: dto.textbookId || null },
      aiPlan: planJson.aiPlan, structure: chapters2,
      practiceStrategy: planJson.practiceStrategy || {}, examStrategy: planJson.examStrategy || {},
      aiConfigSuggestion: planJson.aiConfigSuggestion || {},
      _promptMeta: {
        courseTypePromptId: matched.courseTypePrompt?.id || null,
        subjectPromptId: matched.subjectPrompt?.id || null,
        outputFormatPromptId: matched.outputFormatPrompt?.id || null,
        promptVersion: 'V2.0',
      },
    };
  }



    /** 从章节标题中提取子主题作为课时 */
    private extractLessonsFromTitle(title: string): string[] {
      const lessons: string[] = [];
      const cleanTitle = title.indexOf("附录") > 0 ? title.substring(0, title.indexOf("附录")) : title;
      const re = /【[^】]+】[^【\n]*/g;
      let m;
      while ((m = re.exec(cleanTitle)) !== null) {
        const full = m[0].trim();
        if (full && full.length > 4) lessons.push(full);
      }
      if (lessons.length === 0) {
        const clean = cleanTitle.replace(/第[一二三四五六七八九十]+章\s*/, "").replace(/[〖〗【】][^〖〗【】]*/g, "").trim();
        if (clean.length > 4) lessons.push(clean.substring(0, 20) + " 学习内容");
      }
      return lessons;
    }


    /** 从 document_blocks 构建 structure 骨架 */
    private async buildStructureJson(docIds: number[]): Promise<{ title: string; lessons: { title: string; knowledgePoints: string[] }[] }[] | null> {
      for (const docId of docIds) {
        const blocks = await this.prisma.documentBlock.findMany({
          where: { documentId: docId, blockType: { in: ["chapter", "section"] } },
          orderBy: { blockIndex: "asc" },
          select: { blockIndex: true, blockType: true, content: true },
        });
        const result: any[] = [];
        let cur: any = null;
        const seen = new Set();
        let sc = 0;

        for (const b of blocks) {
          let text = b.content.replace(/[‥…·•]{3,}\s*\d*/g, "").replace(/\s{2,}/g, " ").trim();
          if (!text) continue;

          if (b.blockType === "chapter") {
            if (/^附\s*录/.test(text)) continue;
            if (cur) {
              if (cur.lessons.length === 0) {
                const autoLes = this.extractLessonsFromTitle(cur.title);
                autoLes.forEach(l => cur.lessons.push({ title: l, knowledgePoints: [] }));
              }
              result.push(cur);
            }
            cur = { title: text, lessons: [] };
            seen.clear();
            sc = 0;
          } else if (b.blockType === "section" && cur) {
            text = text.replace(/[‥…·•]{3,}\s*\d*/g, "").replace(/\s{2,}/g, " ").trim();
            if (!text || text.length < 5) continue;
            const key = text.replace(/[\s\d]/g, "").substring(0, 8);
            if (seen.has(key)) continue;
            seen.add(key);
            sc++;
            if (sc > 10) continue;
            cur.lessons.push({ title: text, knowledgePoints: [] });
          }
        }
        if (cur) {
          if (cur.lessons.length === 0) {
            const autoLes = this.extractLessonsFromTitle(cur.title);
            autoLes.forEach(l => cur.lessons.push({ title: l, knowledgePoints: [] }));
          }
          result.push(cur);
        }
        const valid = result.filter(ch => ch.lessons.length > 0);
        if (valid.length >= 2) return valid;
        if (result.length >= 2) return result;
      }
      return null;
    }

    private extractScopeKeywords(name: string, textbookId: number | null | undefined, templateType: string): { scopeDesc: string; scopeTerms: string[]; excludeTerms: string[] } {
    const scopeTerms: string[] = [];
    const excludeTerms: string[] = [];
    let scopeDesc = '通用';
    // 根据课程名称匹配实际文档文件名
    if (name.includes('必修二') || name.includes('必修2') || name.includes('必修 第二册') || (templateType === 'whole_book' && name.includes('必修'))) {
      // 必修第二册相关文档
      scopeTerms.push('必修 第二册');
      scopeTerms.push('必修第二册');
      // 同时包含考试大纲和课程标准
      scopeTerms.push('考试大纲');
      scopeTerms.push('课程标准');
      // 排除选择性和B版
      excludeTerms.push('选择性必修');
      excludeTerms.push('B版');
      scopeDesc = '必修第二册（含大纲+课标，排除选择性必修+B版）';
    } else if (name.includes('必修一') || name.includes('必修1') || name.includes('必修 第一册')) {
      scopeTerms.push('必修 第一册');
      scopeTerms.push('必修第一册');
      excludeTerms.push('选择性必修');
      excludeTerms.push('B版');
      scopeDesc = '必修第一册（排除选择性必修）';
    } else if (name.includes('选择性') || name.includes('选修')) {
      scopeTerms.push(name.substring(0, 10));
      scopeDesc = '选择性必修';
    } else {
      // Fallback: 尝试从课程名称提取关键词匹配文件名
      const keywords = name.replace(/[的与和及了]/, ' ').split(/s+/).filter(k => k.length >= 2);
      keywords.forEach(k => scopeTerms.push(k));
      scopeDesc = '通用（基于课程名称关键词）';
    }
    return { scopeDesc, scopeTerms, excludeTerms };
  }

  async aiSaveTemplate(dto: any, userId: number) {
    if (!dto.chapters || dto.chapters.length < 2) throw new BadRequestException('章节数不足 2 个');
    for (const ch of dto.chapters) {
      if (!ch.lessons || ch.lessons.length < 1) throw new BadRequestException('"' + ch.title + '"课时不足 2');
      for (const le of ch.lessons) { /* 知识点校验已移除 */; }
    }
    return this.prisma.$transaction(async (tx: any) => {
      const course = await tx.course.create({
        data: {
          name: dto.name, description: dto.description || null, templateType: dto.templateType || 'whole_book',
          gradeId: dto.gradeId, subjectId: dto.subjectId, textbookId: dto.textbookId || null, status: 0, sortOrder: 0,
          defaultKnowledgeBaseId: dto.knowledgeBaseId ?? null, defaultAiModelId: dto.aiModelId ?? null,
          defaultPracticeStrategy: dto.defaultPracticeStrategy || null, defaultExamStrategy: dto.defaultExamStrategy || null,
          courseTypePromptId: dto.courseTypePromptId ?? null, subjectPromptId: dto.subjectPromptId ?? null,
          outputFormatPromptId: dto.outputFormatPromptId ?? null, promptVersion: dto.promptVersion || 'V2.0',
          teachingGoals: dto.teachingGoals || null, teachingFocus: dto.teachingFocus || null, teachingDifficulties: dto.teachingDifficulties || null,
          suggestedHours: dto.suggestedHours || null, suggestedWeeks: dto.suggestedWeeks || null, suggestedLearningPath: dto.suggestedLearningPath || null,
          suggestedPracticeCount: dto.suggestedPracticeCount || null, suggestedExamCount: dto.suggestedExamCount || null,
          estimatedStudyHours: dto.estimatedStudyHours || null, difficultyLevel: dto.difficultyLevel || null,
          aiGeneratedPlan: dto.aiGeneratedPlanJson ? JSON.parse(dto.aiGeneratedPlanJson) : null, aiPlanGeneratedAt: new Date(),
        },
      });
      let uo = 1;
      for (const ch of dto.chapters) {
        const unit = await tx.chapter.create({ data: { courseId: course.id, title: ch.title, type: 'unit', sortOrder: uo++, durationMinutes: ch.suggestedHours ? ch.suggestedHours * 60 : null } });
        let lo = 1;
        for (const le of ch.lessons) {
          const lesson = await tx.chapter.create({ data: { courseId: course.id, parentId: unit.id, title: le.title, type: 'lesson', sortOrder: lo++, durationMinutes: le.suggestedMinutes || 45, content: le.learningGoal || null } });
          let ko = 1;
          for (const kp of le.knowledgePoints) { await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name: String(kp), difficulty: 1, sortOrder: ko++ } }); }
        }
      }
      this.logger.log('[aiSaveTemplate] id=' + course.id + ' name=' + course.name + ' promptVersion=' + (dto.promptVersion || 'V2.0'));
      return { id: course.id, name: course.name, message: '课程模板已保存为草稿' };
    });
  }
}
