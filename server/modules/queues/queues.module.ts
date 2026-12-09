import type { DynamicModule } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { ConfigService } from '@nestjs/config'
import { BullModuleOptions } from '~server/configs'
import { JobRunLogService } from './job-log.service'
import { JobProcessor } from './job.processor'
import { JobSchedulerService } from './job.scheduler'
import { JobTaskService } from './job.tasks'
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
    MailProcessor,
    OperLogProcessor,
    StorageOrphanProcessor,
    StorageOrphanScheduler,
    StorageOrphanService,
  ],
  exports: [BullModule, JobSchedulerService, JobTaskService],
  module: class QueuesModule {},
}
