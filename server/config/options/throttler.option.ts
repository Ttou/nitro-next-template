import type { ThrottlerAsyncOptions } from '@nestjs/throttler'
import type { RedisClient } from '~server/interfaces'
import type { IConfig } from '../config.interface'
import { REDIS_CLIENT } from '~nestjs-modules/redis'
import { RedisThrottlerStorage } from '~server/customs'
import { ConfigService } from '../config.service'

/**
 * 限流模块异步注册参数：把配置中的秒级窗口换算为毫秒，并以 Redis 作为计数存储（多实例共享）
 */
export const throttlerModuleAsyncOptions: ThrottlerAsyncOptions = {
  inject: [
    ConfigService,
    REDIS_CLIENT,
  ],
  useFactory: (configService: ConfigService, redis: RedisClient) => {
    const { limit, windowSeconds } = configService.getOrThrow<IConfig['rate-limit']>('rate-limit')

    return {
      throttlers: [
        {
          name: 'default',
          // @nestjs/throttler 的 ttl 单位为毫秒
          ttl: windowSeconds * 1000,
          limit,
        },
      ],
      storage: new RedisThrottlerStorage(redis),
    }
  },
}
