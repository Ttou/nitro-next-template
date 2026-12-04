import type { MailSendResult } from '~server/lib/mail/mailable'
import type { EnqueueMailInput, MailType } from '~server/lib/mail/mails'
import { getMailer } from '~server/infra/providers/mail'
import { getMailQueue } from '~server/infra/providers/queues'
import { isMailType, MAIL_REGISTRY, MAIL_SAMPLE_DATA } from '~server/lib/mail/mails'
import { createQueuedLog, markMailLogFailed, markMailLogSent, setMailLogSubject } from './mail-log'

function toArray(value: string | string[]) {
  return Array.isArray(value)
    ? value
    : [value]
}

/** 业务统一入口：落日志、渲染校验主题、投递队列 */
export async function enqueueMail(input: EnqueueMailInput) {
  const entry = MAIL_REGISTRY[input.mailType]
  const log = await createQueuedLog(input, entry.template)

  try {
    const rendered = await getMailer().render(entry.mail, {
      data: input.data,
      locale: input.locale,
      to: toArray(input.to),
    })

    await setMailLogSubject(log.id, rendered.subject)

    await getMailQueue().add('send', {
      ...input,
      logId: log.id,
    }, {
      jobId: log.id,
    })
  }
  catch (error) {
    await markMailLogFailed(log.id, error, 0)
    throw error
  }

  return log.id
}

/** 同步发送测试邮件，用于管理端连通性验证 */
export async function sendTestMail(to: string): Promise<MailSendResult> {
  const entry = MAIL_REGISTRY.test
  const data = MAIL_SAMPLE_DATA.test
  const log = await createQueuedLog({
    mailType: 'test',
    to,
    data,
  }, entry.template)

  try {
    const rendered = await getMailer().render(entry.mail, { data })

    await setMailLogSubject(log.id, rendered.subject)

    const result = await getMailer().send(entry.mail, {
      to,
      data,
      idempotencyKey: log.id,
    })

    await markMailLogSent(log.id, result)

    return result
  }
  catch (error) {
    await markMailLogFailed(log.id, error)
    throw error
  }
}

/** 开发环境预览模板，使用内置示例数据；参数既可以是邮件类型，也可以是模板名 */
export async function previewMail(templateOrType: string) {
  const mailType: MailType | undefined = isMailType(templateOrType)
    ? templateOrType
    : (Object.keys(MAIL_REGISTRY) as MailType[])
        .find(key => MAIL_REGISTRY[key].template === templateOrType)

  if (!mailType) {
    return undefined
  }

  const entry = MAIL_REGISTRY[mailType]
  const message = await getMailer().render(entry.mail, {
    data: MAIL_SAMPLE_DATA[mailType],
  })

  return {
    subject: message.subject,
    html: message.html ?? '',
    text: message.text ?? '',
  }
}
