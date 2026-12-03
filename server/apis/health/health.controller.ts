/**
 * 健康检查接口，供负载均衡与容器探针探测依赖可用性。
 */
import type { Database } from '~db/database'
import { Controller, Get } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { ApiExcludeEndpoint } from '@nestjs/swagger'
import {
  HealthCheck,
  HealthCheckService,
  MemoryHealthIndicator,
} from '@nestjs/terminus'
import { XltIgnore } from '@xlt-token/nestjs'
import { sql } from 'drizzle-orm'
import { HttpHealthIndicator, QueueHealthIndicator, S3HealthIndicator } from '~server/customs'
import { UrlEnum } from '~server/enums'

/** 聚合数据库、S3、队列、堆内存与外部 IP 解析服务的可用性探测 */
@Controller()
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private memoryHealthIndicator: MemoryHealthIndicator,
    private httpHealthIndicator: HttpHealthIndicator,
    private s3HealthIndicator: S3HealthIndicator,
    private queueHealthIndicator: QueueHealthIndicator,
    @InjectDrizzle() private db: Database,
  ) {}

  /** 并发执行各项探测，任一依赖不可用时由 Terminus 返回 503 */
  @ApiExcludeEndpoint()
  @HealthCheck()
  @XltIgnore()
  @Get()
  check() {
    return this.health.check([
      () => this.checkDatabase(),
      () => this.s3HealthIndicator.pingCheck('s3', { timeout: 5_000 }),
      () => this.queueHealthIndicator.pingCheck('queues'),
      // 堆内存超过 512MB 即视为异常
      () => this.memoryHealthIndicator.checkHeap('memory', 512 * 1024 * 1024),
      () => this.httpHealthIndicator.pingCheck('ip-parser', UrlEnum.IP_PARSER, { timeout: 8_000 }),
    ])
  }

  private async checkDatabase() {
    await this.db.execute(sql`select 1`)

    return {
      database: { status: 'up' as const },
    }
  }
}
