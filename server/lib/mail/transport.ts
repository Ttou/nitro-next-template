import type { Transporter } from 'nodemailer'
import type { Logger } from 'pino'
import type { MailMessage } from './mailable'
import nodemailer from 'nodemailer'
import { MailError } from './mailable'

export interface TransportResult {
  accepted: string[]
  providerMessageId?: string
  response?: string
}

export interface MailTransport {
  send: (message: MailMessage) => Promise<TransportResult>
  /** 释放连接池等资源，日志传输无需实现 */
  close?: () => void
}

/**
 * 开发环境日志传输：只记录收件人与主题，正文在 debug 级别输出，
 * 避免把含令牌的链接写进常规日志
 */
export class LogMailTransport implements MailTransport {
  constructor(private readonly logger: Logger) {}

  async send(message: MailMessage): Promise<TransportResult> {
    this.logger.info(`"${message.subject}" to ${message.to.join(', ')}`)
    if (message.text) {
      this.logger.debug(message.text)
    }
    return { accepted: message.to }
  }
}

export interface SmtpTransportConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
}

/** SMTP 错误里重试也不会成功的标记：凭证/信封错误，或服务端 5xx */
function isPermanentSmtpError(error: unknown) {
  const { code, responseCode } = (error ?? {}) as { code?: string, responseCode?: number }
  if (code === 'EAUTH' || code === 'EENVELOPE') {
    return true
  }
  return typeof responseCode === 'number' && responseCode >= 500
}

/** SMTP 传输：单例连接池，错误统一包装为 MailError 交给队列决定是否重试 */
export class SmtpMailTransport implements MailTransport {
  private readonly transporter: Transporter

  constructor(config: SmtpTransportConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      pool: true,
      auth: {
        user: config.user,
        pass: config.pass,
      },
    })
  }

  async send(message: MailMessage): Promise<TransportResult> {
    try {
      const info = await this.transporter.sendMail({
        from: message.from,
        to: message.to,
        cc: message.cc,
        bcc: message.bcc,
        replyTo: message.replyTo,
        subject: message.subject,
        html: message.html,
        text: message.text,
        headers: message.headers,
        messageId: message.messageId,
      })

      return {
        accepted: info.accepted ?? message.to,
        ...(info.messageId !== undefined && { providerMessageId: info.messageId }),
        ...(info.response !== undefined && { response: info.response }),
      }
    }
    catch (error) {
      throw new MailError(
        error instanceof Error
          ? error.message
          : String(error),
        {
          permanent: isPermanentSmtpError(error),
          cause: error,
        },
      )
    }
  }

  close() {
    this.transporter.close()
  }
}
