import type { MailModuleOptions, MailOptionsFactory } from '@nestjs/mail'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { FileTemplateEngine, LogMailTransport, SmtpTransport } from '@nestjs/mail'
import { APP_ENV, AppEnvEnum } from '~server/constants'
import { ConfigService } from '../config.service'

/**
 * 邮件模块配置工厂：按环境选择 log/smtp 传输，组装模板引擎与发件人信息
 */
@Injectable()
export class MailOptions implements MailOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createMailOptions(): MailModuleOptions {
    const config = this.configService.getOrThrow<IConfig['mail']>('mail')

    return {
      transport: config.transport === 'log'
        ? new LogMailTransport()
        : new SmtpTransport({
            ...config.smtp,
            pool: config.smtp?.pool ?? true,
          }),
      templates: new FileTemplateEngine({
        dir: config.templateDir,
        layout: 'layout',
        // 生产缓存模板，开发改模板无需重启
        cache: APP_ENV === AppEnvEnum.PROD,
      }),
      from: config.from,
      replyTo: config.replyTo,
      // 队列模式由 BullMQ 重试，避免双重退避放大发送量
      retry: config.retry,
    }
  }
}
