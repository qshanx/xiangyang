import { Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'

interface SourceFileTicketClaims {
  sub: number
  scope: 'source-file'
  documentId: number
  fileHash: string
  exp: number
}

interface SourceFileTicketInput {
  userId: number
  documentId: number
  fileHash: string
}

@Injectable()
export class SourceFileTicketService {
  constructor(private readonly jwt: JwtService) {}

  issue(input: SourceFileTicketInput): Promise<string> {
    return this.jwt.signAsync({
      sub: input.userId,
      scope: 'source-file',
      documentId: input.documentId,
      fileHash: input.fileHash,
    }, { expiresIn: '5m' })
  }

  async verify(ticket: string | undefined, expectedDocumentId: number) {
    if (!ticket) throw new UnauthorizedException('原文链接无效或已过期')
    try {
      const payload = await this.jwt.verifyAsync<SourceFileTicketClaims>(ticket)
      if (
        payload.scope !== 'source-file'
        || payload.documentId !== expectedDocumentId
        || !Number.isInteger(payload.sub)
        || !payload.fileHash
      ) {
        throw new Error('invalid source ticket')
      }
      return {
        userId: payload.sub,
        documentId: payload.documentId,
        fileHash: payload.fileHash,
        expiresAt: payload.exp * 1000,
      }
    } catch {
      throw new UnauthorizedException('原文链接无效或已过期')
    }
  }
}
