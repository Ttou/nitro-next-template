/**
 * 应用入口：创建 Nest 实例、挂载日志、按环境生成 OpenAPI 文档并启动。
 */
import type { NestNodeApplication } from '@nestjs/platform-node'
import { NestFactory } from '@nestjs/core'
import { NodeAdapter } from '@nestjs/platform-node'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { NativeLogger } from 'nestjs-pino'
import { createSchema } from 'zod-openapi'
import { AppModule } from './app.module'
import { APP_ENV, AppEnvEnum } from './enums'
import { stripAdditionalProperties } from './openapi/schema'

/**
 * 初始化应用：装配适配器、日志与开发环境接口文档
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

  app.enableShutdownHooks()

  const instance = app.getHttpAdapter().getInstance()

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
    const document = SwaggerModule.createDocument(app, config, {
      standardSchemaConverter: (schema, { schemaType }) => {
        const converted = createSchema(schema as never, {
          io: schemaType,
          openapiVersion: '3.0.0',
        })

        if (schemaType === 'input') {
          return { schema: converted.schema, components: converted.components }
        }

        return {
          schema: stripAdditionalProperties(converted.schema),
          components: Object.fromEntries(
            Object.entries(converted.components ?? {})
              .map(([name, component]) => [
                name,
                stripAdditionalProperties(component),
              ]),
          ),
        }
      },
    })
    SwaggerModule.setup('openapi-legacy', app, document, { swaggerUiEnabled: false })
    // #endregion
  }

  await app.init()

  return instance
}
