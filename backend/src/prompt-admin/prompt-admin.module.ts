import { Module } from '@nestjs/common'
import { PromptAdminController } from './prompt-admin.controller'
import { PromptAdminService } from './prompt-admin.service'
import { TEACHING_INSTRUCTIONS } from './public'
import { RagModule } from '../rag/rag.module'

@Module({ imports: [RagModule], controllers: [PromptAdminController], providers: [PromptAdminService,
  { provide: TEACHING_INSTRUCTIONS, useExisting: PromptAdminService },
], exports: [TEACHING_INSTRUCTIONS] })
export class PromptAdminModule {}
