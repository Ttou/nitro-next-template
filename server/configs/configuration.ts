import type { S3DiskOptions } from '@nestjs/storage'
import type { StringValue } from 'ms'
import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http'
import type { IAuthConfig, IConfig, ISharedConfig } from './config.interface'
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cwd, env, stdout } from 'node:process'
import { ExpressAdapter } from '@bull-board/express'
import { MySqlDriver } from '@mikro-orm/mysql'
import { registerAs } from '@nestjs/config'
import { S3Disk } from '@nestjs/storage'
import { trace } from '@opentelemetry/api'
import { createJwtStrategyConfig, JwtStrategy } from '@xlt-token/jwt'
import pino from 'pino'
import pinoPretty from 'pino-pretty'
import { match, P } from 'ts-pattern'
import * as entities from '~db/entities'
import { genSalt } from '~nestjs-modules/hash'
import { CustomOrmLogger } from '~server/customs'
import { APP_ENV, AppEnvEnum } from '~server/enums'
import { createOpenObserveLogStream } from '~server/telemetry/openobserve-log.stream'
import { getRequestTraceContext } from '~server/telemetry/request-trace-context'
import { telemetryConfig } from '~server/telemetry/telemetry.config'
import { generateId } from '~shared/utils'

/**
 * 按 `APP_ENV` 生成全部运行时配置（Nest `registerAs` 命名空间为空字符串，即平铺到根）。
 *
 * 开发环境带默认值便于本地启动；生产环境仅返回空对象，依赖外部注入/环境变量补齐，
 * 密钥缺失等安全相关配置在生产会直接启动失败。
 */

/** 各环境共用配置 */
export const sharedConfig: ISharedConfig = match(APP_ENV)
  .returnType<ISharedConfig>()
  .with(AppEnvEnum.DEV, () => ({
    appName: 'nitro_template',
    basicAuth: {
      user: env.BASIC_AUTH_USER || 'admin',
      pass: env.BASIC_AUTH_PASS || '123456',
    },
    redis: {
      host: '127.0.0.1',
      port: 6379,
      db: 0,
    },
  }))
  .with(AppEnvEnum.PROD, () => ({
    appName: env.APP_NAME || 'nitro_template',
    basicAuth: env.BASIC_AUTH_USER && env.BASIC_AUTH_PASS
      ? { user: env.BASIC_AUTH_USER, pass: env.BASIC_AUTH_PASS }
      : undefined,
    redis: {
      host: env.REDIS_HOST || '127.0.0.1',
      port: Number(env.REDIS_PORT) || 6379,
      db: Number(env.REDIS_DB) || 0,
      password: env.REDIS_PASSWORD || undefined,
    },
  } as ISharedConfig))
  .run()

/**
 * 未配置路径时的默认密钥目录（相对进程工作目录）。
 * 密钥由 pnpm gen:secrets 生成到 resource/secrets/；dev 直接读源码目录，
 * prod 读构建产物下的 secrets/（nitro 构建时已把 resource/secrets/ 整个目录复制到 .server/secrets/）。
 */
const defaultKeyDir = APP_ENV === AppEnvEnum.DEV
  ? 'resource/secrets'
  : 'secrets'
const DEFAULT_AUTH_PUBLIC_KEY_PATH = join(defaultKeyDir, 'auth-rsa-public.pem')
const DEFAULT_AUTH_PRIVATE_KEY_PATH = join(defaultKeyDir, 'auth-rsa-private.pem')

/** 从 PEM 文件读取密钥，相对路径以进程工作目录为基准 */
function readAuthKeyFile(envName: string, filePath: string): string {
  const absPath = resolve(filePath)
  try {
    return readFileSync(absPath, 'utf8')
  }
  catch (err) {
    throw new Error(`读取 ${envName} 指向的密钥文件失败：${absPath}`, { cause: err })
  }
}

