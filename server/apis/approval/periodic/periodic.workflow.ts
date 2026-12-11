import type { WorkflowContext } from '@nestjs/workflows'
import { Injectable } from '@nestjs/common'
import { Workflow } from '@nestjs/workflows'
import { APPROVAL_PERIODIC_WORKFLOW_NAME } from '../approval.steps'
import { ApprovalPeriodicService } from './periodic.service'

/**
 * 周期性审批工作流：一次运行只做一件事——按模板与发起人生成一张审批实例。
 *
 * 实例创建放在 `ctx.step()` 里，重放时直接取 journal 结果，不会重复生成。
 */
@Workflow(APPROVAL_PERIODIC_WORKFLOW_NAME)
@Injectable()
export class ApprovalPeriodicWorkflow {
  constructor(
    private readonly periodicService: ApprovalPeriodicService,
  ) {}

  async run(ctx: WorkflowContext, input: { templateId: string, applicantId: string }): Promise<void> {
    await ctx.step('submit-periodic-instance', () =>
      this.periodicService.submitOccurrence(input))
  }
}
