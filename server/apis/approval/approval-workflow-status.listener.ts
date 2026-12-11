import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { Subscription } from 'rxjs'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable, Logger } from '@nestjs/common'
import { WorkflowEvents } from '@nestjs/workflows'
import { SysApprovalInstanceEntity } from '~db/entities'
import { APPROVAL_WORKFLOW_NAME, APPROVAL_WORKFLOW_STATUS } from './approval.steps'

/**
 * 把工作流生命周期事件同步到 `sys_approval_instance.workflow_status`，供列表排障与「重试」按钮判断。
 *
 * 只监听本审批工作流：失败写 `failed`，被 retry 时改回 `running`；
 * 写库失败只记日志，不影响工作流本身。
 */
@Injectable()
export class ApprovalWorkflowStatusListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ApprovalWorkflowStatusListener.name)
  private subscription?: Subscription

  constructor(
    private readonly em: EntityManager,
    private readonly events: WorkflowEvents,
  ) {}

  onModuleInit() {
    this.subscription = this.events.events$.subscribe((event) => {
      if (event.workflow !== APPROVAL_WORKFLOW_NAME) {
        return
      }

      if (event.type === 'workflow-failed') {
        void this.updateStatus(event.id, APPROVAL_WORKFLOW_STATUS.failed)
      }
      else if (event.type === 'workflow-retried') {
        void this.updateStatus(event.id, APPROVAL_WORKFLOW_STATUS.running)
      }
    })
  }

  onModuleDestroy() {
    this.subscription?.unsubscribe()
  }

  private async updateStatus(instanceId: string, workflowStatus: string) {
    try {
      await this.em.fork().nativeUpdate(SysApprovalInstanceEntity, {
        id: instanceId,
      }, {
        workflowStatus,
      })
    }
    catch (error) {
      this.logger.warn(`审批工作流状态回写失败（${instanceId} → ${workflowStatus}）：${String(error)}`)
    }
  }
}
