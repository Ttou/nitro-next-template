/**
 * 应用入口：创建 Nest 实例、挂载日志、按环境生成 OpenAPI 文档并启动。
 */
import type { NestNodeApplication } from '@nestjs/platform-node'
import { env } from 'node:process'
import { NestFactory } from '@nestjs/core'
import { NodeAdapter } from '@nestjs/platform-node'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { NativeLogger } from 'nestjs-pino'
import { AppModule } from './app.module'
import { APP_ENV, AppEnvEnum } from './constants'
import { startTelemetry } from './telemetry/telemetry'

/**
 * 初始化应用：装配适配器、日志与开发环境接口文档
 */
export async function bootstrap(): Promise<NestNodeApplication> {
  // 遥测 SDK 必须先于 Nest 实例注册全局 provider
  startTelemetry()

  const adpater = new NodeAdapter()
  const app = await NestFactory.create<NestNodeApplication>(
    AppModule,
    adpater,
    {
      abortOnError: false,
      bufferLogs: true,
    },
  )

  // 关闭钩子会触发各模块的 onModuleDestroy（含 Nacos、Redis 客户端释放）
  app.enableShutdownHooks()

  // #region 日志配置
  const logger = app.get(NativeLogger)
  app.useLogger(logger)
  app.flushLogs()
  // #endregion

  if (APP_ENV === AppEnvEnum.DEV) {
    // #region Swagger 接口文档配置
    const config = new DocumentBuilder()
      .setTitle('Nitro Template')
      .setDescription('Nitro 模板接口文档')
      .setVersion('1.0')
      .addBearerAuth()
      .build()
    const document = SwaggerModule.createDocument(app, config)
    SwaggerModule.setup('openapi', app, document, { swaggerUiEnabled: false })
    // #endregion
  }

  await app.init()

  // 生产产物由自身监听端口；开发期请求由 Vite 中间件转交给 Nest
  if (APP_ENV === AppEnvEnum.PROD) {
    await app.listen(Number(env.PORT ?? 3000))
  }

  return app
}
