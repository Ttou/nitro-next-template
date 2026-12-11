import type { Redis } from 'ioredis'
import { Injectable } from '@nestjs/common'
import { HealthIndicatorService } from '@nestjs/terminus'
import { InjectRedis } from '~nestjs-modules/redis'
import { HEALTH_CHECK_TIMEOUT_MS } from '../health.constant'

/**
 * Redis 探活：`PING` 往返，异常由 terminus 转为 down 并附上原因
 */
@Injectable()
export class RedisHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    @InjectRedis() private readonly redis: Redis,
  ) {}

  check(key: string) {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        await this.redis.ping()
      })
      .withTimeout(HEALTH_CHECK_TIMEOUT_MS)
  }
}
