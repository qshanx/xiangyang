export const TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT = Symbol('TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT')

type TutorQualityFeedbackDeletionTransaction = {
  tutorAnswerIdentity: {
    findMany(args: unknown): Promise<Array<{ id: number }>>
    deleteMany(args: unknown): Promise<unknown>
    updateMany(args: unknown): Promise<unknown>
  }
  tutorResponseFeedback: {
    findMany(args: unknown): Promise<Array<{ id: number }>>
    deleteMany(args: unknown): Promise<unknown>
  }
  tutorResponseFeedbackSubmitReceipt: { deleteMany(args: unknown): Promise<unknown> }
  tutorResponseFeedbackReviewReceipt: { deleteMany(args: unknown): Promise<unknown> }
  tutorResponseFeedbackRevision: { deleteMany(args: unknown): Promise<unknown> }
}

type OwnedSession = { learnerId: number; sessionId: number }

/**
 * TutorQuality-owned transaction participant for deleting conversations.
 *
 * The caller proves session ownership and owns the surrounding transaction;
 * this participant only removes the feedback aggregate graph and identity
 * rows in their referential order. It never opens a nested transaction.
 */
export class TutorQualityFeedbackDeletionParticipant {
  async softDeleteV1Session(tx: TutorQualityFeedbackDeletionTransaction, input: OwnedSession): Promise<void> {
    const where = { learnerId: input.learnerId, v1SessionId: input.sessionId }
    await tx.tutorAnswerIdentity.updateMany({
      where: { ...where, availability: 'active' },
      data: { availability: 'soft_deleted', deletedAt: new Date(), identityVersion: { increment: 1 } },
    })
  }

  async hardDeleteV1Sessions(tx: TutorQualityFeedbackDeletionTransaction, input: { learnerId: number; sessionIds: number[] }): Promise<void> {
    await this.hardDelete(tx, { learnerId: input.learnerId, v1SessionId: { in: input.sessionIds } })
  }

  async hardDeleteV2Sessions(tx: TutorQualityFeedbackDeletionTransaction, input: { learnerId: number; sessionIds: number[] }): Promise<void> {
    await this.hardDelete(tx, { learnerId: input.learnerId, v2SessionId: { in: input.sessionIds } })
  }

  private async hardDelete(tx: TutorQualityFeedbackDeletionTransaction, where: Record<string, unknown>): Promise<void> {
    await this.lockIdentities(tx, where)
    await this.deleteCanonicalFeedback(tx, where)
    await tx.tutorAnswerIdentity.deleteMany({ where })
  }

  /** Match feedback submit's identity fence before reading the dependent graph. */
  private async lockIdentities(tx: TutorQualityFeedbackDeletionTransaction, where: Record<string, unknown>): Promise<void> {
    await tx.tutorAnswerIdentity.updateMany({ where, data: { updatedAt: new Date() } })
  }

  private async deleteCanonicalFeedback(tx: TutorQualityFeedbackDeletionTransaction, identityWhere: Record<string, unknown>): Promise<void> {
    const identities = await tx.tutorAnswerIdentity.findMany({ where: identityWhere, select: { id: true } })
    const identityIds = identities.map(identity => identity.id)
    if (identityIds.length === 0) return

    const feedbacks = await tx.tutorResponseFeedback.findMany({
      where: { answerIdentityId: { in: identityIds } },
      select: { id: true },
    })
    const feedbackIds = feedbacks.map(feedback => feedback.id)

    await tx.tutorResponseFeedbackSubmitReceipt.deleteMany({ where: { answerIdentityId: { in: identityIds } } })
    if (feedbackIds.length > 0) {
      await tx.tutorResponseFeedbackReviewReceipt.deleteMany({ where: { feedbackId: { in: feedbackIds } } })
      await tx.tutorResponseFeedbackRevision.deleteMany({ where: { feedbackId: { in: feedbackIds } } })
      await tx.tutorResponseFeedback.deleteMany({ where: { id: { in: feedbackIds } } })
    }
  }
}
