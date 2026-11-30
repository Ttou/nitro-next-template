import type { ThrottlerAsyncOptions } from '@nestjs/throttler'
import type { RedisClient } from '~server/interfaces'
import type { IConfig } from '../config.interface'
import { getRedisConnectionToken } from '@nestjs-modules/ioredis'
import { ConfigService } from '@nestjs/config'
import { RedisThrottlerStorage } from '~server/customs'

export const throttlerModuleAsyncOptions: ThrottlerAsyncOptions = {
  inject: [
    ConfigService,
    getRedisConnectionToken(),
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
