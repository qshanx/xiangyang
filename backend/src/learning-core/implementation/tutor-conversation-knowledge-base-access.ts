/**
 * Private V1 tutor-conversation capability. It deliberately answers only the
 * compatibility question needed while creating a conversation: which requested
 * knowledge bases may this student persist in its initial context.
 */
export interface TutorConversationKnowledgeBaseAccess {
  filterActiveAccessible(input: {
    actorRef: `student:${number}`
    knowledgeBaseRefs: Array<`knowledge-base:${number}`>
  }): Promise<Array<`knowledge-base:${number}`>>
}
