import type { InfraProvider } from './registry'
import { mailProvider } from '~server/modules/mail/mail'
import { configProvider } from './config'
import { databaseProvider } from './db'
import { queuesProvider } from './queues'
import { redisProvider } from './redis'
import { disposeInfra, initInfra } from './registry'
import { storageProvider } from './storage'
import { xltProvider } from './xlt'

/** 创建顺序由各 provider 的 `order` 决定，关闭时自动逆序 */
const providers: InfraProvider<any>[] = [
  configProvider,
  databaseProvider,
  redisProvider,
  storageProvider,
  queuesProvider,
  xltProvider,
  mailProvider,
]

/** 启动期创建并探活全部基础设施，任一失败终止启动 */
export function initBootstrap(): Promise<void> {
  return initInfra(providers)
}

/** 进程关闭时按注册逆序释放连接 */
export function disposeBootstrap(): Promise<void> {
  return disposeInfra(providers)
}
