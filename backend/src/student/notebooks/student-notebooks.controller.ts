import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common'
import { ActiveRole } from '../../auth/decorators/active-role.decorator'
import { StudentNotebooksService } from './student-notebooks.service'

@Controller('student/wrong-question-notebooks')
@ActiveRole('student')
export class StudentNotebooksController {
  constructor(private readonly notebooks: StudentNotebooksService) {}

  private studentId(req: any): number {
    const id = Number(req.user?.id)
    if (!req.user?.roles?.includes('student') || !Number.isSafeInteger(id) || id < 1) throw new ForbiddenException('仅学生可操作本人错题本')
    return id
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Req() req: any) { return this.notebooks.list(this.studentId(req)) }

  @Post()
  create(@Req() req: any, @Body() body: { name: string }) {
    return this.notebooks.create(this.studentId(req), { name: body?.name })
  }

  @Patch(':id/questions')
  assign(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: { wrongQuestionIds: number[] }) {
    if (!body || !Array.isArray(body.wrongQuestionIds)) throw new BadRequestException('错题编号无效')
    return this.notebooks.assign(this.studentId(req), body.wrongQuestionIds, id)
  }
}
