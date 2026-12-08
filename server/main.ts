/**
 * 应用入口：创建 Nest 实例、挂载日志与 Basic Auth、按环境生成 OpenAPI 文档并启动。
 */
import type { NestNodeApplication } from '@nestjs/platform-node'
import { NestFactory } from '@nestjs/core'
import { NodeAdapter } from '@nestjs/platform-node'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { NativeLogger } from 'nestjs-pino'
import { AppModule } from './app.module'
import { sharedConfig } from './configs'
import { APP_ENV, AppEnvEnum } from './enums'
import { basicAuth } from './middlewares'

/**
 * 初始化应用：装配适配器、日志、Basic Auth 保护路径与开发环境接口文档
 */
export async function bootstrap() {
  const adpater = new NodeAdapter()
  const app = await NestFactory.create<NestNodeApplication>(
    AppModule,
    adpater,
    {
      abortOnError: false,
      bufferLogs: true,
    },
  )

  // 关闭钩子会触发各模块的 onModuleDestroy（含 Nacos 客户端释放）
  app.enableShutdownHooks()

  const instance = app.getHttpAdapter().getInstance()

  // #region 日志配置
  const logger = app.get(NativeLogger)
  app.useLogger(logger)
  app.flushLogs()
  // #endregion

  // #region Basic Auth 保护路径
  const { user, pass } = sharedConfig.basicAuth ?? {}
  const auth = basicAuth({
    users: user && pass
      ? { [user]: pass }
      : {},
    challenge: true,
  })

  // 面板必须始终挂载鉴权：未配置凭证时 users 为空，所有请求一律 401
  app.use('/bull-ui', auth)

  if (!user || !pass) {
    logger.warn('未配置 BASIC_AUTH_USER / BASIC_AUTH_PASS，/bull-ui 将拒绝所有访问')
  }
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

  return instance
}
