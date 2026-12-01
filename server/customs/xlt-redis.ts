import type { RedisClient } from '~server/interfaces'
import { InjectRedis } from '@nestjs-modules/ioredis'
import { Injectable } from '@nestjs/common'
import { IORedisStore } from '@xlt-token/store-redis'

/**
 * Xlt Token 的 Redis 存储实现，复用应用统一的 Redis 连接持久化令牌
 */
@Injectable()
export class CustomXltRedis extends IORedisStore {
  constructor(
    @InjectRedis() redisClient: RedisClient,
  ) {
    super(redisClient)
  }
}
