import { cwd, env } from 'node:process'
import { loadConfig } from 'c12'
import { z } from 'zod'
import { Component } from '~server/container/component'
import { APP_ENV, AppEnvEnum } from '~server/core/constants/enums'

// #region 配置形状与启动期校验
/** TCP 端口 */
const portSchema = z.number().int().min(1).max(65535)

/** SMTP 连接信息，密码只允许来自环境变量覆盖 */
const smtpSchema = z.object({
  host: z.string().min(1),
  port: portSchema.default(465),
  secure: z.boolean().default(true),
  user: z.string().min(1),
  pass: z.string().min(1),
})

/**
 * 邮件配置：开发态日志传输，生产 smtp；
 * smtp 模式下连接信息与站点地址必填，缺失即启动失败
 */
const mailSchema = z.object({
  transport: z.enum(['log', 'smtp']).default('log'),
  from: z.string().min(1).default('Nitro Template <no-reply@example.com>'),
  replyTo: z.string().min(1).optional(),
  /** 站点地址，邮件链接以此拼接；smtp 模式下必填 */
  publicUrl: z.string().default(''),
  /** 模板目录，相对路径以运行目录为基准 */
  templateDir: z.string().min(1).default('resource/mail/templates'),
  smtp: smtpSchema.optional(),
}).superRefine((mail, ctx) => {
  if (mail.transport !== 'smtp') {
    return
  }
  if (!mail.smtp) {
    ctx.addIssue({
      code: 'custom',
      path: ['smtp'],
      message: 'smtp 传输必须提供 smtp 连接配置',
    })
  }
  if (!mail.publicUrl) {
    ctx.addIssue({
      code: 'custom',
      path: ['publicUrl'],
      message: 'smtp 传输必须配置 publicUrl（APP_PUBLIC_URL）',
    })
  }
})

/** 本地开发容器（RustFS）的固定凭据，只允许出现在 dev 配置里 */
const DEV_S3_CREDENTIAL = 'rustfsadmin'

/**
 * 对象存储连接信息，访问密钥只允许来自环境变量覆盖。
 *
 * 凭据不给默认值：漏配必须启动失败，避免生产静默回退到本地开发凭据；
 * 生产即使被外部注入该默认值也会校验失败（见下方 superRefine）。
 */
const storageS3Schema = z.object({
  endpoint: z.string().min(1),
  /** 浏览器可访问的公开地址，仅 public 前缀匿名可读 */
  publicUrl: z.string().min(1),
  bucket: z.string().min(1),
  region: z.string().min(1).default('us-east-1'),
  accessKeyId: z.string().min(1),
  secretAccessKey: z.string().min(1),
}).superRefine((s3, ctx) => {
  if (APP_ENV !== AppEnvEnum.PROD) {
    return
  }

  const pairs = [
    { path: 'accessKeyId', value: s3.accessKeyId, env: 'S3_ACCESS_KEY' },
    { path: 'secretAccessKey', value: s3.secretAccessKey, env: 'S3_SECRET_KEY' },
  ] as const

  for (const { path, value, env: envName } of pairs) {
    if (value === DEV_S3_CREDENTIAL) {
      ctx.addIssue({
        code: 'custom',
        path: [path],
        message: `生产环境禁止使用默认存储凭据，请显式配置 ${envName}`,
      })
    }
  }
})

/** 孤儿文件清理任务配置：调度由 sys_job 管理，这里只保留执行参数 */
const storageCleanupSchema = z.object({
  retentionDays: z.number().int().min(0).default(7),
  dryRun: z.boolean().default(true),
})

/**
 * 根目录 `.config.{dev,prod}.yaml` 的形状与启动期校验。
 *
 * 环境变量覆盖在 本文件的 `envOverrides()` 合并后再过一遍该校验，
 * 因此这里的必填约束同时覆盖 YAML 与覆盖值。
 */
