import type { S3ClientConfig } from '@aws-sdk/client-s3'
import type { AppConfigService } from './app-config'
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3'
import { Component } from '~server/container/component'

/**
 * 对象存储连接：RustFS / MinIO 等自建服务要求 path-style；
 * 校验和只在接口强制时计算，避免预签名地址被污染。
 */
export class ObjectStorage extends Component<{ config: AppConfigService }> {
  static override readonly key = 's3'
  static override readonly order = 30

  #client!: S3Client

  override async asyncInit(signal?: AbortSignal): Promise<void> {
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

    const client = new S3Client(options)

    // 初始化超时被中止时销毁客户端，避免回滚之后仍有请求继续发出
    signal?.addEventListener('abort', () => {
      client.destroy()
    }, { once: true })

    this.#client = client

    // 启动自检：桶不存在或凭据错误在启动期暴露，而不是等首个上传请求
    await client.send(new HeadBucketCommand({ Bucket: this.deps.config.value.storage.s3.bucket }))
  }

  get client(): S3Client {
    return this.#client
  }

  get bucket(): string {
    return this.deps.config.value.storage.s3.bucket
  }

  override dispose(): void {
    // 初始化未完成（回滚场景）时没有客户端可关
    this.#client?.destroy()
  }
}
