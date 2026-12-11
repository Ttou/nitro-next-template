import { Injectable } from '@nestjs/common'
import { HealthIndicatorService } from '@nestjs/terminus'
import { WorkflowClient } from '@nestjs/workflows'
import { HEALTH_CHECK_TIMEOUT_MS } from '../health.constant'

/**
 * 工作流探活：存在 failed 实例即视为不健康，避免编排层静默停摆。
 *
 * 只读 `list()` 不写库；失败实例需要在管理端排查原因后手动 retry。
 */
@Injectable()
export class WorkflowHealthIndicator {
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
          limit: 1,
        })

        if (failed.length > 0) {
          throw new Error('存在失败的审批工作流实例，请排查后重试')
        }

        return { failed: 0 }
      })
      .withTimeout(HEALTH_CHECK_TIMEOUT_MS)
  }
}