/** JWT 签名密钥文件（由 pnpm gen:secrets 生成到 resource/secrets/） */
const JWT_KEYS_PATH = join(defaultKeyDir, 'jwt-keys.json')
type JwtKeys = Parameters<typeof createJwtStrategyConfig>[0]['keys']

/** 从 JSON 文件读取 JWT keys，相对路径以进程工作目录为基准 */
function readJwtKeys(): JwtKeys {
  const absPath = resolve(JWT_KEYS_PATH)
  try {
    return JSON.parse(readFileSync(absPath, 'utf8')) as JwtKeys
  }
  catch (err) {
    throw new Error(`读取 JWT 密钥文件失败：${absPath}，请执行 pnpm gen:secrets`, { cause: err })
  }
}

/**
 * 登录密码加密密钥对。
 * AUTH_RSA_PUBLIC_KEY / AUTH_RSA_PRIVATE_KEY 为 PEM 文件路径（不再是密钥内容），
 * 未配置时回退到 resource/secrets/（prod 为构建产物下的 secrets/）中的默认文件；都取不到时 dev 临时生成、prod 直接失败。
 * 前端每次登录都会重新拉取公钥，因此 dev 的临时密钥不影响登录。
 */
function createAuthKeys(): IAuthConfig {
  const publicKeyPath = env.AUTH_RSA_PUBLIC_KEY || DEFAULT_AUTH_PUBLIC_KEY_PATH
  const privateKeyPath = env.AUTH_RSA_PRIVATE_KEY || DEFAULT_AUTH_PRIVATE_KEY_PATH

  // 防止沿用旧配置把 PEM 内容直接塞进环境变量：那样会被当成路径，且私钥可能出现在报错中
  if ([publicKeyPath, privateKeyPath].some(value => value.includes('-----BEGIN'))) {
    throw new Error('AUTH_RSA_PUBLIC_KEY / AUTH_RSA_PRIVATE_KEY 现为 PEM 文件路径，不再接受密钥内容；请执行 pnpm gen:secrets 生成密钥文件')
  }

  if (existsSync(resolve(publicKeyPath)) && existsSync(resolve(privateKeyPath))) {
    return {
      publicKey: readAuthKeyFile('AUTH_RSA_PUBLIC_KEY', publicKeyPath),
      privateKey: readAuthKeyFile('AUTH_RSA_PRIVATE_KEY', privateKeyPath),
    }
  }

  // 生产环境缺文件时直接失败，避免多实例各自生成密钥导致登录随机解密失败
  if (APP_ENV === AppEnvEnum.PROD) {
    throw new Error(
      '缺少登录 RSA 密钥文件，请配置 AUTH_RSA_PUBLIC_KEY / AUTH_RSA_PRIVATE_KEY 为 PEM 文件路径，或执行 pnpm gen:secrets 后重新 build:server：\n'
      + `  publicKey:  ${resolve(publicKeyPath)}\n`
      + `  privateKey: ${resolve(privateKeyPath)}`,
    )
  }

  const pair = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })

  return {
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
  }
}

/**
 * 默认 S3 磁盘实例（RustFS 等 S3 兼容存储）。uploadToDisk 按磁盘名解析时依赖按 HTTP server
 * 实例建立的注册表，而 dev 环境应用只 app.init() 不 listen、请求由 nitro 服务器处理，
 * 注册表无法命中，因此上传处需直接传入该实例
 */
export const s3DiskOptions: S3DiskOptions = {
  bucket: env.S3_BUCKET || 'nitro-template',
  region: env.S3_REGION || 'us-east-1',
  endpoint: env.S3_ENDPOINT || 'http://127.0.0.1:9000',
  // 公开读地址，只有 public/ 前缀的对象匿名可读；生产应指向 CDN 或反向代理
  publicUrl: env.S3_PUBLIC_URL || 'http://127.0.0.1:9000/nitro-template',
  // RustFS/MinIO 等自建服务需要 path-style 访问
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.S3_ACCESS_KEY || 'rustfsadmin',
    secretAccessKey: env.S3_SECRET_KEY || 'rustfsadmin',
  },
}

