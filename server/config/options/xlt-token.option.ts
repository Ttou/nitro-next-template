import type { XltTokenModuleAsyncOptions } from '@xlt-token/nestjs'
import type { IConfig } from '../config.interface'
import { CustomXltRedis, CustomXltStp } from '~server/customs'
import { ConfigService } from '../config.service'

/**
 * Xlt Token 鉴权模块异步注册参数：持久化到自定义 Redis 存储，权限查询走自定义 Stp 实现
 */
export const xltTokenModuleAsyncOptions: XltTokenModuleAsyncOptions = {
  isGlobal: true,
  stpInterface: CustomXltStp,
  store: {
    useClass: CustomXltRedis,
  },
  useFactory: (configService: ConfigService) => {
    return configService.getOrThrow<IConfig['xlt-token']>('xlt-token')
  },
  inject: [ConfigService],
}
