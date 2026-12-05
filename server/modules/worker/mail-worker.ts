import type { Job } from 'bullmq'
import type { MailerService } from '~server/core/mailer'
import type { QueueRegistry } from '~server/core/queue-registry'
import type { IMailQueueData } from '~server/lib/mail/mails'
import type { MailLogService } from '~server/modules/mail/mail-log'
import { UnrecoverableError } from 'bullmq'
import { QueueWorker } from '~server/container/queue-worker'
import { QueueNameEnum } from '~server/core/constants'
import { MailError } from '~server/lib/mail/mailable'
import { MAIL_REGISTRY } from '~server/lib/mail/mails'

/**
 * 邮件发送消费者：渲染并投递邮件，同步更新发送日志。
 *
 * 对不可恢复错误（如 5xx、凭证错误）抛 `UnrecoverableError` 停止重试，
 * 其余错误交给 BullMQ 退避重试。
 */
export class MailWorker extends QueueWorker<IMailQueueData, {
  queues: QueueRegistry
  mail: MailerService
  mailLog: MailLogService
}> {
  static override readonly key = 'mailWorker'
  static override readonly order = 420

  readonly workerName = 'mail'
  readonly queueName = QueueNameEnum.MAIL
  readonly concurrency = 5

  async process(job: Job<IMailQueueData>): Promise<unknown> {
    const { mailType, logId, to, cc, bcc, locale, data } = job.data
    const entry = MAIL_REGISTRY[mailType]
    const attempt = job.attemptsMade + 1

    await this.deps.mailLog.markSending(logId, attempt)

    try {
      const result = await this.deps.mail.mailer.send(entry.mail, {
        to,
        cc,
        bcc,
        locale,
        data,
        idempotencyKey: job.id ?? logId,
      })

      await this.deps.mailLog.markSent(logId, result)

      return result
    }
    catch (error) {
      await this.deps.mailLog.markFailed(logId, error, attempt)

      if (error instanceof MailError && error.permanent) {
        this.logger.warn(`永久失败，停止重试：${logId}`)
        throw new UnrecoverableError(error.message)
      }

      throw error
    }
  }
}
