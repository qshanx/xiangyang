import { BadRequestException, Controller, Get, Header, HttpCode, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { TeachingClassTaskLifecycle } from '../learning-core/teacher-task/implementation/teaching-class-task-lifecycle'

type TaskRequest = { user: { id: number } }

function validTaskId(value: number): number {
  if (!Number.isSafeInteger(value) || value < 1 || value > 2_147_483_647) {
    throw new BadRequestException('任务编号无效')
  }
  return value
}

@ActiveRole('teacher')
@Controller('teacher/learning-task-publications/:publicationId/departed-tasks')
export class TeacherTeachingClassTasksController {
  constructor(private readonly tasks: TeachingClassTaskLifecycle) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Param('publicationId', ParseIntPipe) publicationId: number, @Req() req: TaskRequest) {
    try {
      return await this.tasks.listDepartedTasks(req.user.id, validTaskId(publicationId), learningCoreHttpContext(req))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post(':taskId/close')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async close(
    @Param('publicationId', ParseIntPipe) publicationId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Req() req: TaskRequest,
  ) {
    try {
      return await this.tasks.closeDepartedTask(req.user.id, validTaskId(publicationId), validTaskId(taskId), learningCoreHttpContext(req))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }
}

@ActiveRole('student')
@Controller('student/teaching-class-tasks')
export class StudentTeachingClassTasksController {
  constructor(private readonly tasks: TeachingClassTaskLifecycle) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Query('beforeId') beforeId: unknown, @Req() req: TaskRequest) {
    if (beforeId === undefined) return this.tasks.listStudentTasks(req.user.id)
    if (typeof beforeId !== 'string' || !/^[1-9]\d*$/.test(beforeId)) {
      throw new BadRequestException('任务分页编号无效')
    }
    return this.tasks.listStudentTasks(req.user.id, validTaskId(Number(beforeId)))
  }
}
