import { BadRequestException, Controller, Get, Headers, HttpException, Inject, Patch, Post, Query, Req, Body } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { IDENTITY_SELF_ACCOUNT, type IdentitySelfAccount, type SelfAccountActor } from '../identity-self-account/identity-self-account'
import { SelfAccountError } from '../identity-self-account/identity-self-account.service'

@ActiveRole('parent')
@Controller('parent')
export class ParentSelfAccountController {
  constructor(@Inject(IDENTITY_SELF_ACCOUNT) private readonly accounts: IdentitySelfAccount) {}

  @Get('account')
  read(@Req() req: any, @Query() query: Record<string, unknown>) {
    this.requireEmptyQuery(query)
    this.requireNoBody(req)
    return this.call(() => this.accounts.readSelfAccount(this.actor(req), this.audit(req)))
  }

  @Patch('account')
  update(@Req() req: any, @Query() query: Record<string, unknown>, @Headers('idempotency-key') idempotencyKey: string | undefined, @Body() payload: unknown) {
    this.requireEmptyQuery(query)
    if (!idempotencyKey) this.invalidRequest()
    this.rejectTargetReference(payload)
    return this.call(() => this.accounts.updateSelfProfile(this.actor(req), payload, idempotencyKey, this.audit(req)))
  }

  @Post('account/password')
  password(@Req() req: any, @Query() query: Record<string, unknown>, @Body() payload: unknown) {
    this.requireEmptyQuery(query)
    this.rejectTargetReference(payload)
    return this.call(() => this.accounts.changeSelfPassword(this.actor(req), payload, this.audit(req)))
  }

  private actor(req: any): SelfAccountActor {
    return { userId: req.user.id, activeRole: 'parent' }
  }
  private audit(req: any) { return { ipAddress: typeof req?.ip === 'string' ? req.ip : null } }
  private requireEmptyQuery(query: Record<string, unknown>) { if (!query || Object.keys(query).length) this.invalidRequest() }
  private requireNoBody(req: any) {
    const contentLength = req?.headers?.['content-length']
    if (req?.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')) this.invalidRequest()
  }
  private rejectTargetReference(payload: unknown) {
    if (payload && !Array.isArray(payload) && typeof payload === 'object'
      && ['id', 'userId', 'targetUserId', 'targetId', 'accountId', 'targetAccountId']
        .some(key => Object.prototype.hasOwnProperty.call(payload, key))) this.invalidRequest()
  }
  private invalidRequest(): never { throw new BadRequestException({ code: 'account_invalid_request', message: '账户资料请求无效' }) }
  private async call<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn() } catch (error) {
      if (!(error instanceof SelfAccountError)) throw error
      const status = error.code === 'account_invalid_request' ? 400 : error.code === 'account_invalid_credentials' ? 401 : error.code === 'account_forbidden' ? 403 : error.code === 'account_version_conflict' || error.code === 'idempotency_conflict' ? 409 : 503
      const message = error.code === 'account_invalid_request' ? '账户资料请求无效' : error.code === 'account_invalid_credentials' ? '账户凭据无效' : error.code === 'account_forbidden' ? '当前角色无权管理账户' : error.code === 'account_version_conflict' ? '账户状态已变更，请刷新后重试' : error.code === 'idempotency_conflict' ? '幂等请求冲突' : '账户服务暂不可用'
      throw new HttpException({ code: error.code, message }, status)
    }
  }
}
