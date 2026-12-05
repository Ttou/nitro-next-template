import type { InfraProvider } from '~server/lib/provider-registry'
import type { AppConfig } from './config'
import { Queue } from 'bullmq'
import { QueueForRegister, QueueNameEnum } from '~server/constants'
import { createLogger } from '~server/lib/logger'
import { resolveInfra } from '~server/lib/provider-registry'
import { getConfig } from './config'

const logger = createLogger('queue')

/** 统一队列连接：同一 `${appName}:bull` 前缀与同一 Redis，生产方与消费者共用 */
export function getBullConnection() {
  return buildBullConnection(getConfig())
}

function buildBullConnection(config: AppConfig) {
  const { redis } = config

  return {
    host: redis.host,
    port: redis.port,
    db: redis.db,
    ...(redis.password
      ? { password: redis.password }
      : {}),
  }
}

export function getBullPrefix() {
  return buildBullPrefix(getConfig())
}

function buildBullPrefix(config: AppConfig) {
  return `${config.appName}:bull`
}

const defaultJobOptions = new Map(
  QueueForRegister.map(item => [item.name, item.defaultJobOptions]),
)

/** 队列共享同一 Redis，断线期间只提示一次，避免每个队列重复刷屏 */
let connectionErrorLogged = false

function createQueue(name: string, config: AppConfig) {
  const queue = new Queue(name, {
    prefix: buildBullPrefix(config),
    connection: buildBullConnection(config),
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

interface Queues {
  operLog: Queue
  loginLog: Queue
  mail: Queue
  job: Queue
}

export const queuesProvider: InfraProvider<Queues, { config: AppConfig }> = {
  key: 'queues',
  name: 'BullMQ',
  order: 40,
  create({ config }) {
    return {
      operLog: createQueue(QueueNameEnum.OPER_LOG, config),
      loginLog: createQueue(QueueNameEnum.LOGIN_LOG, config),
      mail: createQueue(QueueNameEnum.MAIL, config),
      job: createQueue(QueueNameEnum.JOB, config),
    }
  },
  dispose: async (queues) => {
    await Promise.all(Object.values(queues).map(queue => queue.close()))
  },
}

export function getOperLogQueue() {
  return resolveInfra(queuesProvider).operLog
}

export function getLoginLogQueue() {
  return resolveInfra(queuesProvider).loginLog
}

export function getMailQueue() {
  return resolveInfra(queuesProvider).mail
}

export function getJobQueue() {
  return resolveInfra(queuesProvider).job
}
