import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Global, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { CoursesAdminModule } from '../src/courses-admin/courses-admin.module'
import { LessonFixedQuestionBankService } from '../src/courses-admin/lesson-fixed-question-bank.service'

@Global()
@Module({ providers: [{ provide: 'PRISMA', useValue: {} }], exports: ['PRISMA'] })
class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, CoursesAdminModule] })
class CourseStartupModule {}

test('课程管理模块能通过真实 Nest 依赖装配启动，无需访问数据库或模型', async () => {
  const app = await NestFactory.createApplicationContext(CourseStartupModule, { logger: false, abortOnError: false })
  try { assert.ok(app.get(LessonFixedQuestionBankService)) }
  finally { await app.close() }
})
