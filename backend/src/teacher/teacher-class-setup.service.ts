import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

type CreateTeacherClassInput = { name: string; gradeId: number; schoolYear?: string }
type AddStudentsInput = { studentIds: number[] }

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
      where: { teacherId, role: 'head_teacher', class: { status: 1 } },
      select: {
        class: {
          select: {
            id: true,
            name: true,
            schoolYear: true,
            grade: { select: { name: true } },
            students: {
              where: { status: 1 },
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
      students: item.students.map(({ student }) => ({ id: student.id, name: student.name, username: student.username })),
    }))
  }

  async createClass(teacherId: number, input: CreateTeacherClassInput) {
    const name = input.name.trim()
    if (!name) throw new BadRequestException('班级名称不能为空')
    const [teacher, grade, duplicate] = await Promise.all([
      this.prisma.user.findFirst({ where: { id: teacherId, status: 1, roles: { some: { role: { name: 'teacher' } } } }, select: { id: true } }),
      this.prisma.grade.findFirst({ where: { id: input.gradeId, isActive: 1 }, select: { id: true, name: true } }),
      this.prisma.class.findFirst({ where: { name, gradeId: input.gradeId }, select: { id: true } }),
    ])
    if (!teacher) throw new ForbiddenException('当前教师账号不可用')
    if (!grade) throw new BadRequestException('请选择启用的年级')
    if (duplicate) throw new BadRequestException('同年级下已存在同名班级')

    return this.prisma.$transaction(async tx => {
      const created = await tx.class.create({
        data: { name, gradeId: grade.id, schoolYear: input.schoolYear?.trim() || null, status: 1 },
        select: { id: true, name: true },
      })
      await tx.classTeacher.create({ data: { classId: created.id, teacherId, role: 'head_teacher' } })
      return { id: created.id, name: created.name, gradeName: grade.name, studentCount: 0 }
    })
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
    const owner = await this.prisma.classTeacher.findFirst({ where: { classId, teacherId, role: 'head_teacher' }, select: { id: true } })
    if (!owner) throw new ForbiddenException('只能管理自己创建的班级')
    const ids = [...new Set(input.studentIds)]
    if (ids.length === 0) throw new BadRequestException('请选择学生')
    const students = await this.prisma.user.findMany({
      where: { id: { in: ids }, status: 1 },
      select: { id: true, roles: { select: { role: { select: { name: true } } } } },
    })
    const validIds = new Set(students.filter(student => student.roles.some(item => item.role.name === 'student')).map(student => student.id))
    if (validIds.size !== ids.length) throw new BadRequestException('请选择启用的学生账号')
    for (const studentId of ids) {
      await this.prisma.classStudent.upsert({
        where: { classId_studentId: { classId, studentId } },
        update: { status: 1 },
        create: { classId, studentId, status: 1 },
      })
    }
    return { added: ids.length }
  }
}
