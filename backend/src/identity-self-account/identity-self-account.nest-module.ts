import { Module } from '@nestjs/common'
import { IDENTITY_SELF_ACCOUNT } from './identity-self-account'
import { IdentitySelfAccountService } from './identity-self-account.service'

@Module({
  providers: [IdentitySelfAccountService, { provide: IDENTITY_SELF_ACCOUNT, useExisting: IdentitySelfAccountService }],
  exports: [IDENTITY_SELF_ACCOUNT],
})
export class IdentitySelfAccountNestModule {}
