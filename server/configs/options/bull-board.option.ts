import type { IConfig } from '../config.interface'
import { ConfigService } from '@nestjs/config'

/**
 * Bull Board 面板的异步注册参数，从全局配置读取 `bull-board` 命名空间
 */
export const bullBoardModuleAsyncOptions = {
  useFactory: (configService: ConfigService) => {
    return configService.getOrThrow<IConfig['bull-board']>('bull-board')
  },
  inject: [ConfigService],
}
