import { Injectable, Inject, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateProjectDto, UpdateProjectDto, UpdateProjectStatusDto, BindCoursesDto, BindProjectClassesDto } from './dto/project.dto'

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name)
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  // ─── CRUD ───

  async findAll(query: { page?: number; pageSize?: number; keyword?: string; gradeId?: number; subjectId?: number; status?: string }) {
    const page = query.page || 1
    const pageSize = query.pageSize || 20
    const where: any = {}
    if (query.keyword) where.name = { contains: query.keyword }
    if (query.gradeId) where.gradeId = query.gradeId
    if (query.subjectId) where.subjectId = query.subjectId
    if (query.status === 'draft') where.status = 0
    else if (query.status === 'published') where.status = 1
    else if (query.status === 'offline') where.status = 2
    else if (query.status === 'archived') where.status = 3

    const [list, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        include: {
          grade: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true } },
          textbook: { select: { id: true, name: true } },
          creator: { select: { id: true, name: true } },
          _count: {
            select: {
              courses: true,
              knowledgeBases: true,
              prompts: true,
              models: true,
              classes: { where: { status: 1 } },
              students: { where: { status: 1 } },
              teachers: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.project.count({ where }),
    ])

    // 获取课程模板名称
    const templateIds = [...new Set(list.map(p => p.courseTemplateId).filter(Boolean) as number[])]
    const templates = templateIds.length > 0
      ? await this.prisma.course.findMany({ where: { id: { in: templateIds } }, select: { id: true, name: true } })
      : []
    const templateNameMap = new Map(templates.map(t => [t.id, t.name]))

    const mapped = list.map(p => ({
      id: p.id,
      name: p.name,
      description: p.description,
      courseTemplateId: p.courseTemplateId,
      courseTemplateName: p.courseTemplateId ? templateNameMap.get(p.courseTemplateId) || null : null,
      gradeId: p.gradeId,
      gradeName: p.grade?.name || null,
      subjectId: p.subjectId,
      subjectName: p.subject?.name || null,
      textbookId: p.textbookId,
      textbookName: p.textbook?.name || null,
      status: p.status,
      startDate: p.startDate,
      endDate: p.endDate,
      coverUrl: p.coverUrl,
      courseCount: p._count.courses,
      knowledgeBaseCount: p._count.knowledgeBases,
      promptCount: p._count.prompts,
      modelCount: p._count.models,
      classCount: p._count.classes,
      studentCount: p._count.students,
      teacherCount: p._count.teachers,
      createdById: p.createdById,
      creatorName: p.creator?.name || null,
      testedAt: p.testedAt,
      publishedAt: p.publishedAt,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }))

    return { list: mapped, total, page, pageSize }
  }

  async findOne(id: number) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        grade: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true } },
        textbook: { select: { id: true, name: true } },
        creator: { select: { id: true, name: true } },
        courses: {
          include: { course: { select: { id: true, name: true } } },
        },
        knowledgeBases: {
          include: { knowledgeBase: { select: { id: true, name: true } } },
        },
        prompts: {
          include: { prompt: { select: { id: true, name: true } } },
        },
        models: {
          include: { model: { select: { id: true, displayName: true, name: true } } },
        },
        _count: {
          select: {
            courses: true,
            knowledgeBases: true,
            prompts: true,
            models: true,
            classes: { where: { status: 1 } },
            students: { where: { status: 1 } },
          },
        },
      },
    })
    if (!project) throw new NotFoundException('教学项目不存在')

    // 获取课程模板名称和课程生成 Prompt
    let courseTemplateName: string | null = null
    let courseGenPromptName: string | null = null
    let courseGenPromptContent: string | null = null
    let courseGenPromptVersion: string | null = null
    if (project.courseTemplateId) {
      const tpl = await this.prisma.course.findUnique({
        where: { id: project.courseTemplateId },
        select: {
          name: true,
          promptVersion: true,
          courseTypePrompt: { select: { name: true, promptContent: true } },
          outputFormatPrompt: { select: { name: true, promptContent: true } },
        },
      })
      if (tpl) {
        courseTemplateName = tpl.name
        courseGenPromptVersion = tpl.promptVersion || null
        // 优先展示 courseTypePrompt（课程类型约束），它是最核心的课程生成 Prompt
        if (tpl.courseTypePrompt) {
          courseGenPromptName = tpl.courseTypePrompt.name
          courseGenPromptContent = tpl.courseTypePrompt.promptContent
        }
      }
    }

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      courseTemplateId: project.courseTemplateId,
      courseTemplateName,
      gradeId: project.gradeId,
      gradeName: project.grade?.name || null,
      subjectId: project.subjectId,
      subjectName: project.subject?.name || null,
      textbookId: project.textbookId,
      textbookName: project.textbook?.name || null,
      status: project.status,
      startDate: project.startDate,
      endDate: project.endDate,
      coverUrl: project.coverUrl,
      courseCount: project._count.courses,
      courseNames: project.courses.map(pc => pc.course.name),
      knowledgeBaseCount: project._count.knowledgeBases,
      knowledgeBaseNames: project.knowledgeBases.map(pkb => pkb.knowledgeBase.name),
      promptCount: project._count.prompts,
      promptNames: project.prompts.map(pp => pp.prompt.name),
      modelCount: project._count.models,
      modelNames: project.models.map(pm => pm.model.displayName || pm.model.name),
      classCount: project._count.classes,
      studentCount: project._count.students,
      courseGenPromptName,
      courseGenPromptContent,
      courseGenPromptVersion,
      createdById: project.createdById,
      creatorName: project.creator?.name || null,
      testedAt: project.testedAt,
      publishedAt: project.publishedAt,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    }
  }

  private sanitize(str: string): string {
    // 检查是否包含 HTML 标签
    if (/<[^>]*>/g.test(str)) {
      throw new BadRequestException('项目名称不能包含 HTML 标签')
    }
    // 检查是否包含 SQL 注入特征
    const sqlPatterns = [/['"]?\s*OR\s+['"]?\d/i, /DROP\s+(TABLE|DATABASE)/i, /SELECT\s+.*\s+FROM/i, /--\s/, /;\s*DROP/i, /EXEC\s*\(/i, /xp_cmdshell/i]
    for (const p of sqlPatterns) {
      if (p.test(str)) {
        throw new BadRequestException('项目名称包含不允许的输入')
      }
    }
    return str.trim()
  }

  private validateDates(startDate?: string | null, endDate?: string | null) {
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      throw new BadRequestException('开始日期不能晚于结束日期')
    }
  }

  async create(dto: CreateProjectDto, userId: number) {
    const name = this.sanitize(dto.name)
    if (name.length < 2 || name.length > 50) {
      throw new BadRequestException('项目名称长度需在 2~50 字符之间')
    }
    this.validateDates(dto.startDate, dto.endDate)

    // 教学项目必须关联课程模板
    if (!dto.courseTemplateId) {
      throw new BadRequestException('教学项目必须选择课程模板')
    }

    // 从课程模板继承信息
    const template = await this.prisma.course.findUnique({ where: { id: dto.courseTemplateId } })
    if (!template) throw new BadRequestException('课程模板不存在')

    // 年级一致性校验已移除（课程模板年级为推荐年级，允许跨年级发布）
    // classIds 仅作兼容，不校验 class.gradeId 与 template.gradeId 一致性

    // Project.gradeId 取发布年级的第一个值（兼容上报），无 gradeIds 时回退到模板年级
    const publishGradeId = (dto.gradeIds && dto.gradeIds.length > 0) ? dto.gradeIds[0] : template.gradeId

    const project = await this.prisma.project.create({
      data: {
        name,
        description: dto.description || null,
        courseTemplateId: dto.courseTemplateId,
        gradeId: publishGradeId,
        subjectId: template.subjectId,
        textbookId: template.textbookId || null,
        status: dto.status ?? 0,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        createdById: userId,
      },
    })
    this.logger.log(`教学项目已创建: id=${project.id} name=${project.name}`)

    // 自动绑定课程和继承 AI 配置
    if (dto.courseTemplateId) {
      // 绑定课程
      await this.prisma.projectCourse.create({
        data: { projectId: project.id, courseId: dto.courseTemplateId },
      })
      this.logger.log(`项目 ${project.id} 已绑定课程模板 ${dto.courseTemplateId}`)

      // 继承 AI 配置（template 已从上方查询，直接复用）
      if (template) {
        if (template.defaultKnowledgeBaseId) {
          try {
            await this.prisma.projectKnowledgeBase.create({
              data: { projectId: project.id, knowledgeBaseId: template.defaultKnowledgeBaseId, isPrimary: 1 },
            })
          } catch (e: any) { this.logger.warn(`继承知识库失败(可忽略): ${e.message}`) }
        }
        if (template.defaultPromptId) {
          try {
            await this.prisma.projectPrompt.create({
              data: { projectId: project.id, promptId: template.defaultPromptId },
            })
          } catch (e: any) { this.logger.warn(`继承指令失败(可忽略): ${e.message}`) }
        }
        if (template.defaultAiModelId) {
          try {
            await this.prisma.projectModel.create({
              data: { projectId: project.id, modelId: template.defaultAiModelId },
            })
          } catch (e: any) { this.logger.warn(`继承模型失败(可忽略): ${e.message}`) }
        }
      }
    }

    // 分配班级 — 验证班级存在后再写入
    if (dto.classIds && dto.classIds.length > 0) {
      const validClasses = await this.prisma.class.findMany({
        where: { id: { in: dto.classIds }, status: 1 },
        select: { id: true },
      })
      const validIds = new Set(validClasses.map(c => c.id))
      const invalidIds = dto.classIds.filter(id => !validIds.has(id))
      if (invalidIds.length > 0) {
        this.logger.warn(`班级不存在或已禁用: ${invalidIds.join(', ')}`)
      }
      for (const classId of dto.classIds) {
        if (!validIds.has(classId)) continue
        await this.prisma.projectClass.create({
          data: { projectId: project.id, classId, status: 1 },
        })
      }
    }

    // 按年级自动分配学生 — 查询 StudentProfile.gradeId 匹配的学生并创建 ProjectStudent
    if (dto.gradeIds && dto.gradeIds.length > 0) {
      const students = await this.prisma.studentProfile.findMany({
        where: { gradeId: { in: dto.gradeIds } },
        select: { userId: true },
      })
      let assigned = 0
      for (const s of students) {
        const existing = await this.prisma.projectStudent.findUnique({
          where: { projectId_studentId: { projectId: project.id, studentId: s.userId } },
        })
        if (existing) continue
        try {
          await this.prisma.projectStudent.create({
            data: { projectId: project.id, studentId: s.userId, assignedById: userId },
          })
          assigned++
        } catch (e: any) {
          this.logger.warn(`为学生 ${s.userId} 分配项目失败(可忽略): ${e.message}`)
        }
      }
      this.logger.log(`项目 ${project.id} 按年级自动分配了 ${assigned} 位学生`)
    }

    return project
  }

  async update(id: number, dto: UpdateProjectDto) {
    const project = await this.prisma.project.findUnique({ where: { id } })
    if (!project) throw new NotFoundException('教学项目不存在')
    const data: any = {}
    if (dto.name !== undefined) {
      const cleaned = this.sanitize(dto.name)
      if (cleaned.length < 2 || cleaned.length > 50) {
        throw new BadRequestException('项目名称长度需在 2~50 字符之间')
      }
      data.name = cleaned
    }
    if (dto.description !== undefined) data.description = dto.description
    if (dto.startDate !== undefined) data.startDate = dto.startDate ? new Date(dto.startDate) : null
    if (dto.endDate !== undefined) data.endDate = dto.endDate ? new Date(dto.endDate) : null
    if (data.startDate && data.endDate && data.startDate > data.endDate) {
      throw new BadRequestException('开始日期不能晚于结束日期')
    }
    this.validateDates(dto.startDate, dto.endDate)
    const updated = await this.prisma.project.update({ where: { id }, data })

    // 更新班级分配（年级一致性校验已移除，classIds 仅作兼容）
    if (dto.classIds !== undefined) {
      await this.prisma.projectClass.updateMany({
        where: { projectId: id, status: 1 },
        data: { status: 0 },
      })

      const validClasses = await this.prisma.class.findMany({
        where: { id: { in: dto.classIds }, status: 1 },
        select: { id: true },
      })
      const validIds = new Set(validClasses.map(c => c.id))
      for (const classId of dto.classIds) {
        if (!validIds.has(classId)) continue
        const existing = await this.prisma.projectClass.findUnique({
          where: { projectId_classId: { projectId: id, classId } },
        })
        if (existing) {
          if (existing.status === 0) {
            await this.prisma.projectClass.update({ where: { id: existing.id }, data: { status: 1 } })
          }
        } else {
          await this.prisma.projectClass.create({ data: { projectId: id, classId, status: 1 } })
        }
      }
    }

    return updated
  }

  async updateStatus(id: number, dto: UpdateProjectStatusDto) {
    const project = await this.prisma.project.findUnique({ where: { id } })
    if (!project) throw new NotFoundException('教学项目不存在')
    if (![0, 1, 2, 3].includes(dto.status)) {
      throw new BadRequestException('状态值无效（0=草稿 1=进行中 2=已暂停 3=已结课）')
    }
    const data: any = { status: dto.status }
    if (dto.status === 1) data.publishedAt = new Date()
    const updated = await this.prisma.project.update({ where: { id }, data })
    return updated
  }

  async remove(id: number) {
    const project = await this.prisma.project.findUnique({ where: { id } })
    if (!project) throw new NotFoundException('教学项目不存在')

    // 安全校验：如果项目已有 studentCount > 0，不允许删除
    const studentCount = await this.prisma.projectStudent.count({
      where: { projectId: id, status: 1 },
    })
    if (studentCount > 0) {
      throw new BadRequestException('该教学项目已有学生学习数据，不能删除，可改为暂停状态')
    }

    // 安全校验：如果项目已有练习记录关联，不允许删除
    const sessionCount = await this.prisma.chatSession.count({ where: { projectId: id } })
    if (sessionCount > 0) {
      throw new BadRequestException('该教学项目已有对话记录，不能删除')
    }

    // 软删除：设为已结课状态，保留 ProjectStudent 等关联记录
    await this.prisma.project.update({ where: { id }, data: { status: 3 } })
    this.logger.log(`教学项目已软删除(结课): id=${id} name=${project.name}`)
    return { message: '教学项目已删除（状态设为已结课）' }
  }

  /**
   * 强制删除教学项目 — 连带有引用数据一并删除
   * 包括：课程绑定、班级绑定、教师绑定、学生数据、对话记录、AI配置等
   */
  async forceRemove(id: number) {
    const project = await this.prisma.project.findUnique({ where: { id } })
    if (!project) throw new NotFoundException('教学项目不存在')

    this.logger.warn(`强制删除教学项目: id=${id} name=${project.name}`)

    // 1. 删除关联的对话记录（ChatSession → ChatMessage 级联删除）
    const sessions = await this.prisma.chatSession.findMany({
      where: { projectId: id },
      select: { id: true },
    })
    const sessionIds = sessions.map(s => s.id)
    if (sessionIds.length > 0) {
      // ChatMessage 有 onDelete: Cascade，删 session 即可
      await this.prisma.chatMessage.deleteMany({
        where: { sessionId: { in: sessionIds } },
      })
      await this.prisma.chatSession.deleteMany({
        where: { id: { in: sessionIds } },
      })
      this.logger.log(`已删除 ${sessionIds.length} 条对话记录`)
    }

    // 2. 删除关联的 study_tasks（无级联）
    await this.prisma.studyTask.deleteMany({ where: { projectId: id } })

    // 3. 删除关联的 token_usages（无级联）
    await this.prisma.tokenUsage.deleteMany({ where: { projectId: id } })

    // 4. 手动删除有关联关系的子表（虽然 Prisma schema 有 onDelete: Cascade，
    //    但部分环境可能依赖手动删除以确保完整）
    await this.prisma.projectCourse.deleteMany({ where: { projectId: id } })
    await this.prisma.projectKnowledgeBase.deleteMany({ where: { projectId: id } })
    await this.prisma.projectPrompt.deleteMany({ where: { projectId: id } })
    await this.prisma.projectModel.deleteMany({ where: { projectId: id } })
    await this.prisma.projectClass.deleteMany({ where: { projectId: id } })
    await this.prisma.projectStudent.deleteMany({ where: { projectId: id } })
    await this.prisma.projectTeacher.deleteMany({ where: { projectId: id } })

    // 5. 硬删除项目本身
    await this.prisma.project.delete({ where: { id } })

    this.logger.log(`教学项目已强制删除: id=${id} name=${project.name}`)
    return { message: '教学项目及所有关联数据已强制删除' }
  }

  /**
   * 教师工作台 - 统计概览
   * 返回准确的学生、班级、课程、知识库数量
   */
  async getDashboardStats() {
    const [studentCount, classCount, courseCount, kbCount] = await Promise.all([
      // 学生数：有 studentProfile 的用户
      this.prisma.studentProfile.count(),
      // 班级数
      this.prisma.class.count({ where: { status: 1 } }),
      // 课程数（排除已归档）
      this.prisma.course.count({ where: { status: { not: 2 } } }),
      // 知识库数
      this.prisma.knowledgeBase.count(),
    ])

    return {
      students: studentCount,
      classes: classCount,
      courses: courseCount,
      knowledgeBases: kbCount,
    }
  }

  async batchRemove(ids: number[]) {
    const results: { id: number; name: string; success: boolean; reason?: string }[] = []
    for (const id of ids) {
      const project = await this.prisma.project.findUnique({ where: { id }, select: { id: true, name: true } })
      if (!project) { results.push({ id, name: '未知', success: false, reason: '项目不存在' }); continue }

      const studentCount = await this.prisma.projectStudent.count({ where: { projectId: id, status: 1 } })
      if (studentCount > 0) { results.push({ id, name: project.name, success: false, reason: '已有学生学习数据' }); continue }

      try {
        await this.prisma.project.update({ where: { id }, data: { status: 3 } })
        results.push({ id, name: project.name, success: true })
        this.logger.log(`批量删除教学项目(软删除): id=${id} name=${project.name}`)
      } catch (e: any) {
        results.push({ id, name: project.name, success: false, reason: e.message })
      }
    }
    const succeeded = results.filter(r => r.success).length
    const failed = results.filter(r => !r.success)
    return { message: `成功删除 ${succeeded} 项${failed.length > 0 ? `，${failed.length} 项因已有学习数据未删除` : ''}`, succeeded, failed, results }
  }

  // ─── Course Binding ───

  async getBoundCourses(projectId: number) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new NotFoundException('教学项目不存在')

    const rows = await this.prisma.projectCourse.findMany({
      where: { projectId },
      include: {
        course: {
          include: {
            grade: { select: { name: true } },
            subject: { select: { name: true } },
            _count: { select: { chapters: { where: { type: 'lesson' } } } },
          },
        },
      },
      orderBy: { sortOrder: 'asc' },
    })

    return rows.map(r => ({
      courseId: r.courseId,
      courseName: r.course.name,
      gradeName: r.course.grade?.name || null,
      subjectName: r.course.subject?.name || null,
      lessonCount: r.course._count.chapters,
      sortOrder: r.sortOrder,
      boundAt: r.createdAt,
    }))
  }

  async bindCourses(projectId: number, dto: BindCoursesDto) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new NotFoundException('教学项目不存在')

    const courses = await this.prisma.course.findMany({
      where: { id: { in: dto.courseIds }, status: 1 },
    })
    const validIds = new Set(courses.map(c => c.id))
    const invalidIds = dto.courseIds.filter(id => !validIds.has(id))
    if (invalidIds.length > 0) {
      throw new BadRequestException(`以下课程不存在或未发布: ${invalidIds.join(', ')}`)
    }

    let bound = 0
    for (const courseId of dto.courseIds) {
      const existing = await this.prisma.projectCourse.findUnique({
        where: { projectId_courseId: { projectId, courseId } },
      })
      if (existing) continue
      await this.prisma.projectCourse.create({
        data: { projectId, courseId },
      })
      bound++
    }
    return { message: `成功绑定 ${bound} 门课程`, bound }
  }

  async unbindCourse(projectId: number, courseId: number) {
    const pc = await this.prisma.projectCourse.findUnique({
      where: { projectId_courseId: { projectId, courseId } },
    })
    if (!pc) throw new NotFoundException('该课程未绑定到此教学项目')
    await this.prisma.projectCourse.delete({ where: { id: pc.id } })
    return { message: '课程已解绑' }
  }

  // ─── Class Binding ───

  async getBoundClasses(projectId: number) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new NotFoundException('教学项目不存在')

    const rows = await this.prisma.projectClass.findMany({
      where: { projectId, status: 1 },
      include: {
        class: {
          include: {
            grade: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    // 按项目年级过滤（只展示同年级班级）
    const filtered = project.gradeId
      ? rows.filter(r => r.class.gradeId === project.gradeId)
      : rows

    // 从 StudentProfile 按 gradeId 统计学生数（class_students 表可能无数据）
    const gradeIds = [...new Set(filtered.map(r => r.class.gradeId).filter(Boolean))] as number[]
    const studentCounts: Record<number, number> = {}
    if (gradeIds.length > 0) {
      const groups = await this.prisma.studentProfile.groupBy({
        by: ['gradeId'],
        where: { gradeId: { in: gradeIds } },
        _count: true,
      })
      for (const g of groups) {
        if (g.gradeId) studentCounts[g.gradeId] = g._count
      }
    }

    return filtered.map(r => ({
      classId: r.class.id,
      className: r.class.name,
      gradeName: r.class.grade?.name || null,
      studentCount: r.class.gradeId ? (studentCounts[r.class.gradeId] || 0) : 0,
      boundAt: r.createdAt,
    }))
  }

  async bindClasses(projectId: number, dto: BindProjectClassesDto) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new NotFoundException('教学项目不存在')

    // 校验班级年级与项目年级一致（只允许同年级绑定）
    if (project.gradeId && dto.classIds.length > 0) {
      const classes = await this.prisma.class.findMany({
        where: { id: { in: dto.classIds } },
        select: { id: true, gradeId: true },
      })
      const validIds = new Set(classes.filter(c => c.gradeId === project.gradeId).map(c => c.id))
      const skipped = dto.classIds.filter(id => !validIds.has(id))
      if (skipped.length > 0) {
        this.logger.warn(`跳过非当前年级班级: ${skipped.join(',')}`)
      }
      dto.classIds = dto.classIds.filter(id => validIds.has(id))
    }

    let bound = 0
    for (const classId of dto.classIds) {
      const existing = await this.prisma.projectClass.findUnique({
        where: { projectId_classId: { projectId, classId } },
      })
      if (existing) {
        if (existing.status === 0) {
          await this.prisma.projectClass.update({ where: { id: existing.id }, data: { status: 1 } })
          bound++
        }
        continue
      }
      await this.prisma.projectClass.create({
        data: { projectId, classId, status: 1 },
      })
      bound++
    }
    return { message: `成功分配 ${bound} 个班级`, bound }
  }

  async unbindClass(projectId: number, classId: number) {
    const pc = await this.prisma.projectClass.findUnique({
      where: { projectId_classId: { projectId, classId } },
    })
    if (!pc) throw new NotFoundException('该班级未分配到此教学项目')
    await this.prisma.projectClass.update({ where: { id: pc.id }, data: { status: 0 } })
    return { message: '班级已撤销' }
  }

  // ─── Teacher Binding ───

  async getBoundTeachers(projectId: number) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new NotFoundException('教学项目不存在')

    const rows = await this.prisma.projectTeacher.findMany({
      where: { projectId },
      include: {
        teacher: { select: { id: true, name: true, username: true } },
      },
      orderBy: { assignedAt: 'desc' },
    })

    return rows.map(r => ({
      teacherId: r.teacherId,
      teacherName: r.teacher.name,
      username: r.teacher.username,
      role: r.role,
      assignedAt: r.assignedAt,
    }))
  }

  async bindTeachers(projectId: number, dto: any) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new NotFoundException('教学项目不存在')

    const role = dto.role || 'editor'
    if (!['head_teacher', 'editor', 'assistant'].includes(role)) {
      throw new BadRequestException('教师角色无效，只能是 head_teacher / editor / assistant')
    }

    // 验证教师用户是否存在且具有教师角色
    const users = await this.prisma.user.findMany({
      where: {
        id: { in: dto.teacherIds },
        roles: { some: { role: { name: { in: ['teacher', 'admin_super', 'admin_authorized', 'admin_regular'] } } } },
      },
      select: { id: true },
    })
    const validIds = new Set(users.map(u => u.id))

    let bound = 0
    for (const teacherId of dto.teacherIds) {
      if (!validIds.has(teacherId)) continue
      const existing = await this.prisma.projectTeacher.findUnique({
        where: { projectId_teacherId: { projectId, teacherId } },
      })
      if (existing) {
        if (existing.role !== role) {
          await this.prisma.projectTeacher.update({
            where: { id: existing.id },
            data: { role },
          })
          bound++
        }
        continue
      }
      await this.prisma.projectTeacher.create({
        data: { projectId, teacherId, role, assignedById: project.createdById },
      })
      bound++
    }
    return { message: `成功分配 ${bound} 位教师`, bound }
  }

  async unbindTeacher(projectId: number, teacherId: number) {
    const pt = await this.prisma.projectTeacher.findUnique({
      where: { projectId_teacherId: { projectId, teacherId } },
    })
    if (!pt) throw new NotFoundException('该教师未分配到此教学项目')
    await this.prisma.projectTeacher.delete({ where: { id: pt.id } })
    return { message: '教师已移除' }
  }

  // ─── Grade Info (Multi-Grade) ───

  async getGradeInfo(projectId: number) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true, gradeId: true },
    })
    if (!project) throw new NotFoundException('教学项目不存在')

    // 查询该项目的所有 ProjectStudent
    const allPs = await this.prisma.projectStudent.findMany({
      where: { projectId },
      select: { studentId: true, status: true },
    })
    const activeStudentIds = allPs.filter(p => p.status === 1).map(p => p.studentId)
    const inactiveStudentIds = allPs.filter(p => p.status === 0).map(p => p.studentId)

    // 获取已关联学生的年级信息
    const relatedProfiles = await this.prisma.studentProfile.findMany({
      where: { userId: { in: [...new Set([...activeStudentIds, ...inactiveStudentIds])] } },
      include: { grade: { select: { id: true, name: true } } },
    })

    // 收集所有涉及的 gradeId
    const allGradeIds = new Set<number>()
    for (const sp of relatedProfiles) {
      if (sp.gradeId) allGradeIds.add(sp.gradeId)
    }
    // 如果项目有 gradeId 但还没有学生关联，也加上
    if (project.gradeId && !allGradeIds.has(project.gradeId)) {
      allGradeIds.add(project.gradeId)
    }

    // 获取每个年级的 StudentProfile 总数（真实的班级人数）
    const gradeTotalCounts: Record<number, number> = {}
    if (allGradeIds.size > 0) {
      const counts = await this.prisma.studentProfile.groupBy({
        by: ['gradeId'],
        where: { gradeId: { in: [...allGradeIds] as number[] } },
        _count: true,
      })
      for (const c of counts) {
        if (c.gradeId) gradeTotalCounts[c.gradeId] = c._count
      }
    }

    // 构建年级信息
    const gradeMap = new Map<number, any>()
    for (const sp of relatedProfiles) {
      if (!sp.gradeId || !sp.grade) continue
      let entry = gradeMap.get(sp.gradeId)
      if (!entry) {
        entry = {
          gradeId: sp.gradeId,
          gradeName: sp.grade.name,
          studentCount: 0,
          inactiveCount: 0,
          totalCount: 0,
          availableCount: gradeTotalCounts[sp.gradeId] || 0,
          status: 1,
        }
        gradeMap.set(sp.gradeId, entry)
      }
      if (activeStudentIds.includes(sp.userId)) entry.studentCount++
      if (inactiveStudentIds.includes(sp.userId)) entry.inactiveCount++
      entry.totalCount++
    }

    // 补充有 gradeId 但无 ProjectStudent 的年级
    if (project.gradeId && !gradeMap.has(project.gradeId)) {
      const grade = await this.prisma.grade.findUnique({ where: { id: project.gradeId }, select: { id: true, name: true } })
      if (grade) {
        gradeMap.set(grade.id, {
          gradeId: grade.id,
          gradeName: grade.name,
          studentCount: 0,
          inactiveCount: 0,
          totalCount: 0,
          availableCount: gradeTotalCounts[grade.id] || 0,
          status: 1,
        })
      }
    }

    const grades = [...gradeMap.values()]
    return {
      grades,
      totalStudents: grades.reduce((s, g) => s + g.studentCount, 0),
    }
  }

  async toggleProjectStudentsStatus(projectId: number, targetStatus: number, userId: number, gradeId?: number) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new BadRequestException('教学项目不存在')
    if (![0, 1].includes(targetStatus)) throw new BadRequestException('状态值无效（0=撤销 1=恢复）')

    let affectedStudentIds: number[] = []

    if (gradeId) {
      // 按指定年级操作
      const profiles = await this.prisma.studentProfile.findMany({
        where: { gradeId },
        select: { userId: true },
      })
      affectedStudentIds = profiles.map(p => p.userId)
    } else {
      // 操作所有学生
      const allPs = await this.prisma.projectStudent.findMany({
        where: { projectId },
        select: { studentId: true },
      })
      affectedStudentIds = [...new Set(allPs.map(p => p.studentId))]
    }

    let updated = 0
    if (targetStatus === 1) {
      // 恢复：将 status=0 改为 1，补齐缺少的
      const existing = await this.prisma.projectStudent.findMany({
        where: { projectId, studentId: { in: affectedStudentIds } },
        select: { studentId: true, status: true },
      })
      const existingMap = new Map(existing.map(e => [e.studentId, e.status]))
      for (const sid of affectedStudentIds) {
        const currentStatus = existingMap.get(sid)
        if (currentStatus === 0) {
          await this.prisma.projectStudent.update({
            where: { projectId_studentId: { projectId, studentId: sid } },
            data: { status: 1 },
          })
          updated++
        } else if (currentStatus === undefined) {
          await this.prisma.projectStudent.create({
            data: { projectId, studentId: sid, status: 1, assignedById: userId },
          })
          updated++
        }
      }
    } else {
      // 撤销：将 status=1 改为 0
      for (const sid of affectedStudentIds) {
        try {
          const existing = await this.prisma.projectStudent.findUnique({
            where: { projectId_studentId: { projectId, studentId: sid } },
          })
          if (existing && existing.status === 1) {
            await this.prisma.projectStudent.update({
              where: { id: existing.id },
              data: { status: 0 },
            })
            updated++
          }
        } catch (e: any) {
          this.logger.warn(`撤销学生 ${sid} 失败: ${e.message}`)
        }
      }
    }

    const action = targetStatus === 1 ? '恢复' : '撤销'
    this.logger.log(`教学项目 ${projectId} 年级${gradeId||'全部'}已${action}，影响 ${updated} 条学生记录`)
    return { message: `已${action}，影响 ${updated} 名学生`, updated, status: targetStatus }
  }

  // ─── Update published grades ───

  async updateProjectGrades(projectId: number, gradeIds: number[], userId: number) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new BadRequestException('教学项目不存在')

    // 获取当前所有有 ProjectStudent 的年级
    const allPs = await this.prisma.projectStudent.findMany({
      where: { projectId },
      select: { studentId: true, status: true },
    })
    const activeIds = allPs.filter(p => p.status === 1).map(p => p.studentId)
    const allStudentIds = allPs.map(p => p.studentId)

    const profiles = await this.prisma.studentProfile.findMany({
      where: { userId: { in: allStudentIds.length > 0 ? allStudentIds : undefined } },
      select: { userId: true, gradeId: true },
    })
    const currentGradeIds = [...new Set(profiles.map(p => p.gradeId).filter(Boolean))] as number[]

    // 需要新增的年级
    const addGrades = gradeIds.filter(gid => !currentGradeIds.includes(gid))
    // 需要移除的年级
    const removeGrades = currentGradeIds.filter(gid => !gradeIds.includes(gid))

    let added = 0
    let removed = 0

    // 移除年级
    if (removeGrades.length > 0) {
      const removeProfiles = await this.prisma.studentProfile.findMany({
        where: { gradeId: { in: removeGrades } },
        select: { userId: true },
      })
      const removeUserIds = removeProfiles.map(p => p.userId)
      for (const uid of removeUserIds) {
        const existing = await this.prisma.projectStudent.findUnique({
          where: { projectId_studentId: { projectId, studentId: uid } },
        })
        if (existing && existing.status === 1) {
          await this.prisma.projectStudent.update({ where: { id: existing.id }, data: { status: 0 } })
          removed++
        }
      }
    }

    // 新增年级
    if (addGrades.length > 0) {
      const addProfiles = await this.prisma.studentProfile.findMany({
        where: { gradeId: { in: addGrades } },
        select: { userId: true },
      })
      for (const p of addProfiles) {
        const existing = await this.prisma.projectStudent.findUnique({
          where: { projectId_studentId: { projectId, studentId: p.userId } },
        })
        if (existing) {
          if (existing.status === 0) {
            await this.prisma.projectStudent.update({ where: { id: existing.id }, data: { status: 1 } })
            added++
          }
        } else {
          await this.prisma.projectStudent.create({
            data: { projectId, studentId: p.userId, status: 1, assignedById: userId },
          })
          added++
        }
      }
    }

    return { message: `已更新发布年级：新增 ${added} 人，移除 ${removed} 人`, added, removed }
  }
}
