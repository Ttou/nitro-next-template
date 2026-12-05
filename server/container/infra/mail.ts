import type { Mailer } from '~server/lib/mail/mailer'
import type { AppConfigService } from './config'
import { isAbsolute, resolve as resolvePath } from 'node:path'
import { cwd } from 'node:process'
import { APP_ENV, AppEnvEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { MailError } from '~server/lib/mail/mailable'
import { Mailer as MailerImpl } from '~server/lib/mail/mailer'
import { MailRenderer } from '~server/lib/mail/renderer'
import { LogMailTransport, SmtpMailTransport } from '~server/lib/mail/transport'

/** 邮件单例：传输层与模板渲染器随进程常驻 */
export class MailService {
  static readonly key = 'mail'
  static readonly order = 60

  #mailer!: Mailer

  constructor(private readonly deps: { config: AppConfigService }) {}

  async asyncInit(): Promise<void> {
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
      return new LogMailTransport()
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

  dispose(): void {
    this.#mailer.close()
  }
}

/** @deprecated 使用 `resolve(MailService).mailer` */
export function getMailer(): Mailer {
  return resolve(MailService).mailer
}

/** @deprecated 使用 `resolve(MailService).publicUrl` */
export function getPublicUrl(): string {
  return resolve(MailService).publicUrl
}
