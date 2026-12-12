import { Injectable, Logger } from '@nestjs/common'
import { HealthIndicatorService } from '@nestjs/terminus'
import { WorkflowClient } from '@nestjs/workflows'
import { HEALTH_CHECK_TIMEOUT_MS } from '../health.constant'

/**
 * 工作流探活：只确认编排层可查询，业务实例失败不再影响就绪状态。
 *
 * failed 实例属于业务异常而非基础设施故障，数量在 details 中暴露并由管理端排查；
 * 若把业务失败当成 readiness 失败，单张审批单就会让整个实例被摘流。
 */
@Injectable()
export class WorkflowHealthIndicator {
  private readonly logger = new Logger(WorkflowHealthIndicator.name)

  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    private readonly client: WorkflowClient,
  ) {}

  check(key: string) {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        const failed = await this.client.list({
          status: 'failed',
          limit: 100,
        })

        if (failed.length > 0) {
          this.logger.warn(`存在 ${failed.length} 个失败的审批工作流实例，请排查后重试`)
        }

        return { failed: failed.length }
      })
      .withTimeout(HEALTH_CHECK_TIMEOUT_MS)
  }
}
