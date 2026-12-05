import type { JobsOptions } from 'bullmq'
import type { IQueueNameEnumValue } from '~server/core/constants'
import type { AppConfigService } from './app-config'
import { Queue } from 'bullmq'
import { Component } from '~server/container/component'
import { QueueNameEnum } from '~server/core/constants'

interface IQueueRegisterOptions {
  name: string
  defaultJobOptions?: JobsOptions
}

/** 队列注册配置：邮件队列重试次数与失败保留时间更长，定时任务不重试 */
const QueueForRegister: IQueueRegisterOptions[] = QueueNameEnum.toList().map(item => ({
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

const defaultJobOptions = new Map(
  QueueForRegister.map(item => [item.name, item.defaultJobOptions]),
)

/** 统一队列：同一 `${appName}:bull` 前缀与同一 Redis，生产方与消费者共用 */
export class QueueRegistry extends Component<{ config: AppConfigService }> {
  static override readonly key = 'queues'
  static override readonly order = 40

  #queues!: Record<IQueueNameEnumValue, Queue>

  /** 队列共享同一 Redis，断线期间只提示一次，避免每个队列重复刷屏 */
  #connectionErrorLogged = false

  /** 队列连接参数，供 Worker 复用同一份配置 */
  get connection() {
    const { redis } = this.deps.config.value

    return {
      host: redis.host,
      port: redis.port,
      db: redis.db,
      ...(redis.password
        ? { password: redis.password }
        : {}),
    }
  }

  get prefix(): string {
    return `${this.deps.config.value.appName}:bull`
  }

  override async asyncInit(signal?: AbortSignal): Promise<void> {
    this.#queues = {
      [QueueNameEnum.OPER_LOG]: this.#createQueue(QueueNameEnum.OPER_LOG),
      [QueueNameEnum.LOGIN_LOG]: this.#createQueue(QueueNameEnum.LOGIN_LOG),
      [QueueNameEnum.MAIL]: this.#createQueue(QueueNameEnum.MAIL),
      [QueueNameEnum.JOB]: this.#createQueue(QueueNameEnum.JOB),
    }

    // 初始化超时被中止时关闭全部队列连接，避免回滚之后仍持有 Redis 连接
    signal?.addEventListener('abort', () => {
      void Promise.allSettled(Object.values(this.#queues).map(queue => queue.close()))
    }, { once: true })
  }

  #createQueue(name: string): Queue {
    const queue = new Queue(name, {
      prefix: this.prefix,
      connection: this.connection,
      defaultJobOptions: defaultJobOptions.get(name),
    })

    // BullMQ 默认把连接错误直接 console.error，这里接管为结构化日志
    queue.on('error', (error) => {
      if (this.#connectionErrorLogged) {
        return
      }
      this.#connectionErrorLogged = true
      this.logger.warn({ err: error }, 'Redis 连接异常，正在自动重试')
    })

    return queue
  }

  get operLog(): Queue {
    return this.#queues[QueueNameEnum.OPER_LOG]
  }

  get loginLog(): Queue {
    return this.#queues[QueueNameEnum.LOGIN_LOG]
  }

  get mail(): Queue {
    return this.#queues[QueueNameEnum.MAIL]
  }

  get job(): Queue {
    return this.#queues[QueueNameEnum.JOB]
  }

  override async dispose(): Promise<void> {
    // 初始化未完成（回滚场景）时没有队列可关
    if (!this.#queues) {
      return
    }

    await Promise.all(Object.values(this.#queues).map(queue => queue.close()))
  }
}