/** 基于 `s3DiskOptions` 构建的默认磁盘实例，供直接上传场景复用 */
export const s3Disk = new S3Disk(s3DiskOptions)

/**
 * 孤儿文件清理任务配置
 *
 * 默认关闭；开启后默认 dryRun（只统计不删除），确认日志无误再把 STORAGE_CLEANUP_DRY_RUN 设为 false。
 */
function createStorageCleanupConfig(): IConfig['storage-cleanup'] {
  return {
    enabled: env.STORAGE_CLEANUP_ENABLED === 'true',
    every: (env.STORAGE_CLEANUP_EVERY || '1d') as StringValue,
    retentionDays: Number(env.STORAGE_CLEANUP_RETENTION_DAYS ?? 7),
    dryRun: env.STORAGE_CLEANUP_DRY_RUN !== 'false',
  }
}

/** 全局限流配置，非法值回退默认（120 次 / 60 秒） */
function createRateLimitConfig(): IConfig['rate-limit'] {
  const limit = Number(env.RATE_LIMIT_MAX)
  const windowSeconds = Number(env.RATE_LIMIT_WINDOW_SECONDS)

  return {
    limit: Number.isInteger(limit) && limit > 0
      ? limit
      : 120,
    windowSeconds: Number.isInteger(windowSeconds) && windowSeconds > 0
      ? windowSeconds
      : 60,
  }
}

/**
 * 邮件服务配置
 *
 * 开发环境默认把邮件写到日志，生产必须配置 SMTP 与站点地址，缺失时启动即失败。
 */
function createMailConfig(): IConfig['mail'] {
  const transport = match(env.MAIL_TRANSPORT)
    .returnType<IConfig['mail']['transport']>()
    .with('log', () => 'log')
    .with('smtp', () => 'smtp')
    .otherwise(() => (APP_ENV === AppEnvEnum.DEV
      ? 'log'
      : 'smtp'))
  const parsedPort = Number(env.MAIL_PORT)
  const port = Number.isInteger(parsedPort) && parsedPort > 0
    ? parsedPort
    : 465
  const secure = env.MAIL_SECURE
    ? env.MAIL_SECURE === 'true'
    : port === 465
  const publicUrl = env.APP_PUBLIC_URL
    || (APP_ENV === AppEnvEnum.DEV
      ? 'http://localhost:3000'
      : '')
  const templateDir = env.MAIL_TEMPLATE_DIR
    ?? (APP_ENV === AppEnvEnum.DEV
      ? join(cwd(), 'resource/mail/templates')
      : join(cwd(), 'mail/templates'))

  if (transport === 'smtp') {
    const missing = [
      ['MAIL_HOST', env.MAIL_HOST],
      ['MAIL_FROM', env.MAIL_FROM],
      ['MAIL_USER', env.MAIL_USER],
      ['MAIL_PASS', env.MAIL_PASS],
      ['APP_PUBLIC_URL', publicUrl],
    ]
      .filter(([, value]) => !value)
      .map(([name]) => name)

    if (missing.length > 0) {
      throw new Error(`缺少邮件服务配置：${missing.join(', ')}`)
    }
  }

  return {
    transport,
    from: env.MAIL_FROM || 'Nitro Template <no-reply@example.com>',
    replyTo: env.MAIL_REPLY_TO,
    publicUrl,
    templateDir,
    retry: false,
    smtp: transport === 'smtp'
      ? {
          host: env.MAIL_HOST,
          port,
          secure,
          auth: {
            user: env.MAIL_USER!,
            pass: env.MAIL_PASS!,
          },
        }
      : undefined,
  }
}

/**
 * 把当前 OTel span 上下文注入每条日志，便于在 OpenObserve 中按 trace_id 关联链路。
 * 无活跃 span 时返回空对象，不改变原日志结构。
 */
function traceContextMixin(): Record<string, string> {
  const span = trace.getActiveSpan()
  if (!span) {
    return {}
  }
  const { traceId, spanId } = span.spanContext()
  return {
    trace_id: traceId,
    span_id: spanId,
  }
}

