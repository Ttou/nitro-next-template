import type { Redis } from 'ioredis'
import { Injectable } from '@nestjs/common'
import { HealthIndicatorService } from '@nestjs/terminus'
import { InjectRedis } from '~nestjs-modules/redis'
import { s3Disk } from '~server/config'

/** 单项检查的超时时间（毫秒），避免依赖无响应时探活请求一直挂起 */
export const HEALTH_CHECK_TIMEOUT_MS = 3000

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

/**
 * 对象存储探活：列一个对象验证凭证、桶与网络连通性，不产生写入
 */
@Injectable()
export class StorageHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  check(key: string) {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        await s3Disk.list({ limit: 1 })
      })
      .withTimeout(HEALTH_CHECK_TIMEOUT_MS)
  }
}
