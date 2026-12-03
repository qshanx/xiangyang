import { Injectable, Inject, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { CreateClassDto, UpdateClassDto, AddStudentsDto, BindProjectDto, BindClassTeacherDto } from './dto/class.dto'

const classWriteSelect = {
  id: true, name: true, gradeId: true, schoolYear: true, description: true, status: true,
  createdAt: true, updatedAt: true, teachingOwnerId: true,
} satisfies Prisma.ClassSelect

const classSchoolSelect = { school: { select: { id: true, name: true, code: true, status: true } } } satisfies Prisma.ClassSelect

function administrativeClassWhere(id: number) {
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) throw new NotFoundException('班级不存在')
  return { id, teachingOwnerId: null }
}

@Injectable()
export class ClassesService {
  private readonly logger = new Logger(ClassesService.name)
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async findAll(query: { page?: number; pageSize?: number; keyword?: string; gradeId?: number; status?: string }) {
    const page = query.page || 1
    const pageSize = query.pageSize || 20
    const where: Prisma.ClassWhereInput = { teachingOwnerId: null }
    if (query.keyword) where.name = { contains: query.keyword }
    if (query.gradeId) where.gradeId = query.gradeId
    if (query.status === 'active') where.status = 1
    else if (query.status === 'inactive') where.status = 0

    const [list, total] = await Promise.all([
      this.prisma.class.findMany({
        where,
        include: {
          grade: { select: { id: true, name: true } },
          _count: { select: { students: { where: { status: 1 } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.class.count({ where }),
    ])

    const mapped = list.map(c => ({
      id: c.id,
      name: c.name,
      gradeId: c.gradeId,
      gradeName: c.grade?.name || null,
      schoolYear: c.schoolYear,
      description: c.description,
      status: c.status,
      studentCount: c._count.students,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }))

    return { list: mapped, total, page, pageSize }
  }

  async findOne(id: number) {
    const cls = await this.prisma.class.findUnique({
      where: { id, teachingOwnerId: null },
      include: {
        grade: { select: { id: true, name: true } },
        students: {
          where: { status: 1 },
          include: {
            student: { select: { id: true, name: true, username: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    })
    if (!cls) throw new NotFoundException('班级不存在')

    return {
      id: cls.id,
      name: cls.name,
      gradeId: cls.gradeId,
      gradeName: cls.grade?.name || null,
      schoolYear: cls.schoolYear,
      description: cls.description,
      status: cls.status,
      studentCount: cls.students.length,
      students: cls.students.map(s => ({
        id: s.student.id,
        name: s.student.name,
        username: s.student.username,
        joinedAt: s.createdAt,
      })),
      createdAt: cls.createdAt,
      updatedAt: cls.updatedAt,
    }
  }

  async create(dto: CreateClassDto) {
    const dup = await this.prisma.class.findFirst({ where: { name: dto.name, gradeId: dto.gradeId, teachingOwnerId: null } })
    if (dup) throw new BadRequestException('同年级下已存在同名班级')
    const cls = await this.prisma.class.create({
      data: {
        name: dto.name,
        gradeId: dto.gradeId,
        schoolYear: dto.schoolYear || null,
        description: dto.description || null,
        status: dto.status ?? 1,
      },
      select: classWriteSelect,
    })
    this.logger.log(`班级已创建: id=${cls.id} name=${cls.name}`)
    return cls
  }

  async update(id: number, dto: UpdateClassDto) {
    const cls = await this.prisma.class.findUnique({ where: { id, teachingOwnerId: null } })
    if (!cls) throw new NotFoundException('班级不存在')
    if (dto.name && dto.name !== cls.name) {
      const dup = await this.prisma.class.findFirst({
        where: { name: dto.name, gradeId: dto.gradeId || cls.gradeId, teachingOwnerId: null, id: { not: id } },
      })
      if (dup) throw new BadRequestException('同年级下已存在同名班级')
    }
    return this.prisma.class.update({ where: { id, teachingOwnerId: null }, data: dto, select: classWriteSelect })
  }

  async getSchool(id: number) {
    const cls = await this.prisma.class.findUnique({ where: administrativeClassWhere(id), select: classSchoolSelect })
    if (!cls) throw new NotFoundException('班级不存在')
    return cls
  }

  async setSchool(id: number, schoolId: number | null) {
    const where = administrativeClassWhere(id)
    return this.prisma.$transaction(async tx => {
      const [cls] = await tx.$queryRaw<{ schoolId: number | null }[]>`
        SELECT school_id AS "schoolId"
        FROM public.classes
        WHERE id = ${id} AND teaching_owner_id IS NULL
        FOR UPDATE
      `
      if (!cls) throw new NotFoundException('班级不存在')
      if (cls.schoolId === schoolId) {
        return tx.class.findUniqueOrThrow({ where, select: classSchoolSelect })
      }
      if (schoolId !== null) {
        const [school] = await tx.$queryRaw<{ id: number }[]>`
          SELECT id FROM public.schools WHERE id = ${schoolId} AND status = 1 FOR SHARE
        `
        if (!school) throw new BadRequestException('请选择启用的学校')
      }
      return tx.class.update({ where, data: { schoolId }, select: classSchoolSelect })
    })
  }

  async remove(id: number) {
    const cls = await this.prisma.class.findUnique({ where: { id, teachingOwnerId: null } })
    if (!cls) throw new NotFoundException('班级不存在')
    if (cls.status === 0) throw new BadRequestException('该班级已禁用')
    await this.prisma.class.update({ where: { id, teachingOwnerId: null }, data: { status: 0 } })
    return { message: '班级已禁用' }
  }

  // ─── Students ───

  async addStudents(classId: number, dto: AddStudentsDto) {
    const cls = await this.prisma.class.findUnique({ where: { id: classId, teachingOwnerId: null } })
    if (!cls) throw new NotFoundException('班级不存在')

    // 验证学生角色
    const users = await this.prisma.user.findMany({
      where: { id: { in: dto.studentIds } },
      include: { roles: { include: { role: { select: { name: true } } } } },
    })
    const studentMap = new Map(users.map(u => [u.id, u]))
    const invalidIds = dto.studentIds.filter(id => {
      const u = studentMap.get(id)
      return !u || !u.roles.some(r => r.role.name === 'student')
    })
    if (invalidIds.length > 0) throw new BadRequestException(`以下用户不是学生角色: ${invalidIds.join(', ')}`)

    let added = 0
    for (const studentId of dto.studentIds) {
      const existing = await this.prisma.classStudent.findUnique({
        where: { classId_studentId: { classId, studentId } },
      })
      if (existing) {
        if (existing.status === 0) {
          await this.prisma.classStudent.update({
            where: { id: existing.id },
            data: { status: 1 },
          })
          added++
        }
        continue
      }
      await this.prisma.classStudent.create({
        data: { classId, studentId, status: 1 },
      })
      added++
    }
    return { message: `成功添加 ${added} 名学生`, added }
  }

  async removeStudent(classId: number, studentId: number) {
    const cs = await this.prisma.classStudent.findUnique({
      where: { classId_studentId: { classId, studentId }, class: { teachingOwnerId: null } },
    })
    if (!cs) throw new NotFoundException('该学生不在班级中')
    if (cs.status === 0) throw new BadRequestException('该学生已不在班级')
    await this.prisma.classStudent.update({
      where: { id: cs.id },
      data: { status: 0 },
    })
    return { message: '学生已从班级移除' }
  }

  // ─── Teachers ───

  async getBoundTeachers(classId: number) {
    const cls = await this.prisma.class.findUnique({ where: { id: classId, teachingOwnerId: null }, select: { id: true } })
    if (!cls) throw new NotFoundException('班级不存在')
    const teachers = await this.prisma.classTeacher.findMany({
      where: { classId },
      select: {
        teacherId: true,
        role: true,
        subjectId: true,
        createdAt: true,
        teacher: { select: { name: true, username: true } },
        subject: { select: { name: true } },
      },
      orderBy: [{ role: 'asc' }, { teacherId: 'asc' }],
    })
    return teachers.map(item => ({
      teacherId: item.teacherId,
      displayName: item.teacher.name?.trim() || item.teacher.username,
      username: item.teacher.username,
      role: item.role,
      subjectId: item.subjectId,
      subjectName: item.subject?.name || null,
      assignedAt: item.createdAt,
    }))
  }

  async getTeacherCandidates(classId: number) {
    const cls = await this.prisma.class.findUnique({ where: { id: classId, teachingOwnerId: null }, select: { id: true } })
    if (!cls) throw new NotFoundException('班级不存在')
    const teachers = await this.prisma.user.findMany({
      where: { status: 1, roles: { some: { role: { name: 'teacher' } } } },
      select: { id: true, name: true, username: true },
      orderBy: { id: 'asc' },
    })
    const subjects = await this.prisma.subject.findMany({
      where: { isActive: 1 },
      select: { id: true, name: true },
      orderBy: { id: 'asc' },
    })
    return {
      teachers: teachers.map(item => ({ id: item.id, displayName: item.name?.trim() || item.username, username: item.username })),
      subjects,
    }
  }

  async bindTeacher(classId: number, dto: BindClassTeacherDto) {
    const cls = await this.prisma.class.findUnique({ where: { id: classId, teachingOwnerId: null }, select: { id: true, status: true } })
    if (!cls) throw new NotFoundException('班级不存在')
    if (cls.status !== 1) throw new BadRequestException('班级已禁用，不能分配教师')
    const teacher = await this.prisma.user.findFirst({
      where: { id: dto.teacherId, status: 1, roles: { some: { role: { name: 'teacher' } } } },
      select: { id: true },
    })
    if (!teacher) throw new BadRequestException('请选择启用的教师账号')
    const subjectId = dto.role === 'subject' ? dto.subjectId : undefined
    if (dto.role === 'subject' && !Number.isSafeInteger(subjectId)) throw new BadRequestException('任课老师必须选择学科')
    if (subjectId !== undefined) {
      const subject = await this.prisma.subject.findFirst({ where: { id: subjectId, isActive: 1 }, select: { id: true } })
      if (!subject) throw new BadRequestException('学科不存在或已停用')
    }
    const assigned = await this.prisma.classTeacher.upsert({
      where: { classId_teacherId: { classId, teacherId: teacher.id } },
      update: { role: dto.role, subjectId: subjectId ?? null },
      create: { classId, teacherId: teacher.id, role: dto.role, subjectId: subjectId ?? null },
      select: { teacherId: true, role: true, subjectId: true },
    })
    return { message: '教师已分配', ...assigned }
  }

  async unbindTeacher(classId: number, teacherId: number) {
    const entry = await this.prisma.classTeacher.findUnique({ where: { classId_teacherId: { classId, teacherId }, class: { teachingOwnerId: null } }, select: { id: true } })
    if (!entry) throw new NotFoundException('该教师未分配到此班级')
    await this.prisma.classTeacher.delete({ where: { id: entry.id } })
    return { message: '教师已移除' }
  }

  // ─── Project Binding (教学方案) ───

  async getBoundProjects(classId: number) {
    const cls = await this.prisma.class.findUnique({ where: { id: classId, teachingOwnerId: null } })
    if (!cls) throw new NotFoundException('班级不存在')

    const rows = await this.prisma.projectClass.findMany({
      where: { classId, status: 1 },
      include: {
        project: {
          include: {
            grade: { select: { name: true } },
            subject: { select: { name: true } },
            _count: {
              select: {
                courses: true,
                knowledgeBases: true,
                prompts: true,
                models: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return rows.map(r => ({
      projectId: r.project.id,
      projectName: r.project.name,
      gradeName: r.project.grade?.name || null,
      subjectName: r.project.subject?.name || null,
      status: r.project.status,
      courseCount: r.project._count.courses,
      knowledgeBaseCount: r.project._count.knowledgeBases,
      promptCount: r.project._count.prompts,
      modelCount: r.project._count.models,
      boundAt: r.createdAt,
    }))
  }

  async bindProject(classId: number, dto: BindProjectDto) {
    const cls = await this.prisma.class.findUnique({ where: { id: classId, teachingOwnerId: null } })
    if (!cls) throw new NotFoundException('班级不存在')

    // 只允许绑定已发布的教学方案
    const project = await this.prisma.project.findUnique({ where: { id: dto.projectId } })
    if (!project) throw new NotFoundException('教学方案不存在')
    if (project.status !== 1) throw new BadRequestException('只能绑定已发布的教学方案')

    const existing = await this.prisma.projectClass.findUnique({
      where: { projectId_classId: { projectId: dto.projectId, classId } },
    })
    if (existing) {
      if (existing.status === 1) throw new BadRequestException('该教学方案已绑定到此班级')
      // 恢复已撤销的绑定
      await this.prisma.projectClass.update({
        where: { id: existing.id },
        data: { status: 1 },
      })
      return { message: '教学方案绑定已恢复' }
    }

    await this.prisma.projectClass.create({
      data: { classId, projectId: dto.projectId, status: 1 },
    })
    return { message: '教学方案绑定成功' }
  }

  async unbindProject(classId: number, projectId: number) {
    const pc = await this.prisma.projectClass.findUnique({
      where: { projectId_classId: { projectId, classId }, class: { teachingOwnerId: null } },
    })
    if (!pc) throw new NotFoundException('该教学方案未绑定到此班级')
    if (pc.status === 0) throw new BadRequestException('该教学方案已解绑')

    await this.prisma.projectClass.update({
      where: { id: pc.id },
      data: { status: 0 },
    })
    return { message: '教学方案已解绑' }
  }
}
