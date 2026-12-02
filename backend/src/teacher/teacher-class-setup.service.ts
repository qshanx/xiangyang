import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'

type CreateTeacherClassInput = { name: string; gradeId: number; schoolYear?: string }
type AddStudentsInput = { studentIds: number[] }

function manageableClasses(teacherId: number): Prisma.ClassWhereInput {
  return { status: 1, OR: [{ teachingOwnerId: teacherId }, { teachingOwnerId: null }] }
}

function requireDatabaseId(value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 2_147_483_647) {
    throw new BadRequestException('班级或学生编号无效')
  }
}

@Injectable()
export class TeacherClassSetupService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async listGrades() {
    return this.prisma.grade.findMany({
      where: { isActive: 1 },
      select: { id: true, name: true },
      orderBy: { sortOrder: 'asc' },
    })
  }

  async listClasses(teacherId: number) {
    const entries = await this.prisma.classTeacher.findMany({
      where: { teacherId, role: 'head_teacher', class: manageableClasses(teacherId) },
      select: {
        class: {
          select: {
            id: true,
            name: true,
            schoolYear: true,
            teachingOwnerId: true,
            grade: { select: { name: true } },
            students: {
              where: { status: 1, student: { status: 1, roles: { some: { role: { name: 'student' } } } } },
              select: { student: { select: { id: true, name: true, username: true } } },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    return entries.map(({ class: item }) => ({
      id: item.id,
      name: item.name,
      gradeName: item.grade.name,
      schoolYear: item.schoolYear,
      ...(item.teachingOwnerId === teacherId ? { canRemove: true } : {}),
      students: item.students.map(({ student }) => ({ id: student.id, name: student.name, username: student.username })),
    }))
  }

  async createClass(teacherId: number, input: CreateTeacherClassInput) {
    const name = input.name.trim()
    if (!name) throw new BadRequestException('班级名称不能为空')
    try {
      return await this.prisma.$transaction(async tx => {
        const teacher = await tx.user.findFirst({
          where: { id: teacherId, status: 1, roles: { some: { role: { name: 'teacher' } } } },
          select: { id: true },
        })
        if (!teacher) throw new ForbiddenException('当前教师账号不可用')
        const grade = await tx.grade.findFirst({
          where: { id: input.gradeId, isActive: 1 },
          select: { id: true, name: true },
        })
        if (!grade) throw new BadRequestException('请选择启用的年级')
        const created = await tx.class.create({
          data: {
            name,
            gradeId: grade.id,
            teachingOwnerId: teacher.id,
            schoolYear: input.schoolYear?.trim() || null,
            status: 1,
          },
          select: { id: true, name: true },
        })
        await tx.classTeacher.create({ data: { classId: created.id, teacherId, role: 'head_teacher' } })
        return { id: created.id, name: created.name, gradeName: grade.name, studentCount: 0 }
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException('同年级下已存在同名班级')
      }
      throw error
    }
  }

  async searchStudents(keyword: string) {
    const query = keyword.trim()
    if (!query) return []
    const users = await this.prisma.user.findMany({
      where: {
        status: 1,
        roles: { some: { role: { name: 'student' } } },
        OR: [{ name: { contains: query } }, { username: { contains: query } }],
      },
      select: { id: true, name: true, username: true },
      orderBy: { id: 'asc' },
      take: 50,
    })
    return users.map(user => ({ id: user.id, name: user.name, username: user.username }))
  }

  async addStudents(teacherId: number, classId: number, input: AddStudentsInput) {
    requireDatabaseId(classId)
    const ids = [...new Set(input.studentIds)].sort((left, right) => left - right)
    if (ids.length === 0) throw new BadRequestException('请选择学生')
    return this.prisma.$transaction(async tx => {
      await this.lockClassMembership(tx, classId)
      const owner = await tx.classTeacher.findFirst({
        where: {
          classId,
          teacherId,
          role: 'head_teacher',
          class: manageableClasses(teacherId),
          teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } },
        },
        select: { id: true },
      })
      if (!owner) throw new ForbiddenException('只能管理自己负责且启用的班级')
      const studentCount = await tx.user.count({
        where: { id: { in: ids }, status: 1, roles: { some: { role: { name: 'student' } } } },
      })
      if (studentCount !== ids.length) throw new BadRequestException('请选择启用的学生账号')

      const created = await tx.classStudent.createMany({
        data: ids.map(studentId => ({ classId, studentId, status: 1 })),
        skipDuplicates: true,
      })
      const reactivated = await tx.classStudent.updateMany({
        where: { classId, studentId: { in: ids }, status: 0 },
        data: { status: 1 },
      })
      return { added: created.count + reactivated.count }
    })
  }

  async listStudentClasses(studentId: number) {
    const classes = await this.prisma.class.findMany({
      where: {
        status: 1,
        teachingOwnerId: { not: null },
        students: { some: { studentId, status: 1 } },
      },
      select: {
        id: true,
        name: true,
        grade: { select: { name: true } },
        teachingOwner: { select: { name: true } },
      },
      orderBy: { id: 'asc' },
    })
    return classes.flatMap(({ id, name, grade, teachingOwner }) => teachingOwner
      ? [{ id, name, gradeName: grade.name, teacherName: teachingOwner.name }]
      : [])
  }

  async leaveStudentClass(studentId: number, classId: number) {
    requireDatabaseId(classId)
    return this.prisma.$transaction(async tx => {
      await this.lockClassMembership(tx, classId)
      const teachingClass = await tx.class.findFirst({
        where: { id: classId, status: 1, teachingOwnerId: { not: null } },
        select: { id: true },
      })
      if (!teachingClass) throw new NotFoundException('教学班成员关系不存在')
      return this.deactivateMember(tx, classId, studentId)
    })
  }

  async removeStudent(teacherId: number, classId: number, studentId: number) {
    requireDatabaseId(classId)
    requireDatabaseId(studentId)
    return this.prisma.$transaction(async tx => {
      await this.lockClassMembership(tx, classId)
      const owner = await tx.classTeacher.findFirst({
        where: {
          classId,
          teacherId,
          role: 'head_teacher',
          class: { status: 1, teachingOwnerId: teacherId },
          teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } },
        },
        select: { id: true },
      })
      if (!owner) throw new ForbiddenException('只能管理自己负责且启用的教学班')
      return this.deactivateMember(tx, classId, studentId)
    })
  }

  private async lockClassMembership(tx: Prisma.TransactionClient, classId: number) {
    // Publication takes the conflicting class lock before reading its recipient snapshot.
    await tx.$queryRaw`SELECT id FROM "public"."classes" WHERE id = ${classId} FOR SHARE`
  }

  private async deactivateMember(tx: Prisma.TransactionClient, classId: number, studentId: number) {
    const member = await tx.classStudent.findUnique({
      where: { classId_studentId: { classId, studentId } },
      select: { id: true },
    })
    if (!member) throw new NotFoundException('教学班成员关系不存在')

    await tx.classStudent.updateMany({
      where: { id: member.id, status: 1 },
      data: { status: 0 },
    })
    return { left: true as const }
  }
}
