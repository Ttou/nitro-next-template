import type { Mailable, MailMessage, MailSendResult, SenderOptions } from './mailable'
import type { MailRenderer } from './renderer'
import type { MailTransport } from './transport'
import { randomUUID } from 'node:crypto'
import { htmlToText } from './html-to-text'
import { MailError } from './mailable'

export interface MailerOptions {
  from: string
  replyTo?: string
  transport: MailTransport
  renderer?: MailRenderer
}

export interface RenderedMessage {
  subject: string
  template?: string
  html?: string
  text?: string
}

function toArray(value: string | string[] | undefined) {
  if (value === undefined) {
    return undefined
  }
  return Array.isArray(value)
    ? value
    : [value]
}

function senderDomain(from: string) {
  const match = /@([^>\s]+)/.exec(from)
  return match?.[1] ?? 'localhost'
}

/**
 * 邮件渲染与投递入口：渲染邮件类 → 校验收件人 → 交给传输层。
 * 不含应用层重试，重试由 BullMQ 退避负责
 */
export class Mailer {
  private readonly from: string
  private readonly replyTo?: string
  private readonly transport: MailTransport
  private readonly renderer?: MailRenderer

  constructor(options: MailerOptions) {
    this.from = options.from
    this.replyTo = options.replyTo
    this.transport = options.transport
    this.renderer = options.renderer
  }

  /** 只渲染不发送，用于回填日志主题与开发态预览 */
  async render<T>(type: Mailable<T>, options: { data: T, locale?: string, to?: string[] }): Promise<RenderedMessage> {
    const rendered = await type.render(options.data, {
      locale: options.locale,
      to: options.to,
    })

    if (typeof rendered?.subject !== 'string') {
      throw new MailError('邮件类必须返回 subject')
    }

    let html: string | undefined
    let text: string | undefined

    if (rendered.template !== undefined) {
      if (!this.renderer) {
        throw new MailError('邮件声明了模板，但未配置模板引擎')
      }
      const output = await this.renderer.render(rendered.template, rendered.context ?? {}, {
        locale: options.locale,
      })
      html = output.html
      text = output.text
    }
    else {
      html = rendered.html
      text = rendered.text
    }

    if (html === undefined && text === undefined) {
      throw new MailError('邮件缺少正文：需要 template 或 html/text')
    }

    // 没有 .txt 副本时，从 HTML 生成纯文本替代版本
    const plainText = text ?? (html !== undefined
      ? htmlToText(html)
      : undefined)

    return {
      subject: rendered.subject,
      ...(rendered.template !== undefined && { template: rendered.template }),
      ...(html !== undefined && { html }),
      ...(plainText !== undefined && { text: plainText }),
    }
  }

  /** 释放传输层连接池 */
  close() {
    this.transport.close?.()
  }

  async send<T>(type: Mailable<T>, options: SenderOptions<T>): Promise<MailSendResult> {
    const rendered = await this.render(type, {
      data: options.data,
      locale: options.locale,
      to: toArray(options.to),
    })

    const to = toArray(options.to) ?? []
    const cc = options.cc
    const bcc = options.bcc
    if (to.length === 0 && !cc?.length && !bcc?.length) {
      throw new MailError('邮件缺少收件人（to/cc/bcc 至少一个）')
    }

    const idempotencyKey = options.idempotencyKey
    const message: MailMessage = {
      from: this.from,
      to,
      ...(cc?.length && { cc }),
      ...(bcc?.length && { bcc }),
      ...(this.replyTo !== undefined && {
        replyTo: [this.replyTo],
      }),
      subject: rendered.subject,
      ...(rendered.html !== undefined && { html: rendered.html }),
      ...(rendered.text !== undefined && { text: rendered.text }),
      headers: {
        ...(idempotencyKey !== undefined && { 'X-Idempotency-Key': idempotencyKey }),
      },
      messageId: `<${idempotencyKey ?? randomUUID()}@${senderDomain(this.from)}>`,
    }

    const result = await this.transport.send(message)

    return {
      messageId: message.messageId,
      accepted: result.accepted,
      attempts: 1,
      ...(result.providerMessageId !== undefined && { providerMessageId: result.providerMessageId }),
      ...(result.response !== undefined && { response: result.response }),
    }
  }
}
