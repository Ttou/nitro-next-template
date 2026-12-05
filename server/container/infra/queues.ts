import type { AppConfigService } from './config'
import { Queue } from 'bullmq'
import { QueueForRegister, QueueNameEnum } from '~server/constants'
import { resolve } from '~server/container'
import { Component } from '~server/container/component'
import { createLogger } from '~server/lib/logger'

const logger = createLogger('queue')

const defaultJobOptions = new Map(
  QueueForRegister.map(item => [item.name, item.defaultJobOptions]),
)

/** 队列共享同一 Redis，断线期间只提示一次，避免每个队列重复刷屏 */
let connectionErrorLogged = false

/** 统一队列：同一 `${appName}:bull` 前缀与同一 Redis，生产方与消费者共用 */
export class Queues extends Component<{ config: AppConfigService }> {
  static override readonly key = 'queues'
  static override readonly order = 40

  #queues!: Record<'operLog' | 'loginLog' | 'mail' | 'job', Queue>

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

  override async asyncInit(): Promise<void> {
    this.#queues = {
      operLog: this.#createQueue(QueueNameEnum.OPER_LOG),
      loginLog: this.#createQueue(QueueNameEnum.LOGIN_LOG),
      mail: this.#createQueue(QueueNameEnum.MAIL),
      job: this.#createQueue(QueueNameEnum.JOB),
    }
  }

  #createQueue(name: string): Queue {
    const queue = new Queue(name, {
      prefix: this.prefix,
      connection: this.connection,
      defaultJobOptions: defaultJobOptions.get(name),
    })

    // BullMQ 默认把连接错误直接 console.error，这里接管为结构化日志
    queue.on('error', (error) => {
      if (connectionErrorLogged) {
        return
      }
      connectionErrorLogged = true
      logger.warn({ err: error }, 'Redis 连接异常，正在自动重试')
    })

    return queue
  }

  get operLog(): Queue {
    return this.#queues.operLog
  }

  get loginLog(): Queue {
    return this.#queues.loginLog
  }

  get mail(): Queue {
    return this.#queues.mail
  }

  get job(): Queue {
    return this.#queues.job
  }

  override async dispose(): Promise<void> {
    await Promise.all(Object.values(this.#queues).map(queue => queue.close()))
  }
}

/** @deprecated 使用 `resolve(Queues).connection` */
export function getBullConnection() {
  return resolve(Queues).connection
}

/** @deprecated 使用 `resolve(Queues).prefix` */
export function getBullPrefix(): string {
  return resolve(Queues).prefix
}

/** @deprecated 使用 `resolve(Queues).operLog` */
export function getOperLogQueue(): Queue {
  return resolve(Queues).operLog
}

/** @deprecated 使用 `resolve(Queues).loginLog` */
export function getLoginLogQueue(): Queue {
  return resolve(Queues).loginLog
}

/** @deprecated 使用 `resolve(Queues).mail` */
export function getMailQueue(): Queue {
  return resolve(Queues).mail
}

/** @deprecated 使用 `resolve(Queues).job` */
export function getJobQueue(): Queue {
  return resolve(Queues).job
}
