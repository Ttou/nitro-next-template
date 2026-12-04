/** 模板渲染时的上下文信息 */
export interface MailRenderContext {
  /** 模板语言，如 `zh-CN`；缺省使用默认模板 */
  locale?: string
  /** 收件人地址，供邮件类按收件人定制内容 */
  to?: string[]
}

/**
 * 邮件类返回的原始内容：subject 必填，template/context 交给模板引擎渲染；
 * 也可以直接给出 html/text，绕过模板
 */
export interface RenderedMail {
  subject: string
  template?: string
  context?: Record<string, unknown>
  html?: string
  text?: string
}

/** 邮件类接口：无依赖的纯函数式渲染，便于测试与在 Worker 中直接使用 */
export interface Mailable<T = unknown> {
  render: (data: T, options?: MailRenderContext) => RenderedMail | Promise<RenderedMail>
}

/** 渲染完成后、发送前的完整消息 */
export interface MailMessage {
  from: string
  to: string[]
  cc?: string[]
  bcc?: string[]
  replyTo?: string[]
  subject: string
  html?: string
  text?: string
  headers: Record<string, string>
  messageId: string
}

/** 通道发送结果，字段与发送日志表对齐 */
export interface MailSendResult {
  messageId: string
  accepted: string[]
  attempts: number
  providerMessageId?: string
  response?: string
}

export interface SenderOptions<T = unknown> {
  to: string | string[]
  cc?: string[]
  bcc?: string[]
  data: T
  locale?: string
  /** 幂等键，通常传邮件日志 id：重投时 Message-ID 保持不变 */
  idempotencyKey?: string
}

/**
 * 邮件错误：`permanent` 标记重试也不会成功的错误（凭证错误、5xx 等），
 * Worker 据此抛 `UnrecoverableError` 停止 BullMQ 退避
 */
export class MailError extends Error {
  readonly permanent: boolean

  constructor(message: string, options: { permanent?: boolean, cause?: unknown } = {}) {
    super(message, { cause: options.cause })
    this.name = 'MailError'
    this.permanent = options.permanent ?? false
  }
}
