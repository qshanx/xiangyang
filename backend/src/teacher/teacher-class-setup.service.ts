import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { randomBytes } from 'node:crypto'

type CreateTeacherClassInput = { name: string; gradeId: number; schoolYear?: string }
type AddStudentsInput = { studentIds: number[] }

function manageableClasses(teacherId: number): Prisma.ClassWhereInput {
  return { status: 1, OR: [{ teachingOwnerId: teacherId }, { teachingOwnerId: null }] }
}

const enabledTeacher = { status: 1, roles: { some: { role: { name: 'teacher' } } } } satisfies Prisma.UserWhereInput
const enabledStudent = { status: 1, roles: { some: { role: { name: 'student' } } } } satisfies Prisma.UserWhereInput

function normalizeInvitationCode(value: string): string {
  const code = value.replace(/[\s-]/gu, '').toUpperCase()
  if (!/^[0-9A-F]{20}$/u.test(code)) throw new NotFoundException('邀请码无效或已停用')
  return code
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
              where: { status: 1, student: enabledStudent },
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
      canInvite: item.teachingOwnerId === teacherId,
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
          where: { id: teacherId, ...enabledTeacher },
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
            teachingInviteCode: randomBytes(10).toString('hex').toUpperCase(),
            schoolYear: input.schoolYear?.trim() || null,
            status: 1,
          },
          select: { id: true, name: true },
        })
        await tx.classTeacher.create({ data: { classId: created.id, teacherId, role: 'head_teacher' } })
        return { id: created.id, name: created.name, gradeName: grade.name, studentCount: 0 }
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
        && !String(error.meta?.target).includes('teaching_invite_code')) {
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
        ...enabledStudent,
        OR: [{ name: { contains: query } }, { username: { contains: query } }],
      },
      select: { id: true, name: true, username: true },
      orderBy: { id: 'asc' },
      take: 50,
    })
    return users.map(user => ({ id: user.id, name: user.name, username: user.username }))
  }

  async readInvitation(teacherId: number, classId: number) {
    if (!Number.isInteger(classId) || classId < 1 || classId > 2_147_483_647) {
      throw new NotFoundException('当前教学班没有可用邀请码')
    }
    const item = await this.prisma.class.findFirst({
      where: {
        id: classId,
        status: 1,
        teachingOwnerId: teacherId,
        teachingOwner: { is: enabledTeacher },
        teachers: { some: { teacherId, role: 'head_teacher' } },
      },
      select: { teachingInviteCode: true },
    })
    if (!item?.teachingInviteCode) throw new NotFoundException('当前教学班没有可用邀请码')
    return { code: item.teachingInviteCode }
  }

  async previewInvitation(studentId: number, value: string) {
    return this.readJoinableInvitation(this.prisma, studentId, normalizeInvitationCode(value))
  }

  async joinByInvitation(studentId: number, value: string, classId: number) {
    const code = normalizeInvitationCode(value)
    return this.prisma.$transaction(async tx => {
      // Keep class state stable while allowing other joins and membership foreign-key checks.
      const [classRow] = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM "public"."classes" WHERE id = ${classId} AND teaching_invite_code = ${code} FOR SHARE
      `
      if (!classRow) throw new NotFoundException('邀请码无效或已停用')
      const invitation = await this.readJoinableInvitation(tx, studentId, code)
      await this.ensureActiveMembers(tx, invitation.classId, [studentId])
      return { ...invitation, joined: true }
    })
  }

  private async readJoinableInvitation(store: Prisma.TransactionClient, studentId: number, code: string) {
    const student = await store.user.findFirst({ where: { id: studentId, ...enabledStudent }, select: { id: true } })
    if (!student) throw new ForbiddenException('当前学生账号不可用')
    const item = await store.class.findFirst({
      where: {
        teachingInviteCode: code,
        teachingInvitePaused: false,
        status: 1,
        teachingOwnerId: { not: null },
        teachingOwner: { is: enabledTeacher },
      },
      select: {
        id: true,
        name: true,
        grade: { select: { name: true } },
        teachingOwner: { select: { id: true, name: true } },
        teachers: { where: { role: 'head_teacher' }, select: { teacherId: true } },
        students: { where: { studentId, status: 1 }, select: { id: true } },
      },
    })
    const owner = item?.teachingOwner
    if (!item || !owner || !item.teachers.some(({ teacherId }) => teacherId === owner.id)) {
      throw new NotFoundException('邀请码无效或已停用')
    }
    return {
      classId: item.id,
      name: item.name,
      gradeName: item.grade.name,
      teacherName: owner.name,
      joined: item.students.length > 0,
    }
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
          teacher: enabledTeacher,
        },
        select: { id: true },
      })
      if (!owner) throw new ForbiddenException('只能管理自己负责且启用的班级')
      const studentCount = await tx.user.count({
        where: { id: { in: ids }, ...enabledStudent },
      })
      if (studentCount !== ids.length) throw new BadRequestException('请选择启用的学生账号')
      return { added: await this.ensureActiveMembers(tx, classId, ids) }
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
          teacher: enabledTeacher,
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

  private async ensureActiveMembers(tx: Prisma.TransactionClient, classId: number, ids: number[]) {
    const created = await tx.classStudent.createMany({
      data: ids.map(studentId => ({ classId, studentId, status: 1 })),
      skipDuplicates: true,
    })
    const reactivated = await tx.classStudent.updateMany({
      where: { classId, studentId: { in: ids }, status: 0 },
      data: { status: 1 },
    })
    return created.count + reactivated.count
  }
}
