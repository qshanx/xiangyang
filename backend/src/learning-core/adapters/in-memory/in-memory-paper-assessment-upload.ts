import type { PaperAssessmentUploadPort } from '../../implementation/ports'

export class InMemoryPaperAssessmentUpload implements PaperAssessmentUploadPort {
  async verify(): Promise<boolean> { return true }
  async cleanup(): Promise<void> {}
}
