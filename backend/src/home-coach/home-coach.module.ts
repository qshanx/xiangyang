import { Module } from '@nestjs/common'
import { RagModule } from '../rag/rag.module'
import { HomeCoachController } from './home-coach.controller'
import { HomeCoachService } from './home-coach.service'
@Module({ imports: [RagModule], controllers: [HomeCoachController], providers: [HomeCoachService] })
export class HomeCoachModule {}
