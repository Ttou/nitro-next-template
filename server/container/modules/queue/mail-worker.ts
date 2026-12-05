import type { Job } from 'bullmq'
import type { MailService } from '~server/container/infra/mail'
import type { Queues } from '~server/container/infra/queues'
import type { MailLogService } from '~server/container/modules/mail/mail-log'
import type { MailQueueData } from '~server/lib/mail/mails'
import { UnrecoverableError } from 'bullmq'
import { QueueNameEnum } from '~server/constants'
import { QueueWorker } from '~server/container/worker'
import { createLogger } from '~server/lib/logger'
import { MailError } from '~server/lib/mail/mailable'
import { MAIL_REGISTRY } from '~server/lib/mail/mails'

const logger = createLogger('mail')

/**
 * 邮件发送消费者：渲染并投递邮件，同步更新发送日志。
 *
 * 对不可恢复错误（如 5xx、凭证错误）抛 `UnrecoverableError` 停止重试，
 * 其余错误交给 BullMQ 退避重试。
 */
export class MailWorker extends QueueWorker<MailQueueData, {
  queues: Queues
  mail: MailService
  mailLog: MailLogService
}> {
  static override readonly key = 'mailWorker'
  static override readonly order = 420

  readonly workerName = 'mail'
  readonly queueName = QueueNameEnum.MAIL
  readonly concurrency = 5

  async process(job: Job<MailQueueData>): Promise<unknown> {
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
        logger.warn(`永久失败，停止重试：${logId}`)
        throw new UnrecoverableError(error.message)
      }

      throw error
    }
  }
}
