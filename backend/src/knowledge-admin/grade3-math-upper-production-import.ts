import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { createHash, timingSafeEqual } from 'node:crypto'

export const GRADE3_MATH_UPPER_PRODUCTION_IMPORT = {
  knowledgeBaseId: 58,
  sourceContentFingerprint: 'd44d9c5ae498834542e5079556559373bf47ba4e0ef32dd44e250a5b4ebfa5f2',
  manifestSha256: 'e36cf63e62976201c84072524e9cca1eed2bf3935703a0e74bf45a68308b956b',
  tokenSha256: '8767ae4e642edf40c405f952a13b424092eaca3df5af39f9676e85fcfde4f99e',
  expiresAt: '2026-09-08T03:30:00.000Z',
} as const

type Grade3MathUpperProductionImportConfig = {
  knowledgeBaseId: number
  sourceContentFingerprint: string
  manifestSha256: string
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
  if (typeof input.token !== 'string' || !input.token.trim()) {
    throw new ForbiddenException('缺少生产导入凭据')
  }
  const received = Buffer.from(createHash('sha256').update(input.token).digest('hex'), 'utf8')
  const expected = Buffer.from(config.tokenSha256, 'utf8')
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new ForbiddenException('生产导入凭据无效')
  }
}
