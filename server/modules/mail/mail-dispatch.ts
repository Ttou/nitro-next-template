import type { MailerService } from '~server/core/mailer'
import type { QueueRegistry } from '~server/core/queue-registry'
import type { MailSendResult } from '~server/lib/mail/mailable'
import type { EnqueueMailInput, MailType } from '~server/lib/mail/mails'
import type { MailLogService } from './mail-log'
import { Component } from '~server/container/component'
import { isMailType, MAIL_REGISTRY, MAIL_SAMPLE_DATA } from '~server/lib/mail/mails'

function toArray(value: string | string[]) {
  return Array.isArray(value)
    ? value
    : [value]
}

/** 邮件业务入口：落日志、渲染校验主题、投递队列 */
export class MailDispatchService extends Component<{
  mail: MailerService
  queues: QueueRegistry
  mailLog: MailLogService
}> {
  static override readonly key = 'mailDispatch'
  static override readonly order = 270

  /** 业务统一入口：落日志、渲染校验主题、投递队列 */
  async enqueue(input: EnqueueMailInput) {
    const entry = MAIL_REGISTRY[input.mailType]
    const log = await this.deps.mailLog.createQueued(input, entry.template)

    try {
      const rendered = await this.deps.mail.mailer.render(entry.mail, {
        data: input.data,
        locale: input.locale,
        to: toArray(input.to),
      })

      await this.deps.mailLog.setSubject(log.id, rendered.subject)

      await this.deps.queues.mail.add('send', {
        ...input,
        logId: log.id,
      }, {
        jobId: log.id,
      })
    }
    catch (error) {
      await this.deps.mailLog.markFailed(log.id, error, 0)
      throw error
    }

    return log.id
  }

  /** 同步发送测试邮件，用于管理端连通性验证 */
  async sendTest(to: string): Promise<MailSendResult> {
    const entry = MAIL_REGISTRY.test
    const data = MAIL_SAMPLE_DATA.test
    const log = await this.deps.mailLog.createQueued({
      mailType: 'test',
      to,
      data,
    }, entry.template)

    try {
      const rendered = await this.deps.mail.mailer.render(entry.mail, { data })

      await this.deps.mailLog.setSubject(log.id, rendered.subject)

      const result = await this.deps.mail.mailer.send(entry.mail, {
        to,
        data,
        idempotencyKey: log.id,
      })

      await this.deps.mailLog.markSent(log.id, result)

      return result
    }
    catch (error) {
      await this.deps.mailLog.markFailed(log.id, error)
      throw error
    }
  }

  /** 开发环境预览模板，使用内置示例数据；参数既可以是邮件类型，也可以是模板名 */
  async preview(templateOrType: string) {
    const mailType: MailType | undefined = isMailType(templateOrType)
      ? templateOrType
      : (Object.keys(MAIL_REGISTRY) as MailType[])
          .find(key => MAIL_REGISTRY[key].template === templateOrType)

    if (!mailType) {
      return undefined
    }

    const entry = MAIL_REGISTRY[mailType]
    const message = await this.deps.mail.mailer.render(entry.mail, {
      data: MAIL_SAMPLE_DATA[mailType],
    })

    return {
      subject: message.subject,
      html: message.html ?? '',
      text: message.text ?? '',
    }
  }
}
