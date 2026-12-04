import type { AppConfig } from '~server/configs/config.schema'
import { cwd, env } from 'node:process'
import { loadConfig } from 'c12'
import { appConfigSchema } from '~server/configs/config.schema'
import { APP_ENV, AppEnvEnum } from '~server/enums'
import { logger } from './logger'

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
type EnvParser = (raw: string) => unknown

const asNumber: EnvParser = raw => Number(raw)
/** 只有显式 true 才算开启 */
const asBoolean: EnvParser = raw => raw === 'true'
/** 只有显式 false 才算关闭 */
const asBooleanUnlessFalse: EnvParser = raw => raw !== 'false'

interface EnvOverride {
  /** 环境变量名 */
  env: string
  /** 配置路径，点号分隔 */
  path: string
  parse?: EnvParser
}

/**
 * 环境变量到配置项的映射
 *
 * 新增一项只需加一行；敏感值（SMTP 密码、S3 密钥等）只允许走这里覆盖，
 * 不入库、不进 YAML。
 */
const ENV_OVERRIDES: EnvOverride[] = [
  { env: 'APP_NAME', path: 'appName' },

  { env: 'REDIS_HOST', path: 'redis.host' },
  { env: 'REDIS_PORT', path: 'redis.port', parse: asNumber },
  { env: 'REDIS_DB', path: 'redis.db', parse: asNumber },
  { env: 'REDIS_PASSWORD', path: 'redis.password' },

  { env: 'DB_HOST', path: 'drizzle.connection.host' },
  { env: 'DB_PORT', path: 'drizzle.connection.port', parse: asNumber },
  { env: 'DB_USER', path: 'drizzle.connection.user' },
  { env: 'DB_PASSWORD', path: 'drizzle.connection.password' },
  { env: 'DB_NAME', path: 'drizzle.connection.database' },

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

  { env: 'STORAGE_CLEANUP_ENABLED', path: 'storage-cleanup.enabled', parse: asBoolean },
  { env: 'STORAGE_CLEANUP_EVERY', path: 'storage-cleanup.every' },
  { env: 'STORAGE_CLEANUP_RETENTION_DAYS', path: 'storage-cleanup.retentionDays', parse: asNumber },
  { env: 'STORAGE_CLEANUP_DRY_RUN', path: 'storage-cleanup.dryRun', parse: asBooleanUnlessFalse },

  { env: 'WORKER_ENABLED', path: 'worker.enabled', parse: asBooleanUnlessFalse },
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

const { config, configFile } = await loadConfig<AppConfig>({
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
  overrides: envOverrides() as AppConfig,
  schema: appConfigSchema,
})

logger.info(`[config] env=${appEnv} file=${configFile ?? '(none)'}`)

export function getConfig(): AppConfig {
  return config
}
