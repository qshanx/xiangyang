import { SetMetadata } from '@nestjs/common'

export const ACTIVE_ROLE_KEY = 'activeRole'
export const ActiveRole = (role: string) => SetMetadata(ACTIVE_ROLE_KEY, role)
