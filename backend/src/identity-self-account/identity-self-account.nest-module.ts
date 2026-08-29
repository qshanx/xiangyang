import { Module } from '@nestjs/common'
import { IDENTITY_SELF_ACCOUNT } from './identity-self-account'
import { LEGACY_STUDENT_PROFILE_COMPATIBILITY } from './legacy-student-profile-compatibility'
import { IdentitySelfAccountService } from './identity-self-account.service'

@Module({
  providers: [
    IdentitySelfAccountService,
    { provide: IDENTITY_SELF_ACCOUNT, useExisting: IdentitySelfAccountService },
    { provide: LEGACY_STUDENT_PROFILE_COMPATIBILITY, useExisting: IdentitySelfAccountService },
  ],
  exports: [IDENTITY_SELF_ACCOUNT, LEGACY_STUDENT_PROFILE_COMPATIBILITY],
})
export class IdentitySelfAccountNestModule {}
