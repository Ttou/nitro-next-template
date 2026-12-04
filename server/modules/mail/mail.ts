import { isAbsolute, resolve } from 'node:path'
import { cwd } from 'node:process'
import { APP_ENV, AppEnvEnum } from '~server/constants/enums'
import { getConfig } from '~server/infra/config'
import { MailError } from '~server/lib/mail/mailable'
import { Mailer } from '~server/lib/mail/mailer'
import { MailRenderer } from '~server/lib/mail/renderer'
import { LogMailTransport, SmtpMailTransport } from '~server/lib/mail/transport'

const { mail } = getConfig()

function createTransport() {
  if (mail.transport === 'log') {
    return new LogMailTransport()
  }
  if (!mail.smtp) {
    throw new MailError('smtp 传输缺少连接配置')
  }
  return new SmtpMailTransport(mail.smtp)
}

const templateDir = isAbsolute(mail.templateDir)
  ? mail.templateDir
  : resolve(cwd(), mail.templateDir)

/** 生产缓存编译结果；开发按 mtime 失效，改模板无需重启 */
export const mailRenderer = new MailRenderer({
  dir: templateDir,
  layout: 'layout',
  cache: APP_ENV === AppEnvEnum.PROD,
})

/** h3 侧邮件单例：传输层与模板引擎随进程常驻 */
export const mailer = new Mailer({
  from: mail.from,
  replyTo: mail.replyTo,
  transport: createTransport(),
  renderer: mailRenderer,
})

/** 站点地址，供业务拼接邮件链接；smtp 模式由配置校验保证非空 */
export function getPublicUrl(): string {
  return mail.publicUrl
}
