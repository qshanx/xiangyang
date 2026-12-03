import 'reflect-metadata'
import { Global, Module, ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { NestExpressApplication } from '@nestjs/platform-express'
import { PrismaClient } from '@prisma/client'
import { join } from 'node:path'
import { ClassesModule } from '../../src/classes/classes.module'
import { SchoolOrganizationModule } from '../../src/school-organization/school-organization.module'

export async function startSchoolOrganizationHttp(db: PrismaClient, dist?: string) {
  process.env.JWT_SECRET ||= 'school-organization-local-fixture-only'
  const { AuthModule } = await import('../../src/auth/auth.module')
  @Global()
  @Module({ providers: [{ provide: 'PRISMA', useValue: db }], exports: ['PRISMA'] })
  class FixtureDatabase {}
  @Module({ imports: [FixtureDatabase, AuthModule, SchoolOrganizationModule, ClassesModule] })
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
    const http = app.getHttpAdapter().getInstance()
    http.get('/api/courses-admin/lookups/grades', async (_req: any, res: any) => res.json({ data: await db.grade.findMany({ select: { id: true, name: true } }) }))
    http.get('/api/projects/dashboard/stats', (_req: any, res: any) => res.json({ students: 0, classes: 0, courses: 0, knowledgeBases: 0 }))
    http.get(/^\/(?!api(?:\/|$)).*/, (_req: any, res: any) => res.sendFile(join(dist, 'index.html')))
  }
  await app.listen(0, '127.0.0.1')
  return { app, origin: await app.getUrl() }
}
