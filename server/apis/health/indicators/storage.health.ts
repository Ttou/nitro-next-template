import { Injectable } from '@nestjs/common'
import { HealthIndicatorService } from '@nestjs/terminus'
import { s3Disk } from '~server/config'
import { HEALTH_CHECK_TIMEOUT_MS } from '../health.constant'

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