export const appConfigSchema = z.object({
  'appName': z.string().min(1).default('nitro_template'),
  'redis': z.object({
    host: z.string().min(1),
    port: portSchema,
    db: z.number().int().min(0),
    password: z.string().min(1).optional(),
    /**
     * 连接超时（毫秒）：既作为 ioredis 单次建连的超时，
     * 也作为启动自检的预算——ioredis 默认无限重试，不设上限会把启动拖到容器级超时。
     */
    connectTimeout: z.number().int().positive().default(10_000),
  }),
  'drizzle': z.object({
    connection: z.object({
      host: z.string().min(1),
      port: portSchema,
      user: z.string().min(1),
      password: z.string().optional(),
      database: z.string().min(1),
      /**
       * mysql2 读写 datetime 使用的时区偏移
       *
       * 与 `server/lib/date-range.ts` 的筛选解析共用 `DB_TIMEZONE`，
       * 显式化后查询结果不再依赖进程时区（容器默认 UTC）。
       */
      timezone: z.string().regex(/^[+-]\d{2}:\d{2}$/).default('+08:00'),
      /** 连接池上限：默认 10 够单机用，高并发部署按需调大 */
      connectionLimit: z.number().int().min(1).max(1000).default(10),
      /** 建立连接超时（毫秒），避免数据库不可达时请求长时间挂起 */
      connectTimeout: z.number().int().min(1).default(10_000),
    }),
    debug: z.boolean().default(false),
  }),
  'mail': mailSchema,
  'storage': z.object({
    s3: storageS3Schema,
  }),
  'storage-cleanup': storageCleanupSchema,
})

export type IAppConfig = z.infer<typeof appConfigSchema>
// #endregion

const appEnv = APP_ENV === AppEnvEnum.PROD
  ? 'prod'
  : 'dev'

/** 未设置或空串视为未覆盖 */
function readEnv(name: string): string | undefined {
  const value = env[name]
  return value === undefined || value === ''
    ? undefined
    : value
}

/** 环境变量值的解析方式，缺省按字符串处理 */
type IEnvParser = (raw: string) => unknown

const asNumber: IEnvParser = raw => Number(raw)
/** 只有显式 true 才算开启 */
const asBoolean: IEnvParser = raw => raw === 'true'
/** 只有显式 false 才算关闭 */
const asBooleanUnlessFalse: IEnvParser = raw => raw !== 'false'

interface IEnvOverride {
  /** 环境变量名 */
  env: string
  /** 配置路径，点号分隔 */
  path: string
  parse?: IEnvParser
}

/**
 * 环境变量到配置项的映射
 *
 * 新增一项只需加一行；敏感值（SMTP 密码、S3 密钥等）只允许走这里覆盖，
 * 不入库、不进 YAML。
 */
const ENV_OVERRIDES: IEnvOverride[] = [
  { env: 'APP_NAME', path: 'appName' },

  { env: 'REDIS_HOST', path: 'redis.host' },
  { env: 'REDIS_PORT', path: 'redis.port', parse: asNumber },
  { env: 'REDIS_DB', path: 'redis.db', parse: asNumber },
  { env: 'REDIS_PASSWORD', path: 'redis.password' },
  { env: 'REDIS_CONNECT_TIMEOUT', path: 'redis.connectTimeout', parse: asNumber },

  { env: 'DB_HOST', path: 'drizzle.connection.host' },
  { env: 'DB_PORT', path: 'drizzle.connection.port', parse: asNumber },
  { env: 'DB_USER', path: 'drizzle.connection.user' },
  { env: 'DB_PASSWORD', path: 'drizzle.connection.password' },
  { env: 'DB_NAME', path: 'drizzle.connection.database' },
  { env: 'DB_TIMEZONE', path: 'drizzle.connection.timezone' },
  { env: 'DB_CONNECTION_LIMIT', path: 'drizzle.connection.connectionLimit', parse: asNumber },
  { env: 'DB_CONNECT_TIMEOUT', path: 'drizzle.connection.connectTimeout', parse: asNumber },

  { env: 'MAIL_TRANSPORT', path: 'mail.transport' },
  { env: 'MAIL_FROM', path: 'mail.from' },
  { env: 'MAIL_REPLY_TO', path: 'mail.replyTo' },
  { env: 'MAIL_TEMPLATE_DIR', path: 'mail.templateDir' },
  { env: 'APP_PUBLIC_URL', path: 'mail.publicUrl' },

  { env: 'MAIL_HOST', path: 'mail.smtp.host' },
  { env: 'MAIL_PORT', path: 'mail.smtp.port', parse: asNumber },
  { env: 'MAIL_SECURE', path: 'mail.smtp.secure', parse: asBoolean },
  { env: 'MAIL_USER', path: 'mail.smtp.user' },
  { env: 'MAIL_PASS', path: 'mail.smtp.pass' },

  { env: 'S3_ENDPOINT', path: 'storage.s3.endpoint' },
  { env: 'S3_PUBLIC_URL', path: 'storage.s3.publicUrl' },
  { env: 'S3_BUCKET', path: 'storage.s3.bucket' },
  { env: 'S3_REGION', path: 'storage.s3.region' },
  { env: 'S3_ACCESS_KEY', path: 'storage.s3.accessKeyId' },
  { env: 'S3_SECRET_KEY', path: 'storage.s3.secretAccessKey' },

  { env: 'STORAGE_CLEANUP_RETENTION_DAYS', path: 'storage-cleanup.retentionDays', parse: asNumber },
  { env: 'STORAGE_CLEANUP_DRY_RUN', path: 'storage-cleanup.dryRun', parse: asBooleanUnlessFalse },
]

