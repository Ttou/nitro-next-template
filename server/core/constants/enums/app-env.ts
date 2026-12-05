import { env } from 'node:process'
import { Enum } from 'enum-plus'

/**
 * 运行环境枚举，取自环境变量 `APP_ENV`，用于按环境切换配置与行为
 */
export const AppEnvEnum = Enum({
  /** 本地开发：使用内置默认值，带 Swagger 与详细日志 */
  DEV: 'dev',
  /** 生产环境：配置由外部注入，缺失关键配置时启动失败 */
  PROD: 'prod',
})

export type IAppEnvEnumValue = typeof AppEnvEnum.valueType

export const APP_ENV = env.APP_ENV as IAppEnvEnumValue
