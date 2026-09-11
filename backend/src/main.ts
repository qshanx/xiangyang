import { config as loadDotenv } from 'dotenv'
import { NestFactory } from '@nestjs/core'
import { ValidationPipe, Logger } from '@nestjs/common'
import { NestExpressApplication } from '@nestjs/platform-express'
import { join } from 'path'
import { AppModule } from './app.module'

const runtimeConfig = loadDotenv()
// 发布脚本把该非敏感开关固化在生产 .env。PM2 可能保留旧轮次的 false；
// 仅对此发布开关以落盘配置为准，其他运行时变量仍维持原有优先级。
if (runtimeConfig.parsed?.AI_LEARNING_ROUND_ENABLED === 'true') {
  process.env.AI_LEARNING_ROUND_ENABLED = 'true'
}

// BigInt JSON serialization
;(BigInt.prototype as any).toJSON = function () {
  return Number(this)
}

async function bootstrap() {
  // JWT_SECRET 启动时强制校验
  if (!process.env.JWT_SECRET) {
    Logger.error('JWT_SECRET 环境变量未设置，系统启动失败')
    process.exit(1)
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule)
  // 扩大 body-parser 上限（编辑大文本内容需要）
  app.useBodyParser('json', { limit: '50mb' })

  // 静态文件服务（附件上传后可通过 /uploads 访问）
  app.useStaticAssets(join(__dirname, '..', 'uploads'), { prefix: '/uploads' })

  // 前端静态文件服务（生产部署时提供 SPA）
  const frontendDist = join(__dirname, '..', '..', 'frontend', 'dist')
  app.useStaticAssets(frontendDist)

  // 全局前缀
  app.setGlobalPrefix('api')

  // 全局验证管道
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  )

  // CORS - 多个允许来源使用英文逗号分隔
  const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  })

// SPA 回退：所有非 API 非 uploads 的请求返回 index.html
  app.use((req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next()
    }
    res.sendFile(join(frontendDist, 'index.html'))
  })

  const port = process.env.APP_PORT || process.env.PORT || 3001
  await app.listen(port, process.env.APP_HOST || '0.0.0.0')
  Logger.log(`☀️ 向阳学力后端服务已启动: http://0.0.0.0:${port}`, 'Bootstrap')
  Logger.log(`📡 API 基础路径: http://0.0.0.0:${port}/api`, 'Bootstrap')
  Logger.log(`🌐 局域网访问: http://<本机IP>:${port}`, 'Bootstrap')
}

bootstrap()
