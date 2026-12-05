import type { S3ClientConfig } from '@aws-sdk/client-s3'
import type { AppConfigService } from './config'
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3'
import { resolve } from '~server/container'
import { Component } from '~server/container/component'

/**
 * 对象存储连接：RustFS / MinIO 等自建服务要求 path-style；
 * 校验和只在接口强制时计算，避免预签名地址被污染。
 */
export class ObjectStorage extends Component<{ config: AppConfigService }> {
  static override readonly key = 's3'
  static override readonly order = 30

  #client!: S3Client

  override async asyncInit(): Promise<void> {
    const s3 = this.deps.config.value.storage.s3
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

    this.#client = new S3Client(options)
  }

  get client(): S3Client {
    return this.#client
  }

  get bucket(): string {
    return this.deps.config.value.storage.s3.bucket
  }

  override async probe(): Promise<unknown> {
    return this.#client.send(new HeadBucketCommand({ Bucket: this.bucket }))
  }

  override dispose(): void {
    this.#client.destroy()
  }
}

/** @deprecated 使用 `resolve(ObjectStorage).client` */
export function getS3Client(): S3Client {
  return resolve(ObjectStorage).client
}

/** @deprecated 使用 `resolve(ObjectStorage).bucket` */
export function getBucket(): string {
  return resolve(ObjectStorage).bucket
}
