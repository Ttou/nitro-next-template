import type { S3Client } from '@aws-sdk/client-s3'
import type { InfraProvider } from './registry'
import { HeadBucketCommand } from '@aws-sdk/client-s3'
import { getBucket, getS3Client } from '~server/lib/s3/client'
import { mailProvider } from '~server/modules/mail/mail'
import { databaseProvider } from './db'
import { queuesProvider } from './queues'
import { redisProvider } from './redis'
import { disposeInfra, initInfra } from './registry'
import { xltProvider } from './xlt'

const storageProvider: InfraProvider<S3Client> = {
  name: 'S3',
  create: getS3Client,
  probe: client => client.send(new HeadBucketCommand({
    Bucket: getBucket(),
  })),
  dispose: client => client.destroy(),
}

/** provider 顺序即创建与关闭的基准顺序，关闭时自动反转 */
const providers = [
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
