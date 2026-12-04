import { Queue } from 'bullmq'
import { QueueForRegister, QueueNameEnum } from '~server/modules/queues/queues.constant'
import { getConfig } from './config'

const { appName, redis } = getConfig()

/** 与 Nest BullModuleOptions 保持一致：同一 `${appName}:bull` 前缀与同一 Redis，双栈期间互相消费 */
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
