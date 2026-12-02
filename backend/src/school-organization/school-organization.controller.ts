import { BadRequestException, Body, Controller, Get, Header, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common'
import { z } from 'zod'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import {
  appointmentSchema, appointmentsQuerySchema, createSchoolSchema, schoolIdSchema,
  schoolsQuerySchema, teachersQuerySchema, updateSchoolSchema,
} from './school-organization.contract'
import { SchoolOrganizationService } from './school-organization.service'

@ActiveRole('admin_super')
@Controller('admin/school-organization')
export class SchoolOrganizationController {
  constructor(private readonly organization: SchoolOrganizationService) {}

  @Get('schools')
  @Header('Cache-Control', 'private, no-store')
  listSchools(@Query() input: unknown) {
    const { query, page } = parse(schoolsQuerySchema, input)
    return this.organization.listSchools(query, page)
  }

  @Post('schools')
  @Header('Cache-Control', 'private, no-store')
  createSchool(@Body() input: unknown) {
    return this.organization.createSchool(parse(createSchoolSchema, input))
  }

  @Patch('schools/:schoolId')
  @Header('Cache-Control', 'private, no-store')
  updateSchool(@Param('schoolId') schoolId: string, @Body() input: unknown) {
    return this.organization.updateSchool(parse(schoolIdSchema, schoolId), parse(updateSchoolSchema, input))
  }

  @Get('teachers')
  @Header('Cache-Control', 'private, no-store')
  listTeachers(@Query() input: unknown) {
    return this.organization.listTeachers(parse(teachersQuerySchema, input).query)
  }

  @Get('schools/:schoolId/appointments')
  @Header('Cache-Control', 'private, no-store')
  listAppointments(@Param('schoolId') schoolId: string, @Query() input: unknown) {
    return this.organization.listAppointments(parse(schoolIdSchema, schoolId), parse(appointmentsQuerySchema, input).page)
  }

  @Put('schools/:schoolId/appointments/:teacherId')
  @Header('Cache-Control', 'private, no-store')
  appoint(@Param('schoolId') schoolId: string, @Param('teacherId') teacherId: string, @Body() input: unknown) {
    return this.organization.appoint(
      parse(schoolIdSchema, schoolId), parse(schoolIdSchema, teacherId), parse(appointmentSchema, input).role,
    )
  }

  @Post('schools/:schoolId/appointments/:teacherId/leave')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  leave(@Param('schoolId') schoolId: string, @Param('teacherId') teacherId: string) {
    return this.organization.leave(parse(schoolIdSchema, schoolId), parse(schoolIdSchema, teacherId))
  }
}

function parse<Schema extends z.ZodTypeAny>(schema: Schema, input: unknown): z.output<Schema> {
  const result = schema.safeParse(input)
  if (!result.success) throw new BadRequestException('学校或任职参数无效')
  return result.data
}
