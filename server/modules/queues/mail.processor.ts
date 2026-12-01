import type { Type } from '@nestjs/common'
import type { Mailable } from '@nestjs/mail'
import type { Job } from 'bullmq'
import type { MailQueueData } from '~server/modules/mail/mail.types'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import { Mailer, MailError } from '@nestjs/mail'
import { UnrecoverableError } from 'bullmq'
import { MailLogService } from '~server/modules/mail/mail-log.service'
import { MAIL_REGISTRY } from '~server/modules/mail/mails'
import { QueueNameEnum } from './queues.constant'

/**
 * 邮件发送消费者：渲染并投递邮件，同步更新发送日志。
 *
 * 对不可恢复错误（如 5xx、凭证错误）抛 `UnrecoverableError` 停止重试，其余错误交给 BullMQ 退避重试。
 */
@Processor(QueueNameEnum.MAIL, { concurrency: 5 })
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name)

  constructor(
    private readonly mailer: Mailer,
    private readonly mailLogService: MailLogService,
  ) {
    super()
  }

  async process(job: Job<MailQueueData>) {
    const { mailType, logId, to, cc, bcc, locale, data } = job.data
    const entry = MAIL_REGISTRY[mailType]
    const MailClass = entry.mail as unknown as Type<Mailable<unknown>>
    const attempt = job.attemptsMade + 1

    await this.mailLogService.markSending(logId, attempt)

    try {
      const result = await this.mailer.send(MailClass, {
        to,
        cc,
        bcc,
        locale,
        data,
        idempotencyKey: job.id ?? logId,
      })

      await this.mailLogService.markSent(logId, result)

      return result
    }
    catch (error) {
      await this.mailLogService.markFailed(logId, error, attempt)

      // 5xx、凭证错误等重试也不会成功，交给 BullMQ 直接进入失败队列
      if (error instanceof MailError && error.permanent) {
        this.logger.warn(`邮件永久失败，停止重试：${logId}`)

        throw new UnrecoverableError(error.message)
      }

      throw error
    }
  }
}
