import type { Mailer } from '~server/lib/mail/mailer'
import type { AppConfigService } from './app-config'
import { isAbsolute, resolve as resolvePath } from 'node:path'
import { cwd } from 'node:process'
import { Component } from '~server/container/component'
import { APP_ENV, AppEnvEnum } from '~server/core/constants/enums'
import { MailError } from '~server/lib/mail/mailable'
import { Mailer as MailerImpl } from '~server/lib/mail/mailer'
import { MailRenderer } from '~server/lib/mail/renderer'
import { LogMailTransport, SmtpMailTransport } from '~server/lib/mail/transport'

/** 邮件单例：传输层与模板渲染器随进程常驻 */
export class MailerService extends Component<{ config: AppConfigService }> {
  static override readonly key = 'mail'
  static override readonly order = 60

  #mailer!: Mailer

  override async asyncInit(): Promise<void> {
    const { mail } = this.deps.config.value
    const templateDir = isAbsolute(mail.templateDir)
      ? mail.templateDir
      : resolvePath(cwd(), mail.templateDir)

    /** 生产缓存编译结果；开发按 mtime 失效，改模板无需重启 */
    const renderer = new MailRenderer({
      dir: templateDir,
      layout: 'layout',
      cache: APP_ENV === AppEnvEnum.PROD,
    })

    this.#mailer = new MailerImpl({
      from: mail.from,
      replyTo: mail.replyTo,
      transport: this.#createTransport(),
      renderer,
    })
  }

  #createTransport() {
    const { mail } = this.deps.config.value

    if (mail.transport === 'log') {
      return new LogMailTransport(this.logger)
    }
    if (!mail.smtp) {
      throw new MailError('smtp 传输缺少连接配置')
    }
    return new SmtpMailTransport(mail.smtp)
  }

  get mailer(): Mailer {
    return this.#mailer
  }

  /** 站点地址，供业务拼接邮件链接；smtp 模式由配置校验保证非空 */
  get publicUrl(): string {
    return this.deps.config.value.mail.publicUrl
  }

  override dispose(): void {
    // 初始化未完成（回滚场景）时没有 mailer 可关
    this.#mailer?.close()
  }
}
