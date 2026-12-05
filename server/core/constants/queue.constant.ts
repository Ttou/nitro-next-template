import type { JobsOptions } from 'bullmq'
import type { IJobTriggerTypeEnum, IOperLogBusinessTypeEnum } from '~shared/enums'
import { Enum } from 'enum-plus'

/**
 * 队列名称与默认任务选项：统一在此声明，供消费者与投递方共享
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

export interface QueueRegisterOptions {
  name: string
  defaultJobOptions?: JobsOptions
}

/** 队列注册配置：邮件队列重试次数与失败保留时间更长，定时任务不重试 */
export const QueueForRegister: QueueRegisterOptions[] = QueueNameEnum.toList().map(item => ({
  name: item.value,
  defaultJobOptions: item.value === QueueNameEnum.JOB
    ? {
        // 执行记录落库，失败不自动重试，避免同一任务重复产生副作用
        attempts: 1,
        removeOnComplete: {
          age: 24 * 60 * 60,
          count: 1000,
        },
        removeOnFail: {
          age: 7 * 24 * 60 * 60,
          count: 1000,
        },
      }
    : item.value === QueueNameEnum.MAIL
      ? {
          // 邮件走外部 SMTP，失败后多给几次退避重试
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 5000,
          },
          removeOnComplete: {
            age: 2 * 24 * 60 * 60,
            count: 1000,
          },
          removeOnFail: {
            age: 7 * 24 * 60 * 60,
            count: 1000,
          },
        }
      : {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 1000,
          },
          removeOnComplete: {
          // KeepJobs.age 单位为秒
            age: 2 * 24 * 60 * 60,
            count: 100,
          },
          removeOnFail: {
            age: 5 * 24 * 60 * 60,
            count: 100,
          },
        },
}))

/** 登录日志队列任务数据 */
export interface LoginLogQueueData {
  /** 客户端 IP，消费时据此解析归属地 */
  ip: string
  /** 登录账号 */
  userName: string
  /** 客户端 UA */
  userAgent: string
  /** 登录请求开始时间 */
  operateTime: Date
  /** 登录耗时（毫秒） */
  costTime: number
  /** HTTP 状态码，用于区分成功/失败 */
  status: number
  /** 失败原因 */
  errorMsg?: string
}

/** 定时任务队列任务数据 */
export interface JobQueueData {
  /** sys_job 主键 */
  jobId: string
  /** 自动调度或手动触发 */
  triggerType: IJobTriggerTypeEnum
  /** 手动触发人用户名 */
  triggerBy?: string
}

/** 操作日志队列任务数据 */
export interface OperLogQueueData {
  /** 操作模块名，如「用户管理」 */
  title: string
  /** 业务类型（新增、修改、删除等） */
  businessType: IOperLogBusinessTypeEnum
  /** 控制器.方法名 */
  method: string
  /** HTTP 请求方法 */
  requestMethod: string
  /** 操作人用户名 */
  operName: string
  /** 请求路径 */
  operUrl: string
  /** 操作人 IP，消费时据此解析归属地 */
  operIp: string
  /** 已脱敏的请求参数 */
  operParam?: string
  /** 响应状态码 */
  status: number
  /** 失败原因 */
  errorMsg?: string
  /** 操作开始时间 */
  operateTime: Date
  /** 操作耗时（毫秒） */
  costTime: number
}
