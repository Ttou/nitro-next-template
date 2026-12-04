/**
 * S3 兼容存储客户端：读取 `storage.s3` 配置并复用单例，自建服务统一走 path-style。
 */
import type { S3ClientConfig } from '@aws-sdk/client-s3'
import { S3Client } from '@aws-sdk/client-s3'
import { getConfig } from '~server/infra/providers/config'

let client: S3Client | undefined

export function getStorageS3() {
  return getConfig().storage.s3
}

/** RustFS / MinIO 等自建服务要求 path-style；校验和只在接口强制时计算，避免预签名地址被污染 */
export function getS3Client() {
  if (!client) {
    const s3 = getStorageS3()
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

    client = new S3Client(options)
  }

  return client
}

export function getBucket() {
  return getStorageS3().bucket
}

/** RFC 3986 编码，S3 签名要求对 `!'()*` 也做转义 */
export function encodeKeyPath(key: string) {
  return key
    .split('/')
    .map(segment => encodeURIComponent(segment).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/')
}

/** 公开对象的直连地址，只有 public/ 前缀匿名可读 */
export function publicObjectUrl(key: string) {
  const base = getStorageS3().publicUrl.replace(/\/+$/, '')

  return `${base}/${encodeKeyPath(key)}`
}
