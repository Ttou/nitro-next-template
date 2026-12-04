import { Queue } from 'bullmq'
import { QueueForRegister, QueueNameEnum } from '~server/constants'
import { getConfig } from './config'

const { appName, redis } = getConfig()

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

function createQueue(name: string) {
  return new Queue(name, {
    prefix: bullPrefix,
    connection: bullConnection,
    defaultJobOptions: defaultJobOptions.get(name),
  })
}

export const operLogQueue = createQueue(QueueNameEnum.OPER_LOG)
export const loginLogQueue = createQueue(QueueNameEnum.LOGIN_LOG)
export const mailQueue = createQueue(QueueNameEnum.MAIL)
export const storageOrphanQueue = createQueue(QueueNameEnum.STORAGE_ORPHAN)
