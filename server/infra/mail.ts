import type { Mailer } from '~server/lib/mail/mailer'
import type { InfraProvider } from '~server/lib/provider-registry'
import type { AppConfig } from './config'
import { isAbsolute, resolve } from 'node:path'
import { cwd } from 'node:process'
import { APP_ENV, AppEnvEnum } from '~server/constants/enums'
import { MailError } from '~server/lib/mail/mailable'
import { Mailer as MailerImpl } from '~server/lib/mail/mailer'
import { MailRenderer } from '~server/lib/mail/renderer'
import { LogMailTransport, SmtpMailTransport } from '~server/lib/mail/transport'
import { resolveInfra } from '~server/lib/provider-registry'
import { getConfig } from './config'

function createTransport(config: AppConfig) {
  const { mail } = config

  if (mail.transport === 'log') {
    return new LogMailTransport()
  }
  if (!mail.smtp) {
    throw new MailError('smtp 传输缺少连接配置')
  }
  return new SmtpMailTransport(mail.smtp)
}

function createMailer(config: AppConfig): Mailer {
  const { mail } = config
  const templateDir = isAbsolute(mail.templateDir)
    ? mail.templateDir
    : resolve(cwd(), mail.templateDir)

  /** 生产缓存编译结果；开发按 mtime 失效，改模板无需重启 */
  const renderer = new MailRenderer({
    dir: templateDir,
    layout: 'layout',
    cache: APP_ENV === AppEnvEnum.PROD,
  })

  return new MailerImpl({
    from: mail.from,
    replyTo: mail.replyTo,
    transport: createTransport(config),
    renderer,
  })
}

/** 邮件单例：传输层与模板渲染器随进程常驻 */
export const mailProvider: InfraProvider<Mailer, { config: AppConfig }> = {
  key: 'mail',
  name: 'Mail',
  order: 60,
  create: ({ config }) => createMailer(config),
  dispose: mailer => mailer.close(),
}

export function getMailer(): Mailer {
  return resolveInfra(mailProvider)
}

/** 站点地址，供业务拼接邮件链接；smtp 模式由配置校验保证非空 */
export function getPublicUrl(): string {
  return getConfig().mail.publicUrl
}
