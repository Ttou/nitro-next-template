import type { LoggerModuleAsyncParams } from 'nestjs-pino'
import type { IConfig } from '../config.interface'
import { ConfigService } from '../config.service'

/**
 * Pino 日志模块的异步注册参数，按环境切换输出格式与脱敏策略
 */
export const loggerModuleAsyncOptions: LoggerModuleAsyncParams = {
  useFactory: (configService: ConfigService) => {
    return configService.getOrThrow<IConfig['logger']>('logger')
  },
  inject: [ConfigService],
}
