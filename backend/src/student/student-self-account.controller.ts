import { BadRequestException, Body, Controller, Get, Headers, HttpCode, HttpException, Inject, Patch, Post, Query, Req, Res } from '@nestjs/common'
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
    const result = await this.call(() => this.accounts.readStudentSelfAccount(this.actor(req), this.audit(req)), 'view')
    response.setHeader('Cache-Control', 'private, no-store')
    return result
  }

  @Post('password')
  @HttpCode(204)
  async password(@Req() req: any, @Query() query: Record<string, unknown>, @Body() payload: unknown, @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void }) {
    if (!query || Object.keys(query).length) this.invalidRequest()
    await this.call(() => this.accounts.changeStudentPassword(this.actor(req), payload, this.audit(req)))
    response.setHeader('Cache-Control', 'private, no-store')
  }

  @Patch()
  async updateDisplayName(@Req() req: any, @Query() query: Record<string, unknown>, @Headers('idempotency-key') idempotencyKey: string | undefined, @Body() payload: unknown, @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void }) {
    if (!query || Object.keys(query).length || !idempotencyKey) this.invalidRequest()
    const result = await this.call(() => this.accounts.updateStudentDisplayName(this.actor(req), payload, idempotencyKey, this.audit(req)))
    response.setHeader('Cache-Control', 'private, no-store')
    return result
  }

  @Patch('avatar')
  async updateAvatar(@Req() req: any, @Query() query: Record<string, unknown>, @Headers('idempotency-key') idempotencyKey: string | undefined, @Body() payload: unknown, @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void }) {
    if (!query || Object.keys(query).length || !idempotencyKey) this.invalidRequest()
    const result = await this.call(() => this.accounts.updateStudentAvatar(this.actor(req), payload, idempotencyKey, this.audit(req)))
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
  private async call<T>(fn: () => Promise<T>, operation: 'view' | 'manage' = 'manage'): Promise<T> {
    try { return await fn() } catch (error) {
      if (!(error instanceof SelfAccountError)) throw error
      if (error.code === 'account_invalid_credentials') throw new HttpException({ code: 'current_password_invalid', message: '原密码错误' }, 400)
      if (error.code === 'account_version_conflict') throw new HttpException({ code: 'account_version_conflict', message: '账户状态已变更，请刷新后重试' }, 409)
      if (error.code === 'idempotency_conflict') throw new HttpException({ code: 'idempotency_conflict', message: '幂等请求冲突' }, 409)
      const status = error.code === 'account_invalid_request' ? 400 : error.code === 'account_forbidden' ? 403 : 503
      const message = error.code === 'account_invalid_request' ? '账户资料请求无效' : error.code === 'account_forbidden' ? operation === 'view' ? '当前角色无权查看账户' : '当前角色无权管理账户' : '账户服务暂不可用'
      throw new HttpException({ code: error.code, message }, status)
    }
  }
}
