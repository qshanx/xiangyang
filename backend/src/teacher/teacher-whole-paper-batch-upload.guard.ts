import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common'
import { requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { LearningCoreError } from '../learning-core/public/v1'
import { ReviewedWholePaperBatchCoordinator } from '../learning-core/implementation/reviewed-whole-paper-batch-coordinator'
import { requireTeacherWholePaperBatchMode } from '../learning-core/implementation/teacher-whole-paper-batch-mode'

/** This guard is deliberately before FileInterceptor: denied uploads never hit Multer storage. */
@Injectable()
export class TeacherWholePaperBatchUploadGuard implements CanActivate {
  constructor(private readonly batches: ReviewedWholePaperBatchCoordinator) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest()
    const response = context.switchToHttp().getResponse()
    const teacherId = request.user?.id
    if (request.user?.activeRole !== 'teacher' || !Number.isSafeInteger(teacherId) || teacherId < 1) return false
    const actor = { actorId: `teacher:${teacherId}` as `teacher:${number}`, role: 'teacher' as const }
    try {
      requireTeacherWholePaperBatchMode(actor.actorId, 'upload')
      await this.batches.preflightUpload({
        actor,
        batchRef: `paper-assessment-batch:${request.params?.batchRef}`,
        itemRef: `paper-assessment-batch-item:${request.params?.itemRef}`,
        context: requiredLearningCoreCommandHttpContext(request),
      })
      return true
    } catch (error) {
      if (error instanceof LearningCoreError && typeof error.details?.retryAfterSeconds === 'number') {
        response?.setHeader?.('Retry-After', String(error.details.retryAfterSeconds))
        throw new HttpException({ code: error.code, message: error.message, details: error.details }, HttpStatus.TOO_MANY_REQUESTS)
      }
      throwLearningCoreHttpException(error)
    }
  }
}
