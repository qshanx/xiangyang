import { Global, Module, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

@Global()
@Module({
  providers: [
    {
      provide: 'PRISMA',
      useFactory: () => {
        return new PrismaClient({
          log: process.env.APP_ENV === 'development'
            ? ['warn', 'error']
            : ['error'],
          // 连接池配置：使用默认连接数（num_cpus*2+1）避免人为瓶颈
          // pool_timeout=5：等待连接超时5秒，超时后报错而不是无限等待
          datasources: {
            db: {
              url: `${process.env.DATABASE_URL}${process.env.DATABASE_URL?.includes('?') ? '&' : '?'}pool_timeout=5`,
            },
          },
        })
      },
    },
    {
      provide: 'DATABASE_SERVICE',
      useFactory: (prisma: PrismaClient) => {
        const logger = new Logger('Database')
        ;(async () => {
          try {
            await prisma.$connect()
            logger.log('✅ PostgreSQL 数据库连接成功')
          } catch (error) {
            logger.warn('⚠️ PostgreSQL 数据库未就绪，请确保数据库已启动')
          }
        })()
        return prisma
      },
      inject: ['PRISMA'],
    },
  ],
  exports: ['PRISMA'],
})
export class DatabaseModule {}
