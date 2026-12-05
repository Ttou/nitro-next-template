import type { IMailTypeEnumValue } from '~shared/enums'
import type { IMailable } from '../mailable'
import { ResetPasswordMail } from './reset-password'
import { TestMail } from './test'
import { UserCreatedMail } from './user-created'
import { VerifyEmailMail } from './verify-email'

/**
 * 邮件类型到邮件实例、模板名的映射
 *
 * `satisfies` 保证枚举值与注册项一一对应，新增类型时漏注册会直接编译失败。
 */
interface IMailRegistryEntry {
  mail: IMailable<any>
  template: string
}

const registry = {
  resetPassword: {
    mail: new ResetPasswordMail(),
    template: 'reset-password',
  },
  userCreated: {
    mail: new UserCreatedMail(),
    template: 'user-created',
  },
  verifyEmail: {
    mail: new VerifyEmailMail(),
    template: 'verify-email',
  },
  test: {
    mail: new TestMail(),
    template: 'test',
  },
} satisfies Record<IMailTypeEnumValue, IMailRegistryEntry>

export const MAIL_REGISTRY: Record<keyof typeof registry, IMailRegistryEntry> = registry

export type IMailType = keyof typeof MAIL_REGISTRY

export function isMailType(value: string): value is IMailType {
  return value in MAIL_REGISTRY
}

/** 预览用示例数据，仅用于开发环境模板走查，不含真实令牌 */
export const MAIL_SAMPLE_DATA: Record<IMailType, unknown> = {
  resetPassword: {
    userName: '张三',
    resetUrl: 'https://example.com/reset-password?token=preview-token',
    expiresMinutes: 15,
  },
  userCreated: {
    userName: '张三',
    loginUrl: 'https://example.com/login',
  },
  verifyEmail: {
    userName: '张三',
    verifyUrl: 'https://example.com/activate?token=preview-token',
    expiresHours: 24,
  },
  test: {
    sentAt: new Date().toLocaleString('zh-CN'),
  },
}

/** 邮件队列任务 */
export interface IMailQueueData {
  /** 对应邮件日志记录的主键 */
  logId: string
  /** 邮件类型，决定使用哪个模板 */
  mailType: IMailType
  to: string | string[]
  cc?: string[]
  bcc?: string[]
  /** 模板渲染语言，不传使用默认语言 */
  locale?: string
  /** 模板渲染数据 */
  data: unknown
}

/** 业务入队参数 */
export interface IEnqueueMailInput extends Omit<IMailQueueData, 'logId'> {
  bizType?: string
  bizId?: string
}

export * from './reset-password'
export * from './test'
export * from './user-created'
export * from './verify-email'
