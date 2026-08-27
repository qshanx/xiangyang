import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaPaperAssessmentAccess } from '../learning-core/adapters/prisma/prisma-paper-assessment-access'

@Injectable()
export class StudentPaperUploadGuard implements CanActivate {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest()
    const studentId = request.user?.id
    const lessonId = Number(request.params?.lessonId)
    if (!Number.isSafeInteger(studentId) || studentId < 1 || !Number.isSafeInteger(lessonId) || lessonId < 1) return false
    return (await new PrismaPaperAssessmentAccess(this.prisma as any).authorizeStudent({ actorRef: `student:${studentId}`, learnerRef: `student:${studentId}`, unitRef: `lesson:${lessonId}` })) === 'self'
  }
}
