import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { schoolPageSize, type AppointmentRole, type AppointmentView, type CreateSchool, type SchoolPage, type SchoolView, type TeacherOption, type UpdateSchool } from './school-organization.contract'

const activeTeacher = { status: 1, roles: { some: { role: { name: 'teacher' } } } } satisfies Prisma.UserWhereInput
const teacherSelect = { id: true, name: true, username: true } satisfies Prisma.UserSelect
const schoolSelect = { id: true, name: true, code: true, status: true, createdAt: true, updatedAt: true } satisfies Prisma.SchoolSelect
const appointmentSelect = {
  schoolId: true, teacherId: true, role: true, status: true, createdAt: true, updatedAt: true,
  teacher: { select: teacherSelect },
} satisfies Prisma.SchoolTeacherSelect

type SchoolRow = Prisma.SchoolGetPayload<{ select: typeof schoolSelect }>
type TeacherRow = Prisma.UserGetPayload<{ select: typeof teacherSelect }>
type AppointmentRow = Prisma.SchoolTeacherGetPayload<{ select: typeof appointmentSelect }>

@Injectable()
export class SchoolOrganizationService {
  constructor(@Inject('PRISMA') private readonly db: PrismaClient) {}

  async listSchools(query: string, page: number): Promise<SchoolPage<SchoolView>> {
    const schools = await this.db.school.findMany({
      where: query ? { OR: [
        { name: { contains: query, mode: 'insensitive' } },
        { code: { contains: query, mode: 'insensitive' } },
      ] } : undefined,
      orderBy: { id: 'desc' },
      ...pageRange(page),
      select: schoolSelect,
    })
    return pageOf(schools, page, schoolView)
  }

  async createSchool(input: CreateSchool): Promise<SchoolView> {
    try {
      return schoolView(await this.db.school.create({ data: input, select: schoolSelect }))
    } catch (error) {
      rethrowSchoolWriteError(error)
    }
  }

  async updateSchool(schoolId: number, input: UpdateSchool): Promise<SchoolView> {
    try {
      return schoolView(await this.db.school.update({ where: { id: schoolId }, data: input, select: schoolSelect }))
    } catch (error) {
      rethrowSchoolWriteError(error)
    }
  }

  async listTeachers(query: string): Promise<{ items: TeacherOption[] }> {
    const teachers = await this.db.user.findMany({
      where: {
        ...activeTeacher,
        ...(query ? { OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { username: { contains: query, mode: 'insensitive' } },
        ] } : {}),
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: schoolPageSize,
      select: teacherSelect,
    })
    return { items: teachers.map(teacherView) }
  }

  async listAppointments(schoolId: number, page: number): Promise<SchoolPage<AppointmentView>> {
    if (!await this.db.school.findUnique({ where: { id: schoolId }, select: { id: true } })) {
      throw new NotFoundException('学校不存在')
    }
    const appointments = await this.db.schoolTeacher.findMany({
      where: { schoolId },
      orderBy: [{ status: 'desc' }, { teacherId: 'asc' }],
      ...pageRange(page),
      select: appointmentSelect,
    })
    return pageOf(appointments, page, appointmentView)
  }

  async appoint(schoolId: number, teacherId: number, role: AppointmentRole): Promise<AppointmentView> {
    return this.db.$transaction(async tx => {
      const school = await lockSchool(tx, schoolId)
      if (school.status !== 1) throw new ConflictException('学校已停用，不能任命教师')
      if (!await tx.user.findFirst({ where: { id: teacherId, ...activeTeacher }, select: { id: true } })) {
        throw new BadRequestException('请选择启用的教师账号')
      }
      const where = { schoolId_teacherId: { schoolId, teacherId } }
      const current = await tx.schoolTeacher.findUnique({ where, select: appointmentSelect })
      if (current?.status === 1 && current.role === role) return appointmentView(current)

      const appointment = await tx.schoolTeacher.upsert({
        where,
        create: { schoolId, teacherId, role },
        update: { role, status: 1 },
        select: appointmentSelect,
      })
      return appointmentView(appointment)
    })
  }

  async leave(schoolId: number, teacherId: number): Promise<AppointmentView> {
    return this.db.$transaction(async tx => {
      await lockSchool(tx, schoolId)
      const where = { schoolId_teacherId: { schoolId, teacherId } }
      const current = await tx.schoolTeacher.findUnique({ where, select: appointmentSelect })
      if (!current) throw new NotFoundException('任职记录不存在')
      if (current.status === 0) return appointmentView(current)

      const appointment = await tx.schoolTeacher.update({ where, data: { status: 0 }, select: appointmentSelect })
      return appointmentView(appointment)
    })
  }
}

async function lockSchool(tx: Prisma.TransactionClient, schoolId: number) {
  // Serialize appointment changes with school status edits.
  const [school] = await tx.$queryRaw<{ status: number }[]>`SELECT status FROM "public"."schools" WHERE id = ${schoolId} FOR UPDATE`
  if (!school) throw new NotFoundException('学校不存在')
  return school
}

function rethrowSchoolWriteError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') throw new ConflictException('学校编码已存在')
    if (error.code === 'P2025') throw new NotFoundException('学校不存在')
  }
  throw error
}

function pageRange(page: number) {
  return { skip: (page - 1) * schoolPageSize, take: schoolPageSize + 1 }
}

function pageOf<Row, Item>(rows: Row[], page: number, project: (row: Row) => Item): SchoolPage<Item> {
  return { items: rows.slice(0, schoolPageSize).map(project), page, hasMore: rows.length > schoolPageSize }
}

function schoolView(school: SchoolRow): SchoolView {
  return {
    id: school.id, name: school.name, code: school.code, status: school.status === 1 ? 1 : 0,
    createdAt: school.createdAt.toISOString(), updatedAt: school.updatedAt.toISOString(),
  }
}

function teacherView(teacher: TeacherRow): TeacherOption {
  return { id: teacher.id, displayName: teacher.name.trim() || teacher.username, username: teacher.username }
}

function appointmentView(appointment: AppointmentRow): AppointmentView {
  return {
    schoolId: appointment.schoolId, teacherId: appointment.teacherId,
    role: appointment.role === 'school_admin' ? 'school_admin' : 'teacher',
    status: appointment.status === 1 ? 1 : 0, teacher: teacherView(appointment.teacher),
    createdAt: appointment.createdAt.toISOString(), updatedAt: appointment.updatedAt.toISOString(),
  }
}
