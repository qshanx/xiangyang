import type { ConversationStream } from '../wrong-question-conversation'
import type { CoachingState } from './question-coaching.service'

export type CoachTarget = { kind: 'wrong-question'; id: number } | { kind: 'photo-session'; id: string }
export type CoachingImage = { mimeType: string; data: Buffer }
export type SourceImagePurpose = 'wrong-book-preview'
/** Normalized private context. Bytes are available only through authorized image reads. */
export type CoachingContext = {
  id: number | string; userId: number; target: CoachTarget; wrongQuestionId?: number | null
  coachingState: CoachingState | null; question: any; user?: any; uploadCoachCard?: any
  userAnswer: string; correctAnswer: string; difficulty: number | null; errorReason?: string | null
  hasSourceImage: boolean
  photoStudyOrigin?: boolean
  desktopPhotoSolve?: boolean
  photoMissingReadingMaterial?: boolean
  mobilePhotoSolve?: boolean
  coachingRevision?: number
  runConversationAction?(body: unknown, stream?: ConversationStream): Promise<void>
  readConversation(): Promise<any>
  readTraining(): Promise<any>
  readHistory(): Promise<any[]>
}
export interface QuestionCoachingStore {
  load(userId: number, target: CoachTarget): Promise<CoachingContext>
  compareAndSwap(userId: number, target: CoachTarget, expected: CoachingState | null, next: CoachingState, expectedRevision?: number): Promise<CoachingState>
  saveImageAndState(userId: number, target: CoachTarget, image: CoachingImage, expected: CoachingState | null, next: CoachingState, expectedRevision?: number): Promise<CoachingState>
  readImage(userId: number, target: CoachTarget, imageId: number): Promise<CoachingImage>
  readSourceImage(userId: number, target: CoachTarget, purpose?: SourceImagePurpose): Promise<CoachingImage>
  readSourceImage(userId: number, target: CoachTarget, purpose: 'coaching-model'): Promise<CoachingImage | undefined>
}
