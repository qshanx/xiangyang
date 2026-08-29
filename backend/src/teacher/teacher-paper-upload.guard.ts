import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaPaperAssessmentAccess } from '../learning-core/adapters/prisma/prisma-paper-assessment-access'

/** Runs before Multer, so a teacher without the learner's active class scope cannot write a file. */
@Injectable()
export class TeacherPaperUploadGuard implements CanActivate {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest()
    const teacherId = request.user?.id
    const studentId = Number(request.params?.studentId)
    if (request.user?.activeRole !== 'teacher' || !Number.isSafeInteger(teacherId) || teacherId < 1 || !Number.isSafeInteger(studentId) || studentId < 1) return false
    return (await new PrismaPaperAssessmentAccess(this.prisma as any).authorize({
      actorRef: `teacher:${teacherId}`, learnerRef: `student:${studentId}`,
    })) === 'teacher_class'
  }
}
