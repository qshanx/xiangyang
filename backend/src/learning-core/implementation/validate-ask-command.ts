import { LearningCoreError } from '../public/v1'
import type { AskLearningCommand } from '../public/v1'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import { decodeCoachUiSubmission, isCoachUiVersion } from '../public/v1/coach-agent-ui'

export function validateAskCommand(command: AskLearningCommand): void {
  if ((command.agentUiVersion !== undefined && !isCoachUiVersion(command.agentUiVersion))
    || (command.agentSubmission !== undefined && (!isCoachUiVersion(command.agentUiVersion) || !decodeCoachUiSubmission(command.agentSubmission) || command.agentSubmission.version > command.agentUiVersion))) {
    throw new LearningCoreError('invalid_command', '互动卡片协议无效')
  }
  if (command.actor.role !== 'student') {
    throw new LearningCoreError('forbidden', '只有学生可以执行学习问答')
  }
  if (!isCanonicalNumericLearningRef(command.actor.actorId, 'student')) {
    throw new LearningCoreError('forbidden', '只有学生可以执行学习问答')
  }
  const conversationRefIsCanonical = (
    isCanonicalNumericLearningRef(command.conversationRef, 'student-v1')
    || isCanonicalNumericLearningRef(command.conversationRef, 'student-v2')
  )
  if (!conversationRefIsCanonical
    || (command.modelRef !== undefined
      && !isCanonicalNumericLearningRef(command.modelRef, 'model'))
    || (command.knowledgeBaseRefs !== undefined
      && !command.knowledgeBaseRefs.every(ref => (
        isCanonicalNumericLearningRef(ref, 'knowledge-base')
      )))
    || (command.taskRef !== undefined
      && !isCanonicalNumericLearningRef(command.taskRef, 'daily-task'))
    || (command.learningMode !== undefined && command.learningMode !== 'socratic_guidance')
    || (command.learningTarget !== undefined
      && (command.learningMode !== 'socratic_guidance'
        || typeof command.learningTarget !== 'string'
        || command.learningTarget.trim().length === 0
        || command.learningTarget.length > 200))
    || (command.contentScope !== undefined
      && (!isCanonicalNumericLearningRef(command.contentScope.documentRef, 'document')
        || (command.contentScope.chapterRef !== undefined
          && !isCanonicalNumericLearningRef(command.contentScope.chapterRef, 'document-outline'))
        || (command.contentScope.sectionRef !== undefined
          && !isCanonicalNumericLearningRef(command.contentScope.sectionRef, 'document-section'))))) {
    throw new LearningCoreError('invalid_command', '学习问答引用格式错误')
  }
}
