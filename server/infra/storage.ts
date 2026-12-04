import type { InfraProvider } from '~server/lib/provider-registry'
import { HeadBucketCommand } from '@aws-sdk/client-s3'
import { getBucket, getS3Client } from '~server/lib/s3/client'

/** 对象存储连接：客户端按需创建，启动时探活 bucket */
export const storageProvider: InfraProvider<ReturnType<typeof getS3Client>> = {
  name: 'S3',
  order: 30,
  create: getS3Client,
  probe: client => client.send(new HeadBucketCommand({
    Bucket: getBucket(),
  })),
  dispose: client => client.destroy(),
}
