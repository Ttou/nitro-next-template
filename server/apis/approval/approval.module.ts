import { Module } from '@nestjs/common'
import { ApprovalStreamController } from './approval-stream.controller'
import { ApprovalStreamService } from './approval-stream.service'
import { ApprovalWorkflowStatusListener } from './approval-workflow-status.listener'
import { ApprovalNotifier } from './approval.notifier'
import { ApprovalInstanceWorkflow } from './approval.workflow'
import { ApprovalApproverService } from './approver.service'
import { ApprovalArchiveProcessor } from './archive/approval-archive.processor'
import { ApprovalArchiveScheduler } from './archive/approval-archive.scheduler'
import { ApprovalArchiveService } from './archive/approval-archive.service'
import { ApprovalCandidateService } from './candidate.service'
import { ApprovalDelegationController } from './delegation/delegation.controller'
import { ApprovalDelegationService } from './delegation/delegation.service'
import { ApprovalInstanceQueryService } from './instance/instance-query.service'
import { ApprovalInstanceController } from './instance/instance.controller'
import { ApprovalInstanceService } from './instance/instance.service'
import { ApprovalPeriodicService } from './periodic/periodic.service'
import { ApprovalPeriodicWorkflow } from './periodic/periodic.workflow'
import { ApprovalStatisticsController } from './statistics/statistics.controller'
import { ApprovalStatisticsService } from './statistics/statistics.service'
import { ApprovalTaskController } from './task/task.controller'
import { ApprovalTaskService } from './task/task.service'
import { ApprovalTemplateController } from './template/template.controller'
import { ApprovalTemplateService } from './template/template.service'

/**
 * 审批模块：编排层 + 模板 / 实例 / 任务三组接口。
 *
 * `@Workflow()` 的类就是普通 provider，构造注入照常；`WorkflowClient`、`EntityManager`、
 * `ContextService`、`TransactionHost` 分别由全局模块提供，这里无需导入。
 */
@Module({
  controllers: [
    ApprovalTemplateController,
    ApprovalInstanceController,
    ApprovalTaskController,
    ApprovalStatisticsController,
    ApprovalDelegationController,
    ApprovalStreamController,
  ],
  providers: [
    ApprovalInstanceWorkflow,
    ApprovalPeriodicWorkflow,
    ApprovalArchiveProcessor,
    ApprovalArchiveScheduler,
    ApprovalArchiveService,
    ApprovalInstanceService,
    ApprovalInstanceQueryService,
    ApprovalApproverService,
    ApprovalCandidateService,
    ApprovalDelegationService,
    ApprovalPeriodicService,
    ApprovalTemplateService,
    ApprovalTaskService,
    ApprovalStatisticsService,
    ApprovalNotifier,
    ApprovalWorkflowStatusListener,
    ApprovalStreamService,
  ],
})
export class ApprovalModule {}
