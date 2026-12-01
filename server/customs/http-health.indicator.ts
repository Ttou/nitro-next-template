import type { HealthCheckAttempt } from '@nestjs/terminus'
import type { AlovaInstance } from '~nestjs-modules/alova'
import { Injectable } from '@nestjs/common'
import { HealthIndicatorService } from '@nestjs/terminus'
import { InjectAlova } from '~nestjs-modules/alova'

/**
 * HTTP 健康检查指标，用于探测外部依赖地址是否可达
 */
export interface HttpHealthIndicatorOptions {
  /** 请求方法，默认 GET */
  method?: string
  /** 查询参数 */
  params?: Record<string, any>
  /** 请求头 */
  headers?: Record<string, any>
  /** 请求体，通常配合 POST 等方法使用 */
  data?: any
  /** 超时时间（毫秒），不传则沿用 Alova 默认值 */
  timeout?: number
}

/**
 * 基于 Alova 的 HTTP 健康探针，探测结果会纳入 `/health` 汇总
 */
@Injectable()
export class HttpHealthIndicator {
  constructor(
    @InjectAlova() private readonly alova: AlovaInstance,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  /**
   * 通过 GET 请求探测目标地址的健康状态
   */
  pingCheck<const Key extends string>(
    key: Key,
    url: string,
    options: HttpHealthIndicatorOptions = {},
  ): HealthCheckAttempt<Key> {
    return this.requestCheck(key, url, { ...options, method: 'GET' })
  }

  /**
   * 通过指定请求方法探测目标地址的健康状态
   */
  requestCheck<const Key extends string>(
    key: Key,
    url: string,
    options: HttpHealthIndicatorOptions = {},
  ): HealthCheckAttempt<Key> {
    const method = options.method ?? 'GET'

    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        await this.alova.Request({ url, ...options, method })

        return { url, method }
      })
  }
}
