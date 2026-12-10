import type { DynamicModule } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { BullModuleOptions, ConfigService } from '~server/config'
import { JobRunLogService } from './job-log.service'
import { JobProcessor } from './job.processor'
import { JobSchedulerService } from './job.scheduler'
import { JobTaskService } from './job.tasks'
import { LogRetentionProcessor } from './log-retention.processor'
import { LogRetentionScheduler } from './log-retention.scheduler'
import { LogRetentionService } from './log-retention.service'
import { LoginLogProcessor } from './login-log.processor'
import { MailProcessor } from './mail.processor'
import { OperLogProcessor } from './oper-log.processor'
import { QueueForRegister } from './queues.constant'
import { StorageOrphanProcessor } from './storage-orphan.processor'
import { StorageOrphanScheduler } from './storage-orphan.scheduler'
import { StorageOrphanService } from './storage-orphan.service'

/**
 * 全局队列模块：注册 BullMQ、定时任务调度与各队列消费者
 */
export const QueuesModule: DynamicModule = {
  global: true,
  imports: [
    BullModule.forRootAsync({
      useClass: BullModuleOptions,
      inject: [ConfigService],
    }),
    BullModule.registerQueue(...QueueForRegister),
  ],
  providers: [
    JobProcessor,
    JobRunLogService,
    JobSchedulerService,
    JobTaskService,
    LoginLogProcessor,
    LogRetentionProcessor,
    LogRetentionScheduler,
    LogRetentionService,
    MailProcessor,
    OperLogProcessor,
    StorageOrphanProcessor,
    StorageOrphanScheduler,
    StorageOrphanService,
  ],
  exports: [BullModule, JobSchedulerService, JobTaskService],
  module: class QueuesModule {},
}
