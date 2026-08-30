import { paperAssessmentContentHash } from '../learning-core/adapters/http/paper-assessment-upload'
import { LearningCoreError } from '../learning-core/public/v1'
import { PrivateLearningAssetIngress, type PrivateLearningAssetIngressRef } from '../learning-core/learning-asset/private-learning-asset-blob-store'

export type WholePaperIngressReceipt = { ingressRef: PrivateLearningAssetIngressRef, contentHash: string, declaredMimeType: string, displayName: string }

/** Keeps filesystem paths, supplied names and hashing out of the role controller. */
export async function acceptTeacherWholePaperUpload(ingress: PrivateLearningAssetIngress, file: Express.Multer.File | undefined): Promise<WholePaperIngressReceipt> {
  if (!file) throw new LearningCoreError('invalid_command', '仅支持不超过 10MB 的 PDF、JPEG、PNG 或 WebP 试卷')
  const contentHash = await paperAssessmentContentHash(file)
  return {
    ingressRef: await ingress.receive(file.path),
    contentHash,
    declaredMimeType: file.mimetype,
    // Never persist or forward the teacher's original filename.
    displayName: `whole-paper.${extension(file.mimetype)}`,
  }
}

export async function discardTeacherWholePaperUpload(ingress: PrivateLearningAssetIngress, receipt: WholePaperIngressReceipt | undefined): Promise<void> {
  if (receipt) await ingress.discardReceipt(receipt.ingressRef)
}

function extension(mime: string): string {
  if (mime === 'application/pdf') return 'pdf'
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/png') return 'png'
  return 'webp'
}
