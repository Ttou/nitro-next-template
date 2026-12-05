import type { Job } from 'bullmq'
import type { Queues } from './infra/queues'
import { Worker } from 'bullmq'
import { createLogger } from '~server/lib/logger'
import { Component } from './component'

const logger = createLogger('worker')

/**
 * 队列消费者组件基类
 *
 * 统一处理 BullMQ Worker 的连接错误与失败日志：
 * - `error` 事件不监听会让 EventEmitter 抛出并打死 API 进程（审查报告第 7 条）
 * - 连接异常只提示一次，`ready` 后重置，避免重连期间日志刷屏
 *
 * 本文件不在 `container/modules/**` 下，因此不会被组件 glob 收集；
 * 具体 Worker 子类放在 `container/modules/queue/`。
 */
export abstract class QueueWorker<T, D extends { queues: Queues } = { queues: Queues }> extends Component<D> {
  /** 日志标识 */
  abstract readonly workerName: string
  /** 消费的队列 */
  abstract readonly queueName: string
  /** 并发数 */
  abstract readonly concurrency: number

  #worker?: Worker<T>
  #connectionErrorLogged = false

  /** 具体消费逻辑，由子类实现；抛错交给 BullMQ 退避重试 */
  abstract process(job: Job<T>): Promise<unknown>

  override async asyncInit(): Promise<void> {
    this.#worker = new Worker<T>(this.queueName, job => this.process(job), {
      prefix: this.deps.queues.prefix,
      connection: this.deps.queues.connection,
      concurrency: this.concurrency,
    })

    this.#worker.on('error', (error) => {
      if (this.#connectionErrorLogged) {
        return
      }
      this.#connectionErrorLogged = true
      logger.error({ err: error }, `${this.workerName} Worker 连接异常`)
    })

    this.#worker.on('ready', () => {
      this.#connectionErrorLogged = false
    })

    this.#worker.on('failed', (job, error) => {
      logger.error(`${this.workerName} 任务失败 job=${job?.id ?? '-'}: ${error.message}`)
    })
  }

  override async dispose(): Promise<void> {
    await this.#worker?.close()
    this.#worker = undefined
  }
}
