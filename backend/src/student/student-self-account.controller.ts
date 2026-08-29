import { BadRequestException, Controller, Get, HttpException, Inject, Query, Req, Res } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { IDENTITY_SELF_ACCOUNT, type IdentitySelfAccount, type StudentSelfAccountActor } from '../identity-self-account/identity-self-account'
import { SelfAccountError } from '../identity-self-account/identity-self-account.service'

@ActiveRole('student')
@Controller('student/account')
export class StudentSelfAccountController {
  constructor(@Inject(IDENTITY_SELF_ACCOUNT) private readonly accounts: IdentitySelfAccount) {}

  @Get()
  async read(@Req() req: any, @Query() query: Record<string, unknown>, @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void }) {
    if (!query || Object.keys(query).length || this.hasBody(req)) this.invalidRequest()
    const result = await this.call(() => this.accounts.readStudentSelfAccount(this.actor(req), this.audit(req)))
    response.setHeader('Cache-Control', 'private, no-store')
    return result
  }

  private actor(req: any): StudentSelfAccountActor { return { userId: req.user.id, activeRole: 'student' } }
  private audit(req: any) { return { ipAddress: typeof req?.ip === 'string' ? req.ip : null } }
  private hasBody(req: any) {
    const contentLength = req?.headers?.['content-length']
    return req?.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')
  }
  private invalidRequest(): never { throw new BadRequestException({ code: 'account_invalid_request', message: '账户资料请求无效' }) }
  private async call<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn() } catch (error) {
      if (!(error instanceof SelfAccountError)) throw error
      const status = error.code === 'account_forbidden' ? 403 : error.code === 'account_unavailable' ? 503 : 400
      const message = error.code === 'account_forbidden' ? '当前角色无权查看账户' : error.code === 'account_unavailable' ? '账户服务暂不可用' : '账户资料请求无效'
      throw new HttpException({ code: error.code, message }, status)
    }
  }
}
