import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { createHash, timingSafeEqual } from 'node:crypto'

export const GRADE3_MATH_UPPER_PRODUCTION_IMPORT = {
  knowledgeBaseId: 58,
  sourceTextbookSha256: 'cad73211153fb987180e2ef597c09fe57d1b39eadc0e2450cd125e1c087bcff3',
  manifestSha256: 'e36cf63e62976201c84072524e9cca1eed2bf3935703a0e74bf45a68308b956b',
  questionBankManifestSha256: '8104efec4920e25f2f54420037a8f45a7b5d8363ff8356ea09b70b4be1537ddd',
  sourceBundleRef: 'curriculum-source-bundle:bede6ed3-ab9d-45e7-9100-3012a4aa288e',
  tokenSha256: '8767ae4e642edf40c405f952a13b424092eaca3df5af39f9676e85fcfde4f99e',
  expiresAt: '2026-09-08T03:30:00.000Z',
} as const

type Grade3MathUpperProductionImportConfig = {
  knowledgeBaseId: number
  sourceTextbookSha256: string
  manifestSha256: string
  questionBankManifestSha256?: string
  sourceBundleRef?: string
  tokenSha256: string
  expiresAt: string
}

export function assertGrade3MathUpperProductionImport(input: {
  token: unknown
  manifestSha256: string
  now?: Date
}, config: Grade3MathUpperProductionImportConfig = GRADE3_MATH_UPPER_PRODUCTION_IMPORT) {
  if ((input.now || new Date()).getTime() > new Date(config.expiresAt).getTime()) {
    throw new ForbiddenException('本次三年级教材生产导入凭据已过期')
  }
  if (input.manifestSha256 !== config.manifestSha256) {
    throw new BadRequestException('教材识别清单校验不匹配')
  }
  assertToken(input.token, config)
}

/** The publish step accepts only the reviewed question manifest that belongs to
 * the production-retained source bundle; it cannot create arbitrary courses. */
export function assertGrade3MathUpperProductionPublish(input: {
  token: unknown
  questionBankManifestSha256: string
  now?: Date
}, config: Grade3MathUpperProductionImportConfig = GRADE3_MATH_UPPER_PRODUCTION_IMPORT) {
  if ((input.now || new Date()).getTime() > new Date(config.expiresAt).getTime()) {
    throw new ForbiddenException('本次三年级教材生产发布凭据已过期')
  }
  if (!config.questionBankManifestSha256 || input.questionBankManifestSha256 !== config.questionBankManifestSha256) {
    throw new BadRequestException('章节题库清单校验不匹配')
  }
  assertToken(input.token, config)
}

function assertToken(token: unknown, config: Grade3MathUpperProductionImportConfig) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new ForbiddenException('缺少生产导入凭据')
  }
  const received = Buffer.from(createHash('sha256').update(token).digest('hex'), 'utf8')
  const expected = Buffer.from(config.tokenSha256, 'utf8')
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new ForbiddenException('生产导入凭据无效')
  }
}