/** 按点号路径写入，中间层不存在时逐级创建 */
function setByPath(target: Record<string, unknown>, path: string, value: unknown) {
  const segments = path.split('.')
  const last = segments.pop()!

  let cursor = target

  for (const segment of segments) {
    const next = cursor[segment]

    if (!next || typeof next !== 'object') {
      cursor[segment] = {}
    }

    cursor = cursor[segment] as Record<string, unknown>
  }

  cursor[last] = value
}

/** 去掉没有子项的对象：避免给 schema 的 optional 段塞一个空对象 */
function pruneEmptyObjects(target: Record<string, unknown>) {
  for (const [key, value] of Object.entries(target)) {
    if (!value || typeof value !== 'object') {
      continue
    }

    const pruned = pruneEmptyObjects(value as Record<string, unknown>)

    if (Object.keys(pruned).length === 0) {
      delete target[key]
    }
  }

  return target
}

/** 环境变量 > YAML：只构造实际设置的字段，交给 c12 的 defu 合并 */
function envOverrides(): Record<string, unknown> {
  const overrides: Record<string, unknown> = {}

  for (const { env: name, path, parse } of ENV_OVERRIDES) {
    const raw = readEnv(name)

    if (raw === undefined) {
      continue
    }

    setByPath(overrides, path, parse
      ? parse(raw)
      : raw)
  }

  return pruneEmptyObjects(overrides)
}

/**
 * 应用配置：加载根目录 `.config.{dev,prod}.yaml`，环境变量覆盖后经 schema 校验。
 *
 * 配置加载是异步的，因此放在 `asyncInit`；其他组件通过构造函数注入本实例，
 * 在自己的 `asyncInit` 里读取 `value`（order 更小的组件先完成初始化）。
 */
export class AppConfigService extends Component {
  static override readonly key = 'config'
  /**
   * 比日志组件（order 0）晚一步：`asyncInit` 里要写启动日志。
   * 其余组件都依赖配置，order 均大于 1。
   */
  static override readonly order = 1

  #config!: IAppConfig

  override async asyncInit(): Promise<void> {
    const { config, configFile } = await loadConfig<IAppConfig>({
      cwd: cwd(),
      // 不带扩展名，由 c12 按 .yaml/.yml 等扩展名探测
      configFile: `.config.${appEnv}`,
      // 生产缺少配置文件必须启动失败；开发文件入库，缺失同样应尽快暴露
      configFileRequired: true,
      // 环境切换靠文件名而非 $dev/$prod 键
      envName: false,
      dotenv: false,
      rcFile: false,
      packageJson: false,
      // 覆盖值是局部片段，最终由 c12 与 YAML 合并后再经 schema 校验
      overrides: envOverrides() as IAppConfig,
      schema: appConfigSchema,
    })

    this.logger.info(`env=${appEnv} file=${configFile ?? '(none)'}`)

    this.#config = config
  }

  get value(): IAppConfig {
    return this.#config
  }
}
