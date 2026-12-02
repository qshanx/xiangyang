import { z } from 'zod'

export const schoolPageSize = 20
const name = z.string().trim().min(1).max(100)
const code = z.string().trim().min(1).max(50)
const status = z.union([z.literal(0), z.literal(1)])
const query = z.string().trim().max(100).default('')
const positiveInteger = z.string().regex(/^\d+$/).transform(Number)
  .pipe(z.number().int().min(1).max(2_147_483_647))
const page = positiveInteger.refine(value => value <= Math.floor(2_147_483_647 / schoolPageSize))
  .optional().transform(value => value ?? 1)

export const schoolIdSchema = positiveInteger
export const schoolsQuerySchema = z.object({ query, page }).strict()
export const appointmentsQuerySchema = z.object({ page }).strict()
export const teachersQuerySchema = z.object({ query }).strict()
export const createSchoolSchema = z.object({ name, code }).strict()
export const updateSchoolSchema = z.object({ name, code, status }).partial().strict()
  .refine(value => Object.keys(value).length > 0)
export const appointmentSchema = z.object({ role: z.enum(['teacher', 'school_admin']) }).strict()

export type CreateSchool = z.infer<typeof createSchoolSchema>
export type UpdateSchool = z.infer<typeof updateSchoolSchema>
export type AppointmentRole = z.infer<typeof appointmentSchema>['role']

export type SchoolView = {
  id: number
  name: string
  code: string
  status: 0 | 1
  createdAt: string
  updatedAt: string
}

export type TeacherOption = {
  id: number
  displayName: string
  username: string
}

export type AppointmentView = {
  schoolId: number
  teacherId: number
  role: AppointmentRole
  status: 0 | 1
  teacher: TeacherOption
  createdAt: string
  updatedAt: string
}

export type SchoolPage<Item> = {
  items: Item[]
  page: number
  hasMore: boolean
}
