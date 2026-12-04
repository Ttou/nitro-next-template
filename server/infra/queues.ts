import { Queue } from 'bullmq'
import { QueueForRegister, QueueNameEnum } from '~server/constants'
import { getConfig } from './config'
import { createLogger } from './logger'

const { appName, redis } = getConfig()
const logger = createLogger('queue')

/** 统一队列连接：同一 `${appName}:bull` 前缀与同一 Redis，生产方与消费者共用 */
export const bullConnection = {
  host: redis.host,
  port: redis.port,
  db: redis.db,
  ...(redis.password
    ? { password: redis.password }
    : {}),
}

export const bullPrefix = `${appName}:bull`

const defaultJobOptions = new Map(
  QueueForRegister.map(item => [item.name, item.defaultJobOptions]),
)

/** 队列共享同一 Redis，断线期间只提示一次，避免每个队列重复刷屏 */
let connectionErrorLogged = false

function createQueue(name: string) {
  const queue = new Queue(name, {
    prefix: bullPrefix,
    connection: bullConnection,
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

export const operLogQueue = createQueue(QueueNameEnum.OPER_LOG)
export const loginLogQueue = createQueue(QueueNameEnum.LOGIN_LOG)
export const mailQueue = createQueue(QueueNameEnum.MAIL)
export const storageOrphanQueue = createQueue(QueueNameEnum.STORAGE_ORPHAN)
