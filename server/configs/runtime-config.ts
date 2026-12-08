import type { IConfig, ISharedConfig } from './config.interface'
import type { INacosClientHandle, INacosConfigWatcher } from './nacos-config'
import { APP_ENV, AppEnvEnum } from '~server/enums'
import { createNacosClient, fetchNacosConfig, parseNacosConfig, resolveNacosConfigOptions, watchNacosConfig } from './nacos-config'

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

/** Nacos 中的应用配置 */
export interface IRuntimeConfig {
  'appName'?: string
  'basicAuth'?: ISharedConfig['basicAuth']
  'redis': ISharedConfig['redis']
  'mikro-orm': {
    host: string
    port: number
    user: string
    password?: string
    dbName: string
    debug?: boolean
  }
  'mail'?: IRuntimeMailConfig
  'storage': {
    s3?: IRuntimeStorageS3Config
  }
  'storage-cleanup'?: Partial<IConfig['storage-cleanup']>
  'rate-limit'?: Partial<IConfig['rate-limit']>
}

/** 运行环境对应的 Nacos dataId 后缀 */
const appEnv = APP_ENV === AppEnvEnum.PROD
  ? 'prod'
  : 'dev'

let config = {} as IRuntimeConfig
let handle: INacosClientHandle | undefined
let watcher: INacosConfigWatcher | undefined
let loading: Promise<IRuntimeConfig> | undefined

/** 必填项校验：配置中心漏配时启动直接失败，避免带着空配置运行 */
function assertRuntimeConfig(raw: Record<string, unknown>): IRuntimeConfig {
  const value = raw as unknown as IRuntimeConfig
  const missing: string[] = []
  const redis = value.redis
  const db = value['mikro-orm']
  const s3 = value.storage?.s3

  if (!redis?.host) {
    missing.push('redis.host')
  }
  if (!Number.isInteger(redis?.port)) {
    missing.push('redis.port')
  }
  if (!Number.isInteger(redis?.db)) {
    missing.push('redis.db')
  }

  for (const key of ['host', 'user', 'dbName'] as const) {
    if (!db?.[key]) {
      missing.push(`mikro-orm.${key}`)
    }
  }
  if (!Number.isInteger(db?.port)) {
    missing.push('mikro-orm.port')
  }

  for (const key of [
    'endpoint',
    'publicUrl',
    'bucket',
    'accessKeyId',
    'secretAccessKey',
  ] as const) {
    if (!s3?.[key]) {
      missing.push(`storage.s3.${key}`)
    }
  }

  if (value.mail?.transport === 'smtp') {
    for (const key of ['host', 'user', 'pass'] as const) {
      if (!value.mail.smtp?.[key]) {
        missing.push(`mail.smtp.${key}`)
      }
    }
    if (!value.mail.from) {
      missing.push('mail.from')
    }
    if (!value.mail.publicUrl) {
      missing.push('mail.publicUrl')
    }
  }

  if (missing.length > 0) {
    throw new Error(`[config] Nacos 配置缺少必填项：${missing.join(', ')}`)
  }

  return value
}

async function doLoad(): Promise<IRuntimeConfig> {
  const nacos = resolveNacosConfigOptions(appEnv)
  // 启动期读取与订阅共用一个客户端，避免重复建立长轮询
  const current = await createNacosClient(nacos)

  try {
    const content = await fetchNacosConfig(current.client, nacos)
    config = assertRuntimeConfig(parseNacosConfig(content))
    handle = current

    console.warn(`[config] env=${appEnv} source=nacos url=${nacos.url} dataId=${nacos.dataId} group=${nacos.group}`)

    // 长轮询订阅配置变更：更新失败时保留旧快照，等待下一次发布
    watcher = watchNacosConfig(current, nacos, content, (nextContent) => {
      config = assertRuntimeConfig(parseNacosConfig(nextContent))
      console.warn('[config] Nacos 配置已更新；连接级配置（MySQL/Redis/S3）需重启生效')
    }, (error) => {
      console.warn(`[config] Nacos 配置订阅失败，等待 SDK 自动重连：${error.message}`)
    })

    return config
  }
  catch (error) {
    current.client.close()
    throw error
  }
}

/**
 * 从 Nacos 读取应用配置（只执行一次）。
 *
 * 连接参数（`NACOS_*`）来自环境变量，其余配置全部来自配置中心；
 * 必须在创建 Nest 应用之前调用，`configuration` 工厂随后据此生成各命名空间配置。
 */
export async function loadRuntimeConfig(): Promise<IRuntimeConfig> {
  loading ??= doLoad()

  return loading
}

/** 当前配置快照；Nacos 变更时整体替换 */
export function getRuntimeConfig(): IRuntimeConfig {
  return config
}

/** 停止配置订阅并关闭客户端 */
export function closeRuntimeConfig(): void {
  watcher?.close()
  watcher = undefined
  handle?.client.close()
  handle = undefined
  loading = undefined
}