/** 访问日志在 span 结束后才写，mixin 取不到活动 span，改读拦截器提前挂到请求上的上下文 */
function requestTraceProps(req: unknown): Record<string, string> {
  const ctx = getRequestTraceContext(req)
  return ctx
    ? { trace_id: ctx.traceId, span_id: ctx.spanId }
    : {}
}

/** 访问日志保留的请求头白名单，其余头（sec-ch-ua、accept-encoding 等）没有排障价值 */
const ACCESS_LOG_HEADERS = ['user-agent', 'content-type', 'referer'] as const

function pickAccessLogHeaders(headers: IncomingHttpHeaders): Record<string, string | string[]> {
  return Object.fromEntries(
    ACCESS_LOG_HEADERS.flatMap(name => headers[name] === undefined
      ? []
      : [
          [name, headers[name]],
        ]),
  )
}

/** 访问日志只保留排障必需字段，避免整包请求头与路由内部参数入库 */
function accessLogSerializers() {
  return {
    req(req: IncomingMessage) {
      return {
        id: (req as IncomingMessage & { id?: string }).id,
        method: req.method,
        url: req.url,
        headers: pickAccessLogHeaders(req.headers),
      }
    },
    res(res: ServerResponse) {
      return { statusCode: res.statusCode }
    },
  }
}

/** 日志脱敏：凭证与常见密码/令牌字段统一替换 */
const LOG_REDACT_OPTIONS = {
  paths: [
    'password',
    '*.password',
    'token',
    '*.token',
    'accessToken',
    '*.accessToken',
    'refreshToken',
    '*.refreshToken',
  ],
  censor: '[REDACTED]',
}

/**
 * dev 与 prod 共用的 pino-http 配置：字段名、级别、时间戳与访问日志内容保持一致，
 * 仅输出目标（pretty / stdout）按环境区分。
 */
function sharedPinoHttpOptions() {
  return {
    messageKey: 'msg',
    timestamp: pino.stdTimeFunctions.epochTime,
    formatters: {
      level: (label: string) => ({ level: label }),
    },
    serializers: accessLogSerializers(),
    redact: LOG_REDACT_OPTIONS,
    mixin: traceContextMixin,
    customProps: requestTraceProps,
    customSuccessMessage() {
      return 'request completed'
    },
    customErrorMessage() {
      return 'request errored'
    },
  }
}

/** 不写访问日志的路径：面板、探活、接口文档与前端遥测上报 */
const LOGGER_EXCLUDE = [
  '/bull-*splat',
  '/health',
  '/openapi-*splat',
  '/api/telemetry/*splat',
]

/** 开发环境控制台输出，保留原有的请求耗时/上下文着色 */
function createPrettyStream() {
  return pinoPretty({
    hideObject: true,
    translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
    messageFormat(log, messageKey, _levelLabel, { colors }) {
      /**
       * 响应时间
       * @description 请求会记录响应时间
       */
      const responseTime = log.responseTime !== undefined
        ? colors.yellow(`[${log.responseTime}ms]`)
        : undefined
      // NativeLogger 把异常序列化到 log.error，pino-http 请求错误挂在 log.err
      const errorObj = (log.error as { stack?: string } | undefined)
        ?? (log.err as { stack?: string } | undefined)
      // 仅 NativeLogger 的异常打印堆栈；pino-http customErrorMessage 不打印堆栈
      const errorStack = (log.error as { stack?: string } | undefined)?.stack

      // 访问日志的 msg 统一为固定短语（便于 OO 聚合），控制台用结构化字段还原请求行
      const request = log.req as { id?: string, method?: string, url?: string } | undefined
      const response = log.res as { statusCode?: number } | undefined
      const httpSummary = responseTime && request?.method
        ? `${request.method} - ${request.url} - ${response?.statusCode}`
        : undefined

      const message = [
        responseTime
          ? colors.gray(`[HttpLogging]`)
          : undefined,
        log.context
          ? colors.gray(`[${log.context}]`)
          : undefined,
        request?.id
          ? colors.gray(`[${request.id}]`)
          : undefined,
        log.namespace
          ? colors.gray(`[${log.namespace}]`)
          : undefined, // ORM 日志命名空间
        httpSummary ?? log[messageKey],
        responseTime,
      ]
        .filter(Boolean)
        .join(' ')

      // 错误日志（含 pino-http customErrorMessage）的消息与堆栈使用 ERROR 级别颜色（红色）
      if (errorObj) {
        if (errorStack) {
          return `${colors.red(message)}\n${colors.red(errorStack)}`
        }
        return colors.red(message)
      }
      return message
    },
  })
}

