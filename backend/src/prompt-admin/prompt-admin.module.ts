import { Module } from '@nestjs/common'
import { PromptAdminController } from './prompt-admin.controller'
import { PromptAdminService } from './prompt-admin.service'

@Module({ controllers: [PromptAdminController], providers: [PromptAdminService], exports: [PromptAdminService] })
export class PromptAdminModule {}
