import { Injectable, Inject, NotFoundException, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateCourseGenPromptDto, UpdateCourseGenPromptDto } from './dto/course-gen-prompt.dto'

@Injectable()
export class CourseGenPromptsService {
  private readonly logger = new Logger(CourseGenPromptsService.name)
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async findAll(query: { category?: string; templateType?: string; isActive?: string; page?: number; pageSize?: number }) {
    const page = query.page || 1
    const pageSize = query.pageSize || 50
    const where: any = {}
    if (query.category) where.category = query.category
    if (query.templateType) where.templateType = query.templateType
    if (query.isActive === '1') where.isActive = 1
    else if (query.isActive === '0') where.isActive = 0

    const [list, total] = await Promise.all([
      this.prisma.courseGenerationPrompt.findMany({
        where, orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }],
        skip: (page - 1) * pageSize, take: pageSize,
      }),
      this.prisma.courseGenerationPrompt.count({ where }),
    ])
    return { list, total, page, pageSize }
  }

  async findOne(id: number) {
    const p = await this.prisma.courseGenerationPrompt.findUnique({ where: { id } })
    if (!p) throw new NotFoundException('课程生成 Prompt 模板不存在')
    return p
  }

  async create(dto: CreateCourseGenPromptDto) {
    return this.prisma.courseGenerationPrompt.create({ data: dto as any })
  }

  async update(id: number, dto: UpdateCourseGenPromptDto) {
    const p = await this.prisma.courseGenerationPrompt.findUnique({ where: { id } })
    if (!p) throw new NotFoundException('课程生成 Prompt 模板不存在')
    return this.prisma.courseGenerationPrompt.update({ where: { id }, data: dto as any })
  }

  async remove(id: number) {
    const p = await this.prisma.courseGenerationPrompt.findUnique({ where: { id } })
    if (!p) throw new NotFoundException('课程生成 Prompt 模板不存在')
    // 检查是否被课程引用
    const refCount = await this.prisma.course.count({
      where: { OR: [{ courseTypePromptId: id }, { subjectPromptId: id }, { outputFormatPromptId: id }] },
    })
    if (refCount > 0) throw new NotFoundException(`该模板正被 ${refCount} 个课程引用，无法删除`)
    await this.prisma.courseGenerationPrompt.delete({ where: { id } })
    return { message: '已删除' }
  }

  // ═══ 匹配引擎 ═══

  /**
   * 根据课程类型、学科、年级自动匹配 Prompt 模板
   */
  async matchPrompts(dto: { templateType: string; subjectId: number; gradeId: number }) {
    // 1. 确定学段
    const grade = await this.prisma.grade.findUnique({ where: { id: dto.gradeId } })
    const gradeStage = this.determineGradeStage(grade?.code || '')

    // 2. 查询课程类型 Prompt
    const courseTypePrompt = await this.prisma.courseGenerationPrompt.findFirst({
      where: {
        category: 'course_type',
        templateType: dto.templateType,
        isActive: 1,
      },
      orderBy: { version: 'desc' },
    })

    // 3. 查询学科规则 Prompt（优先匹配学段，其次通用）
    const subjectPrompt = await this.prisma.courseGenerationPrompt.findFirst({
      where: {
        category: 'subject_rule',
        subjectId: dto.subjectId,
        isActive: 1,
      },
      orderBy: [{ gradeStage: 'desc' }, { version: 'desc' }],
    })

    // 4. 查询输出格式 Prompt
    const outputFormatPrompt = await this.prisma.courseGenerationPrompt.findFirst({
      where: { category: 'output_format', isActive: 1 },
      orderBy: { version: 'desc' },
    })

    return {
      courseTypePrompt,
      subjectPrompt,
      outputFormatPrompt,
      gradeStage,
      gradeName: grade?.name || '未知',
    }
  }

  private determineGradeStage(gradeCode: string): string {
    if (/grade_[1-4]/.test(gradeCode)) return 'primary'
    if (/grade_[5-9]/.test(gradeCode)) return 'middle'
    if (/grade_10/.test(gradeCode) || gradeCode.includes('high')) return 'high'
    return 'middle'
  }
}