/**
 * 按目标组合日志输出：控制台始终保留；启用遥测时追加 OpenObserve JSON 流。
 * 两个目标都接收原始 JSON，pretty 只影响控制台可读性。
 */
function createLogStream(pretty: boolean) {
  const streams: pino.StreamEntry[] = [
    {
      level: 'trace',
      stream: pretty
        ? createPrettyStream()
        : stdout,
    },
  ]

  if (telemetryConfig.enabled) {
    streams.push({
      level: 'trace',
      stream: createOpenObserveLogStream(),
    })
  }

  return pino.multistream(streams)
}

export const configuration = registerAs<IConfig>('', (): IConfig => {
  const { appName, redis } = sharedConfig

  return {
    'auth': createAuthKeys(),
    'cls': match(APP_ENV)
      .returnType<IConfig['cls']>()
      .with(AppEnvEnum.DEV, () => ({
        middleware: {
          mount: true,
          saveReq: true,
          saveRes: true,
          generateId: true,
          idGenerator: req => (req.id = generateId()),
        },
      }))
      .with(AppEnvEnum.PROD, () => ({}) as IConfig['cls'])
      .run(),
    'logger': match(APP_ENV)
      .returnType<IConfig['logger']>()
      .with(AppEnvEnum.DEV, () => ({
        pinoHttp: {
          ...sharedPinoHttpOptions(),
          stream: createLogStream(true),
        },
        exclude: LOGGER_EXCLUDE,
        nativeLogger: {
          // 让对象形式的附加参数展开到日志根字段，例如 ORM 日志的 namespace
          flattenParams: true,
        },
      }))
      .with(AppEnvEnum.PROD, () => ({
        pinoHttp: {
          ...sharedPinoHttpOptions(),
          stream: createLogStream(false),
        },
        exclude: LOGGER_EXCLUDE,
        nativeLogger: {
          flattenParams: true,
        },
      }))
      .run(),
    'redis': match(APP_ENV)
      .returnType<IConfig['redis']>()
      .with(AppEnvEnum.DEV, () => ({
        type: 'single',
        options: {
          ...redis,
        },
      }))
      .with(AppEnvEnum.PROD, () => ({
        type: 'single',
        options: {
          ...redis,
        },
      }))
      .run(),
    'rate-limit': createRateLimitConfig(),
    'mail': createMailConfig(),
    'mikro-orm': match(APP_ENV)
      .returnType<IConfig['mikro-orm']>()
      .with(AppEnvEnum.DEV, () => ({
        driver: MySqlDriver,
        host: '127.0.0.1',
        port: 3306,
        user: 'root',
        password: 'root',
        dbName: 'nitro_template',
        debug: true,
        entities: Object.values(entities),
        loggerFactory: options => new CustomOrmLogger(options),
      }))
      .with(AppEnvEnum.PROD, () => ({
        driver: MySqlDriver,
        host: env.DB_HOST || '127.0.0.1',
        port: Number(env.DB_PORT) || 3306,
        user: env.DB_USER || 'root',
        password: env.DB_PASSWORD ?? 'root',
        dbName: env.DB_NAME || 'nitro_template',
        entities: Object.values(entities),
        loggerFactory: options => new CustomOrmLogger(options),
      }))
      .run(),
    'storage': {
      default: 's3',
      disks: {
        s3: s3Disk,
      },
    },
    'storage-cleanup': createStorageCleanupConfig(),
    'alova': match(APP_ENV)
      .returnType<IConfig['alova']>()
      .with(AppEnvEnum.DEV, () => ({}))
      .with(AppEnvEnum.PROD, () => ({}))
      .run(),
    'xlt-token': match(APP_ENV)
      .returnType<IConfig['xlt-token']>()
      .with(AppEnvEnum.DEV, () => ({
        config: {
          timeout: '7d',
          lifecycle: {
            expiration: {
              mode: 'fixed',
              ttl: '7d',
            },
            refresh: {
              enabled: true,
              ttl: '30d',
              rotate: false,
              // 多标签页同时续期时不做回放熔断，避免误伤整条令牌家族
              replayDetection: 'off',
            },
          },
        },
        strategy: {
          useValue: new JwtStrategy(
            createJwtStrategyConfig({
              activeKid: '2026-08',
              keys: readJwtKeys(),
              issuer: 'xlt-token',
            }),
          ),
        },
      }))
      .with(AppEnvEnum.PROD, () => ({
        config: {
          timeout: '7d',
          lifecycle: {
            expiration: {
              mode: 'fixed',
              ttl: '7d',
            },
            refresh: {
              enabled: true,
              ttl: '30d',
              rotate: false,
              replayDetection: 'off',
            },
          },
        },
        strategy: {
          useValue: new JwtStrategy(
            createJwtStrategyConfig({
              activeKid: '2026-08',
              keys: readJwtKeys(),
              issuer: 'xlt-token',
            }),
          ),
        },
      }))
      .run(),
    'cache': match(APP_ENV)
      .returnType<IConfig['cache']>()
      .with(AppEnvEnum.DEV, () => ({
        keyPrefix: [appName, 'cache'].join(':'),
        expire: '15m',
      }))
      .with(AppEnvEnum.PROD, () => ({
        keyPrefix: [appName, 'cache'].join(':'),
        expire: '15m',
      }))
      .run(),
    'captcha': match(APP_ENV)
      .returnType<IConfig['captcha']>()
      .with(AppEnvEnum.DEV, () => ({
        keyPrefix: [appName, 'captcha'].join(':'),
        expire: '3m',
      }))
      .with(AppEnvEnum.PROD, () => ({
        keyPrefix: [appName, 'captcha'].join(':'),
        expire: '3m',
      }))
      .run(),
    'excel': match(APP_ENV)
      .returnType<IConfig['excel']>()
      .with(AppEnvEnum.DEV, () => ({}))
      .with(AppEnvEnum.PROD, () => ({}))
      .run(),
    'hash': match(APP_ENV)
      .returnType<IConfig['hash']>()
      .with(AppEnvEnum.DEV, () => ({
        bcrypt: {
          salt: genSalt(),
          costFactor: 10,
        },
      }))
      .with(AppEnvEnum.PROD, () => ({}))
      .run(),
    'bull': match(APP_ENV)
      .returnType<IConfig['bull']>()
      .with(AppEnvEnum.DEV, () => ({
        prefix: [appName, 'bull'].join(':'),
        connection: {
          ...redis,
        },
      }))
      .with(AppEnvEnum.PROD, () => ({
        prefix: [appName, 'bull'].join(':'),
        connection: {
          ...redis,
        },
      }))
      .run(),
    'bull-board': match(APP_ENV)
      .returnType<IConfig['bull-board']>()
      .with(P.union(AppEnvEnum.DEV, AppEnvEnum.PROD), () => ({
        route: '/bull-ui',
        adapter: ExpressAdapter,
        boardOptions: {
          // 以启动命令的 cwd 为基准，避免打包后 __dirname 指向构建产物目录导致路径失效
          uiBasePath: join(cwd(), 'node_modules/@bull-board/ui'),
        },
      }))
      .run(),
  }
})
