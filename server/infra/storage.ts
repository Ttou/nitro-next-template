import type { S3ClientConfig } from '@aws-sdk/client-s3'
import type { InfraProvider } from '~server/lib/provider-registry'
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3'
import { resolveInfra } from '~server/lib/provider-registry'
import { getConfig } from './config'

/**
 * 对象存储连接：RustFS / MinIO 等自建服务要求 path-style；
 * 校验和只在接口强制时计算，避免预签名地址被污染。
 */
export const storageProvider: InfraProvider<S3Client> = {
  name: 'S3',
  order: 30,
  create() {
    const s3 = getConfig().storage.s3
    const options: S3ClientConfig = {
      endpoint: s3.endpoint,
      region: s3.region,
      forcePathStyle: true,
      credentials: {
        accessKeyId: s3.accessKeyId,
        secretAccessKey: s3.secretAccessKey,
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    }

    return new S3Client(options)
  },
  probe: client => client.send(new HeadBucketCommand({
    Bucket: getBucket(),
  })),
  dispose: client => client.destroy(),
}

export function getS3Client(): S3Client {
  return resolveInfra(storageProvider)
}

export function getBucket() {
  return getConfig().storage.s3.bucket
}
