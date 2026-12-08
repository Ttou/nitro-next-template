import type { NacosConfigClient } from 'nacos'

/** Nacos 连接与配置读取参数（引导配置，来自环境变量） */
export interface INacosConfigOptions {
  /** 服务地址，如 `http://127.0.0.1:8848` */
  url: string
  /** 配置 ID，默认 `nitro-next-template-{env}.yaml` */
  dataId: string
  group: string
  /** 命名空间 ID，空串表示 public */
  namespace: string
  username?: string
  password?: string
}

/** Nacos 客户端句柄 */
export interface INacosClientHandle {
  client: NacosConfigClient
}

/** Nacos 中的 Redis 配置 */
export interface IRuntimeRedisConfig {
  host: string
  port: number
  db: number
  /** 生产环境 Redis 密码，未设置时不鉴权 */
  password?: string
  /** 建立连接超时（毫秒），避免 Redis 不可达时启动干等 */
  connectTimeout?: number
}

/** Nacos 中的 Basic Auth 配置，可被环境变量覆盖 */
export interface IRuntimeBasicAuthConfig {
  user: string
  pass: string
}

/** Nacos 中的邮件配置：smtp 的连接信息也由配置中心托管 */
export interface IRuntimeMailConfig {
  transport?: 'log' | 'smtp'
  from?: string
  replyTo?: string
  publicUrl?: string
  templateDir?: string
  smtp?: {
    host?: string
    port?: number
    secure?: boolean
    user?: string
    pass?: string
  }
}

/** Nacos 中的对象存储配置 */
export interface IRuntimeStorageS3Config {
  endpoint?: string
  publicUrl?: string
  bucket?: string
  region?: string
  accessKeyId?: string
  secretAccessKey?: string
}

/** Nacos 中的 MySQL 配置 */
export interface IRuntimeMikroOrmConfig {
  host: string
  port: number
  user: string
  password?: string
  dbName: string
  debug?: boolean
}

/** Nacos 中的孤儿文件清理配置 */
export interface IRuntimeStorageCleanupConfig {
  enabled?: boolean
  /** 执行间隔，vercel/ms 格式，如 `1d`、`6h` */
  every?: string
  retentionDays?: number
  dryRun?: boolean
}

/** Nacos 中的全局限流配置 */
export interface IRuntimeRateLimitConfig {
  limit?: number
  windowSeconds?: number
}

/** Nacos 中的应用配置 */
export interface IRuntimeConfig {
  'appName'?: string
  'basicAuth'?: IRuntimeBasicAuthConfig
  'redis': IRuntimeRedisConfig
  'mikro-orm': IRuntimeMikroOrmConfig
  'mail'?: IRuntimeMailConfig
  'storage': {
    s3?: IRuntimeStorageS3Config
  }
  'storage-cleanup'?: IRuntimeStorageCleanupConfig
  'rate-limit'?: IRuntimeRateLimitConfig
}
