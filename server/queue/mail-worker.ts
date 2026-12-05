import type { Job } from 'bullmq'
import type { MailQueueData } from '~server/lib/mail/mails'
import { UnrecoverableError, Worker } from 'bullmq'
import { QueueNameEnum } from '~server/constants'
import { resolve } from '~server/container'
import { MailService } from '~server/container/infra/mail'
import { getBullConnection, getBullPrefix } from '~server/container/infra/queues'
import { MailLogService } from '~server/container/modules/mail/mail-log'
import { createLogger } from '~server/lib/logger'
import { MailError } from '~server/lib/mail/mailable'
import { MAIL_REGISTRY } from '~server/lib/mail/mails'

const logger = createLogger('mail')

/**
 * 邮件发送消费者：渲染并投递邮件，同步更新发送日志。
 *
 * 对不可恢复错误（如 5xx、凭证错误）抛 `UnrecoverableError` 停止重试，其余错误交给 BullMQ 退避重试。
 */
function createMailProcessor() {
  return async (job: Job<MailQueueData>) => {
    const { mailType, logId, to, cc, bcc, locale, data } = job.data
    const entry = MAIL_REGISTRY[mailType]
    const attempt = job.attemptsMade + 1

    await resolve(MailLogService).markSending(logId, attempt)

    try {
      const result = await resolve(MailService).mailer.send(entry.mail, {
        to,
        cc,
        bcc,
        locale,
        data,
        idempotencyKey: job.id ?? logId,
      })

      await resolve(MailLogService).markSent(logId, result)

      return result
    }
    catch (error) {
      await resolve(MailLogService).markFailed(logId, error, attempt)

      if (error instanceof MailError && error.permanent) {
        logger.warn(`永久失败，停止重试：${logId}`)
        throw new UnrecoverableError(error.message)
      }

      throw error
    }
  }
}

export function startMailWorker() {
  const worker = new Worker(QueueNameEnum.MAIL, createMailProcessor(), {
    prefix: getBullPrefix(),
    connection: getBullConnection(),
    concurrency: 5,
  })

  worker.on('failed', (job, error) => {
    logger.error(`任务失败 job=${job?.id ?? '-'}: ${error.message}`)
  })

  return worker
}
