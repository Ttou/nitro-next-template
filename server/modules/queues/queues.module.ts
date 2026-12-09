import type { DynamicModule } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { ConfigService } from '@nestjs/config'
import { BullModuleOptions } from '~server/configs'
import { LoginLogProcessor } from './login-log.processor'
import { MailProcessor } from './mail.processor'
import { OperLogProcessor } from './oper-log.processor'
import { QueueForRegister } from './queues.constant'
import { StorageOrphanProcessor } from './storage-orphan.processor'
import { StorageOrphanScheduler } from './storage-orphan.scheduler'

/**
 * 全局队列模块：注册 BullMQ 与各队列消费者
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
    LoginLogProcessor,
    MailProcessor,
    OperLogProcessor,
    StorageOrphanProcessor,
    StorageOrphanScheduler,
  ],
  exports: [BullModule],
  module: class QueuesModule {},
}
