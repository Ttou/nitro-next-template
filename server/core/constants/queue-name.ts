import { Enum } from 'enum-plus'

/**
 * 队列名称：统一在此声明，供消费者与投递方共享
 */
export const QueueNameEnum = Enum({
  /** 登录日志 */
  LOGIN_LOG: 'login_log',
  /** 邮件发送 */
  MAIL: 'mail',
  /** 操作日志 */
  OPER_LOG: 'oper_log',
  /** 定时任务 */
  JOB: 'scheduled_job',
} as const)

export type IQueueNameEnumValue = typeof QueueNameEnum.valueType
