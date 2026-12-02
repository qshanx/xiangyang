import 'reflect-metadata'
import { Global, Module, ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { PrismaClient } from '@prisma/client'
import type { Express } from 'express'
import { join } from 'node:path'
import { StudentTeachingClassInviteController } from '../../src/teacher/student-teaching-class-invite.controller'
import { TeacherClassSetupController } from '../../src/teacher/teacher-class-setup.controller'
import { TeacherClassSetupService } from '../../src/teacher/teacher-class-setup.service'

export async function startTeachingClassInviteHttp(prisma: PrismaClient, dist?: string) {
  process.env.JWT_SECRET = 'teaching-class-invite-local-fixture-only'
  const { AuthModule } = await import('../../src/auth/auth.module')

  @Global()
  @Module({ providers: [{ provide: 'PRISMA', useValue: prisma }], exports: ['PRISMA'] })
  class FixtureDatabase {}

  @Module({
    imports: [FixtureDatabase, AuthModule],
    controllers: [TeacherClassSetupController, StudentTeachingClassInviteController],
    providers: [TeacherClassSetupService],
  })
  class FixtureModule {}

  const app = await NestFactory.create<NestExpressApplication>(FixtureModule, { logger: false, abortOnError: false })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }))
  if (dist) {
    app.useStaticAssets(dist)
    const http: Express = app.getHttpAdapter().getInstance()
    http.get(/^\/(?!api(?:\/|$)).*/, (_request, response) => response.sendFile(join(dist, 'index.html')))
  }
  await app.listen(0, '127.0.0.1')
  return { app, origin: await app.getUrl() }
}
