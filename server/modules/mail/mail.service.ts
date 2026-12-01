import type { Type } from '@nestjs/common'
import type { Mailable } from '@nestjs/mail'
import type { Queue } from 'bullmq'
import type { IConfig } from '~server/configs'
import type { EnqueueMailInput, MailQueueData } from './mail.types'
import type { MailType } from './mails'
import { InjectQueue } from '@nestjs/bullmq'
import { Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Mailer } from '@nestjs/mail'
import { QueueNameEnum } from '~server/modules/queues/queues.constant'
import { MailLogService } from './mail-log.service'
import { MAIL_SAMPLE_DATA } from './mail.types'
import { MAIL_REGISTRY } from './mails'

function isMailType(value: string): value is MailType {
  return value in MAIL_REGISTRY
}

/**
 * 业务邮件统一入口：负责查表选模板、落发送日志并投递到队列（测试邮件可同步发送）
 */
@Injectable()
export class MailService {
  constructor(
    private mailer: Mailer,
    private mailLogService: MailLogService,
    private configService: ConfigService,
    @InjectQueue(QueueNameEnum.MAIL) private mailQueue: Queue<MailQueueData>,
  ) {}

  /** 业务统一入口：落日志、渲染校验、投递队列 */
  async enqueue(input: EnqueueMailInput) {
    const entry = MAIL_REGISTRY[input.mailType]
    const MailClass = entry.mail as unknown as Type<Mailable<unknown>>
    const log = await this.mailLogService.createQueued(input, entry.template)

    try {
      const message = await this.mailer.render(MailClass, {
        data: input.data,
        locale: input.locale,
      })

      await this.mailLogService.setSubject(log.id, message.subject)

      await this.mailQueue.add('send', {
        ...input,
        logId: log.id,
      }, {
        jobId: log.id,
      })
    }
    catch (error) {
      await this.mailLogService.markFailed(log.id, error, 0)
      throw error
    }

    return log.id
  }

  /** 同步发送测试邮件，用于管理端连通性验证 */
  async sendTest(to: string) {
    const entry = MAIL_REGISTRY.test
    const MailClass = entry.mail as unknown as Type<Mailable<unknown>>
    const data = MAIL_SAMPLE_DATA.test
    const log = await this.mailLogService.createQueued({
      mailType: 'test',
      to,
      data,
    }, entry.template)

    try {
      const message = await this.mailer.render(MailClass, { data })

      await this.mailLogService.setSubject(log.id, message.subject)

      const result = await this.mailer.send(MailClass, {
        to,
        data,
      })

      await this.mailLogService.markSent(log.id, result)

      return result
    }
    catch (error) {
      await this.mailLogService.markFailed(log.id, error)
      throw error
    }
  }

  /** 开发环境预览模板，使用内置示例数据；参数既可以是邮件类型，也可以是模板名 */
  async preview(templateOrType: string) {
    const mailType = isMailType(templateOrType)
      ? templateOrType
      : (Object.keys(MAIL_REGISTRY) as MailType[])
          .find(key => MAIL_REGISTRY[key].template === templateOrType)

    if (!mailType) {
      throw new NotFoundException(`未知邮件模板：${templateOrType}`)
    }

    const entry = MAIL_REGISTRY[mailType]
    const MailClass = entry.mail as unknown as Type<Mailable<unknown>>
    const message = await this.mailer.render(MailClass, {
      data: MAIL_SAMPLE_DATA[mailType],
    })

    return {
      subject: message.subject,
      html: message.html ?? '',
      text: message.text ?? '',
    }
  }

  /** 站点地址，供业务拼接邮件链接 */
  getPublicUrl() {
    return this.configService.getOrThrow<IConfig['mail']>('mail').publicUrl
  }
}
